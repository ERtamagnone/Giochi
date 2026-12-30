// Le otto pedine, costruite con forme semplici. Alte circa 1, appoggiate su y = 0.
import { CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, LatheGeometry, Mesh, SphereGeometry, TorusGeometry, Vector2, Vector3 } from '../vendor/three.js';
import { rim, lit, taper } from './neon.js';
import { hex } from './looks.js';

const lathe = (points, seg = 28) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), seg);
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
const cyl = (r1, r2, h, y, mat, seg = 28) => at(new Mesh(new CylinderGeometry(r1, r2, h, seg), mat), 0, y, 0);

const glass = (color) => rim(new Color(color).lerp(new Color('#dff3ff'), 0.55), { base: 0.25, glow: 0.95, power: 1.7, rough: 0.08, transparent: true, opacity: 0.38, side: DoubleSide, depthWrite: false });
const liquid = (color) => lit(color, 0.92);

const MODELS = [
  function boccale(g, c) {
    g.add(cyl(0.26, 0.25, 0.56, 0.42, liquid(c)));
    g.add(cyl(0.31, 0.3, 0.74, 0.47, glass(c)));
    g.add(cyl(0.31, 0.32, 0.1, 0.12, rim(c, { base: 0.4 })));
    const foam = rim('#fff6df', { base: 0.92, glow: 0.3 });
    for (let i = 0; i < 9; i++) {
      const a = i / 8 * Math.PI * 2, r = i === 8 ? 0 : 0.19;
      g.add(at(new Mesh(new IcosahedronGeometry(i === 8 ? 0.16 : 0.115 + (i % 3) * 0.015, 2), foam), Math.cos(a) * r, 0.82 + (i % 2) * 0.03, Math.sin(a) * r));
    }
    const handle = new Mesh(new TorusGeometry(0.19, 0.05, 10, 24), rim(c, { base: 0.5, glow: 1.3 }));
    handle.scale.set(1, 1.15, 1);
    g.add(at(handle, 0.37, 0.46, 0));
  },
  function calice(g, c) {
    g.add(new Mesh(lathe([[0, 0.07], [0.26, 0.07], [0.27, 0.09], [0.05, 0.13], [0.035, 0.42], [0.06, 0.47], [0.2, 0.55], [0.29, 0.7], [0.28, 0.88], [0.23, 1.04]]), glass(c)));
    g.add(new Mesh(lathe([[0, 0.49], [0.1, 0.52], [0.22, 0.62], [0.265, 0.74], [0.262, 0.8], [0, 0.8]]), liquid(c)));
    g.add(cyl(0.03, 0.03, 0.34, 0.28, rim(c, { base: 0.5 }), 10));
  },
  function bottiglia(g, c) {
    g.add(new Mesh(lathe([[0, 0.06], [0.22, 0.06], [0.235, 0.09], [0.235, 0.55], [0.2, 0.66], [0.09, 0.78], [0.08, 1], [0.095, 1.01], [0.095, 1.05], [0, 1.05]]), rim(c, { base: 0.3, glow: 1.25, power: 1.6, rough: 0.12 })));
    g.add(cyl(0.243, 0.243, 0.25, 0.34, rim('#fff6df', { base: 0.85, glow: 0.25 })));
    g.add(cyl(0.247, 0.247, 0.05, 0.34, liquid(c)));
    g.add(cyl(0.1, 0.1, 0.07, 1.07, rim('#ffd36b', { base: 0.8, metal: 0.6 }), 16));
  },
  function shottino(g, c) {
    g.add(cyl(0.235, 0.18, 0.4, 0.4, liquid(c)));
    g.add(new Mesh(lathe([[0, 0.06], [0.2, 0.06], [0.21, 0.1], [0.3, 0.74], [0.27, 0.74], [0.2, 0.2], [0, 0.18]]), glass(c)));
    const lime = new Mesh(new CylinderGeometry(0.17, 0.17, 0.035, 24), rim('#b8ff5a', { base: 0.75, glow: 0.7 }));
    lime.rotation.set(Math.PI / 2, 0, 0.35);
    g.add(at(lime, 0.27, 0.77, 0));
  },
  function cocktail(g, c) {
    g.add(new Mesh(lathe([[0, 0.06], [0.27, 0.06], [0.27, 0.085], [0.035, 0.12], [0.03, 0.5], [0.4, 0.94]]), glass(c)));
    g.add(new Mesh(lathe([[0, 0.53], [0.02, 0.53], [0.31, 0.86], [0, 0.86]]), liquid(c)));
    const stick = new Mesh(new CylinderGeometry(0.014, 0.014, 0.62, 6), lit('#fff2c4'));
    stick.rotation.z = -0.62;
    g.add(at(stick, 0.12, 0.92, 0));
    g.add(at(new Mesh(new SphereGeometry(0.085, 16, 12), rim('#c6ff57', { base: 0.6 })), 0.02, 0.8, 0.02));
    g.add(at(new Mesh(new SphereGeometry(0.05, 12, 10), rim('#ff4d5e', { base: 0.9 })), 0.31, 1.18, 0));
  },
  function lattina(g, c) {
    const metal = rim('#e6edf7', { base: 0.6, glow: 0.5, metal: 0.7, rough: 0.25 });
    g.add(cyl(0.25, 0.21, 0.06, 0.09, metal));
    g.add(cyl(0.25, 0.25, 0.66, 0.45, rim(c, { base: 0.62, glow: 1 })));
    g.add(cyl(0.21, 0.25, 0.06, 0.81, metal));
    g.add(cyl(0.2, 0.2, 0.015, 0.845, metal));
    const band = new Mesh(new TorusGeometry(0.252, 0.022, 8, 36), lit('#fff'));
    band.rotation.set(Math.PI / 2, 0.42, 0);
    g.add(at(band, 0, 0.46, 0));
    const ring = new Mesh(new TorusGeometry(0.055, 0.014, 6, 16), metal);
    ring.rotation.x = -1.2;
    g.add(at(ring, 0, 0.88, 0.03));
  },
  function botte(g, c) {
    g.add(new Mesh(lathe([[0, 0.06], [0.24, 0.06], [0.31, 0.26], [0.335, 0.46], [0.31, 0.66], [0.24, 0.86], [0.21, 0.86], [0.2, 0.82], [0, 0.82]]), rim('#b4622d', { base: 0.7, glow: 0.35, rough: 0.7 })));
    for (const [y, r] of [[0.17, 0.283], [0.34, 0.327], [0.58, 0.327], [0.75, 0.283]]) {
      const hoop = new Mesh(new TorusGeometry(r, 0.022, 8, 36), lit(c));
      hoop.rotation.x = Math.PI / 2;
      g.add(at(hoop, 0, y, 0));
    }
    const tap = new Mesh(new CylinderGeometry(0.035, 0.035, 0.16, 10), rim('#ffd36b', { base: 0.8 }));
    tap.rotation.x = Math.PI / 2;
    g.add(at(tap, 0, 0.3, 0.38));
    g.add(at(new Mesh(new SphereGeometry(0.055, 12, 10), liquid(c)), 0, 0.3, 0.46));
  },
  function draghetto(g, c) {
    const skin = rim(c, { base: 0.5, glow: 1 });
    const light = rim('#fff6df', { base: 0.8, glow: 0.2 });
    g.add(new Mesh(lathe([[0, 0.05], [0.2, 0.06], [0.27, 0.18], [0.25, 0.34], [0.15, 0.52], [0, 0.56]]), skin));
    const belly = new Mesh(new SphereGeometry(0.2, 20, 14), light);
    belly.scale.set(0.8, 1.1, 0.6);
    g.add(at(belly, 0, 0.27, 0.13));
    const head = new Mesh(new SphereGeometry(0.2, 22, 16), skin);
    head.scale.set(1, 0.9, 1);
    g.add(at(head, 0, 0.68, 0.03));
    const snout = new Mesh(new SphereGeometry(0.13, 18, 12), skin);
    snout.scale.set(1.1, 0.72, 1.1);
    g.add(at(snout, 0, 0.62, 0.2));
    for (const s of [-1, 1]) {
      g.add(at(new Mesh(new SphereGeometry(0.055, 12, 10), lit('#fff')), s * 0.095, 0.75, 0.175));
      g.add(at(new Mesh(new SphereGeometry(0.028, 10, 8), lit('#120a14')), s * 0.095, 0.755, 0.222));
      g.add(at(new Mesh(new SphereGeometry(0.016, 8, 6), lit('#120a14')), s * 0.045, 0.655, 0.33));
      const horn = new Mesh(new ConeGeometry(0.045, 0.2, 10), light);
      horn.rotation.set(-0.35, 0, -s * 0.35);
      g.add(at(horn, s * 0.12, 0.9, -0.03));
      const wing = new Mesh(new ConeGeometry(0.19, 0.42, 3), rim(c, { base: 0.75, glow: 1.3 }));
      wing.scale.z = 0.16;
      wing.rotation.set(0.1, s * 0.5, -s * 1.05);
      g.add(at(wing, s * 0.32, 0.5, -0.13));
      const foot = new Mesh(new SphereGeometry(0.085, 12, 8), skin);
      foot.scale.set(1, 0.6, 1.4);
      g.add(at(foot, s * 0.14, 0.08, 0.17));
    }
    const curve = new CatmullRomCurve3([[0, 0.14, -0.18], [0.12, 0.09, -0.36], [0.32, 0.12, -0.34], [0.38, 0.24, -0.22]].map((p) => new Vector3(...p)));
    g.add(new Mesh(taper(curve, 18, 10, (t) => 0.1 * (1 - t) + 0.018), skin));
  },
];

const cache = new Map();
/** Modello pronto da mettere in scena. Le copie condividono forme e materiali. */
export function makePawn(kind, color) {
  const key = kind + ':' + color;
  if (!cache.has(key)) {
    const g = new Group();
    const c = hex(color);
    g.add(cyl(0.34, 0.37, 0.05, 0.025, rim(c, { base: 0.22 }), 36));
    const ring = new Mesh(new TorusGeometry(0.36, 0.018, 8, 48), lit(c));
    ring.rotation.x = Math.PI / 2;
    g.add(at(ring, 0, 0.045, 0));
    (MODELS[kind] || MODELS[0])(g, c);
    cache.set(key, g);
  }
  return cache.get(key).clone();
}
