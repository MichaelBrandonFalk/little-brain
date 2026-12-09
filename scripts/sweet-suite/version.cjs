// package.json is the canonical desktop release version. Other fields are derived.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const version = JSON.parse(read('package.json')).version;
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) || version === '0.0.0') throw Error('Use a real MAJOR.MINOR.PATCH release version');
const check = process.argv.includes('--check');
function derived(file, contents) {
  if (read(file) === contents) return;
  if (check) throw Error(`${file} is stale; run npm run version:sync`);
  fs.writeFileSync(path.join(root, file), contents);
}
const lock = JSON.parse(read('package-lock.json'));
lock.version = lock.packages[''].version = version;
derived('package-lock.json', JSON.stringify(lock, null, 2) + '\n');
derived('src-tauri/Cargo.toml', read('src-tauri/Cargo.toml').replace(/(\[package\][\s\S]*?\nversion = ")[^"]+/, '$1' + version));
derived('src-tauri/Cargo.lock', read('src-tauri/Cargo.lock').replace(/(\[\[package\]\]\nname = "little-brain"\nversion = ")[^"]+/, '$1' + version));
const config = JSON.parse(read('src-tauri/tauri.conf.json'));
if (config.version !== '../package.json' || config.identifier !== 'com.michaelbrandonfalk.littlebrain' || config.productName !== 'Little Brain') throw Error('Preserve the package identity and canonical version reference');
derived('src-tauri/app-version.json', JSON.stringify({ appId: 'little-brain', version }, null, 2) + '\n');
console.log(`Desktop release version: ${version}`);
