const {test} = require('node:test'); const assert = require('node:assert/strict');
const vm = require('node:vm'); const fs = require('node:fs');
const {CareTimer} = require('../app/timer.cjs');
function setup(saved, blocked = false) {
  let now = 0, interval, stored, reminders = [], permissions = 0;
  const elements = new Map();
  const document = { hidden: false, getElementById: id => { if (!elements.has(id)) elements.set(id, {}); return elements.get(id); }, addEventListener() {} };
  const DateMock = class extends Date { static now() { return now; } };
  const WrappedTimer = class extends CareTimer { constructor() { super(now); } };
  const context = { Date: DateMock, CareTimer: WrappedTimer, document, setInterval: fn => {interval = fn;}, localStorage: { getItem: () => {if(blocked) throw Error('blocked');return saved ? JSON.stringify(saved) : null;}, setItem: (_key,val) => {if(blocked) throw Error('blocked');stored = JSON.parse(val);} } };
  context.window = context;
  context.Notification = class { static permission = 'default'; static async requestPermission() { permissions++; return 'default'; } };
  vm.runInNewContext(fs.readFileSync('app/browser.js','utf8'),context);
  context.care.onReminder(m => reminders.push(m));
  return {care:context.care, tick: time => {now=time;interval();}, elements, reminders, stored:()=>stored, permissions:()=>permissions};
}
test('browser starts timers on tab open, journaling on, no unsolicited permission prompt or audio', async () => {
  const app = setup(); const state = await app.care.state();
  assert.equal(state.mode,'working'); assert.equal(state.eyeAt,1200000); assert.equal(state.breakAt,3000000); assert.equal(state.settings.reports,true);
  app.tick(1200000); assert.equal((await app.care.state()).pending,'eye'); assert.equal(app.reminders.length,0); assert.equal(app.permissions(),0);
});
test('sound opt-in enables reminders and browser break/return records actual duration', async () => {
 const app=setup(); app.elements.get('enable-sound').onclick(); assert.equal(app.reminders.length,1);
 app.tick(1200000); assert.equal(app.reminders.length,2);
 await app.care.action('start-break'); app.tick(1800000); assert.equal(app.reminders.length,2);
 const state=await app.care.action('end-break'); assert.equal(state.events.at(-1).duration,600000); assert.equal(state.eyeAt,3000000);
});
test('journal opt-out persists and clears data; saved preference is respected', async () => {
 const app=setup();app.tick(1200000);assert.equal(app.stored().events.length,1);
 await app.care.action('setting',{key:'reports',enabled:false});assert.equal(app.stored().events.length,0);
 const reopened=setup(app.stored());assert.equal((await reopened.care.state()).settings.reports,false);
});
test('blocked storage does not prevent timers from running', async () => {const app=setup(null,true);app.tick(3000000);assert.equal((await app.care.state()).pending,'break');assert.match(app.elements.get('browser-status').textContent,/Storage is unavailable/);});
test('late background wake produces only one reminder', async () => {const app=setup();app.tick(6000000);const state=await app.care.state();assert.equal(state.pending,'break');assert.equal(state.events.length,1);app.tick(6000001);assert.equal((await app.care.state()).events.length,1);});
test('browser voice choice persists across tab sessions', async () => {const app=setup();await app.care.action('voice-choice','Zoe Premium');const reopened=setup(app.stored());assert.equal((await reopened.care.state()).settings.voiceURI,'Zoe Premium');});
test('mute suppresses sound without stopping timers and persists across sessions', async () => {
 const app=setup(); await app.care.action('setting',{key:'audio',enabled:true});
 assert.equal((await app.care.state()).audioReady,true);
 app.tick(1200000); assert.equal(app.reminders.length,1);
 await app.care.action('setting',{key:'audio',enabled:false});
 app.tick(2400000); assert.equal(app.reminders.length,1); assert.equal((await app.care.state()).mode,'working');
 assert.equal((await setup(app.stored()).care.state()).settings.audio,false);
 await app.care.action('setting',{key:'audio',enabled:true});
 app.tick(3000000); assert.equal(app.reminders.length,2);
});
