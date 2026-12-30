// La scena 3D: tabellone, pedine, dado, drago, telecamera e animazioni.
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points, PointsMaterial,
  Quaternion, Raycaster, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three.js';
import { PLACES, LAST, COLS, ROWS, kindOf } from './board.js';
import { hex } from './looks.js';
import { woodCanvas, stoneCanvas, paperCanvas, texture } from './textures.js';
import { glow, dotTexture, merge, std, wood, stone, brass, iron, gold } from './materials.js';
import { makePawn } from './pawns.js';
import { makeDie, facing, randomAxis } from './dice.js';
import { makeDragon } from './dragon.js';
import { play as sound } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const INK = '#2f1a0c';
const TINT = { start: '#8f1d14', dragon: '#8f1d14', rest: '#5d5850', move: '#22567f', dice: '#3f6a22', me: '#9c1f1a', others: '#a8640f', free: '#5b3b22' };
const CELL = 224; // pixel di ogni casella nell'immagine del tabellone
const TOWER = 0.72; // altezza della torre del drago
const spot = (i) => new Vector3(PLACES[i][0] - (COLS - 1) / 2, 0, (ROWS - 1) / 2 - PLACES[i][1]);
const GOAL = new Vector3(0, 0, 0.66); // davanti alla torre: posto di chi arriva al Drago
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const SOLO = 0.85; // grandezza di una pedina sola sulla casella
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

