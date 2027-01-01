// Formato delle registrazioni, uguale per Android e iPhone: mono, 12 kHz, 4 bit per campione (ADPCM). Tre secondi occupano circa 18 KB.
export const RATE = 12000;
export const MAX_MS = 3000;
const MAX_TEXT = Math.ceil((RATE * (MAX_MS + 200)) / 1000 / 2 / 3) * 4;

const STEPS = Array.from({ length: 89 }, (_, i) => Math.floor(7 * 1.1 ** i));
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Un passo della codifica: il telefono che scrive e quello che legge seguono gli stessi conti. */
function advance(s, code) {
  const step = STEPS[s.i];
  const size = step * ((code & 7) * 2 + 1) / 8;
  s.v = clamp(s.v + (code & 8 ? -size : size), -32768, 32767);
  s.i = clamp(s.i + MOVE[code & 7], 0, 88);
}

export function encode(samples) {
  const s = { v: 0, i: 0 };
  let text = '';
  for (let k = 0; k < samples.length; k += 2) {
    let byte = 0;
    for (let j = 0; j < 2; j++) {
      const d = (samples[k + j] || 0) * 32767 - s.v;
      const code = Math.min(7, Math.floor((Math.abs(d) * 4) / STEPS[s.i])) | (d < 0 ? 8 : 0);
      advance(s, code);
      byte |= code << (j * 4);
    }
    text += String.fromCharCode(byte);
  }
  return btoa(text);
}

export function decode(text) {
  const bytes = atob(text);
  const out = new Float32Array(bytes.length * 2);
  const s = { v: 0, i: 0 };
  for (let k = 0; k < bytes.length; k++) {
    const byte = bytes.charCodeAt(k);
    advance(s, byte & 15); out[k * 2] = s.v / 32768;
    advance(s, byte >> 4); out[k * 2 + 1] = s.v / 32768;
  }
  return out;
}
export const isClip = (text) => typeof text === 'string' && text.length > 0 && text.length <= MAX_TEXT && /^[A-Za-z0-9+/]+=*$/.test(text);

/** Porta a 12 kHz facendo la media dei campioni vicini, toglie i silenzi ai bordi e alza il volume. null: non si sente niente. */
export function tidy(data, rate) {
  const ratio = rate / RATE;
  const all = new Float32Array(Math.floor(data.length / ratio));
  for (let k = 0; k < all.length; k++) {
    const from = Math.floor(k * ratio), to = Math.max(from + 1, Math.floor((k + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to; j++) sum += data[j];
    all[k] = sum / (to - from);
  }
  let peak = 0;
  for (const x of all) peak = Math.max(peak, Math.abs(x));
  if (peak < 0.012) return null;
  const loud = (x) => Math.abs(x) > Math.max(0.01, peak * 0.06);
  const pad = RATE * 0.04;
  const start = Math.max(0, all.findIndex(loud) - pad);
  const stop = Math.min(all.length, all.findLastIndex(loud) + pad * 2, start + (RATE * MAX_MS) / 1000);
  const out = all.slice(start, stop);
  const fade = Math.min(out.length / 2, RATE * 0.01);
  for (let k = 0; k < out.length; k++) out[k] *= (0.92 / peak) * Math.min(1, k / fade, (out.length - 1 - k) / fade);
  return out;
}
