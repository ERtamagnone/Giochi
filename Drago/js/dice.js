// Il dado. Il numero è già deciso: l'animazione parte da rotazioni a caso e finisce sempre sulla faccia giusta.
import { BoxGeometry, CircleGeometry, Euler, Group, Mesh, Quaternion, Vector3 } from '../vendor/three.js';
import { rim, lit, glow } from './neon.js';

const P = 0.25;
const PIPS = { 1: [[0, 0]], 2: [[-P, P], [P, -P]], 3: [[-P, P], [0, 0], [P, -P]], 4: [[-P, P], [P, P], [-P, -P], [P, -P]], 5: [[-P, P], [P, P], [0, 0], [-P, -P], [P, -P]], 6: [[-P, P], [P, P], [-P, 0], [P, 0], [-P, -P], [P, -P]] };
// Rotazione che porta davanti ogni faccia, e sua posizione sul cubo.
const FACE = { 1: [0, 0, 0], 2: [0, Math.PI / 2, 0], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0], 5: [0, -Math.PI / 2, 0], 6: [0, Math.PI, 0] };

export function makeDie() {
  const die = new Group();
  const geo = new BoxGeometry(1, 1, 1, 12, 12, 12);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const v = new Vector3(), inner = new Vector3();
  const R = 0.16;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    inner.copy(v).clampScalar(-0.5 + R, 0.5 - R);
    v.sub(inner).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
    pos.setXYZ(i, inner.x + v.x * R, inner.y + v.y * R, inner.z + v.z * R);
  }
  die.add(new Mesh(geo, rim('#ff2f5b', { base: 0.42, glow: 1.5, power: 1.7, rough: 0.25 })));
  const dot = new CircleGeometry(0.088, 20);
  const white = lit('#fff7e2');
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const face = new Group();
    for (const [x, y] of PIPS[n]) { const m = new Mesh(dot, white); m.position.set(x, y, 0.503); face.add(m); }
    face.rotation.set(...FACE[n]);
    die.add(face);
  }
  const holder = new Group();
  holder.halo = glow('#ff2f5b', 2.6, 0.35);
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
