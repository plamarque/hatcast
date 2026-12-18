#!/usr/bin/env python3
"""Prepare private race PNGs locally. This command never writes to cloud storage."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse
import urllib.request

BUCKET = 'impro-selector-avent-content-private'
BASE = f'https://storage.googleapis.com/storage/v1/b/{BUCKET}/o'
AVATAR = re.compile(r'portraits/(avatar-[0-9a-f]{64})\.png\Z')


def thumbnail_name(name, generation):
    match = AVATAR.fullmatch(name)
    if not match or not re.fullmatch(r'[1-9][0-9]*', str(generation)):
        raise ValueError('Invalid source identity')
    return f'race-{match.group(1)}-{generation}.png'


def prepare(output):
    output = Path(output)
    if output.exists() or output.is_symlink():
        raise ValueError('Output directory must not exist')
    token = subprocess.check_output(['gcloud', 'auth', 'print-access-token'], text=True).strip()
    def fetch(url):
        request = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token})
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.read()
    items, page = [], None
    while True:
        query = {'prefix': 'portraits/avatar-', 'fields': 'items(name,generation,size),nextPageToken', 'maxResults': '1000'}
        if page: query['pageToken'] = page
        result = json.loads(fetch(BASE + '?' + urllib.parse.urlencode(query)))
        items.extend(result.get('items', []))
        page = result.get('nextPageToken')
        if not page: break
    if not items: raise ValueError('No avatars found')
    output.mkdir(mode=0o700, parents=False)
    os.chmod(output, 0o700)
    manifest = []
    for item in items:
        name, generation = item['name'], str(item['generation'])
        target = thumbnail_name(name, generation)
        if int(item['size']) > 5_000_000: raise ValueError('Source exceeds size limit')
        url = BASE + '/' + urllib.parse.quote(name, safe='') + '?' + urllib.parse.urlencode({'alt':'media', 'generation':generation})
        source = fetch(url)
        if len(source) != int(item['size']): raise ValueError('Incomplete source')
        image = subprocess.run(['magick', 'png:-', '-resize', '384x384!', '-strip', 'PNG32:-'], input=source, capture_output=True, check=True).stdout
        if not image.startswith(b'\x89PNG\r\n\x1a\n') or len(image) > 1_000_000: raise ValueError('Invalid thumbnail')
        path = output / target
        with path.open('xb') as file:
            os.chmod(path, 0o600)
            file.write(image)
        manifest.append({'source':name, 'generation':generation, 'destination':'portraits/' + target, 'bytes':len(image), 'sha256':hashlib.sha256(image).hexdigest()})
    path = output / 'manifest.json'
    with path.open('x') as file:
        os.chmod(path, 0o600)
        json.dump({'bucket':BUCKET, 'objects':manifest}, file, indent=2)
    print(f'Prepared {len(manifest)} private thumbnails in {output}; no cloud writes.')


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit('Usage: python3 scripts/v2/advent-race-thumbnails.py NEW_PRIVATE_DIRECTORY')
    try: prepare(sys.argv[1])
    except Exception as error: sys.exit(f'Preparation failed: {type(error).__name__}; inspect or remove the private output before retrying.')
