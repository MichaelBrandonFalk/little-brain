const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, Notification, powerMonitor } = require('electron');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const fs = require('node:fs');
const path = require('node:path');
const { CareTimer } = require('./timer.cjs');
const prompts = ['Get up and stretch. A little room for your shoulders.', 'Get up and walk around.', 'Have you had a tasty meal lately?', 'Have you felt the sunshine today?', 'Put your feet in the dirt, if that sounds lovely.', 'A sip of water, a deep breath, a little time for you.'];
let win, tray, timer, quitting = false, promptIndex = 0, currentMessage = '', startupError = '', eyeStarted = null;
let data = { settings: { audio: true, voice: true, voiceURI: '', login: true, reports: true }, events: [] };
const file = () => path.join(app.getPath('userData'), 'care.json');
function save() { const tmp = file() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file()); }
function record(type, duration = 0) { if (!data.settings.reports) return; data.events.push({ type, duration, at: Date.now() }); data.events = data.events.filter(e => e.at > Date.now() - 90 * 86400000); save(); }
function startup(enabled) {
  startupError = '';
  if (!app.isPackaged) { startupError = 'Start at login is available in the installed app.'; return; }
  try {
    if (process.platform === 'linux') {
      const folder = path.join(process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config'), 'autostart');
      const target = path.join(folder, 'little-brain.desktop');
      if (enabled) {
        fs.mkdirSync(folder, { recursive: true });
        const executable = (process.env.APPIMAGE || process.execPath).replace(/(["`$\\])/g, '\\$1').replace(/%/g, '%%');
        fs.writeFileSync(target, `[Desktop Entry]\nType=Application\nName=Little Brain\nExec="${executable}" --hidden\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`);
      } else if (fs.existsSync(target)) fs.unlinkSync(target);
    } else {
      app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] });
      if (enabled && !app.getLoginItemSettings().openAtLogin) startupError = 'Your system did not enable login startup. Add Little Brain in your system Login Items or Startup Apps settings.';
    }
  } catch (error) { startupError = `Could not change login startup: ${error.message}`; }
}
function state() { return { ...timer, settings: data.settings, events: data.events, now: Date.now(), message: currentMessage, startupError }; }
function send() { if (win && !win.isDestroyed()) win.webContents.send('state', state()); }
function show() { win.show(); win.focus(); send(); }
function remind(kind) {
  currentMessage = kind === 'eye' ? 'Look at something at least 20 feet away for 2 seconds. Let your eyes wander.' : prompts[promptIndex++ % prompts.length];
  record(kind + '-offered');
  if (Notification.isSupported()) {
    const note = new Notification({ title: kind === 'eye' ? 'A little space for your eyes' : 'Ten minutes for you', body: currentMessage, silent: true });
    note.on('click', show); note.show();
  }
  win.webContents.send('reminder', currentMessage); send();
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => win && show());
  app.whenReady().then(() => {
    app.setAppUserModelId('com.michaelbrandonfalk.littlebrain');
    try { const loaded = JSON.parse(fs.readFileSync(file(), 'utf8')); data.settings = { ...data.settings, ...loaded.settings }; data.events = Array.isArray(loaded.events) ? loaded.events : []; } catch {}
    data.events = data.events.filter(e => e.at > Date.now() - 90 * 86400000);
    timer = new CareTimer();
    win = new BrowserWindow({ width: 940, height: 800, minWidth: 650, minHeight: 650, show: !process.argv.includes('--hidden'), backgroundColor: '#f8f7fc', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    win.loadFile(path.join(__dirname, 'index.html'));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });
    const pixels = Buffer.alloc(32 * 32 * 4);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      if ((x-16)**2 + (y-16)**2 > 14**2) continue;
      const face = ((x-11)**2 + (y-13)**2 < 3) || ((x-21)**2 + (y-13)**2 < 3) || (y === 22 && x >= 12 && x <= 20);
      const i = (y*32+x)*4; pixels[i] = face ? 60 : 209; pixels[i+1] = face ? 50 : 147; pixels[i+2] = face ? 50 : 163; pixels[i+3] = 255;
    }
    tray = new Tray(nativeImage.createFromBitmap(pixels, { width: 32, height: 32 }));
    tray.setToolTip('Take Care of Yourself Little Brain');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Little Brain', click: show }, { label: 'Take a break', click: () => { timer.startBreak(Date.now()); show(); } }, { label: 'Pause reminders', click: () => { timer.pause(); send(); } }, { label: 'Resume / reset timers', click: () => { timer.reset(Date.now()); send(); } }, { type: 'separator' }, { label: 'Quit Little Brain', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', show);
    startup(data.settings.login); save();
    powerMonitor.on('suspend', () => { if (timer.mode === 'working') timer.mode = 'sleeping'; });
    powerMonitor.on('resume', () => { if (timer.mode === 'sleeping') timer.reset(Date.now()); send(); });
    let lastTick = Date.now();
    setInterval(() => {
      const now = Date.now();
      if (now - lastTick > 60000 && timer.mode === 'working') timer.reset(now);
      lastTick = now;
      const kind = timer.tick(now); if (kind) { eyeStarted = null; remind(kind); }
      send();
    }, 1000);
  });
}
ipcMain.handle('state', () => state());
ipcMain.handle('action', (_event, action, value) => {
  const now = Date.now();
  if (action === 'start-break') { eyeStarted = null; timer.startBreak(now); }
  if (action === 'end-break') { const duration = timer.endBreak(now); if (duration !== null) record('break-completed', duration); }
  if (action === 'eye-start' && timer.pending === 'eye') eyeStarted = now;
  if (action === 'eye-done' && timer.pending === 'eye' && eyeStarted !== null && now - eyeStarted >= 2000) { record('eye-completed'); timer.pending = null; eyeStarted = null; }
  if (action === 'dismiss') { timer.pending = null; eyeStarted = null; }
  if (action === 'pause') timer.pause();
  if (action === 'reset') { eyeStarted = null; timer.reset(now); }
  if (action === 'clear-history') { data.events = []; save(); }
  if (action === 'setting' && value && ['audio', 'voice', 'login', 'reports'].includes(value.key) && typeof value.enabled === 'boolean') {
    data.settings[value.key] = value.enabled;
    if (value.key === 'login') startup(value.enabled);
    if (value.key === 'reports' && !value.enabled) data.events = [];
    save();
  }
  if (action === 'voice-choice' && typeof value === 'string' && value.length <= 512) { data.settings.voiceURI = value; save(); }
  if (action === 'test-audio') win.webContents.send('reminder', 'Take care of yourself, little brain. There is time for a breath.');
  send(); return state();
});
app.on('before-quit', () => { quitting = true; });
app.on('activate', () => win && show());
app.on('window-all-closed', () => {});
