"""Persistent techBible companion: public Bible mirror + token-protected local Whisper jobs."""
from __future__ import annotations
import hmac
import json
import os
import re
import shutil
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

ROOT = Path(os.getenv('DATA_ROOT', '/data'))
JOBS = ROOT / 'jobs'
JOBS.mkdir(parents=True, exist_ok=True)
TOKEN = os.getenv('COMPANION_TOKEN', '')
MODEL = os.getenv('WHISPER_MODEL', 'base')
ALLOWED_AUDIO_HOST = os.getenv('ALLOWED_AUDIO_HOST', '')
app = FastAPI(title='techBible companion', docs_url=None, redoc_url=None)
worker = ThreadPoolExecutor(max_workers=1)
lock = threading.RLock()
model = None
MAX_AUDIO = 128 * 1024 * 1024


def authorize(authorization: str | None):
    if len(TOKEN) < 32 or not hmac.compare_digest(authorization or '', f'Bearer {TOKEN}'):
        raise HTTPException(401, 'Unauthorized')


def job_path(identifier: str) -> Path:
    if not re.fullmatch(r'[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}', identifier):
        raise HTTPException(400, 'Invalid job ID')
    return JOBS / f'{identifier}.json'


def save_job(identifier: str, content: dict):
    path = job_path(identifier)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps({**content, 'updated_at': time.time()}), encoding='utf-8')
    temporary.replace(path)


def allowed_audio(url: str) -> bool:
    parsed = urlparse(url)
    return bool(ALLOWED_AUDIO_HOST and parsed.scheme == 'https' and parsed.hostname == ALLOWED_AUDIO_HOST
                and not parsed.username and not parsed.password and parsed.port in (None, 443)
                and parsed.path.startswith('/storage/v1/object/sign/techbible-audio/'))


def transcribe(identifier: str, audio_url: str):
    global model
    save_job(identifier, {'id': identifier, 'status': 'running'})
    try:
        with tempfile.TemporaryDirectory(prefix='techbible-') as directory:
            source = Path(directory) / 'recording.audio'
            size = 0
            with httpx.stream('GET', audio_url, follow_redirects=False, timeout=120) as response:
                if response.status_code != 200:
                    raise RuntimeError('Audio download failed')
                with source.open('wb') as output:
                    for chunk in response.iter_bytes(1024 * 1024):
                        size += len(chunk)
                        if size > MAX_AUDIO:
                            raise RuntimeError('Audio exceeds size limit')
                        output.write(chunk)
            if not size:
                raise RuntimeError('Audio is empty')
            import whisper
            if model is None:
                model = whisper.load_model(MODEL, download_root=str(ROOT / 'models'))
            result = model.transcribe(str(source), fp16=False, verbose=False)
            segments = [{'start': float(s['start']), 'end': float(s['end']), 'text': s['text']} for s in result['segments']]
            save_job(identifier, {'id': identifier, 'status': 'complete', 'text': result['text'], 'segments': segments, 'model': MODEL, 'language': result.get('language')})
    except Exception:
        # No signed URLs, audio contents or raw exceptions in public responses/logs.
        save_job(identifier, {'id': identifier, 'status': 'failed', 'error': 'Transcription failed. Check the model, ffmpeg and audio format.'})


class JobRequest(BaseModel):
    id: str = Field(max_length=36)
    audio_url: str = Field(max_length=8192)


@app.on_event('startup')
def recover_jobs():
    # A container restart cannot recover expiring signed URLs; allow an explicit retry.
    for path in JOBS.glob('*.json'):
        try:
            data = json.loads(path.read_text())
            if data.get('updated_at', 0) < time.time() - 7 * 86400:
                path.unlink()
            elif data.get('status') in ('running', 'queued'):
                save_job(data['id'], {'id': data['id'], 'status': 'failed', 'error': 'Service restarted. Retry transcription.'})
        except (ValueError, KeyError):
            continue


@app.get('/health')
def health():
    return {'ok': True, 'bible_mirror_ready': (ROOT / 'bible' / 'current' / 'available_translations.json').exists(),
            'whisper_model': MODEL, 'model_loaded': model is not None, 'ffmpeg_ready': bool(shutil.which('ffmpeg')),
            'jobs_configured': len(TOKEN) >= 32 and bool(ALLOWED_AUDIO_HOST)}


@app.get('/bible/api/{path:path}')
def bible(path: str):
    if not re.fullmatch(r'(available_translations\.json|[A-Za-z0-9_-]+/(books|complete)\.json|[A-Za-z0-9_-]+/[A-Za-z0-9_-]+/[0-9]{1,3}\.json)', path):
        raise HTTPException(400, 'Invalid Bible path')
    root = (ROOT / 'bible' / 'current').resolve()
    target = (root / path).resolve()
    if not target.is_relative_to(root) or not target.is_file():
        raise HTTPException(404, 'Bible archive not installed or passage unavailable')
    return FileResponse(target, media_type='application/json', headers={'Cache-Control': 'public, max-age=86400'})


@app.post('/jobs', status_code=202)
def create_job(body: JobRequest, authorization: str | None = Header(default=None)):
    authorize(authorization)
    path = job_path(body.id)
    if not allowed_audio(body.audio_url):
        raise HTTPException(400, 'Audio URL must belong to the configured private Supabase bucket')
    with lock:
        if path.exists():
            existing = json.loads(path.read_text())
            if existing.get('status') in ('queued', 'running', 'complete'):
                return {'id': body.id, 'status': existing['status']}
        active = sum(json.loads(p.read_text()).get('status') in ('queued', 'running') for p in JOBS.glob('*.json'))
        if active >= 20:
            raise HTTPException(429, 'Transcription queue is full')
        save_job(body.id, {'id': body.id, 'status': 'queued'})
        worker.submit(transcribe, body.id, body.audio_url)
    return {'id': body.id, 'status': 'queued'}


@app.get('/jobs/{identifier}')
def get_job(identifier: str, authorization: str | None = Header(default=None)):
    authorize(authorization)
    path = job_path(identifier)
    if not path.exists():
        raise HTTPException(404, 'Job not found')
    return json.loads(path.read_text())


@app.delete('/jobs/{identifier}')
def delete_job(identifier: str, authorization: str | None = Header(default=None)):
    authorize(authorization)
    path = job_path(identifier)
    if path.exists():
        with lock:
            data = json.loads(path.read_text())
            if data.get('status') in ('queued', 'running'):
                raise HTTPException(409, 'Wait for transcription to finish before removing its job')
            path.unlink()
    return {'ok': True}
