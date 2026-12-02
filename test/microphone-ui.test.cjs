const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

async function setup() {
  const nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, {value: id === 'period' ? '1' : '', selectedIndex: 0,
      setAttribute(name,value) {this[name]=value;}, replaceChildren() {}, add() {}});
    return nodes.get(id);
  };
  let update;
  const state = {mode:'working',now:0,eyeAt:1200000,breakAt:3000000,events:[],
    settings:{audio:true,voice:true,reports:true,muteOnMic:true},micMuted:true,micStatus:'Microphone in use'};
  const care = {nativeAudio:true, voices:async()=>[], state:async()=>state,
    onState: callback=>{update=callback;}, onReminder() {},
    action:async(name,value)=>{if(name==='setting')state.settings[value.key]=value.enabled;return state;}};
  const context = {document:{getElementById:element},window:{care},CareVoices:{choose:()=>null,available:()=>[]},
    Option:class {},setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('app/renderer.js','utf8'),context);
  await Promise.resolve();
  return {nodes,state,update};
}

test('microphone mute is visible and a manual mute survives microphone release', async()=>{
  const {nodes,state,update}=await setup();
  assert.equal(nodes.get('mute-toggle').textContent,'Muted · microphone');
  assert.equal(nodes.get('mic-status').textContent,'Microphone in use');
  nodes.get('mute-toggle').onclick(); await Promise.resolve();
  assert.equal(state.settings.audio,false);
  state.micMuted=false;state.micStatus='';update(state);
  assert.equal(nodes.get('mute-toggle').textContent,'Unmute reminders');
  assert.equal(state.settings.audio,false);
});

test('microphone release restores the unmuted control without changing timers', async()=>{
  const {nodes,state,update}=await setup();
  state.micMuted=false;state.micStatus='';update(state);
  assert.equal(nodes.get('mute-toggle').textContent,'Mute reminders');
  assert.equal(state.settings.audio,true);
  assert.equal(state.eyeAt,1200000);assert.equal(state.breakAt,3000000);
});
