// Materiali della taverna e forme di base.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from '../vendor/three.js';
import { woodCanvas, stoneCanvas, scaleCanvas, texture } from './textures.js';

export const std = (color, roughness = 0.6, metalness = 0, more = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...more });
export const flat = (color) => new MeshBasicMaterial({ color });

const once = (make) => { let v; return () => (v ??= make()); };
const grain = (canvas, rx, ry, bump, rough, more) => { const map = texture(canvas, rx, ry); return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: bump, roughness: rough, ...more }); };
export const wood = once(() => grain(woodCanvas(256, 0, '#3a1f0e', '#9a6434', 11), 1, 1, 1.2, 0.62));
export const staves = once(() => grain(woodCanvas(256, 10, '#4a2a13', '#b27a42', 17), 1, 1, 2, 0.6));
export const stone = once(() => grain(stoneCanvas(256, '#2e2b28', '#9d9484', 44, 5), 2, 1, 3, 0.95));
export const brass = once(() => std('#d9a441', 0.28, 1));
export const iron = once(() => std('#6f6a66', 0.45, 0.95));
export const gold = once(() => std('#ffc64a', 0.24, 1));

/** Pelle a scaglie: la tinta arriva dai vertici. */
export const hide = once(() => { const map = texture(scaleCanvas(256, 8)); return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 5, vertexColors: true, roughness: 0.42, metalness: 0.12 }); });

/** Vetro: quasi invisibile al centro, più pieno e riflettente ai bordi. */
export function glass(tint = '#ffffff', { min = 0.1, max = 0.8, rough = 0.04 } = {}) {
  const m = new MeshStandardMaterial({ color: tint, roughness: rough, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide, envMapIntensity: 2.2 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.8);
      diffuseColor.a = clamp(mix(${min.toFixed(3)}, ${max.toFixed(3)}, edge) + max(0.0, dot(totalSpecular, vec3(0.34))) * 0.9, 0.0, 1.0);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `glass${min}${max}`;
  return m;
}
/** Bevanda: lucida e un po' luminosa, come con la luce che la attraversa. */
export const drink = (color, glow = 0.35) => new MeshStandardMaterial({ color, roughness: 0.12, emissive: new Color(color), emissiveIntensity: glow, envMapIntensity: 0.8 });

let dot;
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, a] of [[0, 1], [0.25, 0.45], [0.6, 0.1], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  dot = new CanvasTexture(c);
  dot.colorSpace = SRGBColorSpace;
  return dot;
}
export function glow(color, size, opacity = 0.5) {
  const s = new Sprite(new SpriteMaterial({ map: dotTexture(), color, opacity, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** seam: punti per giro, per unire le luci dove il giro si chiude. */
function geometry(pos, uv, idx, col, seam) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  if (col) g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (seam) {
    const n = g.attributes.normal, v = new Vector3(), w = new Vector3();
    for (let i = 0; i < n.count; i += seam) { v.fromBufferAttribute(n, i).add(w.fromBufferAttribute(n, i + seam - 1)).normalize(); n.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i + seam - 1, v.x, v.y, v.z); }
  }
  return g;
}

/**
 * Tubo lungo una curva. size(t) dà [larghezza, spessore]; tint(t, a) il colore, con a = 0 sulla pancia e 1 sul dorso.
 * La direzione laterale non gira su sé stessa, così pancia e dorso restano al loro posto.
 */
export function tube(curve, steps, sides, size, { side = [1, 0, 0], tint, around = 2, along = 4 } = {}) {
  const pos = [], uv = [], col = [], idx = [];
  const p = new Vector3(), t0 = new Vector3(), s = new Vector3(...side), f = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, t0);
    s.addScaledVector(t0, -s.dot(t0)).normalize();
    f.crossVectors(t0, s);
    const [w, h] = size(t);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2;
      const [c, n] = [Math.sin(a) * w, Math.cos(a) * h];
      pos.push(p.x + s.x * c + f.x * n, p.y + s.y * c + f.y * n, p.z + s.z * c + f.z * n);
      uv.push(j / sides * around, t * along);
      if (tint) { const k = tint(t, (1 - Math.cos(a)) / 2); col.push(k.r, k.g, k.b); }
      if (i < steps && j < sides) { const a0 = i * (sides + 1) + j, b0 = a0 + sides + 1; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); }
    }
  }
  return geometry(pos, uv, idx, tint && col, sides + 1);
}

