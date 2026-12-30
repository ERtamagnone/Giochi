// Il dado, in osso con i numeri incisi. Il numero è già deciso: l'animazione parte da rotazioni a caso e finisce sempre sulla faccia giusta.
import { BoxGeometry, CircleGeometry, Euler, Group, Mesh, Quaternion, Vector3 } from '../vendor/three.js';
import { std, glow } from './materials.js';

const P = 0.25;
const PIPS = { 1: [[0, 0]], 2: [[-P, P], [P, -P]], 3: [[-P, P], [0, 0], [P, -P]], 4: [[-P, P], [P, P], [-P, -P], [P, -P]], 5: [[-P, P], [P, P], [0, 0], [-P, -P], [P, -P]], 6: [[-P, P], [P, P], [-P, 0], [P, 0], [-P, -P], [P, -P]] };
// Rotazione che porta davanti ogni faccia, e sua posizione sul cubo.
const FACE = { 1: [0, 0, 0], 2: [0, Math.PI / 2, 0], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0], 5: [0, -Math.PI / 2, 0], 6: [0, Math.PI, 0] };

export function makeDie() {
  const die = new Group();
  const geo = new BoxGeometry(1, 1, 1, 12, 12, 12);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const v = new Vector3(), inner = new Vector3();
  const R = 0.15;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    inner.copy(v).clampScalar(-0.5 + R, 0.5 - R);
    v.sub(inner).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
    pos.setXYZ(i, inner.x + v.x * R, inner.y + v.y * R, inner.z + v.z * R);
  }
  die.add(new Mesh(geo, std('#f3e3c0', 0.38, 0, { fog: false })));
  const dot = new CircleGeometry(0.09, 24), rim = new CircleGeometry(0.106, 24);
  const [ink, edge] = [std('#5e0f0f', 0.7, 0, { fog: false }), std('#b89a68', 0.8, 0, { fog: false })];
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const face = new Group();
    for (const [x, y] of PIPS[n]) { const a = new Mesh(rim, edge), b = new Mesh(dot, ink); a.position.set(x, y, 0.502); b.position.set(x, y - 0.006, 0.505); face.add(a, b); }
    face.rotation.set(...FACE[n]);
    die.add(face);
  }
  const holder = new Group();
  holder.halo = glow('#ffb347', 2.6, 0.35);
  holder.halo.position.z = -0.8;
  holder.add(holder.halo, die);
  holder.die = die;
  return holder;
}

const tilt = new Quaternion().setFromEuler(new Euler(0.3, -0.36, 0.06));
/** Orientamento con la faccia n verso chi guarda, un po' girata per far vedere i lati. */
export const facing = (n) => tilt.clone().multiply(new Quaternion().setFromEuler(new Euler(...FACE[n])).invert());

export function randomAxis() {
  return new Vector3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.6).normalize();
}
