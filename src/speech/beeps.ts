// Earcons: a blind student needs to hear when the mic opens, closes, and when words are written.

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, ms: number, gain = 0.15, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

export const beeps = {
  /** Mic is open: start speaking. */
  start: () => tone(880, 110),
  /** Mic closed. */
  stop: () => tone(520, 110),
  /** Dictation written to the answer. */
  tick: () => tone(1320, 45, 0.06),
  /** Something is wrong (no network, no mic). */
  alarm: () => [0, 0.18, 0.36].forEach((d) => tone(300, 140, 0.18, d)),
  /** Unlocks audio on the first key press (browsers block sound until a gesture). */
  unlock: () => void ac(),
};
