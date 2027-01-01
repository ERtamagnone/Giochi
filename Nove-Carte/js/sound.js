// Suoni brevi creati dal telefono, senza file da scaricare.
import { store } from './net.js';

const VOLUME = 0.5;
let on = store.get('sound') !== false;
let ctx = null;
let out = null;
let hiss = null; // fruscio di base, usato da carta, 10 e 2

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
  card(t) {
    noise(t, 'bandpass', [[0, 2200], [0.05, 900]], 0.8, [[0.002, 0.9], [0.05, 0]]);
    tone(t, 'sine', 210, 95, [[0.003, 0.5], [0.08, 0]]);
  },
  fire(t) {
    noise(t, 'lowpass', [[0, 250], [0.16, 3000], [0.5, 900], [1.3, 220]], 0.7, [[0.13, 0.8], [0.6, 0.35], [1.3, 0]]);
    tone(t, 'sine', 130, 45, [[0.05, 0.45], [0.55, 0]]);
    for (let k = 0; k < 12; k++) noise(t + 0.16 + Math.random() * 0.95, 'bandpass', [[0, 1800 + Math.random() * 3200]], 3, [[0.001, 0.3 + Math.random() * 0.5], [0.02 + Math.random() * 0.03, 0]]); // scoppiettio
  },
  // Cresce e si ferma di colpo, come un nastro che torna indietro.
  rewind(t) {
    noise(t, 'bandpass', [[0, 500], [0.42, 3600]], 1.6, [[0.4, 0.9], [0.46, 0]]);
    tone(t, 'sine', 260, 780, [[0.38, 0.2], [0.46, 0]]);
  },
  turn(t) {
    tone(t, 'sine', 659, 659, [[0.012, 0.32], [0.22, 0]]);
    tone(t + 0.11, 'sine', 880, 880, [[0.012, 0.32], [0.34, 0]]);
  },
  win(t) {
    [523, 659, 784, 1047].forEach((hz, i) => tone(t + i * 0.12, 'triangle', hz, hz, [[0.015, 0.34], [i === 3 ? 0.9 : 0.3, 0]]));
    tone(t + 0.36, 'triangle', 659, 659, [[0.015, 0.16], [0.9, 0]]);
  },
  // Reazioni già pronte, per chi non registra la propria voce.
  ride(t) { [0, 0.13, 0.26, 0.39, 0.54].forEach((d, i) => tone(t + d, 'sawtooth', 430 - i * 28, 300 - i * 20, [[0.015, 0.2], [0.1, 0]])); },
  nooo(t) { tone(t, 'sawtooth', 330, 300, [[0.03, 0.2], [0.26, 0]]); tone(t + 0.27, 'sawtooth', 277, 262, [[0.03, 0.2], [0.26, 0]]); tone(t + 0.54, 'sawtooth', 247, 130, [[0.03, 0.24], [0.8, 0]]); },
  evviva(t) { [392, 523, 659].forEach((hz, i) => tone(t + i * 0.09, 'triangle', hz, hz, [[0.01, 0.34], [0.14, 0]])); [784, 988].forEach((hz) => tone(t + 0.29, 'triangle', hz, hz, [[0.01, 0.26], [0.7, 0]])); },
  sbrigati(t) { [0, 0.2, 0.4, 0.6].forEach((d, i) => tone(t + d, 'square', i % 2 ? 880 : 1175, i % 2 ? 870 : 1160, [[0.002, 0.22], [0.05, 0]])); [0.8, 0.88, 0.96, 1.04].forEach((d) => tone(t + d, 'square', 1480, 1470, [[0.002, 0.2], [0.06, 0]])); },
  fortuna(t) { [1047, 1319, 1568, 2093, 2637].forEach((hz, i) => tone(t + i * 0.07, 'sine', hz, hz, [[0.005, 0.24], [0.4, 0]])); },
  beffa(t) { [392, 392, 330, 440, 392, 330].forEach((hz, i) => tone(t + i * 0.16, 'square', hz, hz * 0.99, [[0.01, 0.13], [0.14, 0]])); },
};

/** delay in millisecondi. Se l'audio non è ancora permesso il suono si perde, così non arriva in ritardo. */
export function play(name, delay = 0) {
  if (!on || document.hidden || ctx?.state !== 'running') return;
  SOUNDS[name](ctx.currentTime + delay / 1000);
}

/** Una registrazione (campioni da -1 a 1). */
export function playClip(samples, rate) {
  if (!on || document.hidden || ctx?.state !== 'running') return;
  const buffer = ctx.createBuffer(1, samples.length, rate);
  buffer.getChannelData(0).set(samples);
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  g.gain.value = 1.5;
  s.buffer = buffer;
  s.connect(g).connect(out);
  s.start();
}

export function decodeFile(data) {
  if (!ctx) start();
  if (!ctx) return Promise.reject(new Error('unsupported'));
  return new Promise((ok, fail) => { ctx.decodeAudioData(data, ok, fail)?.catch?.(fail); }); // forma accettata anche dai Safari meno recenti
}

export const isOn = () => on;

export function toggle() {
  on = !on;
  store.set('sound', on);
  if (on) wake(); else ctx?.suspend().catch(() => {});
  return on;
}
