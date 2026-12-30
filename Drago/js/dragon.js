// Il drago al centro del tabellone: corpo a spirale, ali e dettagli al neon.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from '../vendor/three.js';
import { rim, lit, glow, neonTube, taper } from './neon.js';

const GREEN = '#39ff9c';
const RED = '#ff2f5b';
const GOLD = '#ffc53a';

function wing(side) {
  const g = new Group();
  // Dita dell'ala, dalla spalla verso l'esterno.
  const elbow = [0.62, 0.62, -0.1];
  const tips = [[1.75, 1.02, -0.42], [1.72, 0.36, -0.5], [1.36, -0.12, -0.42], [0.82, -0.28, -0.22]];
  g.add(neonTube([[0, 0, 0], [0.3, 0.42, -0.02], elbow], RED, 0.03, 14));
  for (const t of tips) g.add(neonTube([elbow, [(elbow[0] + t[0]) / 2, (elbow[1] + t[1]) / 2 + 0.1, (elbow[2] + t[2]) / 2], t], RED, 0.018, 14));
  // Membrana: triangoli fra un dito e l'altro, con il bordo rientrato.
  const pos = [];
  const mid = (a, b) => [0, 1, 2].map((i) => (a[i] + b[i]) / 2 * 0.86 + elbow[i] * 0.14);
  const edge = [...tips, [0.08, -0.3, 0]];
  for (let i = 0; i < edge.length - 1; i++) { const m = mid(edge[i], edge[i + 1]); pos.push(...elbow, ...edge[i], ...m, ...elbow, ...m, ...edge[i + 1]); }
  pos.push(...elbow, ...edge.at(-1), 0, 0, 0);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.computeVertexNormals();
  g.add(new Mesh(geo, new MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })));
  g.scale.x = side;
  return g;
}

function head() {
  const g = new Group();
  const skin = rim('#12e07c', { base: 0.1, glow: 1.2, power: 1.6, rough: 0.5 });
  const part = (geo, mat, p, s = [1, 1, 1], r = [0, 0, 0]) => { const m = new Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); g.add(m); return m; };
  const ball = new SphereGeometry(0.2, 22, 16);
  part(ball, skin, [0, 0, 0], [1, 0.9, 1.15]);
  part(ball, skin, [0, 0.02, 0.27], [0.72, 0.5, 1.15]);      // muso
  g.jaw = new Group();
  const jaw = new Mesh(ball, skin);
  jaw.scale.set(0.6, 0.26, 1.1);
  jaw.position.set(0, -0.02, 0.25);
  g.jaw.add(jaw);
  g.jaw.position.set(0, -0.09, -0.02);
  const throat = glow('#ff7424', 0.42, 0.55);
  throat.position.set(0, 0.01, 0.3);
  g.jaw.add(throat);
  g.add(g.jaw);
  const tooth = new ConeGeometry(0.018, 0.075, 6);
  const bone = lit('#fff7e2');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) part(tooth, bone, [s * (0.115 - i * 0.014), -0.07, 0.26 + i * 0.062], [1, 1, 1], [Math.PI, 0, 0]);
    part(new SphereGeometry(0.045, 12, 10), lit(GOLD), [s * 0.13, 0.09, 0.15], [0.8, 1, 1.2]);
    part(new SphereGeometry(0.02, 8, 6), lit('#1a0508'), [s * 0.155, 0.095, 0.185], [0.7, 1.7, 0.7]);
    part(new SphereGeometry(0.028, 8, 6), lit(RED), [s * 0.055, 0.08, 0.46]);
    g.add(neonTube([[s * 0.11, 0.13, -0.02], [s * 0.2, 0.3, -0.14], [s * 0.19, 0.44, -0.34], [s * 0.26, 0.56, -0.44]], GOLD, 0.024, 16));
    g.add(neonTube([[s * 0.16, -0.02, -0.02], [s * 0.3, 0.04, -0.14], [s * 0.36, 0.0, -0.28]], RED, 0.016, 10));
    g.add(neonTube([[s * 0.09, 0.0, 0.42], [s * 0.24, -0.06, 0.5], [s * 0.36, 0.05, 0.4], [s * 0.46, 0.02, 0.46]], GOLD, 0.01, 14)); // baffi
  }
  const e = glow(GOLD, 0.9, 0.3);
  e.position.set(0, 0.08, 0.2);
  g.add(e);
  return g;
}

export function makeDragon() {
  const g = new Group();
  const points = [];
  for (let i = 0; i <= 26; i++) { // coda arrotolata sul piedistallo
    const t = i / 26, a = -0.6 + t * Math.PI * 3.1;
    const r = 0.44 - t * 0.12;
    points.push(new Vector3(Math.cos(a) * r, 0.07 + t * 0.62, Math.sin(a) * r));
  }
  for (const p of [[0.1, 0.98, -0.3], [0.08, 1.32, -0.24], [0.02, 1.66, -0.02], [0, 1.95, 0.06], [0, 2.2, 0.02], [0, 2.38, 0.14]]) points.push(new Vector3(...p));
  const curve = new CatmullRomCurve3(points);
  const width = (t) => (t < 0.62 ? 0.03 + 0.15 * Math.sin(t / 0.62 * Math.PI / 2) : 0.18 - 0.07 * ((t - 0.62) / 0.38));
  g.add(new Mesh(taper(curve, 150, 14, width), rim('#12e07c', { base: 0.05, glow: 1.25, power: 1.5, rough: 0.55 })));

  // Cresta: spine al neon rivolte verso l'esterno.
  const spike = new ConeGeometry(0.032, 0.13, 6);
  const red = lit(RED);
  const p = new Vector3(), q = new Vector3(), up = new Vector3(0, 1, 0);
  for (let i = 0; i < 46; i++) {
    const t = 0.05 + i / 46 * 0.92;
    curve.getPointAt(t, p);
    q.set(p.x, 0, p.z).normalize();
    if (t > 0.66) q.set(0, 0.25, -1).normalize(); else q.y = 0.35;
    q.normalize();
    const m = new Mesh(spike, red);
    m.position.copy(p).addScaledVector(q, width(t) + 0.035);
    m.quaternion.setFromUnitVectors(up, q);
    m.scale.setScalar(0.55 + width(t) * 3.4);
    g.add(m);
  }
  g.head = head();
  g.head.position.set(0, 2.42, 0.2);
  g.head.scale.setScalar(1.15);
  g.add(g.head);
  g.wings = [-1, 1].map((s) => { const w = wing(s); w.position.set(s * 0.1, 1.42, -0.2); g.add(w); return w; });
  g.light = glow(GREEN, 4.6, 0.2);
  g.light.position.set(0, 1.3, -0.4);
  g.add(g.light);

  /** t in secondi; rage da 0 a 1 quando sputa fuoco. */
  g.animate = (t, rage = 0) => {
    const b = Math.sin(t * 1.4);
    g.head.rotation.set(b * 0.06 - rage * 0.12, Math.sin(t * 0.7) * 0.35 * (1 - rage), Math.sin(t * 0.9) * 0.05);
    g.head.position.y = 2.42 + b * 0.02;
    g.head.jaw.rotation.x = 0.1 + Math.max(0, Math.sin(t * 0.5)) * 0.1 + rage * 0.26;
    const flap = Math.sin(t * (1.6 + rage * 5)) * (0.16 + rage * 0.2);
    g.wings[0].rotation.set(0, flap, -flap * 0.6);
    g.wings[1].rotation.set(0, -flap, flap * 0.6);
    g.light.material.opacity = 0.17 + b * 0.04 + rage * 0.2;
  };
  return g;
}