let papers, slab;
/** Sigillo di ceralacca con il numero. */
function seal(x, cx, cy, r, color, text) {
  x.save();
  x.shadowColor = '#2a140699'; x.shadowBlur = 7; x.shadowOffsetY = 3;
  x.fillStyle = color;
  x.beginPath();
  for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, q = r * (1 + 0.045 * Math.sin(a * 5 + cx) + 0.03 * Math.sin(a * 9)); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  x.fill();
  x.restore();
  x.strokeStyle = '#ffffff38'; x.lineWidth = 2.5;
  x.beginPath(); x.arc(cx, cy, r * 0.78, Math.PI * 0.9, Math.PI * 1.75); x.stroke();
  x.strokeStyle = '#00000038';
  x.beginPath(); x.arc(cx, cy, r * 0.78, -0.1, Math.PI * 0.75); x.stroke();
  x.fillStyle = '#fff3d6'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${r * 1.12}px Alegreya, serif`;
  x.fillText(text, cx, cy + r * 0.08);
}

function paintCell(x, cell, i, px, py) {
  const kind = kindOf(cell, i);
  papers ??= [0, 1, 2].map((k) => paperCanvas(CELL, '#b98d4f', '#f3e0b2', 60 + k * 11));
  slab ??= stoneCanvas(CELL, '#5c5750', '#b5ad9d', 71);
  x.save();
  x.translate(px, py);
  x.beginPath(); x.rect(0, 0, CELL, CELL); x.clip();
  const flip = i * 7 % 4;
  x.save(); x.translate(CELL / 2, CELL / 2); x.rotate(flip * Math.PI / 2);
  x.drawImage(kind === 'rest' ? slab : papers[i % 3], -CELL / 2, -CELL / 2);
  x.restore();
  // Bordi scuriti dal tempo
  const g = x.createRadialGradient(CELL / 2, CELL / 2, CELL * 0.34, CELL / 2, CELL / 2, CELL * 0.74);
  g.addColorStop(0, '#5a2f0a00'); g.addColorStop(1, kind === 'rest' ? '#1c1814b0' : '#5a2c08b8');
  x.fillStyle = g; x.fillRect(0, 0, CELL, CELL);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (kind === 'rest') {
    x.strokeStyle = '#2a2622'; x.lineWidth = 3; x.beginPath(); x.roundRect(20, 20, CELL - 40, CELL - 40, 14); x.stroke();
    x.strokeStyle = '#ffffff30'; x.lineWidth = 2; x.beginPath(); x.roundRect(22.5, 23, CELL - 40, CELL - 40, 14); x.stroke();
    x.font = '700 122px Grenze, serif';
    x.fillStyle = '#ffffff66'; x.fillText(i, CELL / 2, CELL / 2 + 8);
    x.fillStyle = '#2b2621'; x.fillText(i, CELL / 2 - 1.5, CELL / 2 + 5);
  } else if (kind === 'start') {
    x.fillStyle = TINT.start; x.font = '700 88px Grenze, serif'; x.fillText('Start', CELL / 2, CELL / 2 - 6);
    x.strokeStyle = TINT.start; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); x.moveTo(62, 164); x.lineTo(158, 164); x.moveTo(138, 146); x.lineTo(160, 164); x.lineTo(138, 182); x.stroke();
  } else if (kind !== 'dragon') {
    x.strokeStyle = TINT[kind] + 'cc'; x.lineWidth = 3.5; x.beginPath(); x.roundRect(12, 12, CELL - 24, CELL - 24, 10); x.stroke();
    x.lineWidth = 1.2; x.beginPath(); x.roundRect(19, 19, CELL - 38, CELL - 38, 6); x.stroke();
    let size = 36, lines;
    do { x.font = `700 ${size}px Alegreya, serif`; lines = wrap(x, cell.t, CELL - 48); size--; } while (size > 14 && (lines.length * (size + 1) * 0.98 > 126 || lines.some((l) => x.measureText(l).width > CELL - 42)));
    x.fillStyle = INK;
    const lh = (size + 1) * 0.98;
    lines.forEach((l, k) => x.fillText(l, CELL / 2, 143 + (k - (lines.length - 1) / 2) * lh));
    seal(x, CELL / 2, 46, 31, TINT[kind], i);
  }
  x.restore();
}

/** Piano delle caselle in una sola forma, e muretti che separano i giri della spirale come nel tabellone di carta. */
function buildBoard() {
  const S = 0.478, p = [], u = [], n = [], x = [];
  for (let i = 0; i <= LAST; i++) {
    const { x: cx0, z } = spot(i);
    const [cx, cy] = [i % COLS, Math.floor(i / COLS)], k = i * 4;
    p.push(cx0 - S, 0, z + S, cx0 + S, 0, z + S, cx0 + S, 0, z - S, cx0 - S, 0, z - S);
    const [u0, u1, v0, v1] = [cx / COLS, (cx + 1) / COLS, 1 - (cy + 1) / ROWS, 1 - cy / ROWS];
    u.push(u0, v0, u1, v0, u1, v1, u0, v1);
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    x.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  g.setIndex(x);
  const number = new Map(PLACES.map((q, i) => [q.join(), i]));
  const walls = [];
  PLACES.forEach(([a, b], i) => {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const j = number.get([a + dx, b + dy].join());
      if (j === undefined || Math.abs(i - j) === 1) continue;
      walls.push([a + dx / 2 - (COLS - 1) / 2, (ROWS - 1) / 2 - b - dy / 2, dx]);
    }
  });
  const block = new InstancedMesh(new BoxGeometry(1.06, 0.15, 0.075), wood(), walls.length);
  const m = new Matrix4();
  walls.forEach(([a, b, turned], i) => { m.makeRotationY(turned ? Math.PI / 2 : 0); m.setPosition(a, 0.03, b); block.setMatrixAt(i, m); });
  block.castShadow = block.receiveShadow = true;
  return { top: g, walls: block };
}

/** Riflessi della stanza per vetro e metallo: una taverna in miniatura con finestra, camino e lanterne. */
function reflections(renderer) {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(10, 24, 16), new MeshBasicMaterial({ color: '#2a170b', side: BackSide })));
  const panel = (w, h, color, k, x, y, z) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  panel(3, 4, '#ffe2b0', 7, -6, 4, 4); panel(4, 2.4, '#ff8c3a', 5, 7, 0.5, -2); panel(2, 2, '#ffd9a0', 8, 2, 8, 2); panel(1.2, 3, '#cfe0ff', 3, 4, 3, 7); panel(8, 3, '#5a3418', 1.2, 0, -5, 0);
  const gen = new PMREMGenerator(renderer);
  const map = gen.fromScene(room, 0.03).texture;
  gen.dispose();
  return map;
}

/* ---------- Scena ---------- */

export function createStage(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const scene = new Scene();
  scene.background = new Color('#160c06');
  scene.fog = new Fog('#1d1008', 22, 60);
  scene.environment = reflections(renderer);
  scene.environmentIntensity = 0.55;
  const camera = new PerspectiveCamera(42, 1, 0.1, 90);
  scene.add(camera);
  scene.add(new HemisphereLight('#ffe3bd', '#4a2a16', 1.15));
  const sun = new DirectionalLight('#ffdcab', 2.5);
  sun.position.set(-5.5, 9, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 7, bottom: -7, near: 1, far: 24 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun);

  // Tavolo di assi
  const planks = texture(woodCanvas(512, 4, '#2a160a', '#75471f', 3), 7, 7);
  const desk = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ map: planks, bumpMap: planks, bumpScale: 3, roughness: 0.68 }));
  desk.rotation.x = -Math.PI / 2;
  desk.rotation.z = 0.12;
  desk.position.y = -0.34;
  desk.receiveShadow = true;
  scene.add(desk);

  // Parete della taverna, volutamente sfocata: travi, scaffali e lanterne disegnati piccoli e ingranditi.
  const wall = document.createElement('canvas');
  wall.width = 256; wall.height = 48;
  const wx = wall.getContext('2d');
  wx.fillStyle = '#4a2c16'; wx.fillRect(0, 0, 256, 48);
  for (let i = 0; i < 16; i++) { wx.fillStyle = '#2a170b'; wx.fillRect(i * 16, 0, 3, 48); }
  wx.fillStyle = '#1c0f07'; wx.fillRect(0, 34, 256, 2);
  for (let i = 0; i < 60; i++) { wx.fillStyle = ['#4f3a1b', '#1d3a26', '#5a2115', '#3d2a4a', '#6b5328'][i % 5]; wx.fillRect((i * 37) % 256, 29 + i % 3, 2, 5 - i % 3); }
  for (let i = 0; i < 8; i++) { const cx = 16 + i * 32, cy = 19 + (i % 2) * 5; const g = wx.createRadialGradient(cx, cy, 0, cx, cy, 15); g.addColorStop(0, '#ffc266'); g.addColorStop(0.16, '#e98a2c'); g.addColorStop(0.5, '#7a3d1266'); g.addColorStop(1, '#7a3d1200'); wx.fillStyle = g; wx.fillRect(cx - 16, 0, 32, 48); }
  const back = new Mesh(new CylinderGeometry(24, 24, 13, 48, 1, true), new MeshBasicMaterial({ map: texture(wall, 1, 1), side: BackSide, fog: false }));
  back.position.y = 4.6;
  scene.add(back);

  // Tabellone: cassa di legno con angoli di ferro
  const { top, walls } = buildBoard();
  const atlas = document.createElement('canvas');
  atlas.width = COLS * CELL;
  atlas.height = ROWS * CELL;
  const atlasMap = new CanvasTexture(atlas);
  atlasMap.colorSpace = SRGBColorSpace;
  atlasMap.minFilter = LinearMipmapLinearFilter;
  atlasMap.magFilter = LinearFilter;
  atlasMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const fixed = new Group(); // tutto ciò che non si muove mai
  const box = (w, h, d, mat, x, y, z) => { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; fixed.add(m); return m; };
  const tops = new Mesh(top, new MeshStandardMaterial({ map: atlasMap, roughness: 0.88 }));
  tops.receiveShadow = true;
  scene.add(tops, walls);
  const [W, D] = [COLS / 2, ROWS / 2];
  const dark = new MeshStandardMaterial({ color: '#1d0f07', roughness: 0.9 });
  box(COLS + 0.1, 0.3, ROWS + 0.1, dark, 0, -0.17, 0);
  for (const s of [-1, 1]) {
    box(COLS + 0.76, 0.46, 0.36, wood(), 0, -0.1, s * (D + 0.2));
    box(ROWS + 0.76, 0.46, 0.36, wood(), s * (W + 0.2), -0.1, 0).rotation.y = Math.PI / 2;
    for (const t of [-1, 1]) {
      box(0.62, 0.5, 0.62, iron(), s * (W + 0.14), -0.1, t * (D + 0.14));
      const stud = new Mesh(new SphereGeometry(0.1, 16, 12), brass());
      stud.position.set(s * (W + 0.16), 0.15, t * (D + 0.16));
      fixed.add(stud);
    }
  }

  // Torre del drago con il tesoro ai piedi
  const home = spot(LAST);
  const tower = new Group();
  tower.position.copy(home);
  const part = (geo, mat, y) => { const m = new Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; tower.add(m); return m; };
  part(new CylinderGeometry(0.4, 0.46, TOWER, 28), stone(), TOWER / 2);
  part(new CylinderGeometry(0.46, 0.41, 0.1, 28), stone(), TOWER - 0.03);
  const sign = document.createElement('canvas');
  sign.width = 512; sign.height = 176;
  const sx = sign.getContext('2d');
  sx.drawImage(woodCanvas(256, 0, '#3a1f0e', '#8a5a30', 23), 0, 0, 512, 176);
  sx.strokeStyle = '#1b0d05'; sx.lineWidth = 12; sx.strokeRect(6, 6, 500, 164);
  const signMap = new CanvasTexture(sign);
  signMap.colorSpace = SRGBColorSpace;
  const writeSign = () => { sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = '700 92px Grenze, serif'; sx.fillStyle = '#1b0d05'; sx.fillText('Sei un drago', 256, 94); sx.fillStyle = '#ffd27a'; sx.fillText('Sei un drago', 255, 90); signMap.needsUpdate = true; };
  const plaque = new Mesh(new BoxGeometry(0.74, 0.25, 0.04), [0, 0, 0, 0, 1, 0].map((f) => (f ? new MeshStandardMaterial({ map: signMap, roughness: 0.7 }) : wood())));
  plaque.position.set(0, 0.17, 0.47);
  plaque.rotation.x = -0.12;
  tower.add(plaque);
  const coins = new InstancedMesh(new CylinderGeometry(0.05, 0.05, 0.014, 14), gold(), 150);
  const [cm, cq, cs] = [new Matrix4(), new Quaternion(), new Vector3(1, 1, 1)];
  for (let i = 0; i < 150; i++) {
    const a = i * 2.39996, ring = i < 96, r = 0.36 + (i % 9) * 0.016;
    const v = ring ? new Vector3(Math.cos(a) * r, 0.012 + (i % 6) * 0.013 * (0.52 - r) * 8, Math.sin(a) * r) : new Vector3(3.5 + Math.cos(i * 2.4) * Math.sqrt(i - 95) * 0.085, -0.33 + Math.max(0, 5 - Math.sqrt(i - 95)) * 0.018, D + 1.15 + Math.sin(i * 2.4) * Math.sqrt(i - 95) * 0.07).sub(home);
    if (ring && Math.abs(v.x) < 0.4 && v.z > 0.3) v.y = -0.5;
    cq.setFromAxisAngle(new Vector3(Math.cos(i), 0, Math.sin(i)), (i % 5) * 0.12);
    coins.setMatrixAt(i, cm.compose(v, cq, cs));
  }
  coins.receiveShadow = true;
  tower.add(coins);
  scene.add(tower);

  // Candele e bevande intorno al tabellone
  const flames = [];
  const wax = std('#f1e2bd', 0.55, 0, { emissive: '#c9702a', emissiveIntensity: 0.28 });
  for (const [x, z, high] of [[-W - 1.15, -D - 0.2, 1.1], [-W - 1.6, -D + 0.5, 0.7], [W + 1.2, -D - 0.1, 0.95], [W + 1.05, D - 1.2, 0.6], [-W - 1.1, D - 0.6, 0.8]]) {
    const c = new Group();
    const body = new Mesh(new CylinderGeometry(0.17, 0.19, high, 22), wax); body.position.y = high / 2; body.castShadow = true;
    const dish = new Mesh(new CylinderGeometry(0.36, 0.28, 0.06, 28), brass()); dish.position.y = 0.03; dish.receiveShadow = true;
    const flame = new Mesh(new SphereGeometry(0.06, 14, 12), new MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false })); flame.scale.y = 2.1; flame.position.y = high + 0.15;
    const aura = glow('#ff9a3c', 1.9, 0.5); aura.position.y = high + 0.16;
    c.add(body, dish);
    c.position.set(x, -0.34, z);
    fixed.add(c);
    for (const o of [flame, aura]) { o.position.x = x; o.position.z = z; o.position.y -= 0.34; scene.add(o); }
    flames.push({ flame, aura, seed: x * 3 + z });
  }
  const lamps = [[-W - 1, 1.3, -D], [W + 1, 1.2, -D + 1]].map(([x, y, z]) => { const l = new PointLight('#ff9440', 16, 11, 1.8); l.position.set(x, y, z); scene.add(l); return l; });
  for (const [kind, color, x, z, s, turn] of [[0, 1, W + 1.5, 1.2, 1.7, -0.6], [2, 0, -W - 1.75, -0.6, 1.9, 0.5], [6, 11, W + 1.9, -D - 1.2, 2.4, -0.5], [6, 11, -W - 2.6, -D - 1.5, 2.6, 0.4], [1, 0, -W - 1.45, 1.6, 1.6, 0]]) { const m = makePawn(kind, color); m.scale.setScalar(s); m.position.set(x, -0.34, z); m.rotation.y = turn; fixed.add(m); }
  scene.add(merge(fixed));
  let painted = [];
  function setBoard(cells) {
    const x = atlas.getContext('2d');
    if (!painted.length) writeSign();
    let changed = false;
    for (let i = 0; i <= LAST; i++) {
      const key = JSON.stringify(cells[i]);
      if (painted[i] === key) continue;
      painted[i] = key;
      changed = true;
      paintCell(x, cells[i], i, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
    }
    if (changed) { atlasMap.needsUpdate = true; poke(); }
  }

  const dragon = makeDragon();
  dragon.position.copy(home).setY(TOWER + 0.02);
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
  const cone = new Mesh(new ConeGeometry(0.12, 0.26, 24), std('#fff', 0.3, 0, { emissiveIntensity: 0.45 }));
  cone.rotation.x = Math.PI;
  arrow.add(cone);
  const halo = new Mesh(new TorusGeometry(0.45, 0.022, 8, 56), new MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.9 }));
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
      const size = n === 1 ? 0.802 : n <= 3 ? 0.62 : n <= 6 ? 0.5 : 0.42;
      const r = n === 1 ? 0 : n <= 3 ? 0.23 : n <= 6 ? 0.29 : 0.33;
      list.forEach((i, k) => {
        const a = k / n * Math.PI * 2 + 0.5;
        const p = pawns[i];
        p.home = spot(cell).add(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        if (cell === LAST) p.home.add(GOAL);
        p.size = size * 1.06;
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
        root.add(model);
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
    if (arrow.visible) { const c = hex(pawns[i].color); cone.material.color.set(c); cone.material.emissive.set(c); }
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
      if (cell === LAST) b.add(GOAL);
      await tween(270, (t) => {
        p.root.position.lerpVectors(a, b, easeInOut(t));
        p.root.position.y += Math.sin(t * Math.PI) * 0.55;
        const s = k === 0 ? s0 + (SOLO - s0) * t : SOLO;
        const squash = t > 0.88 ? 1 - (t - 0.88) * 1.4 : 1;
        p.root.scale.set(s / Math.sqrt(squash), s * squash, s / Math.sqrt(squash));
      });
      sound('hop', 0, 1 + k * 0.06);
      at = b.clone();
      p.root.scale.setScalar(SOLO);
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
      p.root.scale.setScalar(s0 + (SOLO - s0) * e);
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
      dragon.head.localToWorld(mouth.set(0, -0.09, 0.5));
      dir.set(0, 0.1, 1).transformDirection(dragon.head.matrixWorld);
      for (let k = 0; k < 7; k++) {
        const s = 2.6 + Math.random() * 1.8;
        spark(mouth, [dir.x * s + (Math.random() - 0.5) * 0.9, dir.y * s + Math.random() * 0.9, dir.z * s + (Math.random() - 0.5) * 0.9], ['#ffc64a', '#ff7a1c', '#ff3d12', '#fff0c0'][k % 4], 0.7 + Math.random() * 0.4, -0.3);
      }
    });
    rage = 0;
    if (p) for (let k = 0; k < 4; k++) { burst(p.root.position.clone().setY(p.root.position.y + 0.6 + k * 0.3), k % 2 ? '#ffc64a' : hex(p.color), 30, 3.2); await wait(220); }
    sound('win');
  }

  /* ---------- Telecamera ---------- */
  const goal = { mode: 'home', yaw: 0, pitch: 0.9, zoom: 1, target: new Vector3(), dist: 9 };
  const cam = { yaw: 0, pitch: 0.5, dist: 11, target: new Vector3(-1, 1.6, 0) };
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
      goal.target.set(home.x, 1.85, home.z); goal.dist = fit(3.9, 3.1); goal.pitch = 0.2; goal.yaw = calm.matches ? 0 : Math.sin(time * 0.25) * 0.45;
    } else if (goal.mode === 'end') {
      goal.target.set(home.x, 1.75, home.z); goal.dist = fit(3.9, 3.2); goal.pitch = 0.24; goal.yaw = calm.matches ? 0 : Math.sin(time * 0.2) * 0.35;
    } else if (goal.mode === 'top') {
      goal.target.set(0, 0, 0.1); goal.dist = fit(COLS + 0.9, ROWS + 1.4) * goal.zoom;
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
    for (const f of flames) { const k = calm.matches ? 1 : 1 + Math.sin(time * 9 + f.seed) * 0.08 + Math.sin(time * 17 + f.seed * 2) * 0.05; f.flame.scale.y = 2.1 * k; f.aura.material.opacity = 0.46 * k; }
    lamps.forEach((l, i) => { l.intensity = 16 * (calm.matches ? 1 : 1 + Math.sin(time * 8 + i * 2) * 0.05 + Math.sin(time * 13 + i) * 0.04); });
    // Le ombre si ricalcolano a ogni immagine solo se qualcosa si sposta davvero.
    if (tweens.size || drawn % 4 === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    drawn++;
    // Telefono in affanno: prima si abbassa la risoluzione, poi si tolgono le ombre.
    slow = gap > 34 && busy ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 20 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); slow = 0; resize(); }
    else if (slow > 40 && sun.castShadow) { sun.castShadow = false; slow = 0; }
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
      r.toneMapping = ACESFilmicToneMapping;
      r.toneMappingExposure = 1.15;
      const s = new Scene();
      s.environment = reflections(r);
      s.environmentIntensity = 0.8;
      s.add(new HemisphereLight('#fff0d8', '#6b4526', 1.7));
      const l = new DirectionalLight('#fff', 2.2);
      l.position.set(-2, 5, 5);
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
