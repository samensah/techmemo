"""Download and safely install the complete official JSON API archive to a persistent volume."""
import argparse
import json
import os
import shutil
import stat
import time
import urllib.request
import zipfile
from pathlib import Path

ARCHIVE_URL = 'https://bible.helloao.org/api.zip'


def safe_member(info, destination):
    target = (destination / info.filename).resolve()
    if not target.is_relative_to(destination.resolve()) or stat.S_ISLNK(info.external_attr >> 16):
        raise ValueError('Unsafe archive entry')
    return target


def install(destination):
    destination = destination.resolve()
    destination.mkdir(parents=True, exist_ok=True)
    if shutil.disk_usage(destination).free < 20 * 1024**3:
        raise RuntimeError('Allow at least 20 GB of free disk space for the archive and extraction.')
    archive = destination / 'api.zip.part'
    print('Downloading the full Bible API archive (about 1.5 GB compressed).', flush=True)
    request = urllib.request.Request(ARCHIVE_URL, headers={'User-Agent': 'techBible-mirror/1.0'})
    try:
        with urllib.request.urlopen(request, timeout=120) as source, archive.open('wb') as output:
            size = 0
            while chunk := source.read(1024 * 1024):
                size += len(chunk)
                if size > 4 * 1024**3:
                    raise RuntimeError('Archive exceeds the configured 4 GB download limit.')
                output.write(chunk)
        release = destination / 'releases' / str(int(time.time()))
        release.mkdir(parents=True)
        with zipfile.ZipFile(archive) as bundle:
            total = sum(item.file_size for item in bundle.infolist())
            if total > 100 * 1024**3 or total > shutil.disk_usage(destination).free:
                raise RuntimeError('Insufficient space for the uncompressed Bible API.')
            for info in bundle.infolist():
                safe_member(info, release)
            bundle.extractall(release)
        manifests = list(release.rglob('available_translations.json'))
        if not manifests:
            raise RuntimeError('Archive has no translation catalogue; current mirror was left unchanged.')
        root = manifests[0].parent
        catalogue = json.loads(manifests[0].read_text())
        if not catalogue.get('translations'):
            raise RuntimeError('Translation catalogue is empty.')
        # Verify every advertised JSON translation before publishing the mirror.
        for translation in catalogue['translations']:
            if 'json' not in translation.get('availableFormats', ['json']):
                continue
            manifest = root / translation['id'] / 'books.json'
            if not manifest.is_file():
                raise RuntimeError(f'Missing books for {translation["id"]}; current mirror left unchanged.')
            for book in json.loads(manifest.read_text())['books']:
                first = book.get('firstChapterNumber', 1)
                for chapter in range(first, first + book['numberOfChapters']):
                    if not (root / translation['id'] / book['id'] / f'{chapter}.json').is_file():
                        raise RuntimeError('An advertised chapter is missing; current mirror left unchanged.')
        pointer = destination / 'next'
        if pointer.is_symlink():
            pointer.unlink()
        pointer.symlink_to(root, target_is_directory=True)
        pointer.replace(destination / 'current')
        print(f'Installed {len(catalogue["translations"])} translations; all archive files retained in {release}.', flush=True)
        (destination / 'mirror-info.json').write_text(json.dumps({'source': ARCHIVE_URL, 'translations': len(catalogue['translations']), 'archive_bytes': size, 'uncompressed_bytes': total, 'installed_at': time.time()}))
    finally:
        archive.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--destination', type=Path, default=Path('/data/bible'))
    install(parser.parse_args().destination)
