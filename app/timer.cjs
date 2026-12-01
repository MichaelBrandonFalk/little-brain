const MINUTE = 60000;
class CareTimer {
  constructor(now = Date.now()) { this.reset(now); }
  reset(now) { this.eyeAt = now + 20 * MINUTE; this.breakAt = now + 50 * MINUTE; this.mode = 'working'; this.pending = null; this.started = null; this.longBreak = false; }
  tick(now) {
    if (this.mode !== 'working') return null;
    if (now >= this.breakAt) { this.breakAt = now + 50 * MINUTE; this.eyeAt = now + 20 * MINUTE; this.pending = 'break'; return 'break'; }
    if (now >= this.eyeAt) { this.eyeAt = now + 20 * MINUTE; this.pending = 'eye'; return 'eye'; }
    return null;
  }
  completeEye(now) { this.eyeAt = now + 20 * MINUTE; this.pending = null; }
  startBreak(now, longBreak = false) { if (this.mode === 'break') return; this.mode = 'break'; this.longBreak = longBreak; this.started = now; this.pending = null; }
  endBreak(now) { if (this.mode !== 'break') return null; const duration = Math.max(0, now - this.started); this.reset(now); return duration; }
  pause() { this.mode = 'paused'; this.pending = null; }
}
module.exports = { CareTimer, MINUTE };
