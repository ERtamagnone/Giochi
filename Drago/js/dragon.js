// Il drago: seduto sulla torre al centro del tabellone, con la coda avvolta intorno. Guarda verso +z.
import { CatmullRomCurve3, Color, ConeGeometry, DoubleSide, Group, Mesh, SphereGeometry, Vector3 } from '../vendor/three.js';
import { std, flat, glow, hide, tube, loft, geometry, merge } from './materials.js';

const BACK = new Color('#7d120e'), SIDE = new Color('#c62b17'), BELLY = new Color('#e8a94a'), DARK = new Color('#2a0806');
const curve = (points) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
const bone = std('#e9d8ae', 0.45);
const horn = std('#ffffff', 0.4, 0, { vertexColors: true });
const claw = std('#1b120e', 0.35);
/** Pancia chiara, fianchi rossi, dorso scuro. a: 0 pancia, 1 dorso. */
const skin = (belly = 1) => (t, a) => (a < 0.2 ? BELLY.clone().lerp(SIDE, belly < 1 ? 1 - belly : 0) : a < 0.34 ? BELLY.clone().lerp(SIDE, (a - 0.2) / 0.14) : SIDE.clone().lerp(BACK, Math.min(1, (a - 0.34) / 0.5)));
const red = (t) => SIDE.clone().lerp(BACK, 0.25 + 0.4 * t);

const spike = (points, r, steps = 14) => new Mesh(tube(curve(points), steps, 10, (t) => { const k = r * (1 - t) ** 0.8 + 0.003; return [k, k]; }, { tint: (t) => new Color('#2a1a12').lerp(new Color('#d9c08c'), t * 0.9), side: [0, 0, 1] }), horn);

function head() {
  const g = new Group();
  const add = (geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const m = new Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); g.add(m); return m; };
  // Cranio e muso
  add(loft([[-0.2, 0.1, 0.07, -0.13], [-0.1, 0.145, 0.13, -0.12], [0.0, 0.165, 0.165, -0.06], [0.1, 0.15, 0.15, -0.035], [0.19, 0.105, 0.095, -0.035], [0.3, 0.085, 0.07, -0.035], [0.4, 0.088, 0.078, -0.04], [0.48, 0.07, 0.066, -0.035], [0.525, 0.035, 0.03, -0.02]], { tint: (t, a) => (a < 0.25 ? DARK.clone() : SIDE.clone().lerp(BACK, (a - 0.25) * 0.9)), steps: 6, sides: 26, along: 3, around: 3 }), hide());
  // Mandibola, con lingua e denti
  g.jaw = new Group();
  g.jaw.position.set(0, -0.055, -0.06);
  g.jaw.add(new Mesh(loft([[-0.08, 0.1, 0.03, -0.1], [0.04, 0.12, -0.005, -0.1], [0.16, 0.095, -0.01, -0.078], [0.3, 0.075, -0.01, -0.062], [0.43, 0.062, -0.006, -0.055], [0.53, 0.03, 0.0, -0.035]], { tint: (t, a) => (a > 0.8 ? DARK.clone() : BELLY.clone().lerp(SIDE, a * 0.8)), sides: 22, along: 3 }), hide()));
  g.jaw.add(new Mesh(tube(curve([[0, 0.0, 0.05], [0, 0.03, 0.22], [0, 0.015, 0.4], [0, 0.05, 0.52]]), 16, 10, (t) => [0.045 * (1 - t * 0.75), 0.014]), std('#b3262c', 0.35)));
  const tooth = new ConeGeometry(0.013, 0.06, 8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) { const big = i === 5 || i === 2 ? 1.7 : 1; add(tooth, bone, [s * (0.092 - i * 0.004 - (i > 5 ? 0.02 : 0)), -0.055 - big * 0.006, 0.17 + i * 0.05], [Math.PI, 0, s * 0.1], [big * 0.85, big, big * 0.85]); }
    for (let i = 0; i < 6; i++) { const m = new Mesh(tooth, bone); m.position.set(s * (0.078 - i * 0.005), 0.012, 0.22 + i * 0.05); m.scale.setScalar(i === 4 ? 1.4 : 0.85); g.jaw.add(m); }
    // Occhio sotto un'arcata sporgente
    add(new SphereGeometry(0.044, 20, 16), std('#ffb51f', 0.12, 0, { emissive: '#ff8a00', emissiveIntensity: 0.9 }), [s * 0.128, 0.07, 0.075]);
    add(new SphereGeometry(0.02, 10, 10), flat('#120503'), [s * 0.157, 0.072, 0.094], [0, s * 0.95, 0], [0.42, 1.5, 0.6]);
    add(tube(curve([[s * 0.1, 0.13, -0.05], [s * 0.158, 0.137, 0.03], [s * 0.148, 0.108, 0.12], [s * 0.098, 0.082, 0.21]]), 14, 10, (t) => { const k = 0.036 * Math.sin(Math.min(1, t * 0.8 + 0.2) * Math.PI) + 0.008; return [k, k]; }, { tint: () => BACK.clone() }), hide());
    add(new SphereGeometry(0.018, 12, 10), flat('#1a0503'), [s * 0.048, 0.055, 0.487], [0, 0, 0], [1, 0.75, 1.2]);
    add(new SphereGeometry(0.034, 14, 10), std('#7d120e', 0.5), [s * 0.05, 0.05, 0.465], [0, 0, 0], [0.9, 0.7, 1.2]);
    // Corna e punte
    g.add(spike([[s * 0.09, 0.12, -0.08], [s * 0.15, 0.24, -0.2], [s * 0.21, 0.31, -0.38], [s * 0.2, 0.42, -0.56]], 0.05, 22));
    g.add(spike([[s * 0.13, 0.03, -0.1], [s * 0.21, 0.06, -0.22], [s * 0.26, 0.05, -0.36]], 0.03));
    g.add(spike([[s * 0.12, -0.06, -0.1], [s * 0.19, -0.08, -0.19], [s * 0.22, -0.12, -0.3]], 0.024));
    const chin = spike([[s * 0.07, -0.06, 0.02], [s * 0.1, -0.12, -0.03], [s * 0.1, -0.19, -0.09]], 0.018); g.jaw.add(chin);
  }
  g.add(spike([[0, 0.06, 0.4], [0, 0.13, 0.4], [0, 0.19, 0.36]], 0.022));
  g.add(g.jaw);
  g.throat = glow('#ff7a1c', 0.7, 0);
  g.throat.position.set(0, -0.05, 0.3);
  g.add(g.throat);
  return g;
}

