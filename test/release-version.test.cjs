const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
test('version check accepts Windows line endings and rejects stale package versions', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'little-brain-version-'));
  try {
    for (const file of ['scripts/sweet-suite/version.cjs','package.json','package-lock.json','src-tauri/Cargo.toml','src-tauri/Cargo.lock','src-tauri/tauri.conf.json','src-tauri/app-version.json']) {
      const dest = path.join(root, file);
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      fs.writeFileSync(dest, fs.readFileSync(path.join(__dirname,'..',file),'utf8').replace(/\r?\n/g,'\r\n'));
    }
    const run = flag => spawnSync(process.execPath,[path.join(root,'scripts/sweet-suite/version.cjs'),flag],{encoding:'utf8'});
    assert.equal(run('--check').status,0);
    const sidecar = path.join(root,'src-tauri/app-version.json');
    fs.writeFileSync(sidecar,JSON.stringify({appId:'little-brain',version:'0.0.1'}));
    assert.notEqual(run('--check').status,0);
    assert.equal(run('--sync').status,0);
    assert.equal(run('--check').status,0);
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
