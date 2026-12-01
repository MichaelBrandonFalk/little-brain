const fs = require('node:fs'); const path = require('node:path');
const root = path.join(__dirname, '..'); const out = path.join(root,'desktop-site');
fs.mkdirSync(out,{recursive:true});
for (const file of ['index.html','style.css','renderer.js','voice.js','native.js']) fs.copyFileSync(path.join(root,'app',file),path.join(out,file));
fs.cpSync(path.join(root,'app/assets'),path.join(out,'assets'),{recursive:true});
let html=fs.readFileSync(path.join(out,'index.html'),'utf8');
html=html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'');
html=html.replace('<script src="voice.js">','<script src="native.js"></script><script src="voice.js">');
fs.writeFileSync(path.join(out,'index.html'),html);
