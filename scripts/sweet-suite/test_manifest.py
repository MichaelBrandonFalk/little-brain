import copy, unittest
from manifest import BASE, PACKAGES, merge, validate

def record(k, version='0.4.1'):
    return dict(zip(['os','arch','format'],k), version=version, url=f'{BASE}v{version}/Little-Brain-{version}-{PACKAGES[k]}', sha256='a'*64)

class ManifestTests(unittest.TestCase):
    def test_distinct_linux_formats_and_independent_versions(self):
        old=merge(None,[record(k) for k in PACKAGES])
        updated=merge(old,[record(('linux','x64','appimage'),'0.4.2')])
        self.assertEqual(len(updated['downloads']),4)
        self.assertEqual([r['version'] for r in updated['downloads'] if r['format']=='deb'],['0.4.1'])
    def test_invalid_records_rejected(self):
        good=merge(None,[record(k) for k in PACKAGES])
        for field,value in [('version','0.0.0'),('version','01.2.3'),('url','http://example.com/app.exe'),('sha256','wrong'),('arch','amd64'),('format','AppImage')]:
            bad=copy.deepcopy(good);bad['downloads'][0][field]=value
            with self.assertRaises(AssertionError):validate(bad)
        with self.assertRaises(AssertionError):merge(good,[record(next(iter(PACKAGES)),'0.4.0')])
        changed=record(next(iter(PACKAGES)));changed['sha256']='b'*64
        with self.assertRaises(AssertionError):merge(good,[changed])
        with self.assertRaises(AssertionError):merge(None,[changed,changed])

if __name__=='__main__':unittest.main()
