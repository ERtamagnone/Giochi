// La scena 3D: tabellone, pedine, dado, drago, telecamera e animazioni.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, DirectionalLight, FogExp2, Group, HemisphereLight,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NoToneMapping, PerspectiveCamera, Points, PointsMaterial, Quaternion, Raycaster, Scene, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three.js';
import { PLACES, LAST, COLS, ROWS, kindOf } from './board.js';
import { hex } from './looks.js';
import { glow, dotTexture, lit, neonTube } from './neon.js';
import { makePawn } from './pawns.js';
import { makeDie, facing, randomAxis } from './dice.js';
import { makeDragon } from './dragon.js';
import { play as sound } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TINT = { start: '#ffc53a', dragon: '#39ff9c', rest: '#7f8aa8', move: '#28d9ff', dice: '#9dff3c', me: '#ff3d63', others: '#ffae1f', free: '#f4f1ff' };
const CELL = 224; // pixel di ogni casella nell'immagine del tabellone
const BASE = -0.75;
const heightOf = (i) => 0.1 + i * 0.034;
const spot = (i) => new Vector3(PLACES[i][0] - (COLS - 1) / 2, heightOf(i), (ROWS - 1) / 2 - PLACES[i][1]);
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- Immagine delle caselle ---------- */

function wrap(x, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (x.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function paintCell(x, cell, i, px, py) {
  const kind = kindOf(cell, i);
  const color = TINT[kind];
  const big = kind === 'rest' || kind === 'start' || kind === 'dragon';
  x.save();
  x.translate(px, py);
  x.beginPath();
  x.rect(0, 0, CELL, CELL);
  x.clip();
  x.fillStyle = '#0d1020';
  x.fillRect(0, 0, CELL, CELL);
  const g = x.createRadialGradient(CELL / 2, CELL / 2, 10, CELL / 2, CELL / 2, CELL * 0.72);
  g.addColorStop(0, color + '00');
  g.addColorStop(1, color + (kind === 'rest' ? '22' : '4d'));
  x.fillStyle = g;
  x.fillRect(0, 0, CELL, CELL);
  x.strokeStyle = color;
  x.shadowColor = color;
  x.shadowBlur = 16;
  x.lineWidth = kind === 'rest' ? 2.5 : 5;
  x.beginPath();
  x.roundRect(11, 11, CELL - 22, CELL - 22, 20);
  x.stroke();
  x.shadowBlur = 0;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (big) {
    x.fillStyle = kind === 'rest' ? '#c9d0e6' : color;
    x.shadowColor = color;
    x.shadowBlur = kind === 'rest' ? 0 : 18;
    if (kind === 'dragon') { x.font = '60px TiltNeon, sans-serif'; x.fillText('SEI UN', CELL / 2, 80); x.fillText('DRAGO', CELL / 2, 146); } else {
      x.font = `${kind === 'rest' ? 96 : 66}px TiltNeon, sans-serif`;
      x.fillText(kind === 'rest' ? i : 'START', CELL / 2, CELL / 2 + 4);
    }
  } else {
    x.fillStyle = color;
    x.font = '46px TiltNeon, sans-serif';
    x.fillText(i, CELL / 2, 46);
    let size = 31, lines;
    do { x.font = `600 ${size}px Bricolage, sans-serif`; lines = wrap(x, cell.t, CELL - 40); size--; } while (size > 13 && (lines.length * (size + 1) * 1.12 > 134 || lines.some((l) => x.measureText(l).width > CELL - 34)));
    x.fillStyle = '#fff';
    const lh = (size + 1) * 1.12;
    lines.forEach((l, k) => x.fillText(l, CELL / 2, 142 + (k - (lines.length - 1) / 2) * lh));
  }
  x.restore();
}

/** Piano delle caselle e colonnine sotto, ciascuno in una sola forma per disegnarli in un colpo. */
function buildBoard() {
  const S = 0.485, top = { p: [], u: [], x: [] }, side = { p: [], c: [], x: [] };
  for (let i = 0; i <= LAST; i++) {
    const { x, y, z } = spot(i);
    const [cx, cy] = [i % COLS, Math.floor(i / COLS)];
    const k = i * 4;
    top.p.push(x - S, y, z + S, x + S, y, z + S, x + S, y, z - S, x - S, y, z - S);
    const [u0, u1, v0, v1] = [cx / COLS, (cx + 1) / COLS, 1 - (cy + 1) / ROWS, 1 - cy / ROWS];
    top.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
    top.x.push(k, k + 1, k + 2, k, k + 2, k + 3);
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {
      const n = side.p.length / 3;
      const low = Math.max(BASE, y - 0.95);
      side.p.push(x + ax * S, low, z + az * S, x + bx * S, low, z + bz * S, x + bx * S, y, z + bz * S, x + ax * S, y, z + az * S);
      side.x.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const make = (d) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(d.p), 3));
    if (d.u) g.setAttribute('uv', new BufferAttribute(new Float32Array(d.u), 2));
    if (!d.u) g.setAttribute('color', new BufferAttribute(new Float32Array(d.p.length), 3));
    g.setIndex(d.x);
    return g;
  };
  return { top: make(top), side: make(side) };
}

/* ---------- Scena ---------- */

export function createStage(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NoToneMapping;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const scene = new Scene();
  scene.background = new Color('#07080f');
  scene.fog = new FogExp2('#07080f', 0.022);
  const camera = new PerspectiveCamera(42, 1, 0.1, 90);
  scene.add(camera);
  scene.add(new HemisphereLight('#dfe8ff', '#3a1830', 2.1));
  const sun = new DirectionalLight('#fff', 1.8);
  sun.position.set(3, 8, 5);
  scene.add(sun);

  // Bancone lucido e luci del locale.
  const paint = (size, fn) => { const c = document.createElement('canvas'); c.width = c.height = size; fn(c.getContext('2d'), size); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; };
  const floor = new Mesh(new CircleGeometry(26, 48), new MeshBasicMaterial({ map: paint(512, (x, s) => {
    x.fillStyle = '#07080f'; x.fillRect(0, 0, s, s);
    for (const [cx, cy, r, c] of [[0.5, 0.5, 0.3, '#ff2f5b3a'], [0.36, 0.6, 0.24, '#28d9ff22'], [0.64, 0.4, 0.24, '#39ff9c1e'], [0.6, 0.64, 0.2, '#ffae1f1e']]) {
      const g = x.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, r * s);
      g.addColorStop(0, c); g.addColorStop(1, c.slice(0, 7) + '00');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }
  }) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = BASE - 0.02;
  scene.add(floor);
  const room = new Group();
  const lights = ['#ff2f5b', '#28d9ff', '#ffae1f', '#39ff9c', '#ff7424'];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, r = 13 + (i * 7 % 11);
    const s = glow(lights[i % 5], 0.7 + (i * 5 % 7) * 0.32, 0.2 + (i % 4) * 0.06);
    s.position.set(Math.cos(a) * r, 0.4 + (i * 11 % 17) * 0.55, Math.sin(a) * r);
    room.add(s);
  }
  scene.add(room);
  // Cornice al neon attorno al tabellone.
  const [hw, hd, y0] = [COLS / 2 + 0.28, ROWS / 2 + 0.28, BASE + 0.06];
  for (const [a, b, c] of [[[-hw, y0, hd], [hw, y0, hd], '#ff2f5b'], [[hw, y0, hd], [hw, y0, -hd], '#28d9ff'], [[hw, y0, -hd], [-hw, y0, -hd], '#ff2f5b'], [[-hw, y0, -hd], [-hw, y0, hd], '#28d9ff']]) scene.add(neonTube([a, b], c, 0.035, 1));

  const { top, side } = buildBoard();
  const atlas = document.createElement('canvas');
  atlas.width = COLS * CELL;
  atlas.height = ROWS * CELL;
  const atlasMap = new CanvasTexture(atlas);
  atlasMap.colorSpace = SRGBColorSpace;
  atlasMap.minFilter = LinearMipmapLinearFilter;
  atlasMap.magFilter = LinearFilter;
  atlasMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const table = new Group();
  table.add(new Mesh(top, new MeshBasicMaterial({ map: atlasMap })), new Mesh(side, new MeshBasicMaterial({ vertexColors: true })));
  scene.add(table);
  let painted = [];
  function setBoard(cells) {
    const x = atlas.getContext('2d');
    const colors = side.attributes.color;
    const hot = new Color(), dark = new Color();
    let changed = false;
    for (let i = 0; i <= LAST; i++) {
      const key = JSON.stringify(cells[i]);
      if (painted[i] === key) continue;
      painted[i] = key;
      changed = true;
      paintCell(x, cells[i], i, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
      hot.set(TINT[kindOf(cells[i], i)]).multiplyScalar(0.2);
      dark.copy(hot).multiplyScalar(0.02);
      for (let f = 0; f < 4; f++) for (let v = 0; v < 4; v++) { const c = v < 2 ? dark : hot; colors.setXYZ(i * 16 + f * 4 + v, c.r, c.g, c.b); }
    }
    if (changed) { atlasMap.needsUpdate = colors.needsUpdate = true; poke(); }
  }

  const dragon = makeDragon();
  dragon.position.copy(spot(LAST));
  dragon.scale.setScalar(1.05);
  scene.add(dragon);

  /* ---------- Scintille: gocce, coriandoli e fuoco ---------- */
  const MAXP = 420;
  const sparks = { p: new Float32Array(MAXP * 3), c: new Float32Array(MAXP * 3), v: [], next: 0, live: 0 };
  const sparkGeo = new BufferGeometry();
  sparkGeo.setAttribute('position', new BufferAttribute(sparks.p, 3));
  sparkGeo.setAttribute('color', new BufferAttribute(sparks.c, 3));
  sparks.p.fill(-99);
  const cloud = new Points(sparkGeo, new PointsMaterial({ size: 0.42, map: dotTexture(), vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  cloud.frustumCulled = false;
  scene.add(cloud);
  const tmp = new Color();
  function spark(pos, vel, color, life, gravity) {
    const i = sparks.next;
    sparks.next = (i + 1) % MAXP;
    sparks.v[i] = { x: vel[0], y: vel[1], z: vel[2], life, left: life, g: gravity, color };
    sparks.p.set([pos.x, pos.y, pos.z], i * 3);
  }
  function burst(pos, color, n = 22, power = 2) {
    if (calm.matches) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random() * power * 0.6; spark(pos, [Math.cos(a) * r, power * (0.6 + Math.random() * 0.7), Math.sin(a) * r], color, 0.7 + Math.random() * 0.5, 6); }
  }
  function moveSparks(dt) {
    sparks.live = 0;
    for (let i = 0; i < MAXP; i++) {
      const s = sparks.v[i];
      if (!s) continue;
      s.left -= dt;
      if (s.left <= 0) { sparks.v[i] = null; sparks.p[i * 3 + 1] = -99; sparks.c.fill(0, i * 3, i * 3 + 3); continue; }
      sparks.live++;
      s.y -= s.g * dt;
      sparks.p[i * 3] += s.x * dt; sparks.p[i * 3 + 1] += s.y * dt; sparks.p[i * 3 + 2] += s.z * dt;
      tmp.set(s.color).multiplyScalar(s.left / s.life);
      sparks.c.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true;
  }

  /* ---------- Pedine ---------- */
  let pawns = []; // { root, model, pos, kind, color, out }
  const arrow = new Group();
  const cone = new Mesh(new ConeGeometry(0.13, 0.24, 4), lit('#fff'));
  cone.rotation.x = Math.PI;
  arrow.add(cone, glow('#ffffff', 0.9, 0.35));
  const halo = new Mesh(new TorusGeometry(0.43, 0.02, 8, 48), lit('#fff'));
  halo.rotation.x = Math.PI / 2;
  arrow.visible = halo.visible = false;
  scene.add(arrow, halo);
  let active = -1;

  /** Posto di ogni pedina quando più di una è sulla stessa casella. */
  function layout() {
    const by = new Map();
    pawns.forEach((p, i) => { if (!p.out) by.set(p.pos, [...(by.get(p.pos) || []), i]); });
    for (const [cell, list] of by) {
      const n = list.length;
      const size = n === 1 ? 0.8 : n <= 3 ? 0.62 : n <= 6 ? 0.5 : 0.42;
      const r = n === 1 ? 0 : n <= 3 ? 0.23 : n <= 6 ? 0.29 : 0.33;
      list.forEach((i, k) => {
        const a = k / n * Math.PI * 2 + 0.5;
        const p = pawns[i];
        p.home = spot(cell).add(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        if (cell === LAST) p.home.add(new Vector3(0.1, 0, 0.62));
        p.size = size;
      });
    }
  }
  function settle(instant) {
    layout();
    for (const p of pawns) {
      p.root.visible = !p.out;
      if (p.busy || p.out) continue;
      if (instant) { p.root.position.copy(p.home); p.root.scale.setScalar(p.size); } else {
        const from = p.root.position.clone(), s0 = p.root.scale.x;
        if (from.distanceTo(p.home) < 0.001 && s0 === p.size) continue;
        tween(260, (t) => { if (p.busy) return; p.root.position.lerpVectors(from, p.home, easeOut(t)); p.root.scale.setScalar(s0 + (p.size - s0) * t); });
      }
    }
    poke();
  }
  /** Allinea le pedine allo stato, senza animazioni. */
  function setPlayers(players) {
    pawns.slice(players.length).forEach((p) => scene.remove(p.root));
    pawns.length = Math.min(pawns.length, players.length);
    players.forEach((pl, i) => {
      let p = pawns[i];
      if (!p || p.kind !== pl.pawn || p.color !== pl.color) {
        if (p) scene.remove(p.root);
        const root = new Group();
        const model = makePawn(pl.pawn, pl.color);
        const light = glow(hex(pl.color), 1.9, 0.32);
        light.position.y = 0.2;
        root.add(model, light);
        scene.add(root);
        p = pawns[i] = { root, model, kind: pl.pawn, color: pl.color };
      }
      p.pos = pl.pos;
      p.out = !!pl.out;
    });
    settle(true);
  }
  function setActive(i) {
    active = i;
    arrow.visible = halo.visible = i >= 0 && !!pawns[i];
    if (arrow.visible) { const c = hex(pawns[i].color); cone.material.color.set(c); halo.material.color.set(c); }
    poke();
  }

  /* ---------- Dado ---------- */
  const die = makeDie();
  die.scale.setScalar(0.42);
  die.visible = false;
  camera.add(die);
  let dieReady = false;
  let dieSpin = 0;
  function setDie(shown, ready) { die.visible = shown; dieReady = ready; if (!shown) die.halo.material.opacity = 0; poke(); }
  die.die.quaternion.copy(facing(6));

  /* ---------- Animazioni a tempo ---------- */
  const tweens = new Set();
  const FAST = () => (calm.matches ? 0.01 : 1);
  function tween(ms, step) {
    poke();
    return new Promise((done) => tweens.add({ ms: Math.max(1, ms * FAST()), at: 0, step, done }));
  }
  const wait = (ms) => tween(ms, () => {});

  async function rollDie(n) {
    die.visible = true;
    dieReady = false;
    sound('dice');
    const end = facing(n), axis = randomAxis(), q = new Quaternion();
    const [y, spin] = [die.base.y, 16 + Math.random() * 6];
    await tween(1050, (t) => {
      const e = 1 - (1 - t) ** 2.6;
      q.setFromAxisAngle(axis, (1 - e) * spin);
      die.die.quaternion.copy(end).multiply(q);
      die.position.y = y + Math.abs(Math.sin(t * Math.PI * 2.5)) * 0.62 * (1 - t) ** 1.2;
      die.die.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.25);
    });
    die.position.y = y;
    die.die.quaternion.copy(end);
    navigator.vibrate?.(35);
    await wait(380);
  }

  async function walk(i, from, path) {
    const p = pawns[i];
    if (!p) return;
    p.busy = true;
    follow(i, true);
    const a = new Vector3(), b = new Vector3();
    let at = p.root.position.clone();
    const s0 = p.root.scale.x;
    for (const [k, cell] of path.entries()) {
      a.copy(at);
      b.copy(spot(cell));
      if (cell === LAST) b.add(new Vector3(0.1, 0, 0.62));
      await tween(270, (t) => {
        p.root.position.lerpVectors(a, b, easeInOut(t));
        p.root.position.y += Math.sin(t * Math.PI) * 0.55;
        const s = k === 0 ? s0 + (0.8 - s0) * t : 0.8;
        const squash = t > 0.88 ? 1 - (t - 0.88) * 1.4 : 1;
        p.root.scale.set(s / Math.sqrt(squash), s * squash, s / Math.sqrt(squash));
      });
      sound('hop', 0, 1 + k * 0.06);
      at = b.clone();
      p.root.scale.setScalar(0.8);
    }
    p.pos = path.at(-1) ?? from;
    p.busy = false;
    settle(false);
    await wait(260);
  }

  async function fly(i, to) {
    const p = pawns[i];
    if (!p) return;
    p.busy = true;
    follow(i, true);
    sound('fly');
    const a = p.root.position.clone(), b = spot(to);
    const high = 1.4 + a.distanceTo(b) * 0.22, s0 = p.root.scale.x;
    await tween(950, (t) => {
      const e = easeInOut(t);
      p.root.position.lerpVectors(a, b, e);
      p.root.position.y += Math.sin(e * Math.PI) * high;
      p.root.rotation.y = e * Math.PI * 4;
      p.root.scale.setScalar(s0 + (0.8 - s0) * e);
      if (!calm.matches && Math.random() < 0.6) spark(p.root.position, [0, 0.2, 0], hex(p.color), 0.6, 0.5);
    });
    p.root.rotation.y = 0;
    p.pos = to;
    p.busy = false;
    settle(false);
    await wait(200);
  }

  async function drink(list) {
    sound('clink');
    await Promise.all(list.map(async ([i], k) => {
      const p = pawns[i];
      if (!p || p.out) return;
      await wait(k * 70);
      await tween(620, (t) => { p.model.rotation.z = Math.sin(t * Math.PI) * 0.85; p.model.position.y = Math.sin(t * Math.PI) * 0.35; if (t > 0.45 && !p.splash) { p.splash = true; burst(p.root.position.clone().setY(p.root.position.y + 0.9), hex(p.color)); } });
      p.splash = false;
      p.model.rotation.z = p.model.position.y = 0;
    }));
  }

  let rage = 0;
  async function win(i) {
    const p = pawns[i];
    goal.mode = 'end';
    sound('roar');
    navigator.vibrate?.([80, 60, 200]);
    const mouth = new Vector3(), dir = new Vector3();
    await tween(2600, (t) => {
      rage = Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.5 || 0;
      if (calm.matches || t < 0.12 || t > 0.86) return;
      dragon.head.localToWorld(mouth.set(0, -0.04, 0.5));
      dir.set(0, 0.1, 1).transformDirection(dragon.head.matrixWorld);
      for (let k = 0; k < 7; k++) {
        const s = 2.6 + Math.random() * 1.8;
        spark(mouth, [dir.x * s + (Math.random() - 0.5) * 0.9, dir.y * s + Math.random() * 0.9, dir.z * s + (Math.random() - 0.5) * 0.9], ['#ffc53a', '#ff7424', '#ff2f5b', '#fff2c4'][k % 4], 0.7 + Math.random() * 0.4, -0.3);
      }
    });
    rage = 0;
    if (p) for (let k = 0; k < 4; k++) { burst(p.root.position.clone().setY(p.root.position.y + 0.6 + k * 0.3), k % 2 ? '#ffc53a' : hex(p.color), 30, 3.2); await wait(220); }
    sound('win');
  }

  /* ---------- Telecamera ---------- */
  const goal = { mode: 'home', yaw: 0, pitch: 0.9, zoom: 1, target: new Vector3(), dist: 9 };
  const cam = { yaw: 0, pitch: 0.5, dist: 11, target: new Vector3(0, 2, 0) };
  const inset = { top: 0, bottom: 0 };
  let [w, h] = [1, 1];
  let followed = -1;

  function follow(i, snap = false) { followed = i; if (snap && goal.mode === 'top') goal.mode = 'game'; poke(); }
  function setMode(mode) {
    if (goal.mode === mode) return;
    goal.mode = mode;
    if (mode === 'game') { goal.pitch = 0.95; goal.zoom = 1; goal.yaw = 0; }
    if (mode === 'top') { goal.zoom = 1; goal.yaw = 0; goal.pitch = 1.32; }
    if (mode === 'home' || mode === 'end') { goal.zoom = 1; goal.yaw = Math.round(cam.yaw / 6.283) * 6.283; }
    poke();
  }
  function aim(time) {
    const free = Math.max(160, h - inset.top - inset.bottom);
    const half = Math.tan(camera.fov * Math.PI / 360);
    const fit = (width, height) => Math.max(width * h / (2 * half * w), height * h / (2 * half * free));
    if (goal.mode === 'home') {
      goal.target.set(0, 3.75, 0); goal.dist = fit(4.5, 4.7); goal.pitch = 0.12; goal.yaw = calm.matches ? 0 : Math.sin(time * 0.25) * 0.45;
    } else if (goal.mode === 'end') {
      goal.target.set(0, 3.8, 0); goal.dist = fit(4.4, 4.2); goal.pitch = 0.16; goal.yaw = calm.matches ? 0 : Math.sin(time * 0.2) * 0.35;
    } else if (goal.mode === 'top') {
      goal.target.set(0, 0.8, 0.1); goal.dist = fit(COLS + 0.9, ROWS + 1.4) * goal.zoom;
    } else {
      const p = pawns[followed];
      goal.dist = fit(3.7, 4.1) * goal.zoom;
      if (p) goal.target.copy(p.root.position).setY(p.root.position.y * 0.55 + (p.home?.y ?? 0) * 0.45 + 0.35);
      // Vicino ai bordi la vista resta sul tabellone.
      const side = Math.min(COLS / 2, goal.dist * half * w / h * 0.92);
      goal.target.x = clamp(goal.target.x, side - COLS / 2 - 0.4, COLS / 2 + 0.4 - side);
      goal.target.z = clamp(goal.target.z, -2.6, 2.3);
    }
  }
  function moveCamera(dt, time) {
    aim(time);
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * (dragging ? 18 : 3.6));
    let moving = 0;
    for (const f of ['yaw', 'pitch', 'dist']) { const d = goal[f] - cam[f]; moving += Math.abs(d); cam[f] += d * k; }
    moving += cam.target.distanceTo(goal.target);
    cam.target.lerp(goal.target, k);
    const c = Math.cos(cam.pitch);
    camera.position.set(cam.target.x + Math.sin(cam.yaw) * c * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * c * cam.dist);
    camera.lookAt(cam.target);
    return moving > 0.01 && playing(); // all'inizio e alla fine la vista ondeggia sempre: decide il tempo di riposo
  }
  function resize() {
    w = canvas.clientWidth || 1;
    h = canvas.clientHeight || 1;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Il centro dell'immagine sta nel mezzo dello spazio lasciato libero dai pannelli.
    camera.setViewOffset(w, h, 0, Math.round((inset.bottom - inset.top) / 2), w, h);
    camera.updateProjectionMatrix();
    const half = Math.tan(camera.fov * Math.PI / 360) * 4;
    const middle = (inset.top + h - inset.bottom) / 2;
    die.base = new Vector3(0, -((h - inset.bottom - Math.min(74, h * 0.1)) - middle) / (h / 2) * half, -4);
    die.scale.setScalar(clamp(74 / h * 2 * half, 0.2, 0.75));
    die.position.copy(die.base);
    poke();
  }
  /** Spazio coperto dai pannelli in alto e in basso, in pixel. */
  function setInsets(t, b) { if (Math.abs(t - inset.top) < 2 && Math.abs(b - inset.bottom) < 2) return; inset.top = t; inset.bottom = b; resize(); }

  /* ---------- Gesti ---------- */
  const fingers = new Map();
  let dragging = false, moved = 0, pinch = 0, onDie = null;
  const ray = new Raycaster();
  const playing = () => goal.mode === 'game' || goal.mode === 'top';
  canvas.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; pinch = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* dito già alzato */ } });
  canvas.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const [dx, dy] = [e.clientX - old[0], e.clientY - old[1]];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (!playing() || moved < 6) return;
    dragging = true;
    if (fingers.size === 1) {
      goal.yaw -= dx * 0.007;
      goal.pitch = clamp(goal.pitch + dy * 0.005, 0.25, 1.45);
    } else {
      const [a, b] = [...fingers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) goal.zoom = clamp(goal.zoom * pinch / d, 0.4, 2.6);
      pinch = d;
    }
    poke();
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    pinch = 0;
    if (fingers.size) return;
    dragging = false;
    if (e.type === 'pointerup' && moved < 8 && dieReady && die.visible) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
      if (ray.intersectObject(die.die.children[0]).length) onDie?.();
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { if (!playing()) return; e.preventDefault(); goal.zoom = clamp(goal.zoom * Math.exp(e.deltaY * 0.0012), 0.4, 2.6); poke(); }, { passive: false });

  /* ---------- Ciclo di disegno: si ferma quando nulla si muove ---------- */
  const IDLE_MS = 20000;
  let last = 0, frame = 0, awake = 0, time = 0, slow = 0, lost = false, drawn = 0;
  function poke() { awake = performance.now(); if (!frame && !document.hidden && !lost) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    frame = 0;
    if (document.hidden || lost) return;
    const busy = tweens.size > 0 || dragging || sparks.live > 0;
    // A riposo bastano 30 immagini al secondo.
    if (!busy && last && now - last < 30 && now - awake > 1500) { frame = requestAnimationFrame(tick); return; }
    const gap = last ? now - last : 16;
    const dt = Math.min(gap, 60) / 1000;
    last = now;
    time += dt;
    for (const t of tweens) { t.at += Math.min(gap, 100); const k = Math.min(1, t.at / t.ms); t.step(k); if (k === 1) { tweens.delete(t); t.done(); } }
    moveSparks(dt);
    const moving = moveCamera(dt, time);
    dragon.animate(calm.matches ? 0 : time, rage);
    if (arrow.visible) {
      const p = pawns[active];
      if (p) {
        arrow.position.copy(p.root.position); arrow.position.y += p.root.scale.x * 1.25 + 0.3 + Math.sin(time * 4) * 0.06; cone.rotation.y = time * 2;
        halo.visible = !p.busy; halo.position.copy(p.root.position); halo.position.y += 0.03; halo.scale.setScalar(p.root.scale.x * (1.02 + Math.sin(time * 4) * 0.05));
      }
    }
    if (die.visible) {
      dieSpin += ((dieReady ? 1 : 0) - dieSpin) * 0.12;
      die.halo.material.opacity = 0.18 + dieSpin * (0.28 + Math.sin(time * 5) * 0.14);
      if (dieReady && !calm.matches) die.position.y = die.base.y + Math.sin(time * 3) * 0.03;
    }
    renderer.render(scene, camera);
    drawn++;
    // Telefono in affanno: si abbassa la risoluzione.
    slow = gap > 34 && busy ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 20 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); slow = 0; resize(); }
    if (busy || moving || now - awake < IDLE_MS) frame ||= requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poke(); });
  window.addEventListener('pointerdown', poke, { capture: true, passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; poke(); });
  new ResizeObserver(resize).observe(canvas);
  resize();

  /* ---------- Ritratti delle pedine per i pannelli ---------- */
  const photos = new Map();
  let studio;
  function pawnImage(kind, color) {
    const key = kind + ':' + color;
    if (photos.has(key)) return photos.get(key);
    if (!studio) {
      const c = document.createElement('canvas');
      const r = new WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(144, 176, false);
      r.toneMapping = NoToneMapping;
      const s = new Scene();
      s.add(new HemisphereLight('#eef2ff', '#3a1830', 2.4));
      const l = new DirectionalLight('#fff', 2);
      l.position.set(2, 5, 5);
      s.add(l);
      const cm = new PerspectiveCamera(24, 144 / 176, 0.1, 20);
      cm.position.set(0.5, 1.25, 3.5);
      cm.lookAt(0.03, 0.53, 0);
      studio = { c, r, s, cm };
    }
    const m = makePawn(kind, color);
    studio.s.add(m);
    studio.r.render(studio.s, studio.cm);
    studio.s.remove(m);
    const url = studio.c.toDataURL('image/png');
    photos.set(key, url);
    return url;
  }
  /** Libera la seconda area grafica quando i ritratti non servono più. */
  function closeStudio() { studio?.r.dispose(); studio?.r.forceContextLoss(); studio = null; }

  return {
    setBoard, setPlayers, setActive, setDie, setMode, setInsets, follow, rollDie, walk, fly, drink, win, wait, pawnImage, closeStudio, resize,
    get mode() { return goal.mode; },
    get frames() { return drawn; },
    set onDie(fn) { onDie = fn; },
    dragon, scene, camera, renderer, // usati per creare le icone
  };
}
