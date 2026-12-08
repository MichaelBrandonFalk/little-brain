"""Generate schema v1 only from inspected packages matching live downloadable bytes."""
import argparse, hashlib, json, pathlib, re, urllib.request

APP_ID = 'little-brain'
BASE = 'https://github.com/MichaelBrandonFalk/little-brain/releases/download/'
VERSION = re.compile(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\Z')
PACKAGES = {('macos', 'universal', 'dmg'): 'mac-universal.dmg', ('windows', 'x64', 'exe'): 'win-x64.exe', ('linux', 'x64', 'deb'): 'linux-amd64.deb', ('linux', 'x64', 'appimage'): 'linux-x86_64.AppImage'}

def key(d):
    return d['os'], d['arch'], d['format']

def validate(manifest):
    assert set(manifest) == {'schemaVersion', 'appId', 'name', 'downloads'}
    assert manifest['schemaVersion'] == 1 and manifest['appId'] == APP_ID and manifest['name'] == 'Little Brain'
    assert manifest['downloads'], 'Empty manifest'
    seen = set()
    for d in manifest['downloads']:
        assert set(d) == {'version', 'os', 'arch', 'format', 'url', 'sha256'}
        assert VERSION.fullmatch(d['version']) and d['version'] != '0.0.0'
        k = key(d)
        assert k in PACKAGES and k not in seen, 'Unknown or duplicate package'
        seen.add(k)
        expected = f"{BASE}v{d['version']}/Little-Brain-{d['version']}-{PACKAGES[k]}"
        assert d['url'] == expected, 'Not a direct public Little Brain installer URL'
        assert re.fullmatch('[0-9a-f]{64}', d['sha256'])

def merge(existing, records):
    validate(existing) if existing else None
    merged = {key(d): d for d in existing['downloads']} if existing else {}
    seen = set()
    for d in records:
        k = key(d)
        assert k not in seen, 'Duplicate evidence'
        seen.add(k)
        old = merged.get(k)
        if old:
            assert tuple(map(int, d['version'].split('.'))) >= tuple(map(int, old['version'].split('.'))), 'Refusing rollback'
            if d['version'] == old['version']:
                assert d == old, 'Published bytes changed without a new version'
        merged[k] = d
    result = dict(schemaVersion=1, appId=APP_ID, name='Little Brain', downloads=sorted(merged.values(), key=key))
    validate(result)
    return result

def live_hash(url):
    digest = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=120) as response:
        assert response.status == 200 and response.geturl().startswith('https://')
        while chunk := response.read(1024 * 1024):
            digest.update(chunk)
    return digest.hexdigest()

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--evidence', type=pathlib.Path, required=True)
    p.add_argument('--version', required=True)
    p.add_argument('--output', type=pathlib.Path, required=True)
    a = p.parse_args()
    records = []
    for file in a.evidence.rglob('*.json'):
        evidence = json.loads(file.read_text(encoding='utf-8-sig'))
        assert evidence['version'] == a.version
        k = key(evidence)
        assert evidence['filename'] == f'Little-Brain-{a.version}-{PACKAGES[k]}'
        if evidence['format'] == 'appimage':
            assert evidence['metadata']['sidecar'] == 'usr/bin/app-version.json', 'Unversioned portable package'
        record = {k: evidence[k] for k in ['version', 'os', 'arch', 'format', 'sha256']}
        record['url'] = f"{BASE}v{a.version}/{evidence['filename']}"
        records.append(record)
    assert {key(r) for r in records} == set(PACKAGES), 'Missing verified package evidence'
    existing = json.loads(a.output.read_text()) if a.output.exists() else None
    manifest = merge(existing, records)
    # Check every record, including retained independently released platforms.
    for d in manifest['downloads']:
        assert live_hash(d['url']) == d['sha256'], f"Public download checksum mismatch: {d['url']}"
        print(f"Verified live bytes: {d['os']} {d['arch']} {d['format']} {d['version']}")
    a.output.parent.mkdir(parents=True, exist_ok=True)
    a.output.write_text(json.dumps(manifest, indent=2) + '\n')

if __name__ == '__main__':
    main()
