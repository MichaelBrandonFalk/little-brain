const $ = id => document.getElementById(id);
let state, looking = false;
const clock = ms => { const seconds = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(seconds / 60).toString().padStart(2,'0')}:${(seconds % 60).toString().padStart(2,'0')}`; };
function render(s) {
  state = s;
  const onBreak = s.mode === 'break', paused = s.mode !== 'working' && !onBreak;
  $('heading').textContent = onBreak ? 'This time is yours.' : paused ? 'A little quiet, just for you.' : 'You have room to breathe.';
  $('subtitle').textContent = onBreak ? 'Stretch, wander, or simply be. Come back when you’re ready.' : paused ? 'Your reminders are paused. Resume whenever you like.' : 'A small pause can be a lovely thing.';
  $('eye-time').textContent = s.mode === 'working' ? clock(s.eyeAt - s.now) : '—';
  $('break-time').textContent = onBreak ? clock(600000 - (s.now - s.started)) : paused ? '—' : clock(s.breakAt - s.now);
  $('break-label').textContent = onBreak ? (s.now - s.started >= 600000 ? 'Ten minutes taken. No rush to return.' : 'Your break. No reminders until you return.') : 'Step away for a 10-minute break.';
  $('break').textContent = onBreak ? 'I’m back from my break' : 'Take a break now';
  $('pause').textContent = paused ? 'Resume reminders' : 'Pause reminders'; $('pause').hidden = onBreak;
  $('reminder').hidden = !s.pending;
  $('reminder-title').textContent = s.pending === 'eye' ? 'Give your eyes a little space.' : 'How about ten minutes for you?';
  $('message').textContent = s.message;
  $('eye').hidden = s.pending !== 'eye'; $('go').hidden = s.pending !== 'break';
  for (const key of ['audio','voice','login','reports']) $(key).checked = s.settings[key];
  $('startup').textContent = s.startupError;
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
$('break').onclick = () => action(state.mode === 'break' ? 'end-break' : 'start-break');
$('go').onclick = () => action('start-break'); $('dismiss').onclick = () => action('dismiss');
$('pause').onclick = () => action(state.mode === 'working' ? 'pause' : 'reset');
$('reset').onclick = () => action('reset');
$('eye').onclick = async () => {
  if (looking) return; looking = true; $('eye').disabled = true; $('eye').textContent = 'Look away… take your time.';
  await action('eye-start');
  setTimeout(async () => { await action('eye-done'); looking = false; $('eye').disabled = false; $('eye').textContent = 'Let’s look away'; }, 2200);
};
for (const key of ['audio','voice','login','reports']) $(key).onchange = () => action('setting', {key, enabled: $(key).checked});
$('clear').onclick = () => { if (confirm('Clear your care journal from this device?')) action('clear-history'); };
$('test').onclick = () => action('test-audio'); $('period').onchange = report;
function sound(message) {
  if (!state?.settings.audio) return;
  try {
    const context = new AudioContext(); const gain = context.createGain(); gain.connect(context.destination);
    gain.gain.setValueAtTime(0, context.currentTime); gain.gain.linearRampToValueAtTime(.075,context.currentTime+.08); gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+1.2);
    for (const frequency of [523.25,659.25]) { const osc = context.createOscillator(); osc.frequency.value = frequency; osc.connect(gain); osc.start(); osc.stop(context.currentTime+1.3); }
    setTimeout(() => context.close(), 1600);
  } catch {}
  if (state.settings.voice && 'speechSynthesis' in window) {
    speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(message);
    const voices = speechSynthesis.getVoices(); utterance.voice = voices.find(v => v.localService && /^en/.test(v.lang)) || null;
    utterance.rate = .88; utterance.pitch = 1.05; utterance.volume = .65;
    // Do not send reminder text to a network speech service.
    if (utterance.voice) speechSynthesis.speak(utterance);
  }
}
window.care.onState(render); window.care.onReminder(sound); window.care.state().then(render);
