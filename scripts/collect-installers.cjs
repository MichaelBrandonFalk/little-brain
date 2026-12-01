const fs = require('node:fs'); const path = require('node:path');
const version = require('../package.json').version;
const root = path.join(__dirname,'../src-tauri/target'); const out = path.join(__dirname,'../release-native');
fs.mkdirSync(out,{recursive:true});
function walk(dir) {return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const product = require('../src-tauri/tauri.conf.json').productName;
const candidates = walk(root).filter(p=>p.includes(`${path.sep}bundle${path.sep}`) && path.basename(p).startsWith(`${product}_${version}_`));
const seen = new Set();
let count=0;
for(const file of candidates){
 let suffix;
 if(file.endsWith('.dmg')) suffix=file.includes('universal-apple-darwin')?'mac-universal.dmg':file.includes('x86_64-apple-darwin')?'mac-x64.dmg':'mac-arm64.dmg';
 else if(file.endsWith('.exe') && file.includes(`${path.sep}nsis${path.sep}`))suffix='win-x64.exe';
 else if(file.endsWith('.deb'))suffix='linux-amd64.deb';
 else if(file.endsWith('.AppImage'))suffix='linux-x86_64.AppImage';
 if(suffix){if(seen.has(suffix))throw Error(`Duplicate installer: ${suffix}`);seen.add(suffix);const target=path.join(out,`Little-Brain-${version}-${suffix}`);fs.copyFileSync(file,target);console.log(`${path.basename(target)}: ${(fs.statSync(target).size/1000000).toFixed(2)} MB`);count++;}
}
if(!count)throw Error('No installers were built');
