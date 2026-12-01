(function (root) {
  const novelty = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Organ|Trinoids|Whisper|Zarvox|Jester|Wobble|Superstar|Ralph|Fred|Junior|Kathy|Grandma|Grandpa|Rocko)\b/i;
  function available(voices) {
    return voices.filter(v => v.localService && /^en(?:[-_]|$)/i.test(v.lang)).sort((a,b) => score(b) - score(a) || a.name.localeCompare(b.name));
  }
  function score(v) {
    if (/^Good News\b/i.test(v.name) && /^en[-_]US$/i.test(v.lang)) return 1000;
    if (novelty.test(v.name)) return -100;
    let result = v.default ? 5 : 0;
    if (/premium|natural|neural/i.test(v.name)) result += 100;
    else if (/enhanced/i.test(v.name)) result += 70;
    if (/Zoe|Samantha|Ava|Allison|Serena|Susan|Zira|Aria|Jenny/i.test(v.name)) result += 25;
    if (/Karen|Moira|Tessa|Daniel|Alex|David|Mark/i.test(v.name)) result += 15;
    return result;
  }
  function choose(voices, uri) {
    const list = available(voices);
    return list.find(v => v.voiceURI === uri) || list.find(v => !novelty.test(v.name)) || null;
  }
  const api = { available, choose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CareVoices = api;
})(typeof window !== 'undefined' ? window : globalThis);
