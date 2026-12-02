const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'site/dist/app');
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(root,'app/assets'), path.join(out,'assets'), {recursive:true});
fs.copyFileSync(path.join(root,'app/assets/brain.svg'), path.join(root,'site/dist/favicon.svg'));
fs.copyFileSync(path.join(root,'app/assets/tray.png'), path.join(root,'site/dist/favicon.png'));
fs.copyFileSync(path.join(root,'app/assets/brain.png'), path.join(root,'site/dist/apple-touch-icon.png'));
for (const file of ['renderer.js', 'style.css', 'voice.js']) fs.copyFileSync(path.join(root, 'app', file), path.join(out, file));
const timer = fs.readFileSync(path.join(root,'app/timer.cjs'),'utf8').replace('module.exports = { CareTimer, MINUTE };', 'window.CareTimer = CareTimer;');
fs.writeFileSync(path.join(out, 'timer.js'), timer);
fs.copyFileSync(path.join(root, 'app/browser.js'), path.join(out, 'browser.js'));
let html = fs.readFileSync(path.join(root,'app/index.html'),'utf8');
html = html.replace('<title>Little Brain</title>', '<title>Little Brain · Take a little care</title>');
html = html.replace('<span class="tag">a little kindness, on repeat</span>', '<a class="browser-download" href="../#download" target="_blank" rel="noopener">Download for offline use</a>');
html = html.replace('<main>', `<main><section class="browser-welcome" aria-label="Browser reminders"><div><strong>Your timers start with this tab.</strong><p>Keep this tab open. Sound starts automatically when your browser permits it. Background timers may run late when your browser saves power.</p></div><div class="buttons"><button id="enable-sound">Enable gentle sound</button><button id="enable-notifications" class="subtle">Enable notifications</button></div><p id="browser-status" class="quiet" role="status"></p></section>`);
html = html.replace('Closing this window keeps Little Brain in your menu bar or system tray.', 'Keep this tab open for reminders. Closing it stops the timers.');
html = html.replace('<label><span>Start when I log in <small>You can switch this off whenever you like</small></span><input id="login" type="checkbox"></label><p id="startup" class="quiet"></p>', '');
html = html.replace('id="mic-setting"', 'id="mic-setting" class="unavailable-setting"').replace('<small id="mic-status"></small>', '<small id="mic-status">Desktop app only</small>').replace('id="muteOnMic" type="checkbox"', 'id="muteOnMic" type="checkbox" disabled');
html = html.replace('<script src="voice.js">', '<script src="timer.js"></script><script src="browser.js"></script><script src="voice.js">');

fs.appendFileSync(path.join(out,'style.css'), '\n.browser-download{color:#55436a;background:#e9e1f1;text-decoration:none;border-radius:24px;padding:10px 16px;font-size:.875rem;font-weight:600}header{position:sticky;top:0;background:#f8f7fcf5;z-index:10;gap:12px}.browser-welcome{background:#e8efe9;border-radius:24px;padding:20px;margin-bottom:25px}.browser-welcome p{font-size:.875rem;margin:8px 0 14px}.browser-welcome .quiet{text-align:left;margin-bottom:0}\n');

// Keep the optional thought at the bottom, matching the download page.
const landing = fs.readFileSync(path.join(root,'site/dist/index.html'),'utf8');
const friendlyThought = landing.match(/<section class="prompt-section">[\s\S]*?<\/section>/)[0];
html = html.replace('<footer>', friendlyThought + '<footer>');
fs.copyFileSync(path.join(root,'site/dist/script.js'),path.join(out,'thoughts.js'));
html = html.replace('</body>', '<script src="thoughts.js"></script></body>');
fs.appendFileSync(path.join(out,'style.css'), '\n.prompt-section{text-align:center;border-top:1px solid #e2ddea;margin-top:32px;padding:28px 12px 8px;color:#726b80}.prompt-section h2{font-family:Georgia,serif;font-size:1.5rem;font-weight:400;color:#554b68}.prompt-section>p:not(.eyebrow){font-size:.875rem}.prompt-section .text-button{background:transparent;color:#73618e;font-size:.875rem;text-decoration:underline;text-underline-offset:4px}\n');

// Content-based URLs prevent old cached scripts from mixing with new controls.
const {createHash} = require('node:crypto');
html = html.replace(/(src|href)="([^"?]+\.(?:js|css))"/g, (_, attribute, file) => {
  const hash = createHash('sha256').update(fs.readFileSync(path.join(out,file))).digest('hex').slice(0,12);
  return `${attribute}="${file}?v=${hash}"`;
});
fs.writeFileSync(path.join(out,'index.html'), html);