function wing(s) {
  const g = new Group();
  const [shoulder, elbow, wrist] = [[0, 0, 0], [s * 0.42, 0.34, -0.2], [s * 0.62, 0.92, -0.16]];
  const limb = (pts, r0, r1, n = 14) => g.add(new Mesh(tube(curve(pts), n, 10, (t) => { const k = r0 + (r1 - r0) * t; return [k, k]; }, { tint: red, around: 1, along: 3 }), hide()));
  limb([shoulder, [s * 0.2, 0.12, -0.14], elbow], 0.085, 0.05);
  limb([elbow, [s * 0.55, 0.62, -0.2], wrist], 0.052, 0.036);
  const fingers = [
    [wrist, [s * 1.05, 1.12, -0.2], [s * 1.5, 0.98, -0.32], [s * 1.86, 0.66, -0.4]],
    [wrist, [s * 1.0, 0.8, -0.26], [s * 1.34, 0.42, -0.36], [s * 1.52, 0.0, -0.42]],
    [wrist, [s * 0.86, 0.6, -0.28], [s * 1.0, 0.16, -0.38], [s * 1.04, -0.3, -0.42]],
    [wrist, [s * 0.68, 0.45, -0.28], [s * 0.64, 0.02, -0.36], [s * 0.56, -0.4, -0.38]],
  ].map(curve);
  for (const f of fingers) g.add(new Mesh(tube(f, 18, 8, (t) => { const k = 0.028 * (1 - t) + 0.006; return [k, k]; }, { tint: red, along: 3, around: 1 }), hide()));
  g.add(spike([wrist, [s * 0.64, 1.05, -0.12], [s * 0.58, 1.14, -0.04]], 0.03));
  // Membrana fra un dito e l'altro, con il bordo ad arco.
  const body = curve([[s * 0.62, 0.92, -0.16], [s * 0.36, 0.3, -0.2], [s * 0.14, -0.08, -0.16], [s * 0.05, -0.42, -0.14]]);
  const lines = [...fingers, body];
  const pos = [], uv = [], idx = [], col = [];
  const [a, b] = [new Vector3(), new Vector3()];
  const [N, M] = [12, 8];
  const inner = new Color('#5a0f0c'), outer = new Color('#d0672a');
  for (let k = 0; k < lines.length - 1; k++) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const v = j / M, arc = Math.sin(v * Math.PI);
    const t = i / N * (1 - 0.2 * arc);
    lines[k].getPoint(t, a);
    lines[k + 1].getPoint(t, b);
    a.lerp(b, v);
    a.z -= arc * 0.07 * t;
    const n = pos.length / 3;
    pos.push(a.x, a.y, a.z);
    uv.push(v, t);
    const c = inner.clone().lerp(outer, t * 0.7 * (0.6 + 0.4 * arc));
    col.push(c.r, c.g, c.b);
    if (i < N && j < M) idx.push(n, n + 1, n + M + 1, n + M + 1, n + 1, n + M + 2);
  }
  g.add(new Mesh(geometry(pos, uv, idx, col), std('#ffffff', 0.62, 0, { vertexColors: true, side: DoubleSide, emissive: '#6d1a08', emissiveIntensity: 0.35 })));
  return g;
}

