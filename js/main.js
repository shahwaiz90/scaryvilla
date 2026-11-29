import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MAP, S, H } from './map.js';
import * as TX from './textures.js';
import { Sound } from './audio.js';
import { buildLady } from './lady.js';

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const sound = new Sound();
if (isTouch) document.body.classList.add('touch');

// ============================================================ grid
const G = MAP.map(r => r.split(''));
const ROWS = G.length, COLS = G[0].length;
const key = (r, c) => r * 1000 + c;
const ch = (r, c) => (r < 0 || c < 0 || r >= ROWS || c >= COLS) ? '#' : G[r][c];
const cx = c => c * S, cz = r => r * S;
const cellOf = (x, z) => [Math.round(z / S), Math.round(x / S)];

const doors = new Map(), wardrobes = new Map(), vases = [], keyItems = [], lamps = [], interactables = [];
const bottles = [], radios = [], pianos = [], clocks = [], furniture = new Map();
let playerStart, ladyStart, exitCell;
const keyCands = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const t = G[r][c];
  if (t === 'P') { playerStart = [r, c]; G[r][c] = '.'; }
  if (t === 'L') { ladyStart = [r, c]; G[r][c] = '.'; }
  if (t === 'K') { keyCands.push([r, c]); G[r][c] = '.'; }
  if (t === 'E') exitCell = [r, c];
}
const KEYS_NEEDED = 3;
keyCands.sort(() => Math.random() - 0.5);
const keyCells = keyCands.slice(0, KEYS_NEEDED);

// ============================================================ renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.25 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x040303, 0.075);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 90);
camera.rotation.order = 'YXZ';
scene.add(camera);
scene.add(new THREE.HemisphereLight(0x39404f, 0x120a06, 0.35));

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ============================================================ materials
const wallTex = TX.wallpaper();
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
const woodTex = TX.wood();
const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 });
const darkWood = new THREE.MeshStandardMaterial({ color: 0x24140b, roughness: 0.7 });
const brass = new THREE.MeshStandardMaterial({ color: 0xa07a35, roughness: 0.35, metalness: 0.8 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc070 });
const glowTex = TX.glow();

// ============================================================ world build
function buildWorld() {
  // walls (instanced)
  const wallCells = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (G[r][c] === '#' || G[r][c] === 'E') wallCells.push([r, c]);
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(S, H, S), wallMat, wallCells.length);
  const m = new THREE.Matrix4();
  wallCells.forEach(([r, c], i) => { m.makeTranslation(cx(c), H / 2, cz(r)); walls.setMatrixAt(i, m); });
  walls.castShadow = walls.receiveShadow = true;
  scene.add(walls);

  const W = COLS * S, D = ROWS * S, mx = (COLS - 1) * S / 2, mz = (ROWS - 1) * S / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: TX.floor(COLS / 1.3, ROWS / 1.3), roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(mx, 0, mz); floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: TX.ceiling(COLS / 2, ROWS / 2), roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(mx, H, mz); scene.add(ceil);

  // baseboard trim along walls is baked in wallpaper; add crown shadow strip via fog — skip.

  const brokenTex = TX.brokenBoards();
  const paintings = [0, 1, 2, 3].map(i => TX.painting(i));
  const webTex = TX.cobweb();

  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = G[r][c], x = cx(c), z = cz(r);
    if (t === 'D') buildDoor(r, c);
    else if (t === 'W') buildWardrobe(r, c);
    else if (t === 'T') buildTable(x, z);
    else if (t === 'v') buildVase(x, z);
    else if (t === 'l') buildLamp(x, z);
    else if (t === 'E') buildExit(r, c);
    else if (t === 'b') buildBottles(x, z);
    else if (t === 'g') buildGlass(x, z);
    else if (t === 'p') buildPiano(r, c);
    else if (t === 'r') buildGramophone(r, c);
    else if (t === 'c') buildClock(r, c);
    else if (t === 'x') {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshStandardMaterial({ map: brokenTex, transparent: true, roughness: 0.9, depthWrite: false }));
      dec.rotation.x = -Math.PI / 2; dec.rotation.z = rnd(0, Math.PI); dec.position.set(x + rnd(-0.3, 0.3), 0.005, z + rnd(-0.3, 0.3));
      dec.receiveShadow = true; scene.add(dec);
    }
    if (t === '#' || t === 'E' || t === 'D') continue;
    // paintings on adjacent walls
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (ch(r + dr, c + dc) !== '#' || Math.random() > 0.13) continue;
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.06, 0.06), brass);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), new THREE.MeshStandardMaterial({ map: paintings[(Math.random() * 4) | 0], roughness: 0.6 }));
      pic.position.z = 0.032; g.add(frame, pic);
      g.position.set(x + dc * (S / 2 - 0.04), 1.75, z + dr * (S / 2 - 0.04));
      g.rotation.y = Math.atan2(-dc, -dr);
      g.rotation.z = rnd(-0.06, 0.06);
      scene.add(g);
    }
    // cobwebs in ceiling corners
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (ch(r + dr, c) !== '#' || ch(r, c + dc) !== '#' || Math.random() > 0.5) continue;
      const web = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: webTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6 }));
      web.position.set(x + dc * (S / 2 - 0.4), H - 0.4, z + dr * (S / 2 - 0.4));
      web.rotation.y = Math.atan2(dc, dr) + Math.PI;
      web.rotation.x = 0.5;
      scene.add(web);
    }
  }
  keyCells.forEach(([r, c]) => buildKey(cx(c) + rnd(-0.5, 0.5), cz(r) + rnd(-0.5, 0.5)));
}

function buildDoor(r, c) {
  const x = cx(c), z = cz(r);
  const dir = (ch(r, c - 1) === '#' && ch(r, c + 1) === '#') ? 'h' : 'v';
  const gap = 0.75, fill = (S / 2 - gap), dh = 2.3;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  if (dir === 'v') g.rotation.y = -Math.PI / 2;
  scene.add(g);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(fill, H, 0.36), wallMat);
    f.position.set(s * (gap + fill / 2), H / 2, 0); f.castShadow = f.receiveShadow = true; g.add(f);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(gap * 2, H - dh, 0.36), wallMat);
  lintel.position.set(0, dh + (H - dh) / 2, 0); g.add(lintel);
  const frameMat = darkWood;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, dh, 0.42), frameMat); p.position.set(s * gap, dh / 2, 0); g.add(p); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 + 0.08, 0.08, 0.42), frameMat); top.position.set(0, dh, 0); g.add(top);

  const pivot = new THREE.Group(); pivot.position.set(-gap, 0, 0); g.add(pivot);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 - 0.04, dh - 0.03, 0.07), woodMat);
  panel.position.set(gap, dh / 2, 0); panel.castShadow = panel.receiveShadow = true; pivot.add(panel);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), brass);
    knob.position.set(gap * 2 - 0.15, 1.0, 0.06 * s); pivot.add(knob);
  }
  const d = { r, c, x, z, dir, open: false, angle: 0, target: 0, pivot, group: g };
  panel.userData = { type: 'door', door: d };
  interactables.push(panel);
  doors.set(key(r, c), d);
}

function setDoor(d, open, opener) {
  d.open = open;
  if (open) {
    // swing away from the opener; door local +z maps to world +z ('h') or +x ('v')
    const lz = d.dir === 'h' ? opener.z - d.z : -(opener.x - d.x);
    d.target = lz > 0 ? Math.PI / 2 : -Math.PI / 2; // +90° swings panel to local -z
  } else d.target = 0;
}

function wardrobeFacing(r, c) {
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if ('.xlvKbg'.includes(ch(r + dr, c + dc))) return [dr, dc];
  return [1, 0];
}

