"""Verify signatures inside the actual downloadable disk images."""
import pathlib, plistlib, subprocess, sys
images = list(pathlib.Path(sys.argv[1]).glob('*.dmg'))
assert images, 'No disk images found'
for image in images:
    subprocess.run(['hdiutil', 'verify', str(image)], check=True)
    result = subprocess.check_output(['hdiutil', 'attach', '-readonly', '-nobrowse', '-plist', str(image)])
    mounts = [e['mount-point'] for e in plistlib.loads(result)['system-entities'] if 'mount-point' in e]
    try:
        apps = [app for mount in mounts for app in pathlib.Path(mount).glob('*.app')]
        assert apps, 'No app found inside disk image'
        for app in apps:
            subprocess.run(['codesign', '--verify', '--deep', '--strict', '--verbose=2', str(app)], check=True)
            subprocess.run(['codesign', '-dv', '--verbose=2', str(app)], check=True)
    finally:
        for mount in mounts:
            subprocess.run(['hdiutil', 'detach', mount], check=True)
