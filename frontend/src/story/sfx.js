// Two short cues for Pam's mission. Both do nothing when the browser has no sound or blocks it.

/** A phone ring: two quick double beeps. */
export function ring() {
  try {
    const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    ctx.resume?.();
    const beep = (at, freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.2);
    };
    [0, 0.25, 0.9, 1.15].forEach((t, i) => beep(t, i % 2 ? 480 : 440));
    setTimeout(() => ctx.close?.(), 2000);
  } catch { /* no sound */ }
}

/** Reads a line aloud (Michael calling Pam). The words are always shown on screen as well. */
export function say(text, { pitch = 0.8, rate = 1 } = {}) {
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    synth.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.pitch = pitch;
    line.rate = rate;
    synth.speak(line);
  } catch { /* no voice */ }
}