function buildWardrobe(r, c) {
  const x = cx(c), z = cz(r), [dr, dc] = wardrobeFacing(r, c);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(dc, dr); scene.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.8), darkWood);
  body.position.y = 1.15; body.castShadow = body.receiveShadow = true; g.add(body);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 0.9), darkWood); crown.position.y = 2.36; g.add(crown);
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.1, 0.04), woodMat);
    door.position.set(s * 0.37, 1.17, 0.41); g.add(door);
    for (let k = 0; k < 6; k++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.01), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      slit.position.set(s * 0.37, 1.5 + k * 0.06, 0.435); g.add(slit);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), brass); knob.position.set(s * 0.06, 1.2, 0.45); g.add(knob);
  }
  const w = { r, c, x, z, dr, dc, group: g };
  body.userData = { type: 'wardrobe', w };
  g.children.forEach(o => { if (!o.userData.type) o.userData = { type: 'wardrobe', w }; });
  interactables.push(g);
  wardrobes.set(key(r, c), w);
}

function buildTable(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.2), darkWood); top.position.y = 0.8; g.add(top);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), darkWood); leg.position.set(sx * 0.85, 0.4, sz * 0.52); g.add(leg);
  }
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.02, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a0c0c, roughness: 1 }));
  cloth.position.y = 0.85; g.add(cloth);
  // candelabra (unlit, just flames)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.3, 10), brass); base.position.set(0.3, 0.99, 0); g.add(base);
  for (let i = -1; i <= 1; i++) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xe8e0c8 }));
    candle.position.set(0.3 + i * 0.1, 1.22, 0); g.add(candle);
  }
  for (let i = 0; i < 4; i++) {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: [0x3b1a10, 0x10202a, 0x222210, 0x301010][i] }));
    book.position.set(-0.5 + rnd(-0.05, 0.05), 0.87 + i * 0.05, rnd(-0.1, 0.1)); book.rotation.y = rnd(-0.4, 0.4); g.add(book);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
}

function buildVase(x, z) {
  const pts = [[0, 0], [0.12, 0], [0.16, 0.08], [0.2, 0.25], [0.16, 0.42], [0.08, 0.52], [0.07, 0.6], [0.11, 0.66]].map(p => new THREE.Vector2(p[0], p[1]));
  const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), new THREE.MeshStandardMaterial({ color: 0xd8dde8, roughness: 0.25, metalness: 0.05 }));
  const px = x + rnd(-0.4, 0.4), pz = z + rnd(-0.4, 0.4);
  vase.position.set(px, 0, pz); vase.castShadow = true; scene.add(vase);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 6, 24), new THREE.MeshStandardMaterial({ color: 0x1d3c7a }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.25; vase.add(band);
  vases.push({ mesh: vase, x: px, z: pz, broken: false });
}

function breakVase(v) {
  v.broken = true; scene.remove(v.mesh);
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8dde8, roughness: 0.3 });
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(rnd(0.03, 0.08)), mat);
    s.position.set(v.x + rnd(-0.6, 0.6), 0.02, v.z + rnd(-0.6, 0.6)); s.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
    scene.add(s);
  }
}

// facing away from an adjacent wall (so furniture stands against it), else +z
function backToWall(r, c) {
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (ch(r + dr, c + dc) === '#') return { fr: -dr, fc: -dc, wall: true };
  return { fr: 1, fc: 0, wall: false };
}
// place a w x d footprint in cell (r,c), backed against a wall if there is one; registers its collision box
function placeFootprint(r, c, w, d, g) {
  const { fr, fc, wall } = backToWall(r, c);
  const off = wall ? S / 2 - d / 2 - 0.08 : 0;
  const x = cx(c) - fc * off, z = cz(r) - fr * off;
  g.position.set(x, 0, z); g.rotation.y = Math.atan2(fc, fr);
  const hx = fr ? w / 2 : d / 2, hz = fr ? d / 2 : w / 2;
  furniture.set(key(r, c), [[x - hx, x + hx, z - hz, z + hz]]);
  return { x, z, fr, fc };
}

function buildBottles(x, z) {
  const g = new THREE.Group(); scene.add(g);
  const glassMats = [0x1f4a22, 0x4a2a10, 0x2a3a40].map(col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
  const items = [];
  const bx = x + rnd(-0.5, 0.5), bz = z + rnd(-0.5, 0.5);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), glassMats[i % 3]); body.position.y = 0.1; b.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.09, 8), glassMats[i % 3]); neck.position.y = 0.245; b.add(neck);
    b.position.set(bx + rnd(-0.25, 0.25), 0, bz + rnd(-0.25, 0.25));
    if (Math.random() < 0.3) { b.rotation.z = Math.PI / 2; b.position.y = 0.04; b.rotation.y = rnd(0, 6); }
    b.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(b); items.push({ obj: b, vx: 0, vz: 0, spin: 0 });
  }
  bottles.push({ x: bx, z: bz, items, kicked: false });
}

const glassTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${200 + Math.random() * 55},${220 + Math.random() * 35},255,${0.4 + Math.random() * 0.5})`;
    const x = 64 + (Math.random() - 0.5) * 110, y = 64 + (Math.random() - 0.5) * 110, s = 2 + Math.random() * 7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y + s * 0.3); g.lineTo(x + s * 0.2, y + s); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function buildGlass(x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshStandardMaterial({ map: glassTex, transparent: true, roughness: 0.05, metalness: 0.6, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(0, 6); m.position.set(x, 0.006, z); scene.add(m);
  // a broken window frame / mirror leaning nearby sells it
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.04), darkWood);
  frame.position.set(x + rnd(-0.6, 0.6), 0.4, z + rnd(-0.6, 0.6)); frame.rotation.set(-0.3, rnd(0, 6), 0); frame.castShadow = true; scene.add(frame);
}

function buildPiano(r, c) {
  const g = new THREE.Group(); scene.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.25, 0.62), new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 0.25, metalness: 0.1 }));
  body.position.set(0, 0.625, -0.05); g.add(body);
  const keysW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.2), new THREE.MeshStandardMaterial({ color: 0xc8bfa6, roughness: 0.5 }));
  keysW.position.set(0, 0.78, 0.33); g.add(keysW);
  for (let i = 0; i < 20; i++) {
    if ([2, 6, 9, 13, 16].includes(i % 7 === 0 ? -1 : i)) continue;
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.11), new THREE.MeshStandardMaterial({ color: 0x050505 }));
    bk.position.set(-0.66 + i * 0.07, 0.81, 0.29); g.add(bk);
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.66), body.material); lid.position.set(0, 1.27, -0.05); g.add(lid);
  const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0xe8e0c8 })); cand.position.set(0.6, 1.38, -0.1); g.add(cand);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.35), darkWood); bench.position.set(0, 0.48, 0.75); g.add(bench);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const p = placeFootprint(r, c, 1.62, 0.8, g);
  const pi = { ...p, last: -99, panner: null };
  g.traverse(o => { o.userData = { type: 'piano', pi }; });
  interactables.push(g); pianos.push(pi);
}

function buildGramophone(r, c) {
  const g = new THREE.Group(); scene.add(g);
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.5), darkWood); table.position.y = 0.35; g.add(table);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.4), woodMat); box.position.y = 0.78; g.add(box);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.01, 24), new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.2 }));
  disc.position.y = 0.86; g.add(disc);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), brass); arm.position.set(0.12, 0.98, 0); arm.rotation.z = 0.6; g.add(arm);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xa07a35, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }));
  horn.position.set(0.15, 1.18, 0.05); horn.rotation.set(0, 0, -2.0); g.add(horn);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const p = placeFootprint(r, c, 0.62, 0.52, g);
  const ra = { ...p, disc, until: 0, ready: 0, panner: null, pulse: 0 };
  g.traverse(o => { o.userData = { type: 'radio', ra }; });
  interactables.push(g); radios.push(ra);
}

function buildClock(r, c) {
  const g = new THREE.Group(); scene.add(g);
  const caseM = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 0.38), darkWood); caseM.position.y = 1.1; g.add(caseM);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.42), darkWood); hood.position.y = 2.3; g.add(hood);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshStandardMaterial({ color: 0xd8ccaa, roughness: 0.6 }));
  face.position.set(0, 1.85, 0.195); g.add(face);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.005), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hand.position.set(0, 1.85, 0.2); hand.geometry.translate(0, 0.07, 0); g.add(hand);
  const pend = new THREE.Group(); pend.position.set(0, 1.55, 0.2); g.add(pend);
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.6, 0.01), brass); rod.position.y = -0.3; pend.add(rod);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.015, 16), brass); bob.rotation.x = Math.PI / 2; bob.position.y = -0.6; pend.add(bob);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const p = placeFootprint(r, c, 0.6, 0.42, g);
  clocks.push({ ...p, pend, hand, next: rnd(40, 90), panner: null });
}

function buildLamp(x, z) {
  const g = new THREE.Group(); g.position.set(x, H, z); scene.add(g);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), brass); chain.position.y = -0.25; g.add(chain);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24), brass); ring.rotation.x = Math.PI / 2; ring.position.y = -0.55; g.add(ring);
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0xe8e0c8 }));
    candle.position.set(Math.cos(a) * 0.32, -0.48, Math.sin(a) * 0.32); g.add(candle);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 6), flameMat); fl.position.set(Math.cos(a) * 0.32, -0.39, Math.sin(a) * 0.32); g.add(fl);
    flames.push(fl);
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffaa55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  spr.scale.set(1.4, 1.4, 1); spr.position.y = -0.42; g.add(spr);
  const light = new THREE.PointLight(0xff9a48, 9, 11, 1.8);
  light.position.y = -0.6; g.add(light);
  lamps.push({ light, flames, spr, x, z, base: 9, ph: Math.random() * 100, dead: 0 });
}

function buildExit(r, c) {
  const x = cx(c), z = cz(r) - S / 2 - 0.01;
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.PI; scene.add(g);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 0.1), darkWood); frame.position.y = 1.4; g.add(frame);
  const halves = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.95, 0, 0.07); g.add(piv);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.93, 2.6, 0.08), woodMat); leaf.position.set(-s * 0.47, 1.32, 0); piv.add(leaf);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16), brass); ring.position.set(-s * 0.8, 1.2, 0.06); piv.add(ring);
    halves.push(piv);
  }
  // three padlocks + chain
  const locks = [];
  for (let i = 0; i < KEYS_NEEDED; i++) {
    const lk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.06), brass); lk.position.set(0, 0.9 + i * 0.35, 0.16); g.add(lk);
    const ch2 = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.8, roughness: 0.4 }));
    ch2.position.set(0, 0.97 + i * 0.35, 0.16); g.add(ch2);
    locks.push([lk, ch2]);
  }
  g.traverse(o => { if (o.isMesh) o.userData = { type: 'exit' }; });
  interactables.push(g);
  exitDoor = { g, halves, locks, x, z: cz(r) - S / 2, opening: false };
}
let exitDoor;

function buildKey(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0.35, z); scene.add(g);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, emissive: 0x6a4210, metalness: 0.9, roughness: 0.3 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 20), gold); bow.position.x = -0.12; g.add(bow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), gold); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.02; g.add(shaft);
  for (const o of [0.08, 0.11]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.012), gold); tooth.position.set(o, -0.03, 0); g.add(tooth); }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  spr.scale.set(0.7, 0.7, 1); g.add(spr);
  // a small stool underneath so keys aren't on the floor
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 12), darkWood); stool.position.set(x, 0.14, z); stool.castShadow = true; scene.add(stool);
  const k = { g, x, z, taken: false };
  g.traverse(o => { o.userData = { type: 'key', k }; });
  interactables.push(g);
  keyItems.push(k);
}

buildWorld();

// ============================================================ collision / sight / paths
function cellBoxes(r, c) {
  const t = ch(r, c), x = cx(c), z = cz(r), h = S / 2;
  if (t === '#' || t === 'E') return [[x - h, x + h, z - h, z + h]];
  if (t === 'W') { const w = wardrobes.get(key(r, c)); return w.dr ? [[x - 0.78, x + 0.78, z - 0.45, z + 0.45]] : [[x - 0.45, x + 0.45, z - 0.78, z + 0.78]]; }
  if (t === 'T') return [[x - 0.98, x + 0.98, z - 0.63, z + 0.63]];
  if (furniture.has(key(r, c))) return furniture.get(key(r, c));
  if (t === 'D') {
    const d = doors.get(key(r, c)), g = 0.75, th = 0.2, out = [];
    const add = (a0, a1, b0, b1) => out.push(d.dir === 'h' ? [x + a0, x + a1, z + b0, z + b1] : [x + b0, x + b1, z + a0, z + a1]);
    add(-h, -g, -th, th); add(g, h, -th, th);
    if (!d.open) add(-g, g, -th, th);
    return out;
  }
  return [];
}

function resolve(pos, rad) {
  const [r0, c0] = cellOf(pos.x, pos.z);
  for (let it = 0; it < 2; it++)
    for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) for (const b of cellBoxes(r, c)) {
      const qx = clamp(pos.x, b[0], b[1]), qz = clamp(pos.z, b[2], b[3]);
      const dx = pos.x - qx, dz = pos.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= rad * rad) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); pos.x = qx + dx / d * rad; pos.z = qz + dz / d * rad; }
      else {
        const pen = [pos.x - b[0], b[1] - pos.x, pos.z - b[2], b[3] - pos.z], i = pen.indexOf(Math.min(...pen));
        if (i === 0) pos.x = b[0] - rad; else if (i === 1) pos.x = b[1] + rad; else if (i === 2) pos.z = b[2] - rad; else pos.z = b[3] + rad;
      }
    }
}

function blocksSight(r, c) {
  const t = ch(r, c);
  if (t === '#' || t === 'E' || t === 'W') return true;
  if (t === 'D') return !doors.get(key(r, c)).open;
  return false;
}
function los(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz), steps = Math.ceil(dist / 0.2);
  for (let i = 1; i < steps; i++) {
    const [r, c] = cellOf(ax + dx * i / steps, az + dz * i / steps);
    if (blocksSight(r, c)) return false;
  }
  return true;
}

const ladyPassable = (r, c) => { const t = ch(r, c); return t !== '#' && t !== 'W' && t !== 'E'; };
function bfs(sr, sc, tr, tc) {
  if (!ladyPassable(tr, tc)) {
    let best = null;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ladyPassable(tr + dr, tc + dc)) { best = [tr + dr, tc + dc]; break; }
    if (!best) return []; [tr, tc] = best;
  }
  if (sr === tr && sc === tc) return [];
  const prev = new Map(), q = [[sr, sc]]; prev.set(key(sr, sc), null);
  while (q.length) {
    const [r, c] = q.shift();
    if (r === tr && c === tc) break;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5)) {
      const nr = r + dr, nc = c + dc, k = key(nr, nc);
      if (prev.has(k) || !ladyPassable(nr, nc)) continue;
      prev.set(k, [r, c]); q.push([nr, nc]);
    }
  }
  if (!prev.has(key(tr, tc))) return [];
  const path = []; let cur = [tr, tc];
  while (cur && !(cur[0] === sr && cur[1] === sc)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
  return path;
}

// ============================================================ player
const P = {
  pos: new THREE.Vector3(cx(playerStart[1]), 0, cz(playerStart[0])),
  yaw: Math.PI, pitch: 0, crouch: false, stamina: 1, eye: 1.65, bob: 0,
  stepAcc: 0, cell: -1, light: true, hidden: null, keys: 0, noise: 0, moving: false,
};
const flashlight = new THREE.SpotLight(0xfff1d6, 45, 26, 0.48, 0.45, 1.4);
flashlight.position.set(0.18, -0.15, 0.05);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(isTouch ? 512 : 1024, isTouch ? 512 : 1024);
flashlight.shadow.camera.near = 0.2; flashlight.shadow.bias = -0.0015;
camera.add(flashlight);
flashlight.target.position.set(0, -0.3, -5);
camera.add(flashlight.target);

// ============================================================ lady
const lady = buildLady();
scene.add(lady.root);
const L = {
  pos: new THREE.Vector3(cx(ladyStart[1]), 0, cz(ladyStart[0])),
  state: 'wander', path: [], facing: 0, lastSeen: -99, lastKnown: new THREE.Vector3(),
  searchT: 0, repath: 0, voiceT: 8, stepAcc: 0, grace: 12, moving: false, glitch: 0,
};

// Ghost model: "Terrifying Hooded Horror Woman" by PurplePoint (CC BY 4.0, see credits on the start screen).
// If it fails to load, the procedural lady from lady.js is used instead.
const LADY_MODEL = 'assets/ghosts-hooded-horror-woman.glb';
const ladyModel = { mixer: null, action: null, root: null, headY: 1.98 };
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
gltfLoader.loadAsync(LADY_MODEL).then(gltf => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  const s = 1.9 / size.y; model.scale.setScalar(s);
  model.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;   // skinned bounds don't follow the animation
    if (o.material) { o.material.emissive = new THREE.Color(0x0d0c0b); }
  });
  lady.body.children.forEach(c => { c.visible = false; });
  lady.body.add(model);
  ladyModel.root = model; ladyModel.headY = 1.78;
  ladyModel.head = model.getObjectByName('Head_18') || null;
  if (gltf.animations.length) {
    ladyModel.mixer = new THREE.AnimationMixer(model);
    ladyModel.action = ladyModel.mixer.clipAction(gltf.animations[0]);
    ladyModel.action.play();
  }
}).catch(err => console.warn('Lady model not loaded, using procedural lady.', err));

// ============================================================ input
const keysDown = new Set();
let state = 'menu', time = 0, startTime = 0, deadT = 0, msgT = 0;
const touch = { mx: 0, my: 0, run: false };

addEventListener('keydown', e => {
  keysDown.add(e.code);
  if (state !== 'playing') return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyF') toggleLight();
  if (e.code === 'KeyC' || e.code === 'ControlLeft') P.crouch = !P.crouch;
  if (e.code === 'KeyM') $('minimap').classList.toggle('off');
});
addEventListener('keyup', e => keysDown.delete(e.code));
addEventListener('mousemove', e => {
  if (state !== 'playing' || document.pointerLockElement !== renderer.domElement) return;
  look(e.movementX * 0.0022, e.movementY * 0.0022);
});
addEventListener('mousedown', e => {
  if (state === 'playing' && document.pointerLockElement === renderer.domElement && e.button === 0) interact();
});
function look(dx, dy) {
  P.yaw -= dx; P.pitch = clamp(P.pitch - dy, -1.35, 1.35);
  if (P.hidden) {
    const base = Math.atan2(-P.hidden.w.dc, -P.hidden.w.dr) + Math.PI;
    let d = ((P.yaw - base + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    P.yaw = base + clamp(d, -0.9, 0.9); P.pitch = clamp(P.pitch, -0.5, 0.5);
  }
}

function toggleLight() {
  if (P.hidden) return;
  P.light = !P.light; sound.click();
  flashlight.visible = P.light;
}

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== renderer.domElement && state === 'playing' && !isTouch) {
    state = 'paused'; $('pause').classList.remove('hidden');
  }
});

function lockPointer() {
  if (isTouch) return;
  const p = renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}

$('startBtn').addEventListener('click', () => {
  sound.init();
  if (sound.ctx.state === 'suspended') sound.ctx.resume();
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  state = 'playing'; startTime = time;
  lockPointer();
  toast('Find the 3 keys to unlock the front door. Stay quiet…', 5);
  setTimeout(() => state === 'playing' && sound.hum(), 4000);
});
$('pause').addEventListener('click', () => {
  $('pause').classList.add('hidden'); state = 'playing'; lockPointer();
});
document.querySelectorAll('.retry').forEach(b => b.addEventListener('click', () => location.reload()));

// touch controls
if (isTouch) {
  const joy = $('joy'), knob = $('knob');
  let joyId = null, lookId = null, lx = 0, ly = 0, jx = 0, jy = 0;
  const area = $('game');
  area.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.45 && joyId === null) { joyId = t.identifier; jx = t.clientX; jy = t.clientY; joy.style.left = (jx - 60) + 'px'; joy.style.top = (jy - 60) + 'px'; joy.style.opacity = 1; }
      else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  area.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        let dx = t.clientX - jx, dy = t.clientY - jy; const d = Math.hypot(dx, dy), m = 50;
        if (d > m) { dx *= m / d; dy *= m / d; }
        knob.style.transform = `translate(${dx}px,${dy}px)`; touch.mx = dx / m; touch.my = dy / m;
      } else if (t.identifier === lookId && state === 'playing') {
        look((t.clientX - lx) * 0.005, (t.clientY - ly) * 0.005); lx = t.clientX; ly = t.clientY;
      }
    }
  }, { passive: true });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) { joyId = null; touch.mx = touch.my = 0; knob.style.transform = ''; joy.style.opacity = 0.35; }
      if (t.identifier === lookId) lookId = null;
    }
  };
  area.addEventListener('touchend', end); area.addEventListener('touchcancel', end);
  const btn = (id, down, up) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); down(); }); if (up) b.addEventListener('touchend', e => { e.preventDefault(); up(); }); };
  btn('tUse', () => state === 'playing' && interact());
  btn('tLight', () => state === 'playing' && toggleLight());
  btn('tCrouch', () => { P.crouch = !P.crouch; });
  btn('tRun', () => touch.run = true, () => touch.run = false);
}

// ============================================================ interaction
const ray = new THREE.Raycaster(); ray.far = 2.4;
let focus = null;
function findFocus() {
  if (P.hidden) return { type: 'unhide' };
  ray.setFromCamera({ x: 0, y: 0 }, camera);
  const hits = ray.intersectObjects(interactables, true);
  for (const h of hits) { const u = h.object.userData; if (u && u.type && !(u.k && u.k.taken)) return u; }
  return null;
}

function interact() {
  const f = focus; if (!f) return;
  if (f.type === 'door') {
    const d = f.door; setDoor(d, !d.open, P.pos);
    sound.creak(P.crouch ? 0.18 : 0.4, sound.fx, true);
    makeNoise(d.x, d.z, P.crouch ? 3.5 : 7, 'door');
  } else if (f.type === 'key') {
    f.k.taken = true; scene.remove(f.k.g); P.keys++;
    sound.chime(); updateKeysHud();
    const left = KEYS_NEEDED - P.keys;
    toast(left ? `You found a key. ${left} more…` : 'All keys found! Get to the front door!', 4);
    if (left === 0) { sound.scream(0.7); L.state = 'chase'; L.lastSeen = time; L.lastKnown.copy(P.pos); sound.stinger(); }
    else if (Math.random() < 0.6) setTimeout(() => sound.whisper(), 1200);
  } else if (f.type === 'wardrobe') {
    hide(f.w);
  } else if (f.type === 'unhide') {
    unhide();
  } else if (f.type === 'piano') {
    playPiano(f.pi, true);
  } else if (f.type === 'radio') {
    const ra = f.ra;
    if (time < ra.until) toast('The record is already playing…', 2);
    else if (time < ra.ready) toast('The spring needs time to rewind…', 2);
    else {
      ra.until = time + 12; ra.ready = time + 45; ra.pulse = 0;
      if (!ra.panner) ra.panner = sound.panner(ra.x, 1.1, ra.z);
      sound.gramophone(ra.panner, 12);
      toast('The gramophone crackles to life… she will come to it. Hide or run!', 4);
    }
  } else if (f.type === 'exit') {
    if (P.keys < KEYS_NEEDED) { sound.locked(); makeNoise(exitDoor.x, exitDoor.z, 6); toast(`Locked tight. ${KEYS_NEEDED - P.keys} padlock${KEYS_NEEDED - P.keys > 1 ? 's' : ''} remain.`, 3); }
    else win();
  }
}

function hide(w) {
  const caught = L.state === 'chase' && time - L.lastSeen < 1.0 && L.pos.distanceTo(P.pos) < 12;
  P.hidden = { w, prev: P.pos.clone(), caught, lightWas: P.light };
  P.light = false; flashlight.visible = false;
  P.yaw = Math.atan2(-w.dc, -w.dr) + Math.PI; P.pitch = 0;
  sound.creak(0.2); makeNoise(w.x, w.z, 2.5);
  $('hideOverlay').classList.remove('hidden');
  toast(caught ? '…she saw you get in.' : 'Hold your breath.', 2.5);
}
function unhide() {
  const w = P.hidden.w;
  P.pos.set(w.x + w.dc * 1.15, 0, w.z + w.dr * 1.15); resolve(P.pos, 0.32);
  P.light = P.hidden.lightWas; flashlight.visible = P.light;
  P.hidden = null; sound.creak(0.25); makeNoise(w.x, w.z, 4);
  $('hideOverlay').classList.add('hidden');
}

// ============================================================ noise / AI
function playPiano(pi, deliberate) {
  if (time - pi.last < 2.5) return;
  pi.last = time;
  if (!pi.panner) pi.panner = sound.panner(pi.x, 1.0, pi.z);
  sound.piano(pi.panner, deliberate ? 0.7 : 0.45);
  makeNoise(pi.x, pi.z, deliberate ? 22 : 16);
  if (!deliberate) toast('You bumped the piano!', 2, true);
}

function makeNoise(x, z, radius, kind) {
  if (kind !== 'lure' && kind !== 'world') P.noise = Math.max(P.noise, clamp(radius / 18, 0, 1));
  if (state !== 'playing') return;
  const d = Math.hypot(x - L.pos.x, z - L.pos.z);
  const eff = los(L.pos.x, L.pos.z, x, z) ? radius : radius * 0.65;
  if (d > eff) return;
  L.lastKnown.set(x, 0, z);
  if (L.state !== 'chase') {
    L.state = 'investigate'; L.path = pathTo(x, z); L.grace = 0;
    if (Math.random() < 0.6) sound.hiss(); else sound.moan();
    lastHeard = { x: L.pos.x, z: L.pos.z, t: time };
    if (kind === 'lure') toast('…she heard the music.', 2, true);
    else if (kind !== 'world' && radius >= 6) toast('…she heard that.', 2, true);
  }
}

function pathTo(x, z) {
  const [sr, sc] = cellOf(L.pos.x, L.pos.z), [tr, tc] = cellOf(x, z);
  return bfs(sr, sc, tr, tc);
}

function canSeePlayer() {
  if (P.hidden) return false;
  const dx = P.pos.x - L.pos.x, dz = P.pos.z - L.pos.z, d = Math.hypot(dx, dz);
  let range = P.light ? 15 : 8.5;
  if (P.crouch) range *= 0.75;
  if (d > range) return false;
  const dot = (dx * Math.sin(L.facing) + dz * Math.cos(L.facing)) / (d || 1);
  // she also notices your flashlight beam on her even when facing away
  let lit = false;
  if (P.light && d < 13) {
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const to = new THREE.Vector3(L.pos.x - P.pos.x, 1.5 - camera.position.y, L.pos.z - P.pos.z).normalize();
    lit = fwd.dot(to) > 0.92;
  }
  if (d > 2.8 && dot < 0.3 && !lit) return false;
  return los(L.pos.x, L.pos.z, P.pos.x, P.pos.z);
}

function pickWander() {
  for (let i = 0; i < 40; i++) {
    let r, c;
    if (Math.random() < 0.4) { const [pr, pc] = cellOf(P.pos.x, P.pos.z); r = pr + ((Math.random() * 11) | 0) - 5; c = pc + ((Math.random() * 11) | 0) - 5; }
    else { r = (Math.random() * ROWS) | 0; c = (Math.random() * COLS) | 0; }
    if (!ladyPassable(r, c) || ch(r, c) === 'D') continue;
    const p = pathTo(cx(c), cz(r));
    if (p.length > 3) return p;
  }
  return [];
}

function startChase() {
  L.state = 'chase';
  sound.scream(0.75); sound.stinger();
  toast('RUN!', 1.5, true);
}

function stepToward(tx, tz, speed, dt) {
  const dx = tx - L.pos.x, dz = tz - L.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-4) return 0;
  const s = Math.min(d, speed * dt);
  L.pos.x += dx / d * s; L.pos.z += dz / d * s;
  const want = Math.atan2(dx, dz);
  let df = ((want - L.facing + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  L.facing += df * Math.min(1, dt * 6);
  L.stepAcc += s;
  return d - s;
}

function followPath(speed, dt) {
  if (!L.path.length) return false;
  const [r, c] = L.path[0];
  if (ch(r, c) === 'D') {
    const d = doors.get(key(r, c));
    if (!d.open && Math.hypot(d.x - L.pos.x, d.z - L.pos.z) < S * 0.95) {
      setDoor(d, true, L.pos); sound.doorCreakAt(d.x, 1.2, d.z, 0.6);
    }
  }
  if (stepToward(cx(c), cz(r), speed, dt) < 0.1) L.path.shift();
  return true;
}

function updateLady(dt) {
  if (L.grace > 0) L.grace -= dt;
  const sees = L.grace <= 0 && canSeePlayer();
  if (sees) {
    if (L.state !== 'chase') startChase();
    L.lastSeen = time; L.lastKnown.copy(P.pos);
  }
  const dist = Math.hypot(P.pos.x - L.pos.x, P.pos.z - L.pos.z);
  let speed = 0;
  switch (L.state) {
    case 'wander':
      speed = 1.2;
      if (!L.path.length) L.path = pickWander();
      followPath(speed, dt);
      break;
    case 'investigate':
      speed = 2.3;
      if (!followPath(speed, dt)) { L.state = 'search'; L.searchT = rnd(3, 5); }
      break;
    case 'search':
      L.searchT -= dt; L.facing += dt * 1.4 * Math.sin(time * 0.8);
      if (L.searchT <= 0) { L.state = 'wander'; L.path = []; }
      break;
    case 'chase': {
      speed = 3.15 + 0.25 * P.keys;
      const since = time - L.lastSeen;
      if (P.hidden) {
        if (P.hidden.caught) {
          const w = P.hidden.w, fx = w.x + w.dc * 1.0, fz = w.z + w.dr * 1.0;
          L.repath -= dt; if (L.repath <= 0) { L.path = pathTo(fx, fz); L.repath = 0.5; }
          if (!followPath(speed, dt)) stepToward(fx, fz, speed, dt);
          if (Math.hypot(fx - L.pos.x, fz - L.pos.z) < 0.6) { L.facing = Math.atan2(w.x - L.pos.x, w.z - L.pos.z); caught(); return; }
        } else { L.state = 'investigate'; L.path = pathTo(L.lastKnown.x, L.lastKnown.z); }
      } else if (sees && dist < 7) {
        stepToward(P.pos.x, P.pos.z, speed, dt); L.path = [];
      } else if (since < 2.5) {
        L.repath -= dt; if (L.repath <= 0 || !L.path.length) { L.path = pathTo(P.pos.x, P.pos.z); L.repath = 0.35; }
        if (!followPath(speed, dt)) stepToward(P.pos.x, P.pos.z, speed, dt);
      } else {
        L.state = 'investigate'; L.path = pathTo(L.lastKnown.x, L.lastKnown.z);
        toast('You lost her… for now.', 2);
      }
      L.voiceT -= dt;
      if (L.voiceT <= 0) { sound.hiss(); L.voiceT = rnd(1.2, 2.2); }
      break;
    }
  }

  // voice while roaming
  if (L.state !== 'chase') {
    L.voiceT -= dt;
    if (L.voiceT <= 0) {
      const r = Math.random();
      if (r < 0.35) sound.hum(); else if (r < 0.7) sound.whisper(); else sound.moan();
      if (L.pos.distanceTo(P.pos) < 22) lastHeard = { x: L.pos.x, z: L.pos.z, t: time };
      L.voiceT = rnd(6, 12);
    }
  }
  if (L.stepAcc > (L.state === 'chase' ? 0.9 : 0.7)) { L.stepAcc = 0; sound.shuffle(L.state === 'chase' ? 0.45 : 0.25); }

  if (!P.hidden && dist < 0.95 && L.grace <= 0) caught();
}

// ============================================================ HUD
function toast(text, dur = 3, danger = false) {
  const el = $('toast'); el.textContent = text; el.classList.toggle('danger', danger); el.classList.add('show'); msgT = dur;
}
function updateKeysHud() {
  $('keys').innerHTML = Array.from({ length: KEYS_NEEDED }, (_, i) => `<span class="${i < P.keys ? 'got' : ''}">🗝</span>`).join('');
}
updateKeysHud();

function promptText(f) {
  if (!f) return '';
  const k = isTouch ? 'USE' : 'E';
  switch (f.type) {
    case 'door': return `[${k}] ${f.door.open ? 'Close' : 'Open'} door`;
    case 'key': return `[${k}] Take key`;
    case 'wardrobe': return `[${k}] Hide in wardrobe`;
    case 'unhide': return `[${k}] Leave wardrobe`;
    case 'piano': return `[${k}] Play the piano (very loud)`;
    case 'radio': return time < f.ra.until ? 'Playing…' : `[${k}] Play gramophone (lures her here)`;
    case 'exit': return P.keys >= KEYS_NEEDED ? `[${k}] Unlock and escape` : `[${k}] Front door (${P.keys}/${KEYS_NEEDED} keys)`;
  }
  return '';
}

// ============================================================ end states
function caught() {
  if (state !== 'playing') return;
  state = 'dead'; deadT = 0;
  if (document.pointerLockElement) document.exitPointerLock();
  if (P.hidden) { const w = P.hidden.w; P.pos.set(w.x + w.dc * 0.3, 0, w.z + w.dr * 0.3); }
  sound.jumpscare();
  $('flash').classList.add('on');
  $('hideOverlay').classList.add('hidden');
  setTimeout(() => {
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    $('dead').classList.remove('hidden');
    $('deadTime').textContent = fmtTime(time - startTime);
  }, 1900);
}

function win() {
  state = 'won'; exitDoor.opening = true;
  exitDoor.locks.forEach(([a, b]) => { scene.remove(a); scene.remove(b); });
  sound.locked(); setTimeout(() => sound.bigDoor(), 300);
  const out = new THREE.PointLight(0xbfd4ff, 0, 30, 1); out.position.set(exitDoor.x, 1.6, exitDoor.z - 0.6); scene.add(out);
  exitDoor.light = out;
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => {
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    $('won').classList.remove('hidden'); $('wonTime').textContent = fmtTime(time - startTime);
  }, 2600);
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ============================================================ main loop
const clock = new THREE.Clock();
const fwd = new THREE.Vector3();
let hbT = 0, ambT = 15;

function updatePlayer(dt) {
  if (P.hidden) {
    const w = P.hidden.w;
    camera.position.set(w.x + w.dc * 0.15, 1.55, w.z + w.dr * 0.15);
    camera.rotation.set(P.pitch, P.yaw, 0);
    return;
  }
  let mx = 0, mz = 0;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) mz -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) mz += 1;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) mx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) mx += 1;
  mx += touch.mx; mz += touch.my;
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const moving = len > 0.1;
  const wantsRun = (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || touch.run) && moving && P.stamina > 0.05;
  const running = wantsRun && !P.crouch;
  if (running) P.stamina = Math.max(0, P.stamina - dt * 0.22);
  else P.stamina = Math.min(1, P.stamina + dt * (moving ? 0.1 : 0.18));
  const speed = P.crouch ? 1.3 : running ? 4.6 : 2.5;
  const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
  const vx = (mx * cos + mz * sin) * speed, vz = (-mx * sin + mz * cos) * speed;
  const ox = P.pos.x, oz = P.pos.z;
  P.pos.x += vx * dt; P.pos.z += vz * dt;
  resolve(P.pos, 0.32);
  const moved = Math.hypot(P.pos.x - ox, P.pos.z - oz);

  // footsteps
  P.stepAcc += moved;
  const stride = P.crouch ? 0.9 : running ? 1.9 : 1.35;
  if (P.stepAcc > stride) {
    P.stepAcc = 0;
    if (P.crouch) { sound.footstep(0.06); P.noise = Math.max(P.noise, 0.05); }
    else if (running) { sound.footstep(0.6); makeNoise(P.pos.x, P.pos.z, 15); }
    else { sound.footstep(0.28); makeNoise(P.pos.x, P.pos.z, 5); }
  }
  // creaky boards
  const [r, c] = cellOf(P.pos.x, P.pos.z), k = key(r, c);
  if (k !== P.cell) {
    P.cell = k;
    if (ch(r, c) === 'x') { sound.creak(P.crouch ? 0.2 : 0.5); makeNoise(P.pos.x, P.pos.z, P.crouch ? 4 : 10); }
    if (ch(r, c) === 'g') { sound.crunch(P.crouch ? 0.15 : 0.45); makeNoise(P.pos.x, P.pos.z, P.crouch ? 3 : 9); }
  } else if (ch(r, c) === 'g' && moved > 0 && Math.random() < dt * (P.crouch ? 0.6 : 3)) {
    sound.crunch(P.crouch ? 0.08 : 0.25); makeNoise(P.pos.x, P.pos.z, P.crouch ? 2 : 6);
  }
  // bottles: kicked unless you sneak past
  for (const b of bottles) {
    if (b.kicked || Math.hypot(b.x - P.pos.x, b.z - P.pos.z) > 0.6) continue;
    if (P.crouch) { if (!b.warned) { b.warned = true; sound.clatter(0.12); makeNoise(b.x, b.z, 3); toast('Careful… bottles.', 2); } continue; }
    b.kicked = true; sound.clatter(running ? 0.9 : 0.6); makeNoise(b.x, b.z, running ? 18 : 13);
    const dir = Math.atan2(vz, vx);
    b.items.forEach(it => { const a = dir + rnd(-0.8, 0.8), sp = rnd(1.5, 3.5) * (running ? 1.5 : 1); it.vx = Math.cos(a) * sp; it.vz = Math.sin(a) * sp; it.spin = rnd(-12, 12); it.obj.rotation.z = Math.PI / 2; it.obj.position.y = 0.04; });
  }
  // bumping the piano while running
  if (running) for (const pi of pianos) if (Math.hypot(pi.x - P.pos.x, pi.z - P.pos.z) < 1.25) playPiano(pi, false);
  // vases
  for (const v of vases) if (!v.broken && Math.hypot(v.x - P.pos.x, v.z - P.pos.z) < 0.55) { breakVase(v); sound.crash(); makeNoise(v.x, v.z, 22); }

  // camera
  const eyeT = P.crouch ? 1.0 : 1.65; P.eye += (eyeT - P.eye) * Math.min(1, dt * 8);
  if (moving) P.bob += moved * (running ? 4.2 : 5.2);
  const bobA = running ? 0.06 : P.crouch ? 0.015 : 0.035;
  camera.position.set(P.pos.x, P.eye + Math.sin(P.bob) * bobA, P.pos.z);
  camera.rotation.set(P.pitch, P.yaw, Math.sin(P.bob * 0.5) * bobA * 0.25);
}

function updateWorld(dt) {
  // doors
  for (const d of doors.values()) {
    d.angle += (d.target - d.angle) * Math.min(1, dt * 5);
    d.pivot.rotation.y = d.angle;
  }
  // rolling bottles
  for (const b of bottles) if (b.kicked) for (const it of b.items) {
    if (Math.abs(it.vx) + Math.abs(it.vz) < 0.01) continue;
    const p = it.obj.position; p.x += it.vx * dt; p.z += it.vz * dt;
    const [r, c] = cellOf(p.x, p.z); if (cellBoxes(r, c).some(bb => p.x > bb[0] && p.x < bb[1] && p.z > bb[2] && p.z < bb[3])) { p.x -= it.vx * dt * 2; p.z -= it.vz * dt * 2; it.vx *= -0.4; it.vz *= -0.4; }
    it.vx *= 1 - dt * 1.8; it.vz *= 1 - dt * 1.8; it.obj.rotation.y += it.spin * dt; it.spin *= 1 - dt * 1.8;
  }
  // gramophones keep calling her while they play
  for (const ra of radios) if (time < ra.until) {
    ra.disc.rotation.y += dt * 3.5;
    ra.pulse -= dt; if (ra.pulse <= 0) { ra.pulse = 1; makeNoise(ra.x, ra.z, 38, 'lure'); }
  }
  // grandfather clocks: swinging pendulum and an occasional chime
  for (const cl of clocks) {
    cl.pend.rotation.z = Math.sin(time * 2.2) * 0.15;
    cl.hand.rotation.z = -time * 0.02;
    if (state === 'playing') {
      cl.next -= dt;
      if (cl.next <= 0) {
        cl.next = rnd(70, 130);
        if (!cl.panner) cl.panner = sound.panner(cl.x, 2, cl.z);
        sound.clockChime(cl.panner, 3);
        makeNoise(cl.x, cl.z, 12, 'world');
      }
    }
  }
  // keys spin
  for (const k of keyItems) if (!k.taken) { k.g.rotation.y += dt * 1.5; k.g.position.y = 0.38 + Math.sin(time * 2 + k.x) * 0.03; }
  // lamps flicker; violently near the lady
  for (const l of lamps) {
    const dl = Math.hypot(l.x - L.pos.x, l.z - L.pos.z);
    let f = 0.85 + Math.sin(time * 7 + l.ph) * 0.06 + Math.sin(time * 23 + l.ph * 2) * 0.05;
    if (dl < 6.5) f *= Math.random() < 0.35 ? 0.05 : rnd(0.3, 1.1);
    else if (Math.random() < 0.002) l.dead = rnd(0.05, 0.25);
    if (l.dead > 0) { l.dead -= dt; f *= 0.08; }
    l.light.intensity = l.base * f;
    l.spr.material.opacity = 0.55 * f;
    l.flames.forEach(fl => fl.scale.y = 0.8 + Math.random() * 0.4 * f);
  }
  // flashlight flicker when she's close
  if (P.light && !P.hidden) {
    const dl = L.pos.distanceTo(P.pos);
    flashlight.intensity = dl < 7 && Math.random() < 0.25 ? rnd(0, 20) : 45;
  }
  // exit door animation
  if (exitDoor.opening) {
    exitDoor.halves.forEach((h, i) => { h.rotation.y += ((i ? -1 : 1) * 1.6 - h.rotation.y) * dt * 1.2; });
    exitDoor.light.intensity = Math.min(60, exitDoor.light.intensity + dt * 30);
  }
}

function render3dLady(dt) {
  const mode = state === 'dead' ? 'scare' : L.state === 'chase' ? 'chase' : 'walk';
  if (state === 'dead') {
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    lady.root.position.set(camera.position.x + fwd.x * 0.5, camera.position.y - ladyModel.headY + Math.random() * 0.03, camera.position.z + fwd.z * 0.5);
    lady.root.rotation.y = Math.atan2(-fwd.x, -fwd.z);
    lady.root.visible = true;
    if (ladyModel.head) {
      // put her face ~0.75 m in front of the camera, whatever pose the run cycle is in
      lady.root.updateMatrixWorld(true);
      const hp = ladyModel.head.getWorldPosition(new THREE.Vector3());
      lady.root.position.x += camera.position.x + fwd.x * 0.75 - hp.x;
      lady.root.position.z += camera.position.z + fwd.z * 0.75 - hp.z;
      lady.root.position.y += camera.position.y + 0.12 - hp.y;
    }
  } else {
    lady.root.position.set(L.pos.x, 0, L.pos.z);
    lady.root.rotation.y = L.facing;
    // occasional glitch-blink while chasing
    L.glitch -= dt;
    if (L.state === 'chase' && Math.random() < 0.01) L.glitch = 0.06;
    lady.root.visible = L.glitch <= 0;
  }
  lady.animate(time, dt, mode);
  // measured ground speed drives the run cycle of the loaded model
  const moved = L.prevX === undefined ? 0 : Math.hypot(L.pos.x - L.prevX, L.pos.z - L.prevZ);
  L.prevX = L.pos.x; L.prevZ = L.pos.z;
  const v = dt > 0 ? moved / dt : 0;
  L.vel = (L.vel || 0) + (v - (L.vel || 0)) * Math.min(1, dt * 6);
  if (ladyModel.root) {
    lady.body.position.y = 0; lady.body.rotation.z = 0;
    if (ladyModel.mixer) {
      // the clip is a 0.5 s run loop covering roughly 3 m/s; slow it right down when she creeps
      const ts = state === 'dead' ? 1.4 : Math.max(0.12, L.vel / 3.2);
      ladyModel.action.timeScale = ts;
      ladyModel.mixer.update(dt);
    }
  }
}

function updateAudio(dt) {
  if (!sound.ready) return;
  camera.getWorldDirection(fwd);
  sound.setListener(camera.position, fwd);
  sound.setPos(sound.ladyP, L.pos.x, 1.8, L.pos.z);
  const d = L.pos.distanceTo(P.pos);
  sound.setTension(state === 'playing' ? clamp(1 - d / 14, 0, 1) + (L.state === 'chase' ? 0.6 : 0) : 0);
  // heartbeat
  hbT -= dt;
  if (state === 'playing' && (d < 14 || L.state === 'chase')) {
    if (hbT <= 0) {
      const k = L.state === 'chase' ? 1 : clamp(1 - d / 14, 0, 1);
      sound.heartbeat(0.25 + k * 0.5); hbT = 1.1 - k * 0.65;
    }
  }
  // ambient scares
  ambT -= dt;
  if (state === 'playing' && ambT <= 0) {
    ambT = rnd(18, 35);
    const a = rnd(0, Math.PI * 2), r = rnd(8, 14), x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
    if (Math.random() < 0.6) sound.knock(x, 1.5, z); else sound.doorCreakAt(x, 1.2, z, 0.35);
  }
}

// ============================================================ minimap
const MM_CELL = isTouch ? 5 : 6;
const mm = $('minimap'), mmx = mm.getContext('2d');
mm.width = COLS * MM_CELL; mm.height = ROWS * MM_CELL;
const explored = new Uint8Array(ROWS * COLS);
let lastHeard = null; // {x, z, t}: where she was when the player last heard her

function exploreAround() {
  const [pr, pc] = cellOf(P.pos.x, P.pos.z);
  for (let r = pr - 3; r <= pr + 3; r++) for (let c = pc - 3; c <= pc + 3; c++) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS || explored[r * COLS + c]) continue;
    if (Math.abs(r - pr) <= 1 && Math.abs(c - pc) <= 1) { explored[r * COLS + c] = 1; continue; }
    // reveal a cell if we can see its centre (walls: if we can see the cell next to it)
    const t = ch(r, c);
    if (t === '#' || t === 'E' || t === 'W') {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (!blocksSight(nr, nc) && Math.abs(nr - pr) + Math.abs(nc - pc) < Math.abs(r - pr) + Math.abs(c - pc) && los(P.pos.x, P.pos.z, cx(nc), cz(nr))) { explored[r * COLS + c] = 1; break; }
      }
    } else if (los(P.pos.x, P.pos.z, cx(c), cz(r))) explored[r * COLS + c] = 1;
  }
}

function drawMinimap() {
  if (mm.classList.contains('off')) return;
  const k = MM_CELL;
  mmx.clearRect(0, 0, mm.width, mm.height);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!explored[r * COLS + c]) continue;
    const t = ch(r, c);
    let col = '#3a3530';
    if (t === '#') col = '#5a1c18';
    else if (t === 'E') col = P.keys >= KEYS_NEEDED ? '#7fd07a' : '#c9a043';
    else if (t === 'D') col = doors.get(key(r, c)).open ? '#6b4a2e' : '#9a6a3a';
    else if (t === 'W') col = '#2c4a66';
    else if (t === 'T') col = '#4a3020';
    else if (t === 'p') col = '#4a2a55';
    else if (t === 'r') col = '#9a7a2a';
    else if (t === 'c') col = '#5a4220';
    mmx.fillStyle = col; mmx.fillRect(c * k, r * k, k, k);
    if (t === 'x') { mmx.fillStyle = '#1a1410'; mmx.fillRect(c * k + 2, r * k + k / 2 - 1, k - 4, 2); }
  }
  const tx = x => x / S * k + k / 2, tz = z => z / S * k + k / 2;
  // undiscovered vases and visible keys
  for (const b of bottles) {
    const [r, c] = cellOf(b.x, b.z);
    if (!b.kicked && explored[r * COLS + c]) { mmx.fillStyle = '#5fae5a'; mmx.fillRect(tx(b.x) - 1.5, tz(b.z) - 1.5, 3, 3); }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (G[r][c] === 'g' && explored[r * COLS + c]) {
    mmx.fillStyle = '#9fd4ff'; mmx.fillRect(c * k + 1, r * k + 1, 1.5, 1.5); mmx.fillRect(c * k + k - 2.5, r * k + k / 2, 1.5, 1.5); mmx.fillRect(c * k + k / 2, r * k + k - 2.5, 1.5, 1.5);
  }
  for (const ra of radios) if (time < ra.until) {
    mmx.strokeStyle = `rgba(255,210,120,${1 - (time % 1)})`; mmx.lineWidth = 1;
    mmx.beginPath(); mmx.arc(tx(ra.x), tz(ra.z), 2 + (time % 1) * 8, 0, Math.PI * 2); mmx.stroke();
  }
  for (const v of vases) {
    const [r, c] = cellOf(v.x, v.z);
    if (!v.broken && explored[r * COLS + c]) { mmx.fillStyle = '#c8d4ee'; mmx.fillRect(tx(v.x) - 1.5, tz(v.z) - 1.5, 3, 3); }
  }
  for (const kk of keyItems) {
    const [r, c] = cellOf(kk.x, kk.z);
    if (kk.taken || !explored[r * COLS + c]) continue;
    mmx.fillStyle = `rgba(255,210,90,${0.6 + Math.sin(time * 5) * 0.4})`;
    mmx.beginPath(); mmx.arc(tx(kk.x), tz(kk.z), 2.6, 0, Math.PI * 2); mmx.fill();
  }
  // the lady: only when close, chasing, or recently heard
  const dl = L.pos.distanceTo(P.pos);
  if (state === 'playing' && (dl < 9 || L.state === 'chase')) {
    mmx.fillStyle = `rgba(230,40,30,${0.55 + Math.sin(time * 9) * 0.45})`;
    mmx.beginPath(); mmx.arc(tx(L.pos.x), tz(L.pos.z), 3.2, 0, Math.PI * 2); mmx.fill();
  } else if (lastHeard && time - lastHeard.t < 4) {
    const a = 1 - (time - lastHeard.t) / 4, rr = 3 + (time - lastHeard.t) * 4;
    mmx.strokeStyle = `rgba(230,40,30,${a})`; mmx.lineWidth = 1.5;
    mmx.beginPath(); mmx.arc(tx(lastHeard.x), tz(lastHeard.z), rr, 0, Math.PI * 2); mmx.stroke();
  }
  // player arrow (camera looks along (-sin yaw, -cos yaw))
  const px = tx(P.pos.x), pz = tz(P.pos.z), a = Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw));
  mmx.save(); mmx.translate(px, pz); mmx.rotate(a);
  mmx.fillStyle = '#f2ead8';
  mmx.beginPath(); mmx.moveTo(5, 0); mmx.lineTo(-3.5, 3.2); mmx.lineTo(-1.5, 0); mmx.lineTo(-3.5, -3.2); mmx.closePath(); mmx.fill();
  mmx.restore();
}

function updateHud(dt) {
  exploreAround();
  drawMinimap();
  P.noise = Math.max(0, P.noise - dt * 0.6);
  $('noiseFill').style.width = (P.noise * 100) + '%';
  $('noiseFill').style.background = P.noise > 0.6 ? '#d4302a' : P.noise > 0.3 ? '#d49a2a' : '#8a8a8a';
  $('stamFill').style.width = (P.stamina * 100) + '%';
  $('stance').textContent = P.hidden ? 'HIDDEN' : P.crouch ? 'SNEAKING' : 'WALKING';
  focus = state === 'playing' ? findFocus() : null;
  const pt = promptText(focus); const pe = $('prompt');
  pe.textContent = pt; pe.style.opacity = pt ? 1 : 0;
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('toast').classList.remove('show'); }
  const d = L.pos.distanceTo(P.pos);
  $('vignette').style.opacity = state === 'playing' ? clamp(0.55 + (1 - d / 10) * 0.45 + (L.state === 'chase' ? 0.2 : 0), 0.55, 1) : 0.7;
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  if (state === 'playing') {
    updatePlayer(dt);
    updateLady(dt);
  } else if (state === 'menu') {
    // slow idle camera on the title screen
    camera.position.set(P.pos.x, 1.6, P.pos.z);
    camera.rotation.set(Math.sin(time * 0.2) * 0.05, P.yaw + Math.sin(time * 0.15) * 0.6, 0);
  } else if (state === 'dead') {
    deadT += dt;
    camera.position.x += (Math.random() - 0.5) * 0.04; camera.position.y += (Math.random() - 0.5) * 0.04;
  } else if (state === 'won') {
    camera.getWorldDirection(fwd);
    const tx = exitDoor.x, tz = exitDoor.z - 0.9;
    P.pos.x += (tx - P.pos.x) * dt * 0.6; P.pos.z += (tz - P.pos.z) * dt * 0.6;
    camera.position.set(P.pos.x, 1.6, P.pos.z);
    let dy = ((Math.PI - P.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    P.yaw += dy * dt * 2; P.pitch *= 0.95;
    camera.rotation.set(P.pitch, P.yaw, 0);
  }
  updateWorld(dt);
  render3dLady(dt);
  updateAudio(dt);
  if (state !== 'menu') updateHud(dt);
  renderer.render(scene, camera);
}
loop();

// debug hook for testing
window.__game = { bottles, radios, ladyModel, P, L, state: () => state, doors, keyItems, camera, explored };
