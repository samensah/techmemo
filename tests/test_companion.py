import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
TEMP = tempfile.TemporaryDirectory()
os.environ['DATA_ROOT'] = TEMP.name
os.environ['COMPANION_TOKEN'] = 'private-test-token-' * 3
os.environ['ALLOWED_AUDIO_HOST'] = 'example.supabase.co'
spec = importlib.util.spec_from_file_location('companion', ROOT / 'services/companion/server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)
spec2 = importlib.util.spec_from_file_location('downloader', ROOT / 'services/companion/download_bible.py')
downloader = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(downloader)


class CompanionTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)
        self.identifier = '11111111-1111-4111-8111-111111111111'
        self.headers = {'Authorization': f'Bearer {server.TOKEN}'}
        server.job_path(self.identifier).unlink(missing_ok=True)

    def test_auth_and_audio_host_guards(self):
        payload = {'id': self.identifier, 'audio_url': 'https://example.supabase.co/storage/v1/object/sign/techbible-audio/a?token=example'}
        self.assertEqual(self.client.post('/jobs', json=payload).status_code, 401)
        for url in ['http://127.0.0.1/secret', 'https://evil.example/file', 'https://example.supabase.co/other', 'https://user:pass@example.supabase.co/storage/v1/object/sign/techbible-audio/a']:
            payload['audio_url'] = url
            self.assertEqual(self.client.post('/jobs', json=payload, headers=self.headers).status_code, 400)

    def test_queue_handoff_and_owner_broker_auth(self):
        payload = {'id': self.identifier, 'audio_url': 'https://example.supabase.co/storage/v1/object/sign/techbible-audio/a?token=example'}
        with patch.object(server.worker, 'submit') as submit:
            result = self.client.post('/jobs', json=payload, headers=self.headers)
            self.assertEqual(result.status_code, 202)
            self.assertEqual(result.json()['id'], self.identifier)
            submit.assert_called_once()
            self.client.post('/jobs', json=payload, headers=self.headers)
            submit.assert_called_once()
        self.assertEqual(self.client.get(f'/jobs/{self.identifier}').status_code, 401)
        self.assertEqual(self.client.get(f'/jobs/{self.identifier}', headers=self.headers).json()['status'], 'queued')
        self.assertEqual(self.client.delete(f'/jobs/{self.identifier}', headers=self.headers).status_code, 409)
        server.save_job(self.identifier, {'id': self.identifier, 'status': 'complete', 'text': 'Transcript'})
        self.assertEqual(self.client.delete(f'/jobs/{self.identifier}', headers=self.headers).status_code, 200)

    def test_restart_makes_interrupted_jobs_retryable(self):
        server.save_job(self.identifier, {'id': self.identifier, 'status': 'running'})
        server.recover_jobs()
        saved = json.loads(server.job_path(self.identifier).read_text())
        self.assertEqual(saved['status'], 'failed')
        self.assertNotIn('audio_url', saved)

    def test_local_mirror_and_no_arbitrary_file_access(self):
        mirror = server.ROOT / 'bible' / 'current' / 'BSB' / 'JHN'
        mirror.mkdir(parents=True, exist_ok=True)
        (mirror / '1.json').write_text('{"chapter":{"number":1}}')
        self.assertEqual(self.client.get('/bible/api/BSB/JHN/1.json').status_code, 200)
        self.assertNotEqual(self.client.get('/bible/api/../../jobs/private.json').status_code, 200)
        self.assertEqual(self.client.get('/bible/api/.env').status_code, 400)

    def test_zip_traversal_and_symlinks_are_rejected(self):
        import zipfile
        target = Path(TEMP.name) / 'extract'
        with self.assertRaises(ValueError):
            downloader.safe_member(zipfile.ZipInfo('../outside'), target)
        link = zipfile.ZipInfo('link')
        link.external_attr = 0o120777 << 16
        with self.assertRaises(ValueError):
            downloader.safe_member(link, target)
        self.assertEqual(downloader.safe_member(zipfile.ZipInfo('api/BSB/books.json'), target), (target / 'api/BSB/books.json').resolve())


if __name__ == '__main__':
    unittest.main()
