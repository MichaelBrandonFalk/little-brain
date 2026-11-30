const { test } = require('node:test'); const assert = require('node:assert/strict');
const { CareTimer, MINUTE: M } = require('../app/timer.cjs');
test('20-minute reminders do not delay the 50-minute break', () => { const t = new CareTimer(0); assert.equal(t.tick(20*M),'eye'); assert.equal(t.tick(40*M),'eye'); assert.equal(t.tick(50*M),'break'); assert.equal(t.eyeAt,70*M); });
test('overdue timers produce one reminder, with break priority', () => { const t = new CareTimer(0); assert.equal(t.tick(100*M),'break'); assert.equal(t.tick(100*M),null); });
test('breaks suppress reminders and return starts fresh timers', () => { const t = new CareTimer(0); t.startBreak(50*M); assert.equal(t.tick(80*M),null); assert.equal(t.endBreak(80*M),30*M); assert.equal(t.eyeAt,100*M); assert.equal(t.breakAt,130*M); assert.equal(t.endBreak(81*M),null); });
test('pause stays quiet until reset', () => { const t = new CareTimer(0); t.pause(); assert.equal(t.tick(90*M),null); t.reset(90*M); assert.equal(t.tick(109*M),null); assert.equal(t.tick(110*M),'eye'); });
test('starting a break twice does not lose its start time', () => { const t = new CareTimer(0); t.startBreak(5*M); t.startBreak(6*M); assert.equal(t.endBreak(15*M),10*M); });
