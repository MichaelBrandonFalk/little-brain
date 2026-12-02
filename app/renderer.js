const $ = id => document.getElementById(id);
let state, looking = false, nativeVoices = [];
const clock = ms => { const seconds = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(seconds / 60).toString().padStart(2,'0')}:${(seconds % 60).toString().padStart(2,'0')}`; };
function render(s) {
  state = s;
  if (!s.settings.audio || !s.settings.voice) stopSpeaking();
  refreshVoiceSelection();
  const manuallyMuted = !s.settings.audio || s.audioReady === false;
  const muted = manuallyMuted || Boolean(s.micMuted);
  const micMuted = s.micMuted && !manuallyMuted;
  $('mute-toggle').textContent = micMuted ? 'Muted · microphone' : manuallyMuted ? 'Unmute reminders' : 'Mute reminders';
  $('mute-toggle').setAttribute('aria-pressed', String(muted));
  $('mute-toggle').title = micMuted ? 'Microphone in use. Click to keep reminders muted afterward.' : manuallyMuted ? 'Turn on the voice and chime' : 'Silence the voice and chime; keep timers running';
  const onBreak = s.mode === 'break', paused = s.mode !== 'working' && !onBreak;
  $('heading').textContent = onBreak ? 'This time is yours.' : paused ? 'A little quiet, just for you.' : 'You have room to breathe.';
  $('subtitle').textContent = onBreak ? 'Stretch, wander, or simply be. Come back when you’re ready.' : paused ? 'Your reminders are paused. Resume whenever you like.' : 'A small pause can be a lovely thing.';
  $('eye-time').textContent = s.mode === 'working' ? clock(s.eyeAt - s.now) : '—';
  $('break-time').textContent = onBreak ? (s.longBreak ? clock(Math.floor((s.now - s.started) / 1000) * 1000) : clock(600000 - (s.now - s.started))) : paused ? '—' : clock(s.breakAt - s.now);
  $('break-label').textContent = onBreak ? '' : 'Step away for a 10-minute break.';
  $('break').textContent = onBreak ? (s.longBreak ? 'End longer break' : 'I’m back from my break') : 'Take a break now';
  $('long-break').hidden = onBreak;
  $('pause').textContent = paused ? 'Resume reminders' : 'Pause reminders'; $('pause').hidden = onBreak;
  $('reminder').hidden = !s.pending;
  $('reminder-title').textContent = s.pending === 'eye' ? 'Give your eyes a little space.' : 'How about ten minutes for you?';
  $('message').textContent = s.message;
  $('eye').hidden = s.pending !== 'eye'; $('go').hidden = s.pending !== 'break';
  for (const key of ['audio','voice','login','reports','muteOnMic']) if ($(key) && !$(key).disabled) $(key).checked = s.settings[key];
  if ($('mic-status') && !$('muteOnMic').disabled) $('mic-status').textContent = s.micStatus || (window.care.nativeAudio ? '' : 'Desktop app only');
  if ($('startup')) $('startup').textContent = s.startupError;
  $('journal').hidden = !s.settings.reports;
  report();
}
function report() {
  const start = new Date(state.now); start.setHours(0,0,0,0); start.setDate(start.getDate() - (Number($('period').value) - 1));
  const events = state.events.filter(e => e.at >= start.getTime());
  const eyes = events.filter(e => e.type === 'eye-completed').length;
  const breaks = events.filter(e => e.type === 'break-completed');
  const minutes = Math.round(breaks.reduce((sum,e) => sum + e.duration, 0) / 60000);
  $('report-text').textContent = `${eyes} little eye pauses. ${breaks.length} breaks. ${minutes} minutes away. Every moment of care belongs to you.`;
}
async function action(name, value) { render(await window.care.action(name, value)); }
$('mute-toggle').onclick = () => {
  const enabled = !state.settings.audio || state.audioReady === false;
  if (!enabled) { state.settings.audio = false; stopSpeaking(); }
  action('setting', { key: 'audio', enabled });
};
$('break').onclick = () => action(state.mode === 'break' ? 'end-break' : 'start-break');
$('long-break').onclick = () => action('start-long-break');
$('go').onclick = () => action('start-break'); $('dismiss').onclick = () => action('dismiss');
$('pause').onclick = () => action(state.mode === 'working' ? 'pause' : 'reset');
$('reset').onclick = () => action('reset');
$('eye').onclick = async () => {
  if (looking) return; looking = true; $('eye').disabled = true; $('eye').textContent = 'Look away… take your time.';
  await action('eye-start');
  setTimeout(async () => { await action('eye-done'); looking = false; $('eye').disabled = false; $('eye').textContent = 'Let’s look away'; }, 20000);
};
for (const key of ['audio','voice','login','reports','muteOnMic']) if ($(key) && !$(key).disabled) $(key).onchange = () => action('setting', {key, enabled: $(key).checked});
$('clear').onclick = () => { if (confirm('Clear your care journal from this device?')) action('clear-history'); };
$('test').onclick = () => action('test-audio'); $('period').onchange = report;
let speechTimer, activeUtterance, audioContext, chimeGain;
function stopSpeaking() {
  clearTimeout(speechTimer);
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  activeUtterance = null;
  if (!state?.settings.audio) silenceChime();
}
function silenceChime() {
  if (chimeGain && audioContext?.state !== 'closed') chimeGain.gain.setValueAtTime(0, audioContext.currentTime);
  chimeGain = null;
  if (audioContext && audioContext !== window.care.audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
  audioContext = null;
}
function refreshVoiceSelection() {
  if (!state) return;
  const voices = window.care.nativeAudio ? nativeVoices : ('speechSynthesis' in window ? speechSynthesis.getVoices() : []);
  const selected = CareVoices.choose(voices, state.settings.voiceURI);
  $('voice-choice').value = state.settings.voiceURI || '';
  if ($('voice-choice').selectedIndex < 0) $('voice-choice').value = '';
  $('voice-status').textContent = state.audioError || (selected ? `Current voice: ${selected.name}` : 'No local English voice available. The soft chime still works.');
}
function populateVoices() {
  const voices = CareVoices.available(window.care.nativeAudio ? nativeVoices : ('speechSynthesis' in window ? speechSynthesis.getVoices() : []));
  $('voice-choice').replaceChildren(new Option('Automatic · recommended', ''));
  for (const voice of voices) $('voice-choice').add(new Option(`${voice.name} (${voice.lang})`, voice.voiceURI));
  refreshVoiceSelection();
}
$('voice-choice').onchange = () => { stopSpeaking(); action('voice-choice', $('voice-choice').value); };
if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', populateVoices);
populateVoices();
if (window.care.nativeAudio) window.care.voices().then(voices => { nativeVoices = voices; populateVoices(); });
function sound(message) {
  if (window.care.nativeAudio) return;
  stopSpeaking();
  if (!state?.settings.audio) return;
  silenceChime();
  try {
    const context = window.care.audioContext || new AudioContext(); audioContext = context;
    const gain = context.createGain(); chimeGain = gain; gain.connect(context.destination);
    gain.gain.setValueAtTime(0, context.currentTime); gain.gain.linearRampToValueAtTime(.045,context.currentTime+.08); gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.75);
    for (const frequency of [523.25,659.25]) { const osc = context.createOscillator(); osc.frequency.value = frequency; osc.connect(gain); osc.start(); osc.stop(context.currentTime+.8); }
    setTimeout(() => { if (context !== window.care.audioContext) context.close().catch(() => {}); if (audioContext === context) { audioContext = null; chimeGain = null; } }, 900);
  } catch {}
  if (!state.settings.voice || !('speechSynthesis' in window)) return;
  speechTimer = setTimeout(() => {
    if (!state.settings.audio || !state.settings.voice) return;
    const voice = CareVoices.choose(speechSynthesis.getVoices(), state.settings.voiceURI);
    if (!voice) return;
    activeUtterance = new SpeechSynthesisUtterance(message);
    activeUtterance.voice = voice; activeUtterance.lang = voice.lang;
    activeUtterance.rate = .94; activeUtterance.pitch = 1; activeUtterance.volume = .7;
    activeUtterance.onend = activeUtterance.onerror = () => { activeUtterance = null; };
    speechSynthesis.speak(activeUtterance);
  }, 950);
}
window.care.onState(render); window.care.onReminder(sound); window.care.state().then(render);
