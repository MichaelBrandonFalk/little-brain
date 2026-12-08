"""Inspect final packages; emit evidence only after metadata and architecture pass."""
import argparse, hashlib, json, pathlib, plistlib, struct, subprocess, tempfile

p = argparse.ArgumentParser()
p.add_argument('file', type=pathlib.Path)
p.add_argument('version')
p.add_argument('--require-sidecar', action='store_true')
p.add_argument('--out', type=pathlib.Path, required=True)
a = p.parse_args()
f = a.file.resolve()

def run(*args):
    return subprocess.check_output(args, text=True).strip()

def elf(path):
    data = path.read_bytes()[:20]
    assert data[:5] == b'\x7fELF\x02' and struct.unpack('<H', data[18:20])[0] == 62, 'Not an x64 ELF executable'

record = dict(version=a.version, filename=f.name, sha256=hashlib.sha256(f.read_bytes()).hexdigest())
if f.suffix == '.dmg':
    mounted = plistlib.loads(subprocess.check_output(['hdiutil', 'attach', '-readonly', '-nobrowse', '-plist', str(f)]))
    mounts = [e['mount-point'] for e in mounted['system-entities'] if 'mount-point' in e]
    try:
        apps = [app for mount in mounts for app in pathlib.Path(mount).glob('*.app')]
        assert len(apps) == 1
        app = apps[0]
        info = plistlib.loads((app / 'Contents/Info.plist').read_bytes())
        assert info['CFBundleIdentifier'] == 'com.michaelbrandonfalk.littlebrain'
        assert info['CFBundleShortVersionString'] == a.version
        assert info['CFBundleName'] == 'Little Brain'
        binary = app / 'Contents/MacOS' / info['CFBundleExecutable']
        assert set(run('lipo', '-archs', str(binary)).split()) == {'arm64', 'x86_64'}
        subprocess.run(['codesign', '--verify', '--deep', '--strict', str(app)], check=True)
        record.update(os='macos', arch='universal', format='dmg', metadata={k: info.get(k) for k in ['CFBundleIdentifier', 'CFBundleName', 'CFBundleDisplayName', 'CFBundleShortVersionString', 'CFBundleVersion', 'CFBundleExecutable']})
    finally:
        for mount in mounts:
            subprocess.run(['hdiutil', 'detach', mount], check=True, stdout=subprocess.DEVNULL)
elif f.suffix == '.deb':
    fields = {key: run('dpkg-deb', '-f', str(f), key) for key in ['Package', 'Version', 'Architecture']}
    assert fields == dict(Package='little-brain', Version=a.version, Architecture='amd64'), fields
    with tempfile.TemporaryDirectory() as directory:
        subprocess.run(['dpkg-deb', '-x', str(f), directory], check=True)
        elf(pathlib.Path(directory) / 'usr/bin/little-brain')
    record.update(os='linux', arch='x64', format='deb', metadata=fields)
elif f.suffix == '.AppImage':
    f.chmod(f.stat().st_mode | 0o100)
    with tempfile.TemporaryDirectory() as directory:
        subprocess.run([str(f), '--appimage-extract'], cwd=directory, check=True, stdout=subprocess.DEVNULL)
        root = pathlib.Path(directory) / 'squashfs-root'
        elf(root / 'usr/bin/little-brain')
        sidecar = root / 'usr/bin/app-version.json'
        metadata = {'executable': 'usr/bin/little-brain', 'sidecar': None}
        if sidecar.exists():
            assert json.loads(sidecar.read_text()) == dict(appId='little-brain', version=a.version)
            metadata['sidecar'] = 'usr/bin/app-version.json'
        else:
            assert not a.require_sidecar, 'Portable app-version.json is missing'
        metadata['desktopFiles'] = {str(x.relative_to(root)): x.read_text() for x in root.glob('*.desktop')}
        record.update(os='linux', arch='x64', format='appimage', metadata=metadata)
else:
    raise ValueError(f'Unsupported package: {f}')
a.out.parent.mkdir(parents=True, exist_ok=True)
a.out.write_text(json.dumps(record, indent=2) + '\n')
print(json.dumps(record, indent=2))
