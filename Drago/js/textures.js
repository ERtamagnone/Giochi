// Legno, pietra, pergamena e scaglie: immagini disegnate dal telefono, senza file da scaricare.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from '../vendor/three.js';

/* Rumore ripetibile ai bordi, sempre uguale a ogni avvio. */
const RAND = (() => { let s = 1337; return Float32Array.from({ length: 65536 }, () => { s = (s * 16807) % 2147483647; return s / 2147483647; }); })();
const at = (x, y, px, py, seed) => RAND[((((x % px) + px) % px) * 157 + (((y % py) + py) % py) * 1009 + seed * 7919) & 65535];
const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y, px, py, seed = 0) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - ix), smooth(y - iy)];
  const a = at(ix, iy, px, py, seed), b = at(ix + 1, iy, px, py, seed), c = at(ix, iy + 1, px, py, seed), d = at(ix + 1, iy + 1, px, py, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** Somma di rumori sempre più fini. u e v vanno da 0 a 1. */
function fbm(u, v, px, py, seed = 0, steps = 4) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < steps; i++) { sum += noise(u * px, v * py, px, py, seed + i) * amp; total += amp; amp *= 0.5; px *= 2; py *= 2; }
  return sum / total;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** pixel(u, v) restituisce [r, g, b]. */
function draw(w, h, pixel) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const p = pixel(i / w, j / h); img.data[k] = p[0]; img.data[k + 1] = p[1]; img.data[k + 2] = p[2]; img.data[k + 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}

/** Assi di legno orizzontali. planks = 0: legno intero. */
export function woodCanvas(size = 512, planks = 4, dark = '#3b2211', light = '#8a5a30', seed = 3) {
  const [a, b] = [rgb(dark), rgb(light)];
  return draw(size, size, (u, v) => {
    const n = planks || 1, k = Math.floor(v * n), inside = v * n - k;
    const shift = at(k, 1, 97, 97, seed);
    const wave = fbm(u, v, 3, 5 * n, seed + k * 5, 3);
    const grain = fbm(u, v, 5, 72, seed + 20 + k, 3);
    const ring = 0.5 + 0.5 * Math.sin((v * n * 9 + wave * 7 + shift * 20) * 2.4);
    let t = 0.18 + grain * 0.5 + ring * 0.24 + (shift - 0.5) * 0.24;
    if (planks) { const edge = Math.min(inside, 1 - inside) * n; t *= Math.min(1, 0.12 + edge * 9 / n * 1.6); }
    return mix(a, b, Math.max(0, Math.min(1, t)));
  });
}

export function stoneCanvas(size = 256, dark = '#3a3835', light = '#a49c8d', seed = 40, bricks = 0) {
  const [a, b] = [rgb(dark), rgb(light)];
  return draw(size, size, (u, v) => {
    const n = fbm(u, v, 5, 5, seed, 5), fine = fbm(u, v, 48, 48, seed + 9, 2);
    let t = 0.12 + n * 0.62 + fine * 0.25;
    if (bricks) {
      const row = Math.floor(v * bricks), fu = u * bricks * 2 + (row % 2) * 0.5;
      const e = Math.min((v * bricks) % 1, 1 - (v * bricks) % 1, ((fu % 1)) * 0.6, (1 - fu % 1) * 0.6);
      t = t * Math.min(1, 0.15 + e * 9) + (at(Math.floor(fu), row, bricks * 2, bricks, seed) - 0.5) * 0.22;
    }
    return mix(a, b, Math.max(0, Math.min(1, t)));
  });
}

export function paperCanvas(size = 256, dark = '#c39a5c', light = '#f4e3b9', seed = 60) {
  const [a, b] = [rgb(dark), rgb(light)];
  return draw(size, size, (u, v) => {
    const stain = fbm(u, v, 3, 3, seed, 4), fibre = fbm(u, v, 14, 60, seed + 7, 2);
    return mix(a, b, Math.max(0, Math.min(1, 0.42 + stain * 0.62 + (fibre - 0.5) * 0.3)));
  });
}

/** Scaglie sovrapposte in scala di grigi: il colore lo danno i vertici. */
export function scaleCanvas(size = 256, n = 8) {
  return draw(size, size, (u, v) => {
    let best = 0.12;
    const y = v * n;
    for (let r = Math.floor(y) + 1; r >= Math.floor(y) - 1; r--) { // la fila sopra copre quella sotto
      const x = u * n + (((r % 2) + 2) % 2) * 0.5;
      const cx = Math.floor(x) + 0.5;
      const dx = (x - cx) * 1.7, dy = (y - r) * 0.92;
      const d = Math.hypot(dx, dy * (dy > 0 ? 0.86 : 1.4));
      if (d < 0.98) { best = 0.45 + 0.55 * (1 - d) ** 0.6 + (Math.abs(dx) < 0.07 ? 0.1 : 0); break; }
    }
    const k = Math.min(255, best * 255 * (0.86 + 0.28 * noise(u * 40, v * 40, 40, 40, 90)));
    return [k, k, k];
  });
}

export function texture(canvas, rx = 1, ry = 1, color = true) {
  const t = new CanvasTexture(canvas);
  if (color) t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}
