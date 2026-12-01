(function () {
  const key = 'little-brain-browser-v1';
  const defaults = { audio: true, voice: true, voiceURI: '', reports: true };
  let data = { settings: { ...defaults }, events: [] };
  let storageAvailable = true, audioReady = false, message = '', eyeStarted = null, promptIndex = 0;
  let stateListener = () => {}, reminderListener = () => {};
  let sharedAudioContext;
  function trySound() {
    if (!data.settings.audio) return;
    if (!('AudioContext' in window)) return;
    try {
      if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
        sharedAudioContext = new AudioContext();
        sharedAudioContext.onstatechange = () => { audioReady = sharedAudioContext.state === 'running'; status(); send(); };
      }
      audioReady = sharedAudioContext.state === 'running';
      sharedAudioContext.resume().then(() => { audioReady = sharedAudioContext.state === 'running'; status(); send(); }).catch(() => { audioReady = false; status(); send(); });
    } catch { audioReady = false; }
  }
  try {
    const loaded = JSON.parse(localStorage.getItem(key));
    if (loaded) {
      for (const name of ['audio','voice','reports']) if (typeof loaded.settings?.[name] === 'boolean') data.settings[name] = loaded.settings[name];
      if (typeof loaded.settings?.voiceURI === 'string') data.settings.voiceURI = loaded.settings.voiceURI;
      if (data.settings.reports && Array.isArray(loaded.events)) data.events = loaded.events.filter(e => Number.isFinite(e.at) && Number.isFinite(e.duration) && ['eye-completed','break-completed','eye-offered','break-offered'].includes(e.type) && e.at > Date.now() - 90 * 86400000);
    }
  } catch { storageAvailable = false; }
  const timer = new CareTimer();
  const prompts = ['Get up and stretch. A little room for your shoulders.', 'Get up and walk around.', 'Have you had a tasty meal lately?', 'Have you felt the sunshine today?', 'Put your feet in the dirt, if that sounds lovely.', 'A sip of water, a deep breath, a little time for you.'];
  function status() {
    document.getElementById('enable-sound').textContent = audioReady && data.settings.audio ? 'Sound is enabled' : 'Enable gentle sound';
    document.getElementById('enable-sound').disabled = audioReady && data.settings.audio;
    const button = document.getElementById('enable-notifications');
    const permission = 'Notification' in window ? Notification.permission : 'unsupported';
    button.disabled = permission === 'granted' || permission === 'denied' || permission === 'unsupported';
    button.textContent = permission === 'granted' ? 'Notifications enabled' : permission === 'denied' ? 'Notifications blocked' : permission === 'unsupported' ? 'Notifications unavailable' : 'Enable notifications';
    document.getElementById('browser-status').textContent = (!storageAvailable ? 'Storage is unavailable; settings and history will last only for this tab. ' : '') + (permission === 'denied' ? 'You can allow notifications in your browser’s site settings. ' : '') + (audioReady && data.settings.audio ? 'Sound is on. Use one Little Brain tab to avoid duplicate reminders.' : 'Sound is muted. Your timers are still running.');
  }
  function save() { try { localStorage.setItem(key, JSON.stringify(data)); } catch { storageAvailable = false; status(); } }
  function record(type, duration = 0) {
    if (!data.settings.reports) return;
    data.events.push({ type, duration, at: Date.now() });
    data.events = data.events.filter(e => e.at > Date.now() - 90 * 86400000); save();
  }
  function state() { return { ...timer, settings: data.settings, events: data.events, now: Date.now(), message, startupError: '', audioReady }; }
  function send() { stateListener(state()); }
  function tick() {
    const kind = timer.tick(Date.now());
    if (kind) {
      eyeStarted = null;
      message = kind === 'eye' ? 'Look at something at least 20 feet away for 2 seconds. Let your eyes wander.' : prompts[promptIndex++ % prompts.length];
      record(kind + '-offered');
      send();
      if (audioReady && data.settings.audio) reminderListener(message);
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const note = new Notification(kind === 'eye' ? 'A little space for your eyes' : 'Ten minutes for you', { body: message, silent: true, tag: 'little-brain-reminder' });
          note.onclick = () => { window.focus(); note.close(); };
        } catch { /* Some mobile browsers require service-worker notifications. In-tab reminders remain available. */ }
      }
    }
    send();
  }
  window.care = {
    get audioContext() { return sharedAudioContext; },
    state: async () => state(),
    onState: callback => { stateListener = callback; },
    onReminder: callback => { reminderListener = callback; },
    action: async (action, value) => {
      const now = Date.now();
      if (action === 'start-break' || action === 'start-long-break') { eyeStarted = null; timer.startBreak(now, action === 'start-long-break'); }
      if (action === 'end-break') { const duration = timer.endBreak(now); if (duration !== null) record('break-completed', duration); }
      if (action === 'eye-start' && timer.pending === 'eye') eyeStarted = now;
      if (action === 'eye-done' && timer.pending === 'eye' && eyeStarted !== null && now - eyeStarted >= 2000) { record('eye-completed'); timer.completeEye(now); eyeStarted = null; }
      if (action === 'dismiss') { timer.pending = null; eyeStarted = null; }
      if (action === 'pause') timer.pause();
      if (action === 'reset') { eyeStarted = null; timer.reset(now); }
      if (action === 'clear-history') { data.events = []; save(); }
      if (action === 'setting' && ['audio','voice','reports'].includes(value?.key) && typeof value.enabled === 'boolean') {
        data.settings[value.key] = value.enabled;
        if (value.key === 'audio' && value.enabled) { audioReady = true; trySound(); }
        if (value.key === 'reports' && !value.enabled) data.events = [];
        save();
      }
      if (action === 'voice-choice' && typeof value === 'string' && value.length <= 512) { data.settings.voiceURI = value; save(); }
      status(); send();
      if (action === 'test-audio') { audioReady = true; trySound(); status(); reminderListener('Take care of yourself, little brain. There is time for a breath.'); }
      return state();
    }
  };
  document.getElementById('enable-sound').onclick = () => {
    audioReady = true; data.settings.audio = true; trySound(); save(); send(); status();
    reminderListener('Take care of yourself, little brain. There is time for a breath.');
  };
  document.getElementById('enable-notifications').onclick = async () => {
    if ('Notification' in window) { try { await Notification.requestPermission(); } catch {} status(); }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); status(); } });
  setInterval(tick, 1000);
  document.addEventListener('pointerdown', () => { if (!audioReady) trySound(); });
  document.addEventListener('keydown', () => { if (!audioReady) trySound(); });
  save(); status(); trySound();
})();