/** Forma costruita per sezioni lungo z: ogni sezione è [z, mezza larghezza, sopra, sotto]. */
export function loft(rows, { steps = 5, sides = 20, tint, power = 0.85, around = 2, along = 3 } = {}) {
  const pos = [], uv = [], col = [], idx = [];
  const list = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < steps; k++) { const r = (n) => rows[Math.max(0, Math.min(rows.length - 1, n))]; list.push([0, 1, 2, 3].map((q) => cr(r(i - 1)[q], r(i)[q], r(i + 1)[q], r(i + 2)[q], k / steps))); }
  list.push(rows.at(-1));
  list.unshift([list[0][0], 0.001, (list[0][2] + list[0][3]) / 2 + 0.001, (list[0][2] + list[0][3]) / 2]);
  list.push([list.at(-1)[0], 0.001, (list.at(-1)[2] + list.at(-1)[3]) / 2 + 0.001, (list.at(-1)[2] + list.at(-1)[3]) / 2]);
  list.forEach(([z, w, top, bottom], i) => {
    const m = (top + bottom) / 2, hh = (top - bottom) / 2;
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, c = Math.sin(a), n = Math.cos(a);
      pos.push(Math.sign(c) * Math.abs(c) ** power * w, m + Math.sign(n) * Math.abs(n) ** power * hh, z);
      uv.push(j / sides * around, i / list.length * along);
      if (tint) { const k = tint(i / list.length, (1 + n) / 2); col.push(k.r, k.g, k.b); }
      if (i < list.length - 1 && j < sides) { const a0 = i * (sides + 1) + j, b0 = a0 + sides + 1; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); }
    }
  });
  return geometry(pos, uv, idx, tint && col, sides + 1);
}
export { geometry };

/**
 * Unisce i pezzi fermi di un gruppo, uno per materiale: molte meno chiamate alla scheda grafica.
 * I nodi in keep restano separati perché si muovono da soli.
 */
export function merge(group, keep = []) {
  const sets = new Map(), gone = [];
  const visit = (node, matrix) => {
    for (const o of node.children) {
      if (keep.includes(o)) continue;
      o.updateMatrix();
      const m = new Matrix4().multiplyMatrices(matrix, o.matrix);
      if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material)) {
        const key = [o.material.uuid, o.castShadow, o.receiveShadow].join();
        if (!sets.has(key)) sets.set(key, { like: o, list: [] });
        sets.get(key).list.push([o.geometry, m]);
        gone.push(o);
      }
      visit(o, m);
    }
  };
  visit(group, new Matrix4());
  for (const o of gone) o.removeFromParent();
  for (const { like, list } of sets.values()) {
    const out = { position: [], normal: [], uv: [], color: [] }, idx = [];
    let base = 0;
    for (const [geo, m] of list) {
      const g = geo.clone().applyMatrix4(m), n = g.attributes.position.count;
      for (const name of ['position', 'normal', 'uv', ...(like.material.vertexColors ? ['color'] : [])]) for (const v of g.attributes[name].array) out[name].push(v);
      if (g.index) for (const i of g.index.array) idx.push(i + base); else for (let i = 0; i < n; i++) idx.push(i + base);
      base += n;
    }
    const g = new BufferGeometry();
    for (const [name, a] of Object.entries(out)) if (a.length) g.setAttribute(name, new BufferAttribute(new Float32Array(a), name === 'uv' ? 2 : 3));
    g.setIndex(idx);
    const mesh = new Mesh(g, like.material);
    mesh.castShadow = like.castShadow;
    mesh.receiveShadow = like.receiveShadow;
    mesh.renderOrder = like.renderOrder;
    group.add(mesh);
  }
  return group;
}