function leg(points, r, foot, yaw) {
  const g = new Group();
  g.add(new Mesh(tube(curve(points), 22, 14, (t) => { const k = r[0] * (1 - t) ** 1.3 + r[1] + 0.018 * Math.max(0, t - 0.75) * 4; return [k, k * 1.08]; }, { tint: (t) => SIDE.clone().lerp(BACK, 0.2 + t * 0.5), around: 2, along: 3 }), hide()));
  for (const a of [-0.5, 0, 0.5]) {
    const [c, s] = [Math.cos(a + yaw), Math.sin(a + yaw)];
    const p = (d, y) => [foot[0] + s * d, foot[1] + y, foot[2] + c * d];
    g.add(new Mesh(tube(curve([p(-0.02, 0.045), p(0.07, 0.055), p(0.13, 0.028)]), 8, 8, (t) => { const k = 0.036 - t * 0.01; return [k, k]; }, { tint: () => BACK.clone() }), hide()));
    g.add(new Mesh(tube(curve([p(0.12, 0.035), p(0.17, 0.035), p(0.2, -0.015)]), 8, 8, (t) => { const k = 0.021 * (1 - t) + 0.002; return [k, k]; }), claw));
  }
  return g;
}

export function makeDragon() {
  const g = new Group();
  // Dal collo alla punta della coda, che scende intorno alla torre.
  const spine = [[0, 1.6, 0.17], [0, 1.62, 0.04], [0, 1.5, -0.08], [0, 1.28, -0.1], [0, 1.05, 0.0], [0, 0.8, 0.07], [0, 0.5, 0.02], [0, 0.26, -0.12], [0.02, 0.12, -0.32]];
  for (let i = 0; i <= 13; i++) { const a = -Math.PI / 2 + 0.55 + i * 0.37, r = 0.5 + i * 0.006; spine.push([Math.cos(a) * r, 0.02 - i * 0.05 + (i > 11 ? (i - 11) * 0.09 : 0), Math.sin(a) * r]); }
  const line = curve(spine);
  const L = 0.335; // qui finisce il corpo e comincia la coda
  const size = (t) => {
    const neck = 0.088 + 0.02 * t / 0.1;
    if (t < 0.1) return [neck, neck];
    if (t < L) { const k = (t - 0.1) / (L - 0.1), b = Math.sin(Math.min(1, k * 1.05) * Math.PI * 0.94); return [0.108 + 0.135 * b, 0.108 + 0.15 * b]; }
    const k = (t - L) / (1 - L), r = 0.135 * (1 - k) ** 0.85 + 0.012;
    return [r, r];
  };
  g.add(new Mesh(tube(line, 190, 24, size, { tint: skin(), around: 4, along: 26 }), hide()));
  // Placche della pancia
  const plate = std('#edb95e', 0.45);
  const [p, t0, f] = [new Vector3(), new Vector3(), new Vector3()];
  const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);
  for (let i = 0; i < 21; i++) {
    const t = 0.03 + i * 0.0135, [w, h] = size(t);
    line.getPointAt(t, p); line.getTangentAt(t, t0); f.crossVectors(t0, X).normalize();
    const m = new Mesh(new SphereGeometry(1, 16, 8), plate);
    m.position.copy(p).addScaledVector(f, h * 0.83);
    m.quaternion.setFromUnitVectors(Z, f);
    m.scale.set(w * 0.64, 0.05 + w * 0.09, h * 0.24);
    g.add(m);
  }
  // Cresta lungo dorso e coda
  const up = new Vector3(0, 1, 0), s = new Vector3(1, 0, 0);
  const fin = new ConeGeometry(0.5, 1, 6);
  const dark = std('#2b1410', 0.45);
  for (let i = 0; i < 44; i++) {
    const t = 0.02 + i / 44 * 0.95;
    line.getPointAt(t, p); line.getTangentAt(t, t0);
    s.addScaledVector(t0, -s.dot(t0)).normalize();
    f.crossVectors(t0, s).negate();
    const m = new Mesh(fin, dark), [, h] = size(t);
    const tall = 0.05 + h * 0.62;
    m.position.copy(p).addScaledVector(f, h + tall * 0.34);
    m.quaternion.setFromUnitVectors(up, f.addScaledVector(t0, 0.45).normalize());
    m.scale.set(0.05 + h * 0.16, tall, 0.05 + h * 0.16);
    g.add(m);
  }
  // Punta della coda
  line.getPointAt(1, p); line.getTangentAt(1, t0);
  const tip = new Mesh(new ConeGeometry(0.085, 0.24, 4), dark);
  tip.position.copy(p).addScaledVector(t0, 0.07); tip.quaternion.setFromUnitVectors(up, t0); tip.scale.z = 0.35;
  g.add(tip);

  for (const k of [-1, 1]) {
    g.add(leg([[k * 0.13, 0.42, -0.06], [k * 0.32, 0.46, 0.1], [k * 0.34, 0.24, 0.02], [k * 0.31, 0.05, 0.12]], [0.13, 0.05], [k * 0.31, 0, 0.13], k * 0.35)); // dietro
    g.add(leg([[k * 0.17, 0.98, 0.06], [k * 0.27, 0.74, 0.1], [k * 0.2, 0.42, 0.24], [k * 0.16, 0.05, 0.3]], [0.085, 0.042], [k * 0.16, 0, 0.31], k * 0.15)); // davanti
  }
  g.head = head();
  g.head.position.set(0, 1.63, 0.24);
  g.add(g.head);
  g.wings = [-1, 1].map((k) => { const w = wing(k); w.position.set(k * 0.13, 1.08, -0.1); g.add(w); return w; });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  merge(g.head.jaw);
  merge(g.head, [g.head.jaw, g.head.throat]);
  g.wings.forEach((w) => merge(w));
  merge(g, [g.head, ...g.wings]);

  /** t in secondi; rage da 0 a 1 quando sputa fuoco. */
  g.animate = (t, rage = 0) => {
    const b = Math.sin(t * 1.3);
    g.head.rotation.set(0.12 + b * 0.035 - rage * 0.18, Math.sin(t * 0.55) * 0.3 * (1 - rage), Math.sin(t * 0.8) * 0.04);
    g.head.position.y = 1.63 + b * 0.008;
    g.head.jaw.rotation.x = 0.1 + Math.max(0, Math.sin(t * 0.45)) * 0.1 + rage * 0.42;
    g.head.throat.material.opacity = 0.1 + rage * 0.8;
    const flap = Math.sin(t * (1.2 + rage * 4)) * (0.07 + rage * 0.16);
    g.wings[0].rotation.set(0, 0.12 + flap, -flap * 0.5);
    g.wings[1].rotation.set(0, -0.12 - flap, flap * 0.5);
  };
  return g;
}
