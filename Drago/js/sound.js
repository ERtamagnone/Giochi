// Suoni brevi creati dal telefono, senza file da scaricare.
import { store } from './store.js';

const VOLUME = 0.5;
let on = store.get('sound') !== false;
let ctx = null;
let out = null;
let hiss = null; // fruscio di base

function start() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    ctx = new Audio();
    out = ctx.createGain();
    out.gain.value = VOLUME;
    out.connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}

// I browser permettono i suoni solo dopo un tocco, e possono sospenderli quando si esce dall'app.
function wake() {
  if (!on) return;
  if (!ctx) start();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
}
for (const type of ['click', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) wake(); });

/** Volume nel tempo: coppie [secondi, livello]. */
function envelope(t, points) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  for (const [at, level] of points) g.gain.exponentialRampToValueAtTime(Math.max(level, 0.0001), t + at);
  g.connect(out);
  return g;
}

function tone(t, type, from, to, points) {
  const o = ctx.createOscillator();
  const end = points[points.length - 1][0];
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + end);
  o.connect(envelope(t, points));
  o.start(t);
  o.stop(t + end);
}

function noise(t, type, sweep, q, points) {
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  s.buffer = hiss;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(sweep[0][1], t);
  for (const [at, hz] of sweep.slice(1)) f.frequency.exponentialRampToValueAtTime(hz, t + at);
  s.connect(f).connect(envelope(t, points));
  s.start(t, Math.random() * 0.2);
  s.stop(t + points[points.length - 1][0]);
}

const SOUNDS = {
  dice(t) {
    [0, 0.13, 0.27, 0.42, 0.6, 0.82].forEach((d, i) => {
      noise(t + d, 'bandpass', [[0, 1900 - i * 160], [0.04, 700]], 1.4, [[0.002, 0.8 - i * 0.1], [0.05, 0]]);
      tone(t + d, 'sine', 330 - i * 22, 150, [[0.002, 0.3], [0.06, 0]]);
    });
  },
  hop(t, k) {
    tone(t, 'triangle', 330 * k, 495 * k, [[0.008, 0.3], [0.09, 0]]);
  },
  fly(t) {
    noise(t, 'bandpass', [[0, 400], [0.45, 2600], [0.9, 500]], 1.2, [[0.3, 0.5], [0.9, 0]]);
    tone(t, 'sine', 240, 760, [[0.4, 0.16], [0.8, 0]]);
  },
  clink(t) {
    for (const [d, hz] of [[0, 2093], [0.02, 2794], [0.09, 3136]]) tone(t + d, 'sine', hz, hz * 0.995, [[0.003, 0.2], [0.55, 0]]);
    noise(t, 'highpass', [[0, 5000], [0.05, 4000]], 0.7, [[0.002, 0.3], [0.05, 0]]);
  },
  turn(t) {
    tone(t, 'sine', 659, 659, [[0.012, 0.32], [0.22, 0]]);
    tone(t + 0.11, 'sine', 880, 880, [[0.012, 0.32], [0.34, 0]]);
  },
  roar(t) {
    noise(t, 'lowpass', [[0, 180], [0.5, 1500], [1.4, 900], [2.2, 150]], 1.1, [[0.35, 1], [1.4, 0.8], [2.2, 0]]);
    tone(t, 'sawtooth', 62, 96, [[0.3, 0.4], [1.2, 0.35], [2, 0]]);
    tone(t + 0.05, 'sawtooth', 91, 58, [[0.4, 0.25], [1.9, 0]]);
  },
  alarm(t) {
    for (let i = 0; i < 3; i++) tone(t + i * 0.22, 'square', 880, 880, [[0.01, 0.16], [0.14, 0]]);
  },
  win(t) {
    [523, 659, 784, 1047].forEach((hz, i) => tone(t + i * 0.12, 'triangle', hz, hz, [[0.015, 0.34], [i === 3 ? 0.9 : 0.3, 0]]));
    tone(t + 0.36, 'triangle', 659, 659, [[0.015, 0.16], [0.9, 0]]);
  },
};

/** delay in millisecondi. Se l'audio non è ancora permesso il suono si perde, così non arriva in ritardo. */
export function play(name, delay = 0, pitch = 1) {
  if (!on || document.hidden || ctx?.state !== 'running') return;
  SOUNDS[name](ctx.currentTime + delay / 1000, pitch);
}

export const isOn = () => on;

export function toggle() {
  on = !on;
  store.set('sound', on);
  if (on) wake(); else ctx?.suspend().catch(() => {});
  return on;
}
