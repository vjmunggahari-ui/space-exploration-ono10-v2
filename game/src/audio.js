// audio.js — tiny WebAudio synth bleeps, no audio files and no network.
// The context is created on the first user gesture, never before.
let audioCtx = null;
let muted = false;

function ensureAudio() {
  if (audioCtx) return audioCtx;
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  audioCtx = new window.AudioContext();
  return audioCtx;
}

export function unlockAudio() {
  const ctx = ensureAudio();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

export function setMuted(value) {
  muted = value;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playThrustTick() {
  tone(90, 0.08, 'sawtooth', 0.03, 60);
}

export function playScanSound() {
  tone(880, 0.35, 'sine', 0.08, 1760);
}

export function playChartSound() {
  tone(523, 0.18, 'triangle', 0.09);
  window.setTimeout(() => tone(659, 0.18, 'triangle', 0.09), 110);
  window.setTimeout(() => tone(784, 0.3, 'triangle', 0.1), 220);
}

export function playRelicSound() {
  tone(392, 0.25, 'sine', 0.08, 1174);
  window.setTimeout(() => tone(1174, 0.4, 'sine', 0.07, 1568), 160);
}

export function playScrapeSound() {
  tone(140, 0.2, 'square', 0.07, 70);
}

export function playEndSound(won) {
  if (won) {
    [523, 659, 784, 1046].forEach((f, i) => window.setTimeout(() => tone(f, 0.3, 'triangle', 0.09), i * 140));
  } else {
    tone(330, 0.5, 'sine', 0.08, 110);
  }
}
