const { test } = require('node:test'); const assert = require('node:assert/strict');
const { choose, available } = require('../app/voice.js');
const voice = (name, extra = {}) => ({ name, voiceURI: name, lang: 'en-US', localService: true, ...extra });
test('premium voice beats alphabetically first novelty voice', () => { assert.equal(choose([voice('Albert'),voice('Samantha'),voice('Zoe (Premium)')]).name,'Zoe (Premium)'); });
test('explicit local voice choice is preserved', () => { assert.equal(choose([voice('Daniel'),voice('Zoe (Premium)')], 'Daniel').name,'Daniel'); });
test('remote and non-English voices are excluded', () => { assert.equal(available([voice('Cloud Natural',{localService:false}),voice('French',{lang:'fr-FR'})]).length,0); });
test('missing selection falls back to a normal voice, never a novelty default', () => { assert.equal(choose([voice('Albert',{default:true}),voice('Samantha')],'missing').name,'Samantha'); assert.equal(choose([voice('Albert')]),null); });
test('empty or delayed voice inventory returns no voice', () => assert.equal(choose([]),null));
