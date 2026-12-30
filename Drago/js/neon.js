// Materiali e bagliori al neon. Il bagliore è finto (immagini sfumate sommate allo sfondo): costa poco anche sui telefoni vecchi.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sprite, SpriteMaterial, SRGBColorSpace, TubeGeometry, CatmullRomCurve3, Vector3 } from '../vendor/three.js';

/** Materiale con il bordo acceso, come una sagoma illuminata da dietro. */
export function rim(color, { base = 0.16, glow = 1.1, power = 2.2, rough = 0.35, metal = 0.1, ...more } = {}) {
  const c = new Color(color);
  const m = new MeshStandardMaterial({ color: c.clone().multiplyScalar(base), roughness: rough, metalness: metal, ...more });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: c.clone().multiplyScalar(glow) };
    s.uniforms.uPower = { value: power };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uPower;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRim * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), uPower);');
  };
  m.customProgramCacheKey = () => 'rim';
  return m;
}

export const lit = (color, k = 1) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), toneMapped: false });

let dot;
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.45)');
  g.addColorStop(0.6, 'rgba(255,255,255,.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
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

/** Tubo al neon: anima chiara e alone colorato intorno. */
export function neonTube(points, color, radius = 0.02, steps = 40) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const core = new Mesh(new TubeGeometry(curve, steps, radius, 6), lit(new Color(color).lerp(new Color('#fff'), 0.45)));
  const halo = new Mesh(new TubeGeometry(curve, steps, radius * 2.6, 8), new MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  core.add(halo);
  return core;
}

/** Tubo con raggio variabile lungo la curva: r(t) con t da 0 a 1. */
export function taper(curve, steps, sides, r) {
  const { normals, binormals } = curve.computeFrenetFrames(steps, false);
  const pos = [], nor = [], idx = [];
  const p = new Vector3(), n = new Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, p);
    const radius = r(i / steps);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2;
      n.copy(normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a)).normalize();
      pos.push(p.x + n.x * radius, p.y + n.y * radius, p.z + n.z * radius);
      nor.push(n.x, n.y, n.z);
      if (i < steps && j < sides) { const a0 = i * (sides + 1) + j, b0 = a0 + sides + 1; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}
