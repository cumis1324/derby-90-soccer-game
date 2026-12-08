// Derby 90 — tiny WebAudio sound effects. No audio files: every sound is synthesised.
// The context is created on the first user gesture so browsers allow it.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur);
    } catch { /* sound is decoration, never fatal */ }
  }

  function noise(dur, gain = 0.2) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain();
      g.gain.value = gain;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      src.connect(f).connect(g).connect(c.destination);
      src.start();
    } catch { /* decoration only */ }
  }

  return {
    unlock() { ac(); },
    kick() { tone(140, 0.09, 'triangle', 0.2, 70); noise(0.05, 0.08); },
    pass() { tone(320, 0.06, 'sine', 0.1, 220); },
    whistle(long = false) { tone(2350, long ? 0.7 : 0.25, 'square', 0.06); if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.06), 250); },
    cheer() { noise(1.4, 0.25); tone(523, 0.5, 'sine', 0.08, 784); tone(659, 0.5, 'sine', 0.06, 988); },
    toggleMute() { muted = !muted; return muted; },
  };
}
