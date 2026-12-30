// Le otto pedine: bevande da taverna su una base di legno con l'anello smaltato del colore scelto. Alte circa 1, appoggiate su y = 0.
import { CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3 } from '../vendor/three.js';
import { std, wood, staves, brass, iron, glass, drink, tube, merge } from './materials.js';
import { hex } from './looks.js';

const B = 0.09; // altezza della base
const lathe = (points, seg = 36) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), seg);
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
const cyl = (r1, r2, h, y, mat, seg = 32) => at(new Mesh(new CylinderGeometry(r1, r2, h, seg), mat), 0, y, 0);
const pipe = (points, r, mat, steps = 24) => new Mesh(tube(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, 12, typeof r === 'function' ? r : () => [r, r], { side: [0, 0, 1] }), mat);
/** Bevanda più scura in basso e più chiara in alto. */
function shaded(geo, low, high) {
  const p = geo.attributes.position, a = new Color(low), b = new Color(high), c = new Color();
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { c.lerpColors(a, b, (p.getY(i) - min.y) / (max.y - min.y)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', geo.attributes.position.clone());
  geo.attributes.color.array.set(col);
  const m = drink('#ffffff', 0);
  m.vertexColors = true;
  m.emissive.set(high);
  m.emissiveIntensity = 0.1;
  m.envMapIntensity = 0.35;
  return new Mesh(geo, m);
}
const clear = glass('#eaf6ff', { min: 0.04, max: 0.62 });
const thick = glass('#e4f1f8', { min: 0.05, max: 0.6 });

function label() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#efdcae'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#8c2a1c'; x.lineWidth = 6; x.strokeRect(10, 10, 492, 140);
  x.lineWidth = 2; x.strokeRect(20, 20, 472, 120);
  x.fillStyle = '#6d1c12'; x.textAlign = 'center';
  for (const cx of [128, 384]) { x.font = '700 64px Grenze, serif'; x.fillText('Drago', cx, 88); x.font = '700 24px Alegreya, serif'; x.fillText('riserva di fuoco', cx, 120); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
let sticker;

const MODELS = [
  function boccale(g) {
    g.add(shaded(lathe([[0, 0.12], [0.215, 0.12], [0.225, 0.16], [0.225, 0.62], [0, 0.62]]), '#a84a02', '#ee8f06'));
    g.add(new Mesh(lathe([[0, B], [0.27, B], [0.285, 0.13], [0.262, 0.17], [0.262, 0.74], [0.272, 0.77], [0.25, 0.775], [0.232, 0.74], [0.232, 0.14], [0, 0.12]]), thick));
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const rib = new Mesh(new SphereGeometry(0.052, 12, 10), thick); rib.scale.set(1, 3.4, 0.5); rib.rotation.y = -a + Math.PI / 2; g.add(at(rib, Math.cos(a) * 0.25, 0.4, Math.sin(a) * 0.25)); }
    const foam = std('#fff4d8', 0.95);
    g.add(cyl(0.228, 0.226, 0.17, 0.695, foam));
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.2 * Math.sqrt(i / 15); g.add(at(new Mesh(new IcosahedronGeometry(0.075 + (i % 4) * 0.012, 3), foam), Math.cos(a) * r, 0.79 + (1 - r * 4) * 0.045, Math.sin(a) * r)); }
    const drip = new Mesh(new SphereGeometry(0.042, 14, 10), foam); drip.scale.set(1, 2.6, 0.7); drip.rotation.y = 0.5;
    g.add(at(drip, 0.13, 0.69, 0.235));
    g.add(pipe([[0.24, 0.66, 0], [0.4, 0.66, 0], [0.45, 0.45, 0], [0.4, 0.25, 0], [0.24, 0.24, 0]], (t) => [0.038 + 0.012 * Math.sin(t * Math.PI), 0.032], thick));
  },
  function calice(g) {
    g.add(shaded(lathe([[0, 0.5], [0.09, 0.51], [0.19, 0.57], [0.245, 0.67], [0.248, 0.73], [0, 0.73]]), '#2c0009', '#7a0218'));
    g.add(new Mesh(lathe([[0, B], [0.22, B], [0.225, 0.1], [0.08, 0.125], [0.028, 0.17], [0.022, 0.3], [0.024, 0.42], [0.06, 0.475], [0.17, 0.53], [0.25, 0.64], [0.262, 0.76], [0.235, 0.95], [0.205, 1.05], [0.2, 1.05], [0.23, 0.94], [0.254, 0.76]]), clear));
  },
  function bottiglia(g) {
    g.add(new Mesh(lathe([[0, B], [0.19, B], [0.205, 0.115], [0.205, 0.56], [0.19, 0.64], [0.12, 0.74], [0.075, 0.8], [0.068, 0.98], [0.08, 0.985], [0.08, 1.02], [0.06, 1.025], [0, 1.025]]), std('#123d1f', 0.06, 0, { envMapIntensity: 1.8, emissive: '#0c3a18', emissiveIntensity: 0.35 })));
    sticker ??= new Mesh(new CylinderGeometry(0.208, 0.208, 0.27, 40, 1, true), std('#ffffff', 0.85, 0, { map: label() }));
    const s = sticker.clone(); s.rotation.y = 1.05;
    g.add(at(s, 0, 0.36, 0));
    g.add(new Mesh(lathe([[0.072, 0.86], [0.078, 0.9], [0.076, 0.985], [0.09, 0.99], [0.09, 1.03], [0.06, 1.045], [0, 1.045]]), std('#8f1717', 0.35)));
    g.add(cyl(0.052, 0.048, 0.09, 1.08, std('#c49a63', 0.95), 16));
  },
  function shottino(g) {
    g.add(shaded(lathe([[0, 0.26], [0.168, 0.26], [0.222, 0.6], [0, 0.6]]), '#a94c00', '#eb9a0c'));
    g.add(new Mesh(lathe([[0, B], [0.18, B], [0.19, 0.11], [0.262, 0.7], [0.256, 0.72], [0.236, 0.71], [0.18, 0.25], [0, 0.23]]), thick));
    const salt = new Mesh(new TorusGeometry(0.25, 0.017, 8, 48), std('#ffffff', 1)); salt.rotation.x = Math.PI / 2;
    g.add(at(salt, 0, 0.72, 0));
    // Spicchio di lime sul bordo.
    const lime = new Group();
    const peel = new Mesh(new CylinderGeometry(0.17, 0.17, 0.05, 32), std('#4d8f1f', 0.5));
    const pulp = new Mesh(new CylinderGeometry(0.152, 0.152, 0.054, 32), std('#cfe67a', 0.35, 0, { emissive: '#7fa02a', emissiveIntensity: 0.2 }));
    lime.add(peel, pulp);
    for (let i = 0; i < 8; i++) { const v = new Mesh(new CylinderGeometry(0.006, 0.006, 0.146, 5), std('#f4fbd8', 0.6)); const a = i / 8 * Math.PI * 2; v.rotation.set(0, 0, Math.PI / 2); const h = new Group(); h.rotation.y = a; h.add(at(v, 0.075, 0.026, 0), at(v.clone(), 0.075, -0.026, 0)); lime.add(h); }
    lime.rotation.set(Math.PI / 2, 0, 0.3);
    g.add(at(lime, 0.22, 0.79, 0.02));
  },
  function cocktail(g) {
    g.add(shaded(lathe([[0, 0.535], [0.02, 0.54], [0.285, 0.8], [0, 0.8]]), '#8f001c', '#ea3413'));
    g.add(new Mesh(lathe([[0, B], [0.22, B], [0.225, 0.102], [0.07, 0.125], [0.024, 0.17], [0.02, 0.48], [0.04, 0.52], [0.36, 0.86], [0.352, 0.868], [0.03, 0.535]]), clear));
    const stick = new Mesh(new CylinderGeometry(0.009, 0.009, 0.66, 8), brass()); stick.rotation.z = -0.85;
    g.add(at(stick, 0.1, 0.83, 0.03));
    for (const [d, c] of [[-0.03, '#7c9a35'], [0.12, '#7c9a35']]) { const o = new Mesh(new SphereGeometry(0.066, 20, 14), std(c, 0.3)); o.scale.set(1.18, 1, 1); g.add(at(o, 0.1 + d * 0.75, 0.83 + d * 0.66, 0.03)); g.add(at(new Mesh(new SphereGeometry(0.022, 10, 8), std('#c4231c', 0.4)), 0.1 + (d - 0.085) * 0.75, 0.83 + (d - 0.085) * 0.66, 0.045)); }
    const orange = new Group();
    orange.add(new Mesh(new CylinderGeometry(0.15, 0.15, 0.03, 32), std('#ee7d12', 0.5)), new Mesh(new CylinderGeometry(0.132, 0.132, 0.034, 32), std('#ffb03a', 0.35, 0, { emissive: '#e07a10', emissiveIntensity: 0.25 })));
    orange.rotation.set(Math.PI / 2, 0, 0.2);
    g.add(at(orange, -0.29, 0.93, 0));
  },
  function corno(g) {
    // Corno potorio su un piccolo sostegno di ferro.
    const line = [[-0.4, 0.62, 0], [-0.36, 0.42, 0], [-0.2, 0.29, 0], [0.02, 0.33, 0], [0.18, 0.52, 0], [0.25, 0.79, 0]];
    const c = [new Color('#1d130d'), new Color('#7a5230'), new Color('#e6cfa0')];
    const curve = new CatmullRomCurve3(line.map((p) => new Vector3(...p)));
    const horn = tube(curve, 44, 22, (t) => { const r = 0.018 + 0.172 * t ** 0.85; return [r, r]; }, { side: [0, 0, 1], tint: (t) => (t < 0.35 ? c[0].clone().lerp(c[1], t / 0.35) : c[1].clone().lerp(c[2], (t - 0.35) / 0.65)) });
    g.add(new Mesh(horn, std('#ffffff', 0.32, 0, { vertexColors: true })));
    const end = curve.getPointAt(1), dir = curve.getTangentAt(1), up = new Vector3(0, 0, 1);
    const ring = (t, r, w, m) => { const o = new Mesh(new TorusGeometry(r, w, 10, 40), m); o.position.copy(curve.getPointAt(t)); o.quaternion.setFromUnitVectors(up, curve.getTangentAt(t)); g.add(o); };
    ring(1, 0.19, 0.024, brass()); ring(0.93, 0.182, 0.012, brass()); ring(0.45, 0.112, 0.016, brass()); ring(0.06, 0.036, 0.012, brass());
    g.add(at(new Mesh(new SphereGeometry(0.04, 16, 12), brass()), -0.4, 0.64, 0));
    const foam = std('#fff4d8', 0.95);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.13 * Math.sqrt(i / 10); const b = new Mesh(new IcosahedronGeometry(0.062, 2), foam); b.position.copy(end).addScaledVector(dir, 0.012); b.position.x += Math.cos(a) * r; b.position.z += Math.sin(a) * r; b.position.y -= Math.cos(a) * r * dir.x; g.add(b); }
    for (const s of [-1, 1]) g.add(pipe([[-0.2, B, s * 0.16], [-0.1, 0.24, s * 0.09], [-0.02, 0.3, s * 0.13]], 0.016, iron(), 10), pipe([[0.18, B, s * 0.16], [0.08, 0.2, s * 0.08], [-0.02, 0.3, s * 0.13]], 0.016, iron(), 10));
    g.add(pipe([[-0.02, 0.3, -0.13], [-0.02, 0.22, 0], [-0.02, 0.3, 0.13]], 0.016, iron(), 10));
  },
  function botte(g) {
    g.add(new Mesh(lathe([[0.2, 0.8], [0.225, 0.86], [0.245, 0.855], [0.298, 0.66], [0.318, 0.475], [0.298, 0.29], [0.245, 0.1], [0, B]].reverse()), staves()));
    g.add(cyl(0.225, 0.225, 0.02, 0.815, wood()));
    for (const [y, r] of [[0.17, 0.27], [0.31, 0.303], [0.64, 0.303], [0.78, 0.27]]) { const s = y < 0.475 ? 1 : -1; g.add(cyl(r + (s > 0 ? 0.008 : -0.002), r + (s > 0 ? -0.002 : 0.008), 0.055, y, iron(), 40)); }
    const tap = new Mesh(new CylinderGeometry(0.03, 0.036, 0.17, 14), brass()); tap.rotation.x = Math.PI / 2;
    g.add(at(tap, 0, 0.27, 0.36));
    g.add(at(new Mesh(new CylinderGeometry(0.02, 0.024, 0.09, 12), brass()), 0, 0.23, 0.42));
    g.add(at(new Mesh(new CylinderGeometry(0.014, 0.014, 0.1, 10), brass()), 0, 0.32, 0.4));
    const key = new Mesh(new CylinderGeometry(0.018, 0.018, 0.13, 10), brass()); key.rotation.z = Math.PI / 2;
    g.add(at(key, 0, 0.375, 0.4));
  },
  function pozione(g) {
    g.add(shaded(lathe([[0, 0.12], [0.12, 0.13], [0.215, 0.22], [0.247, 0.35], [0.232, 0.44], [0, 0.44]]), '#1c0042', '#7414cc'));
    g.add(new Mesh(lathe([[0, B], [0.13, B], [0.225, 0.19], [0.27, 0.35], [0.235, 0.5], [0.14, 0.6], [0.075, 0.66], [0.07, 0.84], [0.095, 0.86], [0.095, 0.885], [0.06, 0.885]]), thick));
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.06 + (i % 4) * 0.04; g.add(at(new Mesh(new SphereGeometry(0.013 + (i % 3) * 0.007, 10, 8), drink('#d9a4ff', 0.8)), Math.cos(a) * r, 0.44 + (i % 3) * 0.012, Math.sin(a) * r)); }
    g.add(cyl(0.066, 0.056, 0.13, 0.91, std('#b98b55', 0.95), 18));
    for (const y of [0.7, 0.725, 0.75]) { const cord = new Mesh(new TorusGeometry(0.077, 0.013, 8, 28), std('#a4814f', 1)); cord.rotation.x = Math.PI / 2; g.add(at(cord, 0, y, 0)); }
    const tag = new Mesh(new CylinderGeometry(0.075, 0.075, 0.012, 24), std('#efdcae', 0.9)); tag.rotation.set(1.25, 0, 0);
    g.add(at(tag, 0.02, 0.6, 0.2));
  },
];

const cache = new Map();
/** Modello pronto da mettere in scena. Le copie condividono forme e materiali. */
export function makePawn(kind, color) {
  const key = kind + ':' + color;
  if (!cache.has(key)) {
    const g = new Group();
    g.add(new Mesh(lathe([[0, 0], [0.37, 0], [0.385, 0.02], [0.375, 0.05], [0.33, 0.07], [0.32, B], [0, B]], 44), wood()));
    const ring = new Mesh(new TorusGeometry(0.357, 0.036, 12, 56), std(hex(color), 0.22, 0, { emissive: hex(color), emissiveIntensity: 0.25 }));
    ring.rotation.x = Math.PI / 2;
    g.add(at(ring, 0, 0.055, 0));
    (MODELS[kind] || MODELS[0])(g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = !o.material.transparent; });
    cache.set(key, merge(g));
  }
  return cache.get(key).clone();
}
