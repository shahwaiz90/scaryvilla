import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FLOORS, S, H, FH, ROOMS, SAFE_ROOM } from './map.js';
import * as TX from './textures.js';
import { Sound } from './audio.js';
import { buildLady } from './lady.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROP_MODELS, PROPS, PAINTINGS } from './props.js';
import { CHAPTERS, STEPS, ITEMS, ENDINGS } from './story.js';
import { Voices, CHATTER, REACT, MEMORIES } from './voices.js';
import * as LB from './leaderboard.js';

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const sound = new Sound();

// ============================================================ coins, store, saved progress
const SAVE_KEY = 'scaryvilla.save.v1';
const save = (() => {
  const fresh = { coins: 20, items: {} };   // a little pocket money to try the store
  try { return Object.assign(fresh, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { return fresh; }
})();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode: progress lasts this visit */ } };

// sound on / off (remembered)
const voices = new Voices();
function applySound() {
  sound.setMuted(!!save.muted);
  voices.enabled = !save.muted && save.voices !== false;
  if (!voices.enabled) voices.cancel();
  document.querySelectorAll('.voiceBtn').forEach(b => { b.textContent = voices.enabled ? '🗣 Voices on' : '🗣 Voices off'; b.classList.toggle('off', !voices.enabled); });
  document.querySelectorAll('.soundBtn').forEach(b => { b.textContent = save.muted ? '🔇 Sound off' : '🔊 Sound on'; b.classList.toggle('off', !!save.muted); });
}
function toggleSound() { save.muted = !save.muted; persist(); applySound(); }
function toggleVoices() { save.voices = save.voices === false; persist(); applySound(); }
document.querySelectorAll('.voiceBtn').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleVoices(); }));
document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleSound(); }));
document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('touchstart', e => { e.stopPropagation(); }, { passive: true }));
applySound();
const owned = id => save.items[id] || 0;

// ---------- graphics quality (Low / Medium / High), remembered; phones default to Low
const GFX_LEVELS = ['low', 'medium', 'high'];
const GFX = GFX_LEVELS.includes(save.gfx) ? save.gfx : (isTouch ? 'low' : 'high');
const Q = {
  low:    { ratio: 0.75, aa: false, shadows: false, shadowSize: 256, lights: 3, cull: 18, fog: 0.07, fogOut: 0.014, normalMaps: false, smallTex: true, props: 'few', furniture: false },
  medium: { ratio: 1, aa: false, shadows: true, shadowSize: 512, lights: 6, cull: 26, fog: 0.055, fogOut: 0.012, normalMaps: true, smallTex: true, props: 'all', furniture: true },
  high:   { ratio: Math.min(devicePixelRatio, 1.5), aa: true, shadows: true, shadowSize: 1024, lights: 10, cull: 32, fog: 0.045, fogOut: 0.011, normalMaps: true, smallTex: false, props: 'all', furniture: true },
}[GFX];
const FEW_PROPS = new Set(['couch', 'skeleton', 'bathtub', 'corpse', 'coffin', 'doll', 'bed', 'fireplace', 'rocker', 'clock', 'chandelier']);
const GFX_LABEL = { low: 'Low', medium: 'Medium', high: 'High' };
document.querySelectorAll('.gfxBtn').forEach(b => {
  b.textContent = `⚙ Graphics: ${GFX_LABEL[GFX]}`;
  b.addEventListener('click', e => { e.stopPropagation(); save.gfx = GFX_LEVELS[(GFX_LEVELS.indexOf(GFX) + 1) % 3]; persist(); location.reload(); });
});

const STORE = [
  { id: 'hint', icon: '👁', name: 'Ghost sense', desc: 'One extra hint: see where she is for 6 seconds. (You get 1 free hint every game.)', price: 10, consumable: true },
  { id: 'firecracker', icon: '🧨', name: 'Firecracker', desc: 'Start your next game holding one. Throw it and it bangs for 4 seconds: she can\'t resist.', price: 15, consumable: true },
  { id: 'map', icon: '🗺', name: 'Old floor plan', desc: 'Start your next game with the whole mansion already on your map.', price: 20, consumable: true },
  { id: 'charm', icon: '🧿', name: 'Protective charm', desc: 'Survive being caught once. She recoils and vanishes elsewhere.', price: 50, consumable: true },
  { id: 'shoes', icon: '🥿', name: 'Soft slippers', desc: 'Permanent: your footsteps are much quieter.', price: 40 },
  { id: 'lungs', icon: '🫁', name: 'Iron lungs', desc: 'Permanent: run for longer and catch your breath faster.', price: 35 },
  { id: 'cell', icon: '🔋', name: 'Long-life battery', desc: 'Permanent: your flashlight lasts much longer.', price: 35 },
  { id: 'lens', icon: '🔦', name: 'Wide lens', desc: 'Permanent: a brighter, wider flashlight beam.', price: 45 },
];
function addCoins(n, why) {
  save.coins += n; persist(); updateCoinsHud();
  if (why) toast(`+${n} coins · ${why}`, 2.5);
}
function updateCoinsHud() {
  document.querySelectorAll('.coinCount').forEach(el => { el.textContent = save.coins; });
}
function renderStore() {
  updateCoinsHud();
  const grid = document.getElementById('storeGrid'); grid.innerHTML = '';
  for (const it of STORE) {
    const have = owned(it.id), maxed = !it.consumable && have > 0, afford = save.coins >= it.price;
    const card = document.createElement('div'); card.className = 'item' + (maxed ? ' owned' : '');
    card.innerHTML = `<div class="icon">${it.icon}</div><div class="name">${it.name}</div><div class="desc">${it.desc}</div>
      <div class="have">${it.consumable ? `You have: ${have}` : maxed ? 'OWNED' : 'Upgrade'}</div>`;
    const b = document.createElement('button'); b.className = 'buy';
    b.textContent = maxed ? 'Owned' : `🪙 ${it.price}`; b.disabled = maxed || !afford;
    b.addEventListener('click', () => {
      if (save.coins < it.price || (maxed)) return;
      save.coins -= it.price; save.items[it.id] = have + 1; persist();
      if (sound.ready) sound.coin();
      renderStore();
    });
    card.appendChild(b); grid.appendChild(card);
  }
}
let storeReturn = 'start';
function openStore(from) {
  storeReturn = from;
  ['start', 'dead', 'won', 'ending'].forEach(id => document.getElementById(id).classList.add('hidden'));
  renderStore(); document.getElementById('store').classList.remove('hidden');
}
document.querySelectorAll('.storeBtn').forEach(b => b.addEventListener('click', () => openStore(b.dataset.from)));
updateCoinsHud();
document.getElementById('storeBack').addEventListener('click', () => {
  document.getElementById('store').classList.add('hidden');
  document.getElementById(storeReturn).classList.remove('hidden');
});
if (isTouch) document.body.classList.add('touch');

// ============================================================ grid (one per floor)
const NF = FLOORS.length;
const G = FLOORS.map(f => f.rows.map(r => r.split('')));
const ROWS = G[0].length, COLS = G[0][0].length;
const key = (f, r, c) => (f * 100 + r) * 100 + c;
const rc = (r, c) => r * 1000 + c;
const ch = (f, r, c) => { if (f < 0 || f >= NF || r < 0 || c < 0 || r >= ROWS || c >= COLS) return '#'; const t = G[f][r][c]; return t === ' ' ? '#' : t; };
const CRYPT = 2, CRYPT_Y = -4.6;   // the crypt is floor 2, but it lies underground
const cx = c => c * S, cz = r => r * S, fy = f => f === CRYPT ? CRYPT_Y : f * FH;
const cellOf = (x, z) => [Math.round(z / S), Math.round(x / S)];
const FLOORISH = '.xlvKbgwqh';

let playerStart, ladyStart, exitCell, foyerStart;
const closetCells = new Set();
const keyCands = [];
for (let f = 0; f < NF; f++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const t = G[f][r][c];
  if (t === 'P') { playerStart = [f, r, c]; G[f][r][c] = exitCell && r > exitCell[1] ? ch(f, r - 1, c) : '.'; }
  if (t === 'F') { foyerStart = [f, r, c]; G[f][r][c] = '.'; }
  if (t === 'L') { ladyStart = [f, r, c]; G[f][r][c] = '.'; }
  if (t === 'K') { keyCands.push([f, r, c]); G[f][r][c] = '.'; }
  if (t === 'E') exitCell = [f, r, c];
  if (t === 'O') { closetCells.add(key(f, r, c)); G[f][r][c] = 'W'; }
}
// Outside: everything south of the front wall is the lawn, the beach and the sea (ground floor only).
const HOUSE_ROW = exitCell[1];                   // the row of the front wall
const OUTDOOR = ',:-~G|HBZsJ=%';
const FRONT_Z = cz(HOUSE_ROW) + S / 2;           // the outside face of the front wall
// The front doors stand open when you arrive, slam shut once you're inside, and open again when you unlock them.
const front = { trapped: false, escaped: false };
G[0][exitCell[1]][exitCell[2]] = 'e';            // 'e' = open doorway, 'E' = shut and locked
const KEYS_NEEDED = 3;
keyCands.sort(() => Math.random() - 0.5);
keyCands.splice(0, keyCands.length, ...keyCands.filter(k => k[0] !== CRYPT));   // keys stay in the house
// make sure at least one key is on each floor
function pickKeys(cands) {   // one key on each floor, the third anywhere
  const out = [cands.find(k => k[0] === 0), cands.find(k => k[0] === 1)];
  for (const k of cands) if (out.length < KEYS_NEEDED && !out.includes(k)) out.push(k);
  return out;
}
const keyCells = pickKeys(keyCands);

// ============================================================ stairs
// Stair runs are drawn on the ground floor; the upper floor has 'o' (open stairwell) above them.
const STAIR_DIRS = { '^': [-1, 0], 'u': [1, 0], '{': [0, -1], '}': [0, 1] };
const stairCells = new Map(), runs = [], landingOf = new Map();
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const t = G[0][r][c], d = STAIR_DIRS[t];
  if (!d || ch(0, r - d[0], c - d[1]) === t) continue;          // only start at a bottom step
  const cells = []; let rr = r, cc = c;
  while (ch(0, rr, cc) === t) { cells.push([rr, cc]); rr += d[0]; cc += d[1]; }
  const run = { cells, dr: d[0], dc: d[1], n: cells.length, entry: [r - d[0], c - d[1]], landing: [rr, cc], top: cells[cells.length - 1] };
  runs.push(run); landingOf.set(rc(rr, cc), run);
  cells.forEach(([a, b], i) => stairCells.set(rc(a, b), { run, i }));
}
const stairAt = (r, c) => stairCells.get(rc(r, c)) || null;
function stairProgress(st, x, z) {
  const run = st.run, [br, bc] = run.cells[0];
  const bx = cx(bc) - run.dc * S / 2, bz = cz(br) - run.dr * S / 2;
  return clamp(((x - bx) * run.dc + (z - bz) * run.dr) / (run.n * S), 0, 1);
}
// Can you step from (r,c) across side (dr,dc) while on level f? Handles stair sides, bottoms and tops.
function edgeOpen(r, c, dr, dc, f) {
  const st = stairAt(r, c), ns = stairAt(r + dr, c + dc);
  if (st && ns) return st.run === ns.run || (st.run.dr === ns.run.dr && st.run.dc === ns.run.dc && st.i === ns.i);
  if (st) {
    if (dr === -st.run.dr && dc === -st.run.dc && st.i === 0) return f === 0;
    if (dr === st.run.dr && dc === st.run.dc && st.i === st.run.n - 1) return f === 1;
    return false;
  }
  if (ns) return dr === ns.run.dr && dc === ns.run.dc && ns.i === 0 && f === 0;
  return true;
}
// which room a position is in ("the library", "the grand staircase", ...)
function roomAt(f, x, z) {
  const [r, c] = cellOf(x, z), st = stairAt(r, c);
  if (st) return st.run.n >= 3 ? 'grand staircase' : 'servant stairs';
  const find = (rr, cc) => { const hit = ROOMS.find(([rf, r0, r1, c0, c1]) => rf === f && rr >= r0 && rr <= r1 && cc >= c0 && cc <= c1); return hit && hit[5]; };
  let name = find(r, c);
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!name) name = find(r + dr, c + dc);   // doorways
  return name || 'mansion';
}

// height of the ground at (x,z) for someone on floor f
function groundAt(x, z, f) {
  const [r, c] = cellOf(x, z), st = f === CRYPT ? null : stairAt(r, c);
  if (!st) return { y: fy(f), f };
  const y = stairProgress(st, x, z) * FH;
  return { y, f: y > FH / 2 ? 1 : 0 };
}

// ============================================================ renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q.ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.55;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x0b0908, Q.fog);
const HEMI = 0.95, FLASH = 60;   // overall brightness
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 90);
camera.rotation.order = 'YXZ';
scene.add(camera);
const hemi = new THREE.HemisphereLight(0x5a6478, 0x2a1a10, HEMI);
scene.add(hemi);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ============================================================ materials
// Photo textures from Poly Haven (CC0). The hand-drawn canvas textures show until they load.
const TEX_DIR = Q.smallTex ? 'assets/textures/512/' : 'assets/textures/';   // phones get half-size textures (~1 MB instead of 10)
const texLoader = new THREE.TextureLoader();
function photo(name, map, rx = 1, ry = rx, srgb = false) {
  const t = texLoader.load(`${TEX_DIR}${name}_${map}_1k.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbrMat(name, rx = 1, ry = rx, extra = {}, fallback = null) {
  const mat = new THREE.MeshStandardMaterial({ map: fallback, roughness: 0.85, ...extra });
  const maps = {}; let loaded = 0;
  const want = Q.normalMaps ? [['map', 'diff', true], ['normalMap', 'nor_gl', false], ['roughnessMap', 'rough', false]] : [['map', 'diff', true]];
  for (const [k, file, srgb] of want) {
    maps[k] = texLoader.load(`${TEX_DIR}${name}_${file}_1k.jpg`, () => {
      if (++loaded < want.length) return;
      Object.assign(mat, maps); mat.roughness = 1; mat.needsUpdate = true;
    });
    const t = maps[k]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  }
  return mat;
}

const wallMat = new THREE.MeshStandardMaterial({ map: TX.wallpaper(), roughness: 0.92 });
Promise.all(['decrepit_wallpaper_diff_1k.jpg', 'dark_paneled_wood_diff_1k.jpg'].map(f => new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = TEX_DIR + f; })))
  .then(([wall, wood]) => {
    wallMat.map = TX.composeWall(wall, wood);
    wallMat.normalMap = photo('decrepit_wallpaper', 'nor_gl');
    wallMat.roughnessMap = photo('decrepit_wallpaper', 'rough'); wallMat.roughness = 1;
    wallMat.needsUpdate = true;
  }).catch(() => { /* keep the canvas wallpaper */ });
const woodMat = pbrMat('dark_paneled_wood', 1, 1, {}, TX.wood());
const darkWood = pbrMat('dark_wood', 1, 1, { color: 0xc8b0a0 });
const stairWood = pbrMat('dark_wood', 0.5, 0.5, { color: 0x8a6a52 });
const brass = new THREE.MeshStandardMaterial({ color: 0xa07a35, roughness: 0.35, metalness: 0.8 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.3, metalness: 0.9 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc070 });
const candleMat = new THREE.MeshStandardMaterial({ color: 0xe8e0c8 });
const windowMat = new THREE.MeshStandardMaterial({ color: 0x0b1424, emissive: 0x2a3f6a, emissiveIntensity: 0.25, roughness: 0.1, metalness: 0.2 });
const glowTex = TX.glow();

const doors = new Map(), wardrobes = new Map(), furniture = new Map();
const vases = [], keyItems = [], lamps = [], interactables = [];
const bottles = [], lures = [], pianos = [], clocks = [], armors = [], chimes = [], toys = [], phones = [];
const pickups = [], projectiles = [];
let exitDoor;

// ============================================================ world build
function buildWorld() {
  const m = new THREE.Matrix4();
  // walls: ground floor walls go all the way up to the next floor
  for (let f = 0; f < NF; f++) {
    const cells = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if ('#E'.includes(G[f][r][c])) cells.push([r, c]);
    const h = f === 0 ? FH : H;
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(S, h, S), f === CRYPT ? cryptWallMat : wallMat, cells.length);
    cells.forEach(([r, c], i) => { m.makeTranslation(cx(c), fy(f) + h / 2, cz(r)); walls.setMatrixAt(i, m); });
    walls.castShadow = walls.receiveShadow = true;
    scene.add(walls);
  }
  const HR = HOUSE_ROW + 1, W = COLS * S, D = HR * S, mx = (COLS - 1) * S / 2, mz = (HR - 1) * S / 2;   // floor and roof cover the house only
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, D), pbrMat('herringbone_parquet', COLS, HR, {}, TX.floor(COLS / 1.3, HR / 1.3)));
  ground.rotation.x = -Math.PI / 2; ground.position.set(mx, 0, mz); ground.receiveShadow = true; scene.add(ground);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, D), pbrMat('ceiling_interior', COLS, HR, { normalScale: new THREE.Vector2(0.4, 0.4) }, TX.ceiling(COLS / 2, HR / 2)));
  roof.rotation.x = Math.PI / 2; roof.position.set(mx, fy(1) + H, mz); scene.add(roof);
  // between floors: per-cell ceiling tiles below and floor tiles above, with holes over the stairs
  const tileFloorMat = pbrMat('herringbone_parquet', 1, 1, {}, TX.floor(1, 1));
  const tileCeilMat = pbrMat('ceiling_interior', 1, 1, { normalScale: new THREE.Vector2(0.4, 0.4) }, TX.ceiling(1, 1));
  for (let f = 1; f <= 1; f++) {
    const cells = [];
    for (let r = 0; r <= HOUSE_ROW; r++) for (let c = 0; c < COLS; c++) if (!'#E'.includes(G[f][r][c]) && !stairAt(r, c)) cells.push([r, c]);
    const flo = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), tileFloorMat, cells.length);
    const cei = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S).rotateX(Math.PI / 2), tileCeilMat, cells.length);
    cells.forEach(([r, c], i) => {
      m.makeTranslation(cx(c), fy(f), cz(r)); flo.setMatrixAt(i, m);
      m.makeTranslation(cx(c), fy(f - 1) + H, cz(r)); cei.setMatrixAt(i, m);
    });
    flo.receiveShadow = true; scene.add(flo, cei);
    // the edge of the slab around the stairwell
    const slab = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 });
    for (const [k, st] of stairCells) {
      const r = Math.floor(k / 1000), c = k % 1000;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (stairAt(r + dr, c + dc) || '#E'.includes(ch(f, r + dr, c + dc))) continue;
        const e = new THREE.Mesh(new THREE.BoxGeometry(dc ? 0.05 : S, FH - H, dr ? 0.05 : S), slab);
        e.position.set(cx(c) + dc * S / 2, fy(f - 1) + H + (FH - H) / 2, cz(r) + dr * S / 2); scene.add(e);
      }
    }
  }

  const brokenTex = TX.brokenBoards();
  const paintings = [0, 1, 2, 3].map(i => TX.painting(i));
  const webTex = TX.cobweb();
  const webMat = new THREE.MeshBasicMaterial({ map: webTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6 });
  const paintMats = paintings.map(p => new THREE.MeshStandardMaterial({ map: p, roughness: 0.6 }));
  const brokenMat = new THREE.MeshStandardMaterial({ map: brokenTex, transparent: true, roughness: 0.9, depthWrite: false });

  for (let f = 0; f < NF; f++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = G[f][r][c], x = cx(c), z = cz(r), y0 = fy(f);
    if (t === 'D') buildDoor(f, r, c);
    else if (t === 'W') buildWardrobe(f, r, c);
    else if (t === 'T') buildTable(f, x, z);
    else if (t === 'v') buildVase(f, x, z);
    else if (t === 'l') buildLamp(f, x, z);
    else if (t === 'E' || t === 'e') buildExit(r, c);
    else if (t === 'b') buildBottles(f, x, z);
    else if (t === 'g') buildGlass(f, x, z);
    else if (t === 'p') buildPiano(f, r, c);
    else if (t === 'r') buildGramophone(f, r, c);
    else if (t === 'm') buildMusicBox(f, r, c);
    else if (t === 'c') buildClock(f, r, c);
    else if (t === 'a') buildArmor(f, r, c);
    else if (t === 'h') buildChimes(f, x, z);
    else if (t === 'w') buildPuddle(f, x, z);
    else if (t === 'q') buildToy(f, x, z);
    else if (t === 'j') buildPhone(f, r, c);
    else if (t === 'x') {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), brokenMat);
      dec.rotation.x = -Math.PI / 2; dec.rotation.z = rnd(0, Math.PI); dec.position.set(x + rnd(-0.3, 0.3), y0 + 0.005, z + rnd(-0.3, 0.3));
      dec.receiveShadow = true; scene.add(dec);
    }
    if ('#EeDo '.includes(t) || OUTDOOR.includes(t) || (f !== CRYPT && stairAt(r, c))) continue;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (ch(f, r + dr, c + dc) !== '#') continue;
      const outer = r + dr === 0 || c + dc === 0 || r + dr === ROWS - 1 || c + dc === COLS - 1;
      if (outer && f !== CRYPT && Math.random() < 0.4) { buildWindow(f, x, z, dr, dc); continue; }
      if (f === CRYPT || Math.random() > 0.14) continue;
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.06, 0.06), brass);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.92), paintMats[(Math.random() * 4) | 0]);
      pic.position.z = 0.032; g.add(frame, pic);
      g.position.set(x + dc * (S / 2 - 0.04), y0 + 1.75, z + dr * (S / 2 - 0.04));
      g.rotation.y = Math.atan2(-dc, -dr);
      g.rotation.z = rnd(-0.06, 0.06);
      scene.add(g); wallPics.push({ g, f, dr, dc });
    }
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (ch(f, r + dr, c) !== '#' || ch(f, r, c + dc) !== '#' || Math.random() > 0.5) continue;
      const web = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), webMat);
      web.position.set(x + dc * (S / 2 - 0.4), y0 + H - 0.4, z + dr * (S / 2 - 0.4));
      web.rotation.y = Math.atan2(dc, dr) + Math.PI;
      web.rotation.x = 0.5;
      scene.add(web);
    }
  }
  buildStairs();
  buildCrypt();
  buildOutdoors();
  buildPassages();
  buildGrandChandelier();
  placeProps();
  decorate();
  keyCells.forEach(([f, r, c]) => buildKey(f, cx(c) + rnd(-0.5, 0.5), cz(r) + rnd(-0.5, 0.5)));
}

function buildWindow(f, x, z, dr, dc) {
  const g = new THREE.Group();
  g.position.set(x + dc * (S / 2 - 0.02), fy(f) + 1.65, z + dr * (S / 2 - 0.02));
  g.rotation.y = Math.atan2(-dc, -dr);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), windowMat); pane.position.z = 0.01; g.add(pane);
  const bars = [[1.24, 0.08, 0, 0.78], [1.24, 0.08, 0, -0.78], [0.08, 1.64, 0.6, 0], [0.08, 1.64, -0.6, 0], [1.1, 0.04, 0, 0.1], [0.04, 1.5, 0, 0]];
  for (const [w, h, ox, oy] of bars) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), darkWood); b.position.set(ox, oy, 0.03); g.add(b); }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.2), darkWood); sill.position.set(0, -0.82, 0.1); g.add(sill);
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x3a0d0d, roughness: 1, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const cu = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 2.1, 1, 6), curtainMat);
    const p = cu.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 6 + s) * 0.03 + 0.08);
    cu.position.set(s * 0.75, -0.1, 0.06); g.add(cu);
  }
  scene.add(g);
}

function buildStairs() {
  const steps = [], carpet = [];
  for (const run of runs) {
    const len = run.n * S, nSteps = Math.round(len / 0.3), sd = len / nSteps, rise = FH / nSteps;
    const [br, bc] = run.cells[0];
    const bx = cx(bc) - run.dc * S / 2, bz = cz(br) - run.dr * S / 2;
    // the middle lane of a wide staircase (or a single-lane one) gets a red runner
    const side = (s) => run.cells.every(([r, c]) => { const n = stairAt(r + s * run.dc, c + s * run.dr); return n && n.run !== run; });
    const hasL = side(1), hasR = side(-1), runner = hasL === hasR;
    for (let i = 0; i < nSteps; i++) {
      const h = (i + 1) * rise, mid = (i + 0.5) * sd;
      const x = bx + run.dc * mid, z = bz + run.dr * mid, w = S + 0.01;
      steps.push([x, h / 2, z, run.dc ? sd : w, h, run.dc ? w : sd]);
      if (runner) carpet.push([x, h + 0.008, z, run.dc ? sd + 0.02 : S * 0.62, 0.016, run.dc ? S * 0.62 : sd + 0.02]);
    }
    // handrails along sides that face open floor
    for (const s of [-1, 1]) {
      const open = run.cells.every(([r, c]) => !stairAt(r + s * run.dc, c + s * run.dr) && ch(0, r + s * run.dc, c + s * run.dr) !== '#');
      if (!open) continue;
      // offset toward the open neighbour (same side the check above looked at)
      const ox = s * run.dr * (S / 2 - 0.06), oz = s * run.dc * (S / 2 - 0.06);
      const a = new THREE.Vector3(bx + ox, 0.95, bz + oz), b = new THREE.Vector3(bx + ox + run.dc * len, FH + 0.95, bz + oz + run.dr * len);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, a.distanceTo(b)), darkWood);
      rail.position.copy(a).add(b).multiplyScalar(0.5); rail.lookAt(b); scene.add(rail);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.14), darkWood); post.position.set(a.x, 0.6, a.z); scene.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), brass); cap.position.set(a.x, 1.25, a.z); scene.add(cap);
      for (let i = 0; i < nSteps; i += 2) {
        const t = (i + 0.5) / nSteps;
        steps.push([a.x + run.dc * len * t, (i + 1) * rise + 0.47, a.z + run.dr * len * t, 0.035, 0.94, 0.035]);
      }
    }
  }
  const mk = (list, mat) => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), m = new THREE.Matrix4();
    list.forEach(([x, y, z, sx, sy, sz], i) => { m.makeScale(sx, sy, sz).setPosition(x, y, z); im.setMatrixAt(i, m); });
    im.castShadow = im.receiveShadow = true; scene.add(im);
  };
  mk(steps, stairWood);
  if (carpet.length) mk(carpet, new THREE.MeshStandardMaterial({ color: 0x7a0c10, roughness: 1 }));
  // balustrade around the stairwell upstairs
  const rails = [];
  for (let f = 1; f <= 1; f++) for (const [k] of stairCells) {
    const r = Math.floor(k / 1000), c = k % 1000;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (edgeOpen(r, c, dr, dc, f) || ch(f, r + dr, c + dc) === '#') continue;
      const ex = cx(c) + dc * (S / 2 - 0.04), ez = cz(r) + dr * (S / 2 - 0.04), y = fy(f);
      rails.push([ex, y + 1.0, ez, dc ? 0.08 : S, 0.08, dc ? S : 0.08]);
      for (let i = 0; i < 7; i++) {
        const o = -S / 2 + (i + 0.5) * S / 7;
        rails.push([ex + (dr ? o : 0), y + 0.5, ez + (dc ? o : 0), 0.04, 1.0, 0.04]);
      }
    }
  }
  if (rails.length) mk(rails, darkWood);
}

// ============================================================ the crypt: under the graveyard and the house
// Floor 2 of the grid, 4.6 m below the lawn. Nothing reaches it but the secret passages.
const cryptWallMat = pbrMat('castle_brick_07', 1.2, 1.2, { color: 0x6a6158 });
function cryptCandles(x, z, n = 3, y = 0, f = CRYPT) {
  const g = new THREE.Group(); g.position.set(x, fy(f) + y, z); scene.add(g);
  const flames = [];
  for (let i = 0; i < n; i++) {
    const h = rnd(0.1, 0.34), ox = n > 1 ? rnd(-0.2, 0.2) : 0, oz = n > 1 ? rnd(-0.2, 0.2) : 0;
    const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, h, 7), candleMat); cd.position.set(ox, h / 2, oz); g.add(cd);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 6), flameMat); fl.position.set(ox, h + 0.03, oz); g.add(fl); flames.push(fl);
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  spr.scale.setScalar(1.1); spr.position.y = 0.35; g.add(spr);
  lamps.push({ g, grand: false, flames, spr, x, y: fy(f) + y + 0.45, z, f, base: 8, dist: 8, ph: Math.random() * 100, dead: 0, flick: 1 });
  return g;
}
function buildCrypt() {
  const f = CRYPT, y0 = fy(f), m = new THREE.Matrix4(), cells = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const t = G[f][r][c]; if (t !== ' ' && t !== '#') cells.push([r, c]); }
  // flagstones underfoot and vaulted stone overhead (one material, so it costs nothing extra)
  const flo = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), cryptWallMat, cells.length);
  const cei = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S).rotateX(Math.PI / 2), cryptWallMat, cells.length);
  cells.forEach(([r, c], i) => { m.makeTranslation(cx(c), y0, cz(r)); flo.setMatrixAt(i, m); m.makeTranslation(cx(c), y0 + H, cz(r)); cei.setMatrixAt(i, m); });
  flo.receiveShadow = true; scene.add(flo, cei);
  // burial niches in the walls of the tunnels: black hollows stacked three high, skulls looking out
  const bone = new THREE.MeshStandardMaterial({ color: 0x5a5042, roughness: 0.9 });
  const hollow = new THREE.MeshBasicMaterial({ color: 0x050403 });
  const skulls = [], holes = [], bones = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const at = (geo, x, y, z, ry, rx = 0, rz = 0, s = 1) => geo.applyMatrix4(m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(s, s, s)));
  for (const [r, c] of cells) {
    const room = roomAt(f, cx(c), cz(r));
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (ch(f, r + dr, c + dc) !== '#') continue;
      const ry = Math.atan2(-dc, -dr), wx = cx(c) + dc * (S / 2 - 0.01), wz = cz(r) + dr * (S / 2 - 0.01);
      const niche = /tunnel|catacomb|tomb|ossuary/.test(room) ? 0.75 : 0.2;
      if (Math.random() > niche) continue;
      for (const y of [0.45, 1.2, 1.95]) {
        holes.push(at(new THREE.PlaneGeometry(1.7, 0.5), wx, y0 + y, wz, ry));
        for (let k = 0; k < 4; k++) if (Math.random() < 0.6) {
          const ox = -0.6 + k * 0.4 + rnd(-0.05, 0.05), sx = wx - dr * 0 + Math.cos(ry) * ox, sz = wz + -Math.sin(ry) * ox;
          const kx = sx - dc * 0.08, kz = sz - dr * 0.08, ky = y0 + y - 0.12, turn = rnd(-0.4, 0.4);
          skulls.push(at(new THREE.SphereGeometry(0.1, 7, 5).scale(1, 1.05, 1.2), kx, ky, kz, ry + turn, rnd(-0.3, 0.2)));
          // two black eye sockets and a nose hole, looking out at you
          const fx2 = -Math.sin(ry + turn), fz2 = -Math.cos(ry + turn), px = Math.cos(ry + turn), pz = -Math.sin(ry + turn);
          for (const e2 of [-1, 1]) holes.push(at(new THREE.SphereGeometry(0.04, 5, 3), kx - fx2 * 0.095 + px * e2 * 0.042, ky + 0.02, kz - fz2 * 0.1 + pz * e2 * 0.036, 0));
          holes.push(at(new THREE.SphereGeometry(0.016, 4, 2), kx - fx2 * 0.112, ky - 0.035, kz - fz2 * 0.112, 0));
        }
      }
    }
    // bones scattered on the floor
    if (Math.random() < 0.35) for (let k = 0; k < 3; k++) bones.push(at(new THREE.CylinderGeometry(0.018, 0.022, rnd(0.25, 0.45), 5), cx(c) + rnd(-1, 1), y0 + 0.02, cz(r) + rnd(-1, 1), rnd(0, 6), Math.PI / 2));
  }
  const bake = (parts, mat) => { if (!parts.length) return; const mesh = new THREE.Mesh(mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g).map(g => { for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); return g; })), mat); mesh.userData.noCull = true; scene.add(mesh); };
  bake(holes, hollow); bake(skulls, bone); bake(bones, bone);
  // the altar in the crypt chapel: a stone slab, candles, and a chalk circle on the floor
  const altar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.9), cryptWallMat); altar.position.set(cx(22), y0 + 0.5, cz(2) - 0.6); scene.add(altar);
  addFootprint(cx(22) - 1.1, cx(22) + 1.1, cz(2) - 1.05, cz(2) - 0.15, f);
  const cc = document.createElement('canvas'); cc.width = cc.height = 256;
  const c2 = cc.getContext('2d'); c2.strokeStyle = 'rgba(200,190,170,0.55)'; c2.lineWidth = 4;
  c2.beginPath(); c2.arc(128, 128, 110, 0, Math.PI * 2); c2.stroke(); c2.beginPath(); c2.arc(128, 128, 90, 0, Math.PI * 2); c2.stroke();
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 4 / 5 - Math.PI / 2, b = (i + 1) * Math.PI * 4 / 5 - Math.PI / 2; c2.beginPath(); c2.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); c2.lineTo(128 + Math.cos(b) * 90, 128 + Math.sin(b) * 90); c2.stroke(); }
  const circle = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cc), transparent: true, depthWrite: false }));
  circle.position.set(cx(22), y0 + 0.01, cz(4.5)); scene.add(circle);
  // candles: the only light down here
  const spots = [[cx(20.6), cz(2) - 0.4, 5, 1.0], [cx(23.4), cz(2) - 0.4, 5, 1.0], [cx(22), cz(6), 4, 0], [cx(16), cz(11), 2, 0], [cx(16), cz(17), 2, 0], [cx(16), cz(21), 1, 0],
    [cx(8), cz(12), 4, 0], [cx(15), cz(24), 3, 0], [cx(17), cz(29), 3, 0], [cx(22), cz(27), 2, 0], [cx(27), cz(27), 4, 0], [cx(16), cz(33), 2, 0], [cx(19), cz(4), 3, 0]];
  for (const [x, z, n, y] of spots) cryptCandles(x, z, n, y);
}

// ============================================================ secret passages
// Every passage has two ends. Find one (a bookcase that isn't quite flush, a draught behind a panel, the mausoleum
// door), open it and step through, and you come out at the other end. She can't follow you through them.
const passages = [];
const fadeEl = document.createElement('div');
fadeEl.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .45s;z-index:40';
document.body.appendChild(fadeEl);
const passHit = new THREE.MeshBasicMaterial({ visible: false });
function passageEnd(o) {   // o: { f, x, z, face: [dx, dz] (into the room), kind, open, openLabel, goLabel, arrive }
  const end = { ...o, open: !!o.open, t: 0 };
  const g = new THREE.Group(); g.position.set(o.x, fy(o.f), o.z); g.rotation.y = Math.atan2(o.face[0], o.face[1]);
  (o.f === 0 && o.z > FRONT_Z ? outRoot : scene).add(g);
  const black = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.15), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  black.position.set(0, 1.08, 0.02);
  if (o.kind === 'bookcase') {
    g.add(black);
    const hinge = new THREE.Group(); hinge.position.set(-0.75, 0, 0.02); g.add(hinge);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.42), darkWood); body.position.set(0.75, 1.15, 0.21); hinge.add(body);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.12), new THREE.MeshStandardMaterial({ map: TX.bookcase(), roughness: 0.85 })); front.position.set(0.75, 1.15, 0.422); hinge.add(front);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.48), darkWood); crown.position.set(0.75, 2.33, 0.21); hinge.add(crown);
    end.mover = t => { hinge.rotation.y = -1.25 * t; };
  } else if (o.kind === 'panel') {
    g.add(black);
    const panel = new THREE.Group(); g.add(panel);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.06), woodMat); board.position.set(0, 1.15, 0.03); panel.add(board);
    for (const y of [0.6, 1.65]) { const mold = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.03), darkWood); mold.position.set(0, y, 0.07); panel.add(mold); }
    end.mover = t => { panel.position.x = 1.25 * t; };
  } else if (o.kind === 'steps') {   // worn stone steps climbing up into a black arch
    g.add(black); black.position.z = -0.25;
    for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2 * (i + 1), 0.3), cryptWallMat); st.position.set(0, 0.1 * (i + 1), 0.9 - i * 0.28); g.add(st); }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.5), cryptWallMat); arch.position.set(0, 2.35, 0); g.add(arch);
    end.mover = () => {};
  } else if (o.kind === 'tomb') {   // a rusted iron door in the mausoleum's arch, with nothing but dark behind it
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.6), new THREE.MeshBasicMaterial({ color: 0x020202 })); dark.position.set(0, 1.4, 0.01); g.add(dark);
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.7, metalness: 0.6 });
    const hinge = new THREE.Group(); hinge.position.set(-0.65, 0, 0.06); g.add(hinge);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 0.05), iron); leaf.position.set(0.65, 1.4, 0); hinge.add(leaf);
    for (const y of [0.5, 1.4, 2.3]) { const band = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.08), iron); band.position.set(0.65, y, 0.03); hinge.add(band); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 14), brass); ring.position.set(1.1, 1.25, 0.08); hinge.add(ring);
    end.mover = t => { hinge.rotation.y = -1.7 * t; };
  } else end.mover = () => {};
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.6), passHit);
  hit.position.set(0, 1.15, 0.3); hit.userData = { type: 'passage', end }; g.add(hit);
  interactables.push(hit);
  end.g = g;
  return end;
}
function addPassage(a, b) {
  for (const o of [a, b]) if (o.z < FRONT_Z) { const [r, c] = cellOf(o.x - o.face[0] * 0.5, o.z - o.face[1] * 0.5); propCells.add(key(o.f, r, c)); }   // keep furniture out of the way
  const A = passageEnd(a), B = passageEnd(b); A.other = B; B.other = A; passages.push(A, B); }
function buildPassages() {
  const mzX = cx(30) - S / 2 - 1.5;   // the mausoleum, see buildOutdoors
  addPassage(
    { f: 0, x: mzX - 1.5, z: cz(27), face: [-1, 0], kind: 'tomb', openLabel: 'The mausoleum door is rusted shut… force it', goLabel: 'Go down into the dark', arrive: 'You climb out into the graveyard. The rain has not stopped.' },
    { f: CRYPT, x: cx(28) + S / 2 - 0.05, z: cz(27), face: [-1, 0], kind: 'steps', open: true, goLabel: 'Climb the steps to the mausoleum', arrive: 'Stone steps, worn hollow. The air down here is cold and wet, and smells of earth.' });
  addPassage(
    { f: 0, x: cx(27), z: cz(1) - S / 2 + 0.02, face: [0, 1], kind: 'bookcase', openLabel: 'This bookcase isn\'t flush with the wall… pull it', goLabel: 'Squeeze through the gap behind the bookcase', arrive: 'Behind the bookcase: the library, warm and quiet. Nobody saw you.' },
    { f: CRYPT, x: cx(25), z: cz(2) - S / 2 + 0.05, face: [0, 1], kind: 'steps', open: true, goLabel: 'Climb the narrow stair', arrive: 'A narrow stair down into the dark. Candles are burning down here. Someone lit them.' });
  addPassage(
    { f: 1, x: cx(29) + S / 2 - 0.02, z: cz(3), face: [-1, 0], kind: 'panel', openLabel: 'A draught behind this panel… slide it', goLabel: 'Crawl into the servants\' passage', arrive: 'The servants\' passage drops you out in the attic.' },
    { f: 0, x: cx(1) - S / 2 + 0.02, z: cz(19), face: [1, 0], kind: 'panel', openLabel: 'A draught behind this panel… slide it', goLabel: 'Crawl into the servants\' passage', arrive: 'Down through the walls, and out into the pantry.' });
}
function openPassage(end) {
  if (end.open) return;
  for (const e of [end, end.other]) if (!e.open) { e.open = true; e.anim = 0; }
  sound.creak(0.6, sound.fx, true); makeNoise(end.x, end.z, 6, 'door', end.f);
}
function travel(end) {
  const dest = end.other;
  if (dest.kind === 'tomb' && front.trapped && !front.escaped) { sound.locked(); toast('The mausoleum door has been chained shut from outside. You can hear the rain on it.', 3); return; }
  fadeEl.style.opacity = '1'; P.grabbed = 0.9; sound.creak(0.4);
  if (!dest.open) { dest.open = true; dest.anim = 0; }
  setTimeout(() => {
    P.f = dest.f; P.y = fy(dest.f);
    P.pos.set(dest.x + dest.face[0] * (dest.kind === 'steps' ? 1.6 : 1.0), 0, dest.z + dest.face[1] * (dest.kind === 'steps' ? 1.6 : 1.0));
    P.yaw = Math.atan2(-dest.face[0], -dest.face[1]); P.pitch = 0;
    resolve(P.pos, 0.32, P.f);
    if (L.state === 'chase') { L.state = 'search'; L.searchT = 6; L.path = []; }   // she loses you in the walls
    setTimeout(() => { fadeEl.style.opacity = '0'; toast(dest.arrive, 3.5); }, 250);
  }, 480);
}
function updatePassages(dt) {
  for (const p of passages) if (p.open && (p.anim ?? 1) < 1) { p.anim = Math.min(1, p.anim + dt * 0.8); p.mover(p.anim); }
  // a draught you can hear: a soft whisper of air when you stand near a closed one
  if (state === 'playing' && Math.random() < dt * 0.25) for (const p of passages) if (!p.open && p.f === P.f && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 4 && sound.ready) { sound.oneShot(p.x, fy(p.f) + 1, p.z, d => sound.whisper(d, 0.15)); break; }
}


// ============================================================ environmental horror
// Every half a minute or so, while she isn't hunting you, the house does something on its own.
// Nothing here can hurt you. It's only there so you never quite relax.
const wallPics = [];   // paintings on the walls: { g, f, dr, dc }
const horror = { t: 30, writing: [], falling: [] };
const BLOOD = ['SHE SEES YOU', 'COUNT WITH ME', 'GET OUT', 'LILY', 'WHERE ARE YOU', 'DON\'T LOOK BACK', 'SHE IS BEHIND YOU'];
function bloodTex(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'); g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = text.split(' '), lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text];
  lines.forEach((ln, i) => {
    const y = 128 + (i - (lines.length - 1) / 2) * 76;
    g.fillStyle = 'rgba(90,4,4,0.92)'; g.fillText(ln, 256 + rnd(-4, 4), y);
    // drips running down from the letters
    const w = g.measureText(ln).width;
    for (let k = 0; k < 9; k++) { const x = 256 - w / 2 + Math.random() * w, l = rnd(10, 70); g.fillRect(x, y + 18, rnd(2, 5), l); g.beginPath(); g.arc(x + 2, y + 18 + l, 3.5, 0, Math.PI * 2); g.fill(); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const behind = () => [Math.sin(P.yaw), Math.cos(P.yaw)];   // the direction at your back
function wallBehind(maxCells = 4) {
  const [bx, bz] = behind();
  const [dr, dc] = Math.abs(bx) > Math.abs(bz) ? [0, Math.sign(bx)] : [Math.sign(bz), 0];
  let [r, c] = cellOf(P.pos.x, P.pos.z);
  for (let i = 0; i < maxCells; i++) {
    if (ch(P.f, r + dr, c + dc) === '#') return { r, c, dr, dc };
    if (ch(P.f, r + dr, c + dc) !== '.' && i > 0) return null;
    r += dr; c += dc;
  }
  return null;
}
const HORROR_EVENTS = {
  lights() {   // every light around you gutters out at once, then comes back one by one
    const near = lamps.filter(l => l.f === P.f && Math.hypot(l.x - P.pos.x, l.z - P.pos.z) < 14);
    if (!near.length) return false;
    near.forEach((l, i) => { l.dead = 2.5 + i * 0.6 + rnd(0, 0.8); });
    sound.oneShot(P.pos.x, fy(P.f) + 2.5, P.pos.z, d => sound.whisper(d, 0.4));
    return true;
  },
  door() {   // a door near you slams by itself
    let best = null, bd = 99;
    for (const d of doors.values()) {
      if (d.f !== P.f || !d.open) continue;
      const dist = Math.hypot(d.x - P.pos.x, d.z - P.pos.z);
      if (dist > 3 && dist < 12 && dist < bd) { best = d; bd = dist; }
    }
    if (!best) return false;
    setDoor(best, false); best.angle = best.target;   // slammed, not swung
    sound.oneShot(best.x, fy(best.f) + 1, best.z, d => { sound.thud(d, 1); sound.crash(0.25, d); });
    return true;
  },
  painting() {   // a painting comes off the wall
    const cand = wallPics.filter(p => !p.fallen && p.f === P.f && Math.hypot(p.g.position.x - P.pos.x, p.g.position.z - P.pos.z) < 9);
    if (!cand.length) return false;
    const p = cand[(Math.random() * cand.length) | 0]; p.fallen = true;
    horror.falling.push({ p, t: 0, y0: p.g.position.y, floor: fy(p.f) + 0.08 });
    return true;
  },
  writing() {   // words on the wall behind you, there when you turn round
    if (P.f === CRYPT && Math.random() < 0.5) return false;
    const w = wallBehind(); if (!w) return false;
    const txt = BLOOD[(Math.random() * BLOOD.length) | 0];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshBasicMaterial({ map: bloodTex(txt), transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(cx(w.c) + w.dc * (S / 2 - 0.02), fy(P.f) + rnd(1.2, 1.6), cz(w.r) + w.dr * (S / 2 - 0.02));
    m.rotation.y = Math.atan2(-w.dc, -w.dr); m.rotation.z = rnd(-0.08, 0.08); m.userData.noCull = true;
    scene.add(m); horror.writing.push({ m, t: 0 });
    if (horror.writing.length > 5) { const old = horror.writing.shift(); scene.remove(old.m); old.m.material.map.dispose(); old.m.material.dispose(); old.m.geometry.dispose(); }
    sound.oneShot(m.position.x, m.position.y, m.position.z, d => sound.whisper(d, 0.35));
    return true;
  },
  knock() {   // three knocks from inside the wall beside you
    const w = wallBehind(2) || { r: cellOf(P.pos.x, P.pos.z)[0], c: cellOf(P.pos.x, P.pos.z)[1], dr: 0, dc: 1 };
    sound.knock(cx(w.c) + w.dc * S / 2, fy(P.f) + 1.2, cz(w.r) + w.dr * S / 2);
    return true;
  },
  footsteps() {   // someone walks across the floor above you
    if (P.f !== 0) return false;
    const n = 6 + ((Math.random() * 5) | 0);
    for (let i = 0; i < n; i++) setTimeout(() => state === 'playing' && sound.footstep(0.16 + 0.1 * Math.sin(i / n * Math.PI)), 300 + i * rnd(480, 600));
    return true;
  },
  giggle() {   // a child laughs in the next room
    const [bx, bz] = behind();
    sound.oneShot(P.pos.x + bx * 6, fy(P.f) + 1, P.pos.z + bz * 6, d => sound.giggle(d, 0.6));
    if (Math.random() < 0.5) setTimeout(() => toast('…a child is laughing somewhere.', 2.5, true), 900);
    return true;
  },
  breath() {   // right behind you
    const [bx, bz] = behind();
    sound.oneShot(P.pos.x + bx * 0.6, fy(P.f) + 1.7, P.pos.z + bz * 0.6, d => sound.whisper(d, 0.9));
    return true;
  },
  coffin() {   // down in the crypt, stone grinds against stone
    if (P.f !== CRYPT) return false;
    const [bx, bz] = behind();
    sound.oneShot(P.pos.x + bx * 5, fy(P.f) + 0.6, P.pos.z + bz * 5, d => { sound.creak(0.7, d, true); setTimeout(() => sound.moan(d), 1400); });
    toast('…stone grinds on stone. A lid, sliding.', 3, true);
    return true;
  },
};
function updateHorror(dt) {
  for (const h of horror.writing) if (h.t < 1) { h.t = Math.min(1, h.t + dt * 0.4); h.m.material.opacity = h.t * 0.95; }
  for (let i = horror.falling.length - 1; i >= 0; i--) {
    const fa = horror.falling[i], g = fa.p.g; fa.t += dt;
    if (fa.t < 0.35) { g.rotation.z = Math.sin(fa.t * 60) * 0.06; continue; }   // it rattles on its nail first
    g.position.y = Math.max(fa.floor + 0.45, fa.y0 - 4.9 * (fa.t - 0.35) ** 2);
    if (g.position.y <= fa.floor + 0.45) {
      g.rotation.x = -1.2; g.position.x -= fa.p.dc * 0.25; g.position.z -= fa.p.dr * 0.25; g.position.y = fa.floor + 0.2;
      sound.oneShot(g.position.x, g.position.y, g.position.z, d => sound.crash(0.6, d));
      horror.falling.splice(i, 1);
    }
  }
  if (state !== 'playing' || P.hidden || L.state === 'chase' || (story.active && story.ch === 1)) return;
  horror.t -= dt;
  if (horror.t > 0) return;
  const names = Object.keys(HORROR_EVENTS);
  for (let tries = 0; tries < 6; tries++) {
    const n = P.f === CRYPT && Math.random() < 0.5 ? 'coffin' : names[(Math.random() * names.length) | 0];
    if (n === horror.last) continue;
    if (HORROR_EVENTS[n]()) { horror.last = n; break; }
  }
  horror.t = rnd(25, 50);
}

// ============================================================ outside: the front of the house, the lawn, the beach and the sea
// everything outside lives under one group, hidden while you're deep in the house (where you can't see out)
const outRoot = new THREE.Group(); outRoot.userData.noCull = true; scene.add(outRoot);
const outdoor = { o: 0, moon: null, moonSpr: null, rain: null, rainSpeed: null, scarecrow: null, warm: null };
// register a collision box on every cell it overlaps (so big things like the car block from any side)
function addFootprint(x0, x1, z0, z1, f = 0) {
  const [r0, c0] = cellOf(x0, z0), [r1, c1] = cellOf(x1, z1);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const k = key(f, r, c);
    furniture.set(k, [...(furniture.get(k) || []), [x0, x1, z0, z1]]);
    propCells.add(k);
  }
}
// a Sketchfab model standing outside; foot = [half width, half depth] of what blocks you
function outProp(name, x, z, yaw = 0, foot = null, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; g.scale.setScalar(scale); g.userData.noCull = true; outRoot.add(g);
  if (foot) addFootprint(x - foot[0], x + foot[0], z - foot[1], z + foot[1]);
  loadProp(name).then(gltf => g.add(makeProp(name, gltf).holder)).catch(err => console.warn('prop failed', name, err));
  return g;
}
// a lantern that glows and borrows one of the pooled lights when you're near
// style: 'post' (sits on top of something), 'hang' (on a chain), 'bare' (just the glow: the model brings its own lantern)
function outLantern(x, y, z, base = 16, dist = 15, style = 'post') {
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const flames = [];
  if (style !== 'bare') {
    const iron = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.5, metalness: 0.7 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), new THREE.MeshBasicMaterial({ color: 0xffc070 })); g.add(glass); flames.push(glass);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 4), iron); cap.position.y = 0.25; cap.rotation.y = Math.PI / 4; g.add(cap);
    if (style === 'hang') { const ch3 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), iron); ch3.position.y = 0.58; g.add(ch3); }
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffaa55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  spr.scale.setScalar(1.8); g.add(spr);
  lamps.push({ g, grand: false, flames, spr, x, y, z, f: 0, base, dist, ph: Math.random() * 100, dead: 0, flick: 1 });
  return g;
}

function buildOutdoors() {
  const grp = new THREE.Group(); grp.userData.noCull = true; outRoot.add(grp);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const add = (mesh, shadow = true) => { mesh.castShadow = shadow; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
  const place = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => geo.applyMatrix4(m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one));
  const box = (w, h, d, x, y, z, rx, ry, rz) => place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  // many parts that share a material become one mesh: a handful of draw calls for the whole front of the house
  const bake = (parts, mat, shadow = true) => parts.length ? add(new THREE.Mesh(mergeGeometries(parts), mat), shadow) : null;

  const X0 = -S / 2, X1 = (COLS - 0.5) * S, XM = (X0 + X1) / 2, XW = X1 - X0;
  const DC = exitCell[2], DX = cx(DC);                        // the front door's column and x
  const TOP = FH + H;                                         // top of the front wall
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 0.92 });
  const paleStone = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9 });   // weathered, stained stone
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.45, metalness: 0.75 });

  // ---------------- the ground: lawn, gravel drive and beach sand, one tile per cell
  const mats = {
    grass: pbrMat('leafy_grass', 1, 1, { color: 0x6c7a52 }),
    gravel: pbrMat('gravel_floor_02', 1, 1, { color: 0xa8a296 }),
    sand: pbrMat('coast_sand_01', 1, 1, { color: 0x9a8f78 }),
  };
  const surfOf = (r, c) => {
    const t = ch(0, r, c);
    if (t === ':' || t === 'G') return 'gravel';
    if (t === 's' || t === '=' || t === 'J') return 'sand';
    return t === '%' ? null : 'grass';
  };
  const tiles = { grass: [], gravel: [], sand: [] };
  for (let r = HOUSE_ROW + 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const k = surfOf(r, c); if (k) tiles[k].push([r, c]); }
  for (const [k, cells] of Object.entries(tiles)) {
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), mats[k], cells.length);
    cells.forEach(([r, c], i) => { m4.makeTranslation(cx(c), 0, cz(r)); im.setMatrixAt(i, m4); });
    im.receiveShadow = true; outRoot.add(im);
  }
  // the island runs on into the fog: jungle floor behind and beside the estate, and the beach running on along the shore
  const zBeach = cz(31) - S / 2, zShoreOut = cz(33) + S / 2;
  const field = new THREE.Mesh(new THREE.PlaneGeometry(320, 240), pbrMat('leafy_grass', 110, 80, { color: 0x2c3a26 }));
  field.rotation.x = -Math.PI / 2; field.position.set(XM, -0.03, zBeach - 120); field.receiveShadow = true; grp.add(field);
  const sandOut = pbrMat('coast_sand_01', 30, 3, { color: 0x8a816c });
  for (const sx of [-1, 1]) {
    const sd = new THREE.Mesh(new THREE.PlaneGeometry(130, zShoreOut - zBeach + S), sandOut);
    sd.rotation.x = -Math.PI / 2; sd.position.set(sx < 0 ? X0 - 65 : X1 + 65, -0.02, (zBeach + zShoreOut + S) / 2 - S / 2); sd.receiveShadow = true; grp.add(sd);
  }
  // wet sand sloping down under the waves wherever the beach meets the sea
  const wetSand = pbrMat('coast_sand_01', 1, 1, { color: 0x3e382e }), slopes = [];
  const slope = (x0, z0, x1, z1, nx, nz) => {   // edge (x0,z0)-(x1,z1) at y 0, falling 1.2 m outwards (nx,nz) to y -0.9
    const g = new THREE.BufferGeometry(), d = 1.6;
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0.001, z0, x1, 0.001, z1, x1 + nx * d, -0.9, z1 + nz * d, x0 + nx * d, -0.9, z0 + nz * d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([x0 / 2.6 + z0 / 2.6, 0, x1 / 2.6 + z1 / 2.6, 0, x1 / 2.6 + z1 / 2.6, 0.6, x0 / 2.6 + z0 / 2.6, 0.6], 2));
    g.setIndex(nz > 0 || nx < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); slopes.push(g);
  };
  const isLand = (r, c) => { const t = ch(0, r, c); return t !== '%' && t !== '='; };
  for (let r = HOUSE_ROW + 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!isLand(r, c) || ch(0, r, c) === '=') continue;
    const x = cx(c), z = cz(r), h = S / 2;
    if (r + 1 < ROWS && !isLand(r + 1, c)) slope(x - h, z + h, x + h, z + h, 0, 1);
    if (c + 1 < COLS && !isLand(r, c + 1) && ch(0, r, c + 1) !== '=') slope(x + h, z - h, x + h, z + h, 1, 0);
    if (c > 0 && !isLand(r, c - 1) && ch(0, r, c - 1) !== '=') slope(x - h, z - h, x - h, z + h, -1, 0);
  }
  for (const [xa, xb] of [[X0 - 130, X0], [X1, X1 + 130]]) slope(xa, zShoreOut, xb, zShoreOut, 0, 1);
  bake(slopes, wetSand, false);
  // the sea: black water heaving under the moon, as far as the fog lets you see
  const seaZ0 = cz(33), seaGeo = new THREE.PlaneGeometry(420, 200, Q.props === 'few' ? 60 : 110, 40).rotateX(-Math.PI / 2);
  seaGeo.translate(XM, -0.32, seaZ0 + 100);
  const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({ color: 0x122630, roughness: 0.22, metalness: 0.15 }));
  sea.receiveShadow = true; grp.add(sea);
  outdoor.sea = { geo: seaGeo, base: Float32Array.from(seaGeo.attributes.position.array), t: 0 };
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(420, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1a16, roughness: 1 }));
  seabed.position.set(XM, -1.6, seaZ0 + 100); grp.add(seabed);
  // surf: a pale line of foam washing up and down the shore
  const foamParts = [];
  for (const g of slopes) { const f = g.clone(); f.translate(0, 0.02, 0); foamParts.push(f); }
  outdoor.foam = bake(foamParts, new THREE.MeshBasicMaterial({ color: 0x8a989e, transparent: true, opacity: 0.08, depthWrite: false }), false);
  outdoor.foam.receiveShadow = false;

  // the jetty: old planks on posts, running out into the sea to where the boat is tied up
  const jc = [];
  for (let r = HOUSE_ROW + 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (ch(0, r, c) === '=' || (playerStart[1] === r && playerStart[2] === c)) jc.push([r, c]);
  const planks = [], posts = [], JW = 2.2;
  for (const [r, c] of jc) {
    const x = cx(c), z = cz(r);
    for (let k = 0; k < 9; k++) { if (Math.random() < 0.04) continue; planks.push(box(JW + rnd(-0.15, 0.15), 0.07, 0.26, x + rnd(-0.06, 0.06), 0.1 + rnd(-0.015, 0.015), z - S / 2 + 0.15 + k * 0.29, rnd(-0.02, 0.02), rnd(-0.04, 0.04), 0)); }
    for (const s of [-1, 1]) posts.push(place(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 7), x + s * (JW / 2 - 0.05), -0.85, z, rnd(-0.06, 0.06), 0, rnd(-0.06, 0.06)));
    for (const s of [-1, 1]) planks.push(box(0.14, 0.14, S, x + s * (JW / 2 - 0.05), 0.0, z));
    addFootprint(x - S / 2, x - JW / 2, z - S / 2, z + S / 2); addFootprint(x + JW / 2, x + S / 2, z - S / 2, z + S / 2);
  }
  const jetMat = pbrMat('weathered_brown_planks', 0.5, 0.5, { color: 0x8a7a68 });
  bake(planks, jetMat); bake(posts, jetMat);
  const [jr, jcol] = jc[jc.length - 1], jx = cx(jcol), jz = cz(jr);
  outLantern(jx - JW / 2 + 0.05, 1.6, jz - S, 12, 13);
  bake([place(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 6), jx - JW / 2 + 0.05, 0.8, jz - S)], darkWood);
  // the boat you came in, bumping against the end of the jetty
  outdoor.boat = outProp('o_boat', jx + 2.3, jz + 0.6, 0.12, null);

  // ================ the house front: a crumbling Victorian manor
  // Every brick and slate surface shares one material each; UVs are scaled to metres so the bricks stay the same size.
  const brick = pbrMat('castle_brick_07', 0.4, 0.4, { color: 0x7d7068 });
  const slate = pbrMat('roof_slates_02', 0.45, 0.45, { color: 0x55575f });
  const bricks = [], slates = [], frames = [], pale = [], irons = [], glassD = [], glassW = [], glassRed = [], voids = [], shutters = [];
  const boxM = (w, h, d, x, y, z, rx, ry, rz) => {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
    return place(g, x, y, z, rx, ry, rz);
  };
  const mUV = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return g; };
  const tri = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0); return new THREE.ShapeGeometry(s); };
  const F = FRONT_Z;

  // the main wall, with a notch for the doorway
  const dx0 = DX - 1.0, dx1 = DX + 1.0, dh = 2.8;
  const sh = new THREE.Shape();
  sh.moveTo(X0, 0); sh.lineTo(dx0, 0); sh.lineTo(dx0, dh); sh.lineTo(dx1, dh); sh.lineTo(dx1, 0); sh.lineTo(X1, 0); sh.lineTo(X1, TOP); sh.lineTo(X0, TOP); sh.lineTo(X0, 0);
  bricks.push(new THREE.ShapeGeometry(sh).translate(0, 0, F + 0.01));
  // the house's sides, seen at an angle from the lawn
  const side = new THREE.Shape(); side.moveTo(0, 0); side.lineTo(F, 0); side.lineTo(F, TOP); side.lineTo(0, TOP); side.lineTo(0, 0);
  bricks.push(new THREE.ShapeGeometry(side).rotateY(-Math.PI / 2).translate(X0 - 0.01, 0, 0), new THREE.ShapeGeometry(side).rotateY(Math.PI / 2).translate(X1 + 0.01, 0, F));
  // stone trim: plinth, a band between the floors, a heavy cornice
  pale.push(box(XW, 0.55, 0.2, XM, 0.27, F + 0.1), box(XW, 0.16, 0.14, XM, FH + 0.05, F + 0.07), box(XW + 0.4, 0.4, 0.5, XM, TOP + 0.05, F + 0.22));
  for (let x = X0 + 1.3; x < X1; x += 1.3) pale.push(box(0.22, 0.24, 0.3, x, TOP - 0.25, F + 0.15));   // brackets under the cornice
  // the doorway: stone surround, and the short passage through the thick front wall
  pale.push(box(0.36, 3.3, 0.32, dx0 - 0.18, 1.65, F + 0.16), box(0.36, 3.3, 0.32, dx1 + 0.18, 1.65, F + 0.16), box(3.1, 0.42, 0.42, DX, 3.45, F + 0.2));
  bake([box(0.3, FH, S, DX - 1.15, FH / 2, cz(HOUSE_ROW)), box(0.3, FH, S, DX + 1.15, FH / 2, cz(HOUSE_ROW)), box(2.0, FH - dh, S, DX, (FH + dh) / 2, cz(HOUSE_ROW))], wallMat);

  // ---------------- windows: dark, lit by a candle, boarded up, or smashed through
  outdoor.warm = new THREE.MeshStandardMaterial({ color: 0x1a0d04, emissive: 0xffa040, emissiveIntensity: 0.9, roughness: 0.3 });
  outdoor.red = new THREE.MeshStandardMaterial({ color: 0x100202, emissive: 0xb01810, emissiveIntensity: 0.8, roughness: 0.3 });
  const litSpots = [];
  // x, y: centre; w, h: size; z: wall face; ry: wall facing; kind: 'dark' | 'lit' | 'boarded' | 'broken' | 'red'
  const win = (x, y, w, h, kind, z = F + 0.02, ry = 0, shutter = true) => {
    const s = Math.sin(ry), c = Math.cos(ry);
    const at = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];   // local window coords -> world
    const pane = new THREE.PlaneGeometry(w, h).rotateY(ry).translate(...at(0, 0, 0.005));
    ({ lit: glassW, red: glassRed, broken: voids }[kind] || glassD).push(pane);
    const fb = (bw, bh, bd, lx, ly, lz, rz = 0) => frames.push(place(new THREE.BoxGeometry(bw, bh, bd), ...at(lx, ly, lz), 0, ry, rz));
    fb(w + 0.24, 0.12, 0.14, 0, h / 2 + 0.06, 0.05); fb(0.1, h, 0.12, -w / 2 - 0.05, 0, 0.05); fb(0.1, h, 0.12, w / 2 + 0.05, 0, 0.05);
    if (kind !== 'broken') { fb(w, 0.05, 0.08, 0, h * 0.18, 0.04); fb(0.05, h, 0.08, 0, 0, 0.04); }
    pale.push(place(new THREE.BoxGeometry(w + 0.36, 0.1, 0.26), ...at(0, -h / 2 - 0.05, 0.1), 0, ry, 0));           // sill
    pale.push(place(new THREE.BoxGeometry(w + 0.5, 0.2, 0.26), ...at(0, h / 2 + 0.32, 0.12), 0, ry, 0));            // lintel
    if (kind === 'boarded') for (let i = 0; i < 3; i++) fb(w + 0.3, 0.16, 0.05, rnd(-0.05, 0.05), (i - 1) * h * 0.3, 0.12, rnd(-0.35, 0.35));
    if (kind === 'lit' && y > FH) litSpots.push({ x, y, z: z + 0.012, w, h, ry });
    if (!shutter) return;
    for (const sd of [-1, 1]) {
      const r = Math.random();
      if (r < 0.15) continue;                                                     // fallen off
      const loose = r < 0.32;                                                      // hanging by one hinge
      shutters.push(place(new THREE.BoxGeometry(w / 2 + 0.05, h, 0.05), ...at(sd * (w * 0.75 + 0.14), loose ? -0.12 : 0, 0.06), 0, ry, loose ? sd * rnd(0.25, 0.45) : 0));
    }
  };
  const pick = (p = {}) => { const r = Math.random(); return r < (p.lit ?? 0.12) ? 'lit' : r < 0.26 ? 'boarded' : r < 0.36 ? 'broken' : 'dark'; };
  const towerCols = [3, 27], bayCols = [7, 19];
  for (let c = 1; c < COLS - 1; c += 2) {
    if (towerCols.some(tc => Math.abs(c - tc) <= 1) || bayCols.includes(c)) continue;
    if (Math.abs(c - DC) > 2) win(cx(c), 1.6, 1.0, 1.75, pick());
    if (Math.abs(c - DC) > 1) win(cx(c), FH + 1.55, 1.0, 1.75, pick({ lit: 0.16 }));
  }
  glassW.push(new THREE.CircleGeometry(0.95, 18, 0, Math.PI).translate(DX, dh + 0.05, F + 0.03));   // fanlight over the door

  // ---------------- two-storey bay windows, each under a steep gable
  for (const bc of bayCols) {
    const bx = cx(bc), P2 = 0.9, fw = 2.2, a = Math.atan2(0.9, 0.6), sl = Math.hypot(0.6, 0.9) + 0.12;
    bricks.push(boxM(fw, TOP, 0.25, bx, TOP / 2, F + P2 - 0.125));
    bricks.push(boxM(sl, TOP, 0.25, bx + 1.4, TOP / 2, F + 0.45, 0, a, 0), boxM(sl, TOP, 0.25, bx - 1.4, TOP / 2, F + 0.45, 0, -a, 0));
    pale.push(box(3.7, 0.3, 1.25, bx, TOP + 0.05, F + 0.5), box(3.6, 0.5, 1.15, bx, 0.25, F + 0.5));
    for (const y of [1.6, FH + 1.55]) {
      win(bx, y, 1.0, 1.75, pick(), F + P2 + 0.02, 0, false);
      win(bx + 1.4 + Math.sin(a) * 0.14, y, 0.42, 1.6, pick(), F + 0.45 + Math.cos(a) * 0.14, a, false);
      win(bx - 1.4 - Math.sin(a) * 0.14, y, 0.42, 1.6, pick(), F + 0.45 + Math.cos(a) * 0.14, -a, false);
    }
    // the gable: a brick triangle rising out of the roof, with a pale carved bargeboard and an iron finial
    const gw = 3.9, gh = 4.4, gz = F + P2, L = Math.hypot(gw / 2, gh) + 0.45, ga = Math.atan2(gh, gw / 2), dep = 3.8;
    bricks.push(mUV(tri(gw, gh), 1, 1).translate(bx, TOP + 0.25, gz));
    slates.push(boxM(L, 0.16, dep, bx - gw / 4, TOP + 0.25 + gh / 2 + 0.1, gz + 0.3 - dep / 2, 0, 0, ga), boxM(L, 0.16, dep, bx + gw / 4, TOP + 0.25 + gh / 2 + 0.1, gz + 0.3 - dep / 2, 0, 0, -ga));
    pale.push(box(L, 0.22, 0.08, bx - gw / 4, TOP + 0.25 + gh / 2, gz + 0.3, 0, 0, ga), box(L, 0.22, 0.08, bx + gw / 4, TOP + 0.25 + gh / 2, gz + 0.3, 0, 0, -ga));
    irons.push(place(new THREE.CylinderGeometry(0.02, 0.05, 1.3, 6), bx, TOP + gh + 0.9, gz + 0.3));
    win(bx, TOP + 1.7, 0.7, 1.3, Math.random() < 0.5 ? 'lit' : 'broken', gz + 0.02, 0, false);
    addFootprint(bx - 1.75, bx + 1.75, F, F + P2 + 0.05);
  }

  // ---------------- the mansard roof: a steep slate face with dormers (a third storey), iron cresting on top
  const r1 = 3.3, run1 = 1.3, l1 = Math.hypot(r1, run1), a1 = Math.atan2(r1, run1);
  slates.push(boxM(XW + 0.6, 0.18, l1, XM, TOP + r1 / 2 + 0.15, F + 0.42 - run1 / 2, a1));
  const r2 = 1.8, run2 = 7, l2 = Math.hypot(r2, run2), a2 = Math.atan2(r2, run2), zb = F + 0.42 - run1;
  slates.push(boxM(XW + 0.6, 0.16, l2, XM, TOP + r1 + r2 / 2 + 0.15, zb - run2 / 2, a2));
  const crest = [];
  for (let x = X0; x < X1; x += 0.32) crest.push(x);
  const crestIM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.03, 0.42, 4), ironMat, crest.length);
  crest.forEach((x, i) => { m4.makeTranslation(x, TOP + r1 + 0.4, zb); crestIM.setMatrixAt(i, m4); });
  outRoot.add(crestIM);
  irons.push(box(XW, 0.04, 0.04, XM, TOP + r1 + 0.3, zb), box(XW, 0.04, 0.04, XM, TOP + r1 + 0.58, zb));
  const dormerCols = [1, 5, 9, 15, 17, 22, 25, 29], redDormer = dormerCols[(Math.random() * dormerCols.length) | 0];
  for (const c of dormerCols) {
    const x = cx(c), dw = 1.7, dhgt = 2.0, dz = F + 0.25, depth = 1.8, yb = TOP + 0.3;
    bricks.push(boxM(dw, dhgt, depth, x, yb + dhgt / 2, dz - depth / 2));
    bricks.push(mUV(tri(dw + 0.1, 0.9), 1, 1).translate(x, yb + dhgt, dz));
    const L = Math.hypot((dw + 0.1) / 2, 0.9) + 0.2, da = Math.atan2(0.9, (dw + 0.1) / 2);
    slates.push(boxM(L, 0.12, depth + 0.3, x - dw / 4, yb + dhgt + 0.47, dz + 0.15 - (depth + 0.3) / 2, 0, 0, da), boxM(L, 0.12, depth + 0.3, x + dw / 4, yb + dhgt + 0.47, dz + 0.15 - (depth + 0.3) / 2, 0, 0, -da));
    irons.push(place(new THREE.CylinderGeometry(0.015, 0.035, 0.6, 5), x, yb + dhgt + 1.2, dz));
    win(x, yb + 1.0, 0.8, 1.25, c === redDormer ? 'red' : pick({ lit: 0.1 }), dz + 0.01, 0, false);
  }
  for (const c of [9, 17, 24]) {   // chimneys, one with a broken pot
    const x = cx(c), z = zb - 4.2;
    bricks.push(boxM(1.1, 3.2, 1.1, x, TOP + r1 + 1.4, z));
    pale.push(box(1.35, 0.22, 1.35, x, TOP + r1 + 3.1, z));
    irons.push(place(new THREE.CylinderGeometry(0.16, 0.2, c === 17 ? 0.25 : 0.6, 8), x - 0.2, TOP + r1 + 3.4, z));
  }

  // ---------------- the clock tower over the entrance: a stopped clock and a tall slate spire with a weathervane
  {
    const tw = 5.0, td = 4.4, ty0 = FH + 0.15, ty1 = TOP + 6.4, tz = F + 0.4 - td / 2;
    bricks.push(boxM(tw, ty1 - ty0, td, DX, (ty0 + ty1) / 2, tz));
    pale.push(box(tw + 0.5, 0.4, td + 0.5, DX, ty1 + 0.1, tz), box(tw + 0.3, 0.2, 0.3, DX, TOP + 0.05, F + 0.48), box(tw + 0.2, 0.18, 0.25, DX, TOP + 3.0, F + 0.46));
    for (const sx of [-1, 1]) pale.push(box(0.35, ty1 - ty0, 0.25, DX + sx * (tw / 2 - 0.1), (ty0 + ty1) / 2, F + 0.45));   // quoins
    win(DX, FH + 1.75, 1.3, 2.2, 'lit', F + 0.42, 0, false);
    win(DX, TOP + 1.6, 1.0, 1.5, 'broken', F + 0.42, 0, false);
    const spH = 7.5, spire = mUV(new THREE.ConeGeometry((tw + 0.6) / Math.SQRT2, spH, 4, 1).rotateY(Math.PI / 4), 4 * (tw + 0.6) / 2, spH);
    slates.push(place(spire, DX, ty1 + 0.3 + spH / 2, tz));
    irons.push(place(new THREE.CylinderGeometry(0.03, 0.06, 2.2, 6), DX, ty1 + spH + 1.3, tz));
    irons.push(box(1.1, 0.05, 0.05, DX, ty1 + spH + 1.9, tz, 0, 0.5), place(new THREE.ConeGeometry(0.1, 0.3, 4).rotateZ(-Math.PI / 2), DX + Math.cos(0.5) * 0.6, ty1 + spH + 1.9, tz - Math.sin(0.5) * 0.6, 0, 0.5, 0));
    // the clock face: it stopped at twenty past three, the night Lily vanished
    const cc = document.createElement('canvas'); cc.width = cc.height = 256;
    const g2 = cc.getContext('2d');
    g2.fillStyle = '#cbbf9e'; g2.beginPath(); g2.arc(128, 128, 120, 0, Math.PI * 2); g2.fill();
    g2.strokeStyle = '#2a2018'; g2.lineWidth = 8; g2.stroke();
    g2.fillStyle = '#2a2018'; g2.font = 'bold 30px Georgia, serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const t = i / 12 * Math.PI * 2; g2.fillText(n, 128 + Math.sin(t) * 92, 128 - Math.cos(t) * 92); });
    const hand = (t, l, wdt) => { g2.lineWidth = wdt; g2.beginPath(); g2.moveTo(128, 128); g2.lineTo(128 + Math.sin(t) * l, 128 - Math.cos(t) * l); g2.stroke(); };
    hand((3 + 20 / 60) / 12 * Math.PI * 2, 52, 9); hand(20 / 60 * Math.PI * 2, 84, 6);
    g2.fillStyle = 'rgba(30,22,12,0.5)'; for (let i = 0; i < 40; i++) { g2.beginPath(); g2.arc(rnd(20, 236), rnd(20, 236), rnd(2, 14), 0, 7); g2.fill(); }   // grime
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
    const face = add(new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.8 })), false);
    face.position.set(DX, TOP + 4.6, F + 0.43);
    irons.push(place(new THREE.TorusGeometry(1.28, 0.08, 6, 28), DX, TOP + 4.6, F + 0.44));
  }

  // ---------------- two corner towers with tall pointed caps (one taller than the other)
  for (const [i, tc] of towerCols.entries()) {
    const x = cx(tc), z = F + 0.25, h = i ? 11.6 : 14.6, rad = 1.5;
    bricks.push(mUV(new THREE.CylinderGeometry(rad, rad * 1.05, h, 22, 1, true), 2 * Math.PI * rad, h).translate(x, h / 2, z));
    pale.push(place(new THREE.CylinderGeometry(rad + 0.2, rad + 0.2, 0.34, 22), x, h, z), place(new THREE.CylinderGeometry(rad + 0.12, rad + 0.12, 0.5, 22), x, 0.25, z),
      place(new THREE.CylinderGeometry(rad + 0.1, rad + 0.1, 0.16, 22), x, FH + 0.05, z), place(new THREE.CylinderGeometry(rad + 0.1, rad + 0.1, 0.16, 22), x, TOP + 0.05, z));
    const capH = h * 0.55;
    slates.push(mUV(new THREE.ConeGeometry(rad + 0.5, capH, 22), 2 * Math.PI * (rad + 0.5), capH).translate(x, h + 0.17 + capH / 2, z));
    irons.push(place(new THREE.CylinderGeometry(0.02, 0.06, 1.8, 6), x, h + capH + 1.0, z));
    for (const y of [1.8, FH + 1.6, TOP + 1.5, h - 1.5]) for (const a of [-0.6, 0.6]) {
      if (y > h - 1) continue;
      win(x + Math.sin(a) * (rad + 0.03), y, 0.45, 1.1, pick({ lit: 0.2 }), z + Math.cos(a) * (rad + 0.03), a, false);
    }
  }

  // ---------------- the porch: four columns, balusters, three steps and a sagging slate roof
  const pz0 = F, pz1 = F + 2.6, px0 = cx(10) - S / 2, px1 = cx(14) + S / 2;
  add(new THREE.Mesh(box(px1 - px0, 0.1, pz1 - pz0, (px0 + px1) / 2, 0.05, (pz0 + pz1) / 2), darkWood), false);
  for (let i = 0; i < 3; i++) frames.push(box(3.0 - i * 0.2, 0.06, 0.32, DX, 0.03 + i * 0.002, pz1 + 0.15 + (2 - i) * 0.3));
  const colX = [px0 + 0.4, DX - 1.6, DX + 1.6, px1 - 0.4];
  for (const x of colX) { pale.push(place(new THREE.CylinderGeometry(0.15, 0.18, 3.4, 12), x, 1.7, pz1 - 0.3), box(0.42, 0.25, 0.42, x, 0.12, pz1 - 0.3), box(0.4, 0.2, 0.4, x, 3.35, pz1 - 0.3)); addFootprint(x - 0.22, x + 0.22, pz1 - 0.52, pz1 - 0.08); }
  for (const [a, b] of [[px0 + 0.4, DX - 1.6], [DX + 1.6, px1 - 0.4]]) {
    pale.push(box(b - a, 0.1, 0.14, (a + b) / 2, 0.95, pz1 - 0.3), box(b - a, 0.08, 0.12, (a + b) / 2, 0.15, pz1 - 0.3));
    for (let x = a + 0.25; x < b - 0.1; x += 0.25) if (Math.random() > 0.08) pale.push(place(new THREE.CylinderGeometry(0.03, 0.04, 0.78, 6), x, 0.55, pz1 - 0.3, 0, 0, Math.random() < 0.06 ? 0.4 : 0));
    addFootprint(a, b, pz1 - 0.42, pz1 - 0.18);
  }
  slates.push(boxM(px1 - px0 + 0.7, 0.18, pz1 - pz0 + 0.6, (px0 + px1) / 2, 3.6, (pz0 + pz1) / 2 + 0.2, 0.14, 0, 0.012));
  outLantern(DX, 2.85, F + 1.3, 18, 14, 'hang');
  outProp('o_wallfountain', cx(23), F + 0.55, 0, [0.7, 0.55]);

  bake(bricks, brick); bake(slates, slate); bake(pale, paleStone); bake(frames, darkWood); bake(irons, ironMat);
  bake(shutters, new THREE.MeshStandardMaterial({ color: 0x1a221e, roughness: 0.9 }));
  bake(glassD, windowMat, false); bake(glassW, outdoor.warm, false); bake(glassRed, outdoor.red, false);
  bake(voids, new THREE.MeshBasicMaterial({ color: 0x000000 }), false);

  // ---------------- decay: grime running down from every ledge, moss along the bottom, dead ivy climbing the walls
  {
    const cw = 4096, chh = Math.round(cw * TOP / XW), cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
    const g2 = cv.getContext('2d'), px = x => (x - X0) / XW * cw, py = y => (1 - y / TOP) * chh, ppm = cw / XW;
    for (let i = 0; i < 260; i++) {   // streaks
      const x = rnd(X0, X1), y0 = Math.random() < 0.5 ? TOP - 0.4 : Math.random() < 0.5 ? FH : rnd(1, TOP), len = rnd(0.6, 3.2), w = rnd(0.05, 0.4) * ppm;
      const gr = g2.createLinearGradient(0, py(y0), 0, py(y0 - len)); gr.addColorStop(0, `rgba(18,14,10,${rnd(0.25, 0.55)})`); gr.addColorStop(1, 'rgba(18,14,10,0)');
      g2.fillStyle = gr; g2.fillRect(px(x) - w / 2, py(y0), w, len * ppm);
    }
    const moss = g2.createLinearGradient(0, py(1.4), 0, py(0)); moss.addColorStop(0, 'rgba(26,34,18,0)'); moss.addColorStop(1, 'rgba(26,34,18,0.75)');
    g2.fillStyle = moss; g2.fillRect(0, py(1.4), cw, 1.4 * ppm);
    const leaf = (x, y, dead) => { g2.fillStyle = dead ? `rgb(${rnd(40, 62) | 0},${rnd(30, 44) | 0},${rnd(18, 26) | 0})` : `rgb(${rnd(18, 34) | 0},${rnd(30, 52) | 0},${rnd(14, 26) | 0})`; g2.beginPath(); g2.ellipse(x, y, rnd(3, 7), rnd(2, 5), rnd(0, 3), 0, 7); g2.fill(); };
    const grow = (x, y, len, dead, depth = 0) => {   // a random-walk vine that branches as it climbs
      let a = -Math.PI / 2 + rnd(-0.4, 0.4);
      g2.strokeStyle = dead ? 'rgba(48,36,24,0.9)' : 'rgba(30,26,18,0.9)'; g2.lineWidth = Math.max(1, 4 - depth);
      for (let i = 0; i < len; i++) {
        const nx = x + Math.cos(a) * 6, ny = y + Math.sin(a) * 6;
        g2.beginPath(); g2.moveTo(x, y); g2.lineTo(nx, ny); g2.stroke(); x = nx; y = ny;
        a += rnd(-0.35, 0.35); a = Math.max(-Math.PI + 0.3, Math.min(-0.3, a));
        for (let k = 0; k < 4; k++) leaf(x + rnd(-10, 10), y + rnd(-10, 10), dead);
        if (depth < 3 && Math.random() < 0.05) grow(x, y, len * 0.5, dead, depth + 1);
        if (y < 4) break;
      }
    };
    const roots = [X0 + 0.5, cx(1), cx(5), dx0 - 0.6, dx1 + 0.6, cx(9), cx(16), cx(23), cx(25), cx(29), X1 - 0.5];
    for (const rx of roots) for (let k = 0; k < 3; k++) grow(px(rx + rnd(-0.6, 0.6)), chh, rnd(40, 110), Math.random() < 0.35);
    g2.clearRect(px(dx0), py(dh), (dx1 - dx0) * ppm, dh * ppm);   // nothing over the doorway
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const over = add(new THREE.Mesh(new THREE.PlaneGeometry(XW, TOP), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })), false);
    over.position.set(XM, TOP / 2, F + 0.03);
  }

  // ---------------- a figure in an upstairs window. Look straight at it and it's gone.
  {
    const fc2 = document.createElement('canvas'); fc2.width = 128; fc2.height = 256;
    const g2 = fc2.getContext('2d'); g2.fillStyle = '#000';
    g2.beginPath(); g2.ellipse(64, 52, 20, 25, 0, 0, 7); g2.fill();                                   // head
    g2.beginPath(); g2.moveTo(42, 48); g2.quadraticCurveTo(30, 120, 36, 170); g2.lineTo(92, 170); g2.quadraticCurveTo(98, 120, 86, 48); g2.fill();   // long hair
    g2.beginPath(); g2.moveTo(46, 90); g2.quadraticCurveTo(64, 80, 82, 90); g2.lineTo(104, 256); g2.lineTo(24, 256); g2.fill();          // gown
    const ft = new THREE.CanvasTexture(fc2);
    const fig = add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.24), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false })), false);
    fig.visible = false;
    outdoor.figure = { mesh: fig, spots: litSpots, t: rnd(4, 9), stare: 0 };
  }

  // ---------------- low mist creeping over the lawn
  {
    const mc = document.createElement('canvas'); mc.width = mc.height = 128;
    const g2 = mc.getContext('2d');
    for (let i = 0; i < 26; i++) { const x = rnd(20, 108), y = rnd(40, 88), r = rnd(14, 36), gr = g2.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128); }
    const mt = new THREE.CanvasTexture(mc);
    outdoor.mist = [];
    for (let i = 0; i < (Q.props === 'few' ? 5 : 11); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, color: 0x8a96a8, transparent: true, opacity: 0.5, depthWrite: false }));
      const x = rnd(X0 + 3, X1 - 3), z = rnd(F + 3, cz(29));
      s.scale.set(rnd(7, 11), rnd(2.2, 3.2), 1); s.position.set(x, 0.6, z); grp.add(s);
      outdoor.mist.push({ s, x, ph: rnd(0, 6) });
    }
  }

  // ---------------- the fountain in the middle of the drive: a round stone basin of black water
  const fr = 26, fc = DC, fxp = cx(fc), fzp = cz(fr);
  const basin = [place(new THREE.CylinderGeometry(2.0, 2.1, 0.6, 28, 1, true), fxp, 0.3, fzp), place(new THREE.CylinderGeometry(1.78, 1.78, 0.6, 28, 1, true), fxp, 0.3, fzp),
    place(new THREE.RingGeometry(1.76, 2.04, 28).rotateX(-Math.PI / 2), fxp, 0.6, fzp)];
  bake(basin, new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.9, side: THREE.DoubleSide }));
  const water = add(new THREE.Mesh(new THREE.CircleGeometry(1.8, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x050807, roughness: 0.04, metalness: 0.7 })), false);
  water.position.set(fxp, 0.42, fzp);
  addFootprint(fxp - 2.05, fxp + 2.05, fzp - 2.05, fzp + 2.05);
  outProp('o_fountain', fxp, fzp, 0, null);

  // ---------------- the iron fence along the front, with a gate under an arch that names the house
  const fz = cz(30), gx0 = cx(11) - S / 2, gx1 = cx(13) + S / 2, bars = [];
  for (let x = X0 + 0.1; x < X1; x += 0.14) if (x < gx0 - 0.3 || x > gx1 + 0.3) bars.push(x);
  const barIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 1.9, 0.03), ironMat, bars.length);
  const tipIM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.16, 4), ironMat, bars.length);
  bars.forEach((x, i) => { m4.makeTranslation(x, 0.95, fz); barIM.setMatrixAt(i, m4); m4.makeTranslation(x, 1.98, fz); tipIM.setMatrixAt(i, m4); });
  barIM.castShadow = true; outRoot.add(barIM, tipIM);
  const rails = [], pillars = [];
  for (const [a, b] of [[X0, gx0 - 0.3], [gx1 + 0.3, X1]]) for (const y of [0.18, 1.72]) rails.push(box(b - a, 0.05, 0.05, (a + b) / 2, y, fz));
  for (let x = X0 + 0.1; x < X1; x += 7.8) if (x < gx0 - 1 || x > gx1 + 1) pillars.push(box(0.5, 2.3, 0.5, x, 1.15, fz), box(0.66, 0.14, 0.66, x, 2.37, fz));
  for (const x of [gx0 - 0.35, gx1 + 0.35]) pillars.push(box(0.8, 3.2, 0.8, x, 1.6, fz), box(1.0, 0.18, 1.0, x, 3.29, fz));
  bake(rails, ironMat); bake(pillars, stoneMat);
  addFootprint(gx0 - 0.75, gx0 + 0.05, fz - 0.4, fz + 0.4); addFootprint(gx1 - 0.05, gx1 + 0.75, fz - 0.4, fz + 0.4);
  // the gate itself stands open, swung back against the drive
  const leaf = [], lw = (gx1 - gx0) / 2;
  for (const [hx, s] of [[gx0, 1], [gx1, -1]]) {
    for (let t = 0.1; t < lw; t += 0.16) leaf.push(box(0.03, 2.1, 0.03, hx + s * 0.12, 1.05, fz - t), place(new THREE.ConeGeometry(0.035, 0.16, 4), hx + s * 0.12, 2.18, fz - t));
    for (const y of [0.2, 1.1, 2.0]) leaf.push(box(0.05, 0.05, lw, hx + s * 0.12, y, fz - lw / 2));
    addFootprint(hx + s * 0.12 - 0.12, hx + s * 0.12 + 0.12, fz - lw, fz - 0.1);
  }
  const arch = place(new THREE.TorusGeometry((gx1 - gx0) / 2 + 0.35, 0.05, 6, 36, Math.PI).scale(1, 0.32, 1), (gx0 + gx1) / 2, 3.38, fz);
  leaf.push(arch, place(new THREE.TorusGeometry((gx1 - gx0) / 2 + 0.35, 0.04, 6, 36, Math.PI).scale(1, 0.22, 1), (gx0 + gx1) / 2, 3.38, fz));
  bake(leaf, ironMat);
  const sign = document.createElement('canvas'); sign.width = 512; sign.height = 96;
  const sx = sign.getContext('2d'); sx.font = 'bold 64px Georgia, serif'; sx.textAlign = 'center'; sx.textBaseline = 'middle';
  sx.fillStyle = '#121214'; sx.fillText('A S H G R O V E', 256, 50);
  const signTex = new THREE.CanvasTexture(sign); signTex.colorSpace = THREE.SRGBColorSpace;
  const signM = add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.64), new THREE.MeshStandardMaterial({ map: signTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 })), false);
  signM.position.set((gx0 + gx1) / 2, 3.72, fz);
  outLantern(gx0 - 0.35, 3.6, fz, 12, 12); outLantern(gx1 + 0.35, 3.6, fz, 12, 12);
  if (Q.props !== 'few') outProp('raven', gx1 + 0.35, fz, -0.6, null).position.y = 3.95;

  // ---------------- hedges round the lawn, gone wild
  const hedgeCells = [];
  for (let r = HOUSE_ROW + 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (ch(0, r, c) === 'H') hedgeCells.push([r, c]);
  const hedge = new THREE.InstancedMesh(new THREE.BoxGeometry(S, 2.3, S), pbrMat('leafy_grass', 1, 1, { color: 0x34502a }), hedgeCells.length);
  hedgeCells.forEach(([r, c], i) => { const hy = rnd(0.85, 1.25); m4.compose(v.set(cx(c), 1.15 * hy, cz(r)), q.identity(), new THREE.Vector3(1.02, hy, 1.02)); hedge.setMatrixAt(i, m4); });
  hedge.castShadow = hedge.receiveShadow = true; outRoot.add(hedge);

  // ---------------- props from Sketchfab: dead trees on the lawn, the scarecrow
  outProp('o_deadtree', cx(5), cz(24), 0.4, [0.35, 0.35], 1.1);
  outProp('o_deadtree', cx(22), cz(26) + 0.6, 2.1, [0.35, 0.35], 0.95);
  // the scarecrow: it never seems to be quite where it was, and it always ends up facing you
  const scSpots = [[cx(5), cz(27)], [cx(8), cz(25)], [cx(3), cz(26) + 0.5]];
  const scg = outProp('o_scarecrow', ...scSpots[0], 0.3, null);
  outdoor.scarecrow = { g: scg, spots: scSpots, i: 0, t: 6 };

  // ================ the family graveyard: railed off east of the drive, the Ashgrove mausoleum against the hedge
  // A path runs from the gate in the west railing (row 27) straight to the mausoleum door.
  const gyW = cx(18) - S / 2 + 0.2, gyN = cz(25) - S / 2 + 0.2, gyE = cx(30) - S / 2, gyS = cz(30) - 0.2;
  const pathZ = cz(27), mzX = gyE - 1.5;   // mausoleum centre x
  // low iron railings with spear tips, and stone posts at the corners and the gate
  const rBars = [], rTips = [], rPosts = [];
  const railing = (xa, za, xb, zb) => {
    const len = Math.hypot(xb - xa, zb - za), n = Math.floor(len / 0.16), ang = Math.atan2(xb - xa, zb - za);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = xa + (xb - xa) * t, z = za + (zb - za) * t, lean = Math.random() < 0.06 ? rnd(-0.18, 0.18) : 0;
      rBars.push(box(0.025, 1.2, 0.025, x, 0.6, z, lean, 0, lean * 0.5));
      rTips.push(place(new THREE.ConeGeometry(0.035, 0.12, 4), x + Math.sin(lean * 0.5) * -0.6, 1.25, z + Math.sin(lean) * 0.6));
    }
    for (const y of [0.25, 1.08]) rBars.push(place(new THREE.BoxGeometry(0.03, 0.04, len), (xa + xb) / 2, y, (za + zb) / 2, 0, ang, 0));
    addFootprint(Math.min(xa, xb) - 0.08, Math.max(xa, xb) + 0.08, Math.min(za, zb) - 0.08, Math.max(za, zb) + 0.08);
  };
  railing(gyW, gyN, gyE, gyN);
  railing(gyW, gyN, gyW, pathZ - 1.0);
  railing(gyW, pathZ + 1.0, gyW, gyS);
  for (const [x, z] of [[gyW, gyN], [gyE - 0.2, gyN], [gyW, pathZ - 1.0], [gyW, pathZ + 1.0], [gyW, gyS]]) {
    rPosts.push(box(0.34, 1.45, 0.34, x, 0.72, z), box(0.42, 0.1, 0.42, x, 1.5, z));
    addFootprint(x - 0.2, x + 0.2, z - 0.2, z + 0.2);
  }
  const oldStone = new THREE.MeshStandardMaterial({ color: 0x5c5850, roughness: 0.95 });   // mossy, darker than the house stone
  bake(rBars, ironMat); bake(rTips, ironMat, false); bake(rPosts, oldStone);
  // the gate: one leaf hanging open on a broken hinge, the other half shut
  for (const [hz, sgn, open] of [[pathZ - 1.0, 1, 1.9], [pathZ + 1.0, -1, 0.35]]) {
    const g = new THREE.Group(); g.position.set(gyW, 0, hz); g.rotation.y = open * sgn; grp.add(g);
    const parts = [];
    for (let i = 1; i <= 6; i++) parts.push(box(0.025, 1.1, 0.025, 0, 0.62, sgn * i * 0.15));
    for (const y of [0.25, 1.05]) parts.push(box(0.03, 0.04, 0.95, 0, y, sgn * 0.5));
    g.add(new THREE.Mesh(mergeGeometries(parts), ironMat));
    if (open < 1) addFootprint(gyW - 0.1, gyW + 0.1, Math.min(hz, hz + sgn * 0.6), Math.max(hz, hz + sgn * 0.6));
  }
  // a worn path of flagstones from the gate to the mausoleum door
  const flags = [];
  for (let x = gyW + 0.6; x < mzX - 1.6; x += 0.75) if (Math.random() > 0.12) flags.push(box(rnd(0.55, 0.68), 0.05, rnd(0.8, 1.2), x, 0.02, pathZ + rnd(-0.12, 0.12), 0, rnd(-0.1, 0.1), 0));
  bake(flags, oldStone, false);

  // the mausoleum, and a lantern on its step that someone keeps lit
  outProp('o_mausoleum', mzX, pathZ, 0, [1.45, 2.15]);
  outLantern(mzX - 1.75, 0.18, pathZ + 0.9, 8, 9);
  // the graves: rows either side of the path, earth mounds and slabs, headstones from two Sketchfab packs
  const soil = new THREE.MeshStandardMaterial({ color: 0x18130e, roughness: 1 });
  const mounds = [], slabs = [], spots = [];
  const graveRow = (zHead, dir, skip) => {   // dir +1: the grave runs south of its headstone, -1: north
    for (let x = gyW + 1.0; x < mzX - 3.2; x += rnd(1.75, 2.1)) {
      if (skip(x)) continue;
      const xx = x + rnd(-0.12, 0.12), mz = zHead + dir * 1.05;
      if (Math.random() < 0.3) slabs.push(box(0.9, 0.12, 1.8, xx, 0.06, mz, rnd(-0.03, 0.03), rnd(-0.05, 0.05), rnd(-0.04, 0.04)));
      else mounds.push(place(new THREE.SphereGeometry(1, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.45, rnd(0.14, 0.24), 0.92), xx, 0, mz));
      spots.push([xx, zHead, dir > 0 ? 0 : Math.PI]);
      addFootprint(xx - 0.3, xx + 0.3, zHead - 0.15, zHead + 0.15);
    }
  };
  graveRow(gyN + 0.7, 1, () => false);
  graveRow(pathZ + 3.1, -1, x => Math.abs(x - cx(20)) < 1.3);          // room for Lily's open grave
  graveRow(pathZ + 5.9, -1, x => Math.abs(x - cx(26)) < 1);
  bake(mounds, soil); bake(slabs, oldStone);

  // three graves that matter, close to the path: the family
  const inscribed = (x, z, ry, lines, h = 1.0) => {
    const w = 0.72, sh = new THREE.Shape();   // a round-topped stone, cut as a profile and given its thickness
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h - w / 2); sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); sh.lineTo(-w / 2, 0);
    const slabG = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.08);
    slabG.deleteAttribute('uv'); const parts = [slabG.toNonIndexed(), box(w + 0.16, 0.12, 0.3, 0, 0.06, 0).toNonIndexed()];
    parts.forEach(pg => pg.deleteAttribute('uv'));
    const stone = new THREE.Mesh(mergeGeometries(parts), oldStone);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 360;
    const g2 = cv.getContext('2d'); g2.fillStyle = 'rgba(18,15,12,0.95)'; g2.textAlign = 'center';
    lines.forEach(([t, size], i) => { g2.font = `bold ${size}px Georgia, serif`; g2.fillText(t, 128, 60 + i * (300 / lines.length)); });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(h * 0.86 * 256 / 360, h * 0.86), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, roughness: 1 }));
    face.position.set(0, h * 0.5, 0.09);
    const gg = new THREE.Group(); gg.add(stone, face); gg.position.set(x, 0, z); gg.rotation.set(rnd(-0.04, 0.04), ry, rnd(-0.05, 0.05)); grp.add(gg);
    addFootprint(x - 0.45, x + 0.45, z - 0.2, z + 0.2);
    return gg;
  };
  // Mother: the newest grave, the earth still raw, a candle and dead flowers
  const mgX = mzX - 4.4, mgZ = pathZ - 1.5;
  inscribed(mgX, mgZ - 1.9, 0, [['MARGARET', 34], ['ASHGROVE', 34], ['', 10], ['BELOVED MOTHER', 20], ['', 10], ['SHE NEVER', 22], ['STOPPED COUNTING', 22]], 1.15);
  bake([place(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.55, 0.38, 1.0), mgX, 0, mgZ - 0.85)], new THREE.MeshStandardMaterial({ color: 0x22180f, roughness: 1 }));
  const petals = [];
  for (let i = 0; i < 14; i++) petals.push(place(new THREE.SphereGeometry(0.045, 5, 3), mgX + rnd(-0.25, 0.25), 0.36 + rnd(-0.05, 0.05), mgZ - 1.4 + rnd(-0.2, 0.2)));
  bake(petals, new THREE.MeshStandardMaterial({ color: 0x4a1a1e, roughness: 0.9 }), false);
  outLantern(mgX + 0.3, 0.2, mgZ - 1.6, 5, 5, 'bare');
  // Father: off to one side, the stone already leaning
  inscribed(mzX - 7.6, pathZ - 3.4, 0, [['EDMUND', 34], ['ASHGROVE', 34], ['', 20], ['', 20], ['HE KNEW', 26]], 1.05).rotation.z = 0.14;
  // Lily: a small stone, and a grave dug and left open. Mother never put anything in it.
  const lgX = cx(20), lgZ = pathZ + 3.1;
  inscribed(lgX, lgZ, Math.PI, [['LILY', 40], ['ASHGROVE', 30], ['AGED 6', 22], ['', 8], ['COME OUT,', 22], ['COME OUT,', 22], ['WHEREVER', 22], ['YOU ARE', 22]], 0.8);
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x030202 }));
  pit.position.set(lgX, 0.015, lgZ - 1.05); grp.add(pit);
  const rim = [box(0.95, 0.07, 0.1, lgX, 0.03, lgZ - 0.22), box(0.95, 0.07, 0.1, lgX, 0.03, lgZ - 1.88), box(0.1, 0.07, 1.7, lgX - 0.45, 0.03, lgZ - 1.05), box(0.1, 0.07, 1.7, lgX + 0.45, 0.03, lgZ - 1.05),
    place(new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.55, 0.5, 0.9), lgX + 1.05, 0, lgZ - 1.0)];
  bake(rim, soil);
  bake([box(0.04, 1.0, 0.04, lgX + 1.0, 0.75, lgZ - 1.2, 0.2, 0, -0.25), box(0.22, 0.28, 0.02, lgX + 0.93, 0.2, lgZ - 1.3, 0.2, 0, -0.25)], darkWood);
  addFootprint(lgX - 0.5, lgX + 1.5, lgZ - 1.95, lgZ - 0.15);
  outdoor.lilyGrave = { x: lgX, z: lgZ - 1.05, done: false };

  // headstones and angels come from Sketchfab packs; each kind is one instanced mesh
  Promise.all([loadProp('o_graves'), loadProp('o_rip'), loadProp('o_angels')]).then(([gp, rp, ap]) => {
    const kids = gl => { let r = gl.scene; while (r.children.length === 1 && !r.children[0].isMesh) r = r.children[0]; return r.children; };
    const gk = kids(gp), stones = [
      [plantKit(gk[0], 1.1), 3], [plantKit(gk[1], 1.0), 3], [plantKit(gk[2], 1.6), 2], [plantKit(gk[3], 0.8), 3], [plantKit(gk[4], 1.9), 1], [plantKit(rp.scene, 1.05), 3],
    ];
    const total = stones.reduce((a, s) => a + s[1], 0), lists = stones.map(() => []);
    for (const [x, z, ry] of spots) {
      let k = Math.random() * total, i = 0; while ((k -= stones[i][1]) > 0) i++;
      const lean = Math.random() < 0.35 ? rnd(0.06, 0.2) * (Math.random() < 0.5 ? -1 : 1) : 0;
      lists[i].push([x, z, ry + rnd(-0.12, 0.12), rnd(0.9, 1.1), lean]);
    }
    stones.forEach(([kit], i) => plantInstances(kit, lists[i]));
    // two angels either side of the mausoleum door, one weeping by the gate
    const ak = kids(ap), angels = [];
    const angel = (kit, x, z, ry) => { angels.push({ x, z, ry, meshes: plantInstances(kit, [[x, z, ry, 1, 0]]) }); addFootprint(x - 0.35, x + 0.35, z - 0.35, z + 0.35); };
    angel(plantKit(ak[1], 2.3), mzX - 2.0, pathZ - 1.7, -Math.PI / 2);
    angel(plantKit(ak[2], 2.2), mzX - 2.0, pathZ + 1.7, -Math.PI / 2);
    angel(plantKit(ak[0], 2.2), gyW + 1.1, gyN + 1.2, 0.6);
    outdoor.angels = angels;   // they turn to face you, later
  }).catch(err => console.warn('graveyard failed', err));

  buildJungle(XM, X0, X1);

  // ---------------- night sky: moonlight (outside only), a moon, and rain
  outdoor.moon = new THREE.DirectionalLight(0x9fb2dc, 0);
  outdoor.moon.position.set(XM + 40, 60, FRONT_Z + 90); outdoor.moon.target.position.set(XM, 0, FRONT_Z);
  scene.add(outdoor.moon, outdoor.moon.target);
  const mc = document.createElement('canvas'); mc.width = mc.height = 128;
  const mx2 = mc.getContext('2d'), grd = mx2.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, 'rgba(235,240,255,1)'); grd.addColorStop(0.32, 'rgba(220,228,250,0.95)'); grd.addColorStop(0.38, 'rgba(160,180,230,0.25)'); grd.addColorStop(1, 'rgba(120,140,200,0)');
  mx2.fillStyle = grd; mx2.fillRect(0, 0, 128, 128);
  outdoor.moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), fog: false, depthWrite: false, transparent: true }));
  outdoor.moonSpr.scale.setScalar(14); scene.add(outdoor.moonSpr);
  const N = { low: 450, medium: 1000, high: 1600 }[GFX], rp = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = rnd(-13, 13), y = rnd(0, 13), z = rnd(-13, 13);
    rp.set([x, y, z, x + 0.03, y - 0.5, z], i * 6);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  outdoor.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9aa8be, transparent: true, opacity: 0.3, depthWrite: false }));
  outdoor.rain.frustumCulled = false; outdoor.rain.visible = false; scene.add(outdoor.rain);
  outdoor.rainSpeed = Float32Array.from({ length: N }, () => rnd(11, 15));
  outdoor.rainY = Float32Array.from({ length: N }, (_, i) => rp[i * 6 + 1]);

  // the front doors are standing open when you arrive
  exitDoor.halves.forEach((h, i) => { h.rotation.y = (i ? -1 : 1) * 1.6; });
  exitDoor.locks.forEach(([a, b]) => { a.visible = b.visible = false; });
}

// ---------------- the jungle: the island has swallowed everything the house doesn't stand on
// Each plant in a Sketchfab pack becomes a "kit" (its parts merged per material, base at y = 0, a set height), and every
// copy of it is one instance, so a few thousand plants cost a few dozen draw calls.
function plantKit(node, height) {
  node.updateWorldMatrix(true, true);
  const byMat = new Map(), bb = new THREE.Box3();
  node.traverse(o => {
    if (!o.isMesh) return;
    // the packs are quantized (16-bit, normalized), so unpack to floats before baking the transform in
    const g = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv']) {
      const at = o.geometry.attributes[n]; if (!at) continue;
      const f = new Float32Array(at.count * at.itemSize), get = ['getX', 'getY', 'getZ', 'getW'];
      for (let i = 0; i < at.count; i++) for (let k = 0; k < at.itemSize; k++) f[i * at.itemSize + k] = at[get[k]](i);
      g.setAttribute(n, new THREE.BufferAttribute(f, at.itemSize));
    }
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox(); bb.union(g.boundingBox);
    const m = o.material; if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(g);
  });
  const size = bb.getSize(new THREE.Vector3()), k = height / size.y;
  const parts = [];
  for (const [m, gs] of byMat) {
    let g = gs.length > 1 ? mergeGeometries(gs.map(x => x.index ? x.toNonIndexed() : x)) : gs[0];
    if (!g) continue;
    g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2).scale(k, k, k);
    if (!m.userData.night) {   // moonlit, not sunlit: darker and a little blue
      m.userData.night = true; m.color.multiplyScalar(0.55).lerp(new THREE.Color(0x30405a), 0.12);
      m.side = THREE.DoubleSide; if (m.map && (m.transparent || m.alphaTest)) { m.alphaTest = 0.45; m.transparent = false; }
      m.onBeforeCompile = jungleFog;
    }
    parts.push({ g, m });
  }
  return parts;
}
// the jungle takes half as much fog as everything else, so it stands out as a black wall of trees against the sky
function jungleFog(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
    float fogD = fogDensity * 0.5 * vFogDepth;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogD * fogD));
  #endif`);
}
function plantInstances(parts, list) {   // list of [x, z, yaw, scale, tilt]; returns the meshes
  const made = [];
  if (!list.length) return made;
  for (const { g, m } of parts) {
    const im = new THREE.InstancedMesh(g, m, list.length), mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), vv = new THREE.Vector3(), ss = new THREE.Vector3();
    list.forEach(([x, z, yaw, s, tilt = 0], i) => { mm.compose(vv.set(x, -0.05, z), qq.setFromEuler(ee.set(tilt, yaw, tilt * 0.4, 'YXZ')), ss.setScalar(s)); im.setMatrixAt(i, mm); });
    im.computeBoundingSphere(); im.receiveShadow = true; im.userData.noCull = true; outRoot.add(im); made.push(im);
  }
  return made;
}
function buildJungle(XM, X0, X1) {
  const many = { low: 0.18, medium: 0.6, high: 1 }[GFX];
  const n = k => Math.max(1, Math.round(k * many));
  const zBack = cz(0) - S / 2, zBeach = cz(31) - S / 2;
  Promise.all([loadProp('o_tropical'), loadProp('o_jungletree')]).then(([trop, tree]) => {
    let root = trop.scene; while (root.children.length === 1 && !root.children[0].isMesh) root = root.children[0];
    const node = name => root.children.find(c => c.name.includes(name));
    const K = {
      tree: plantKit(tree.scene, 18),
      palms: ['Palm_B081', 'Palm_B082', 'Palm_B083'].map(p => plantKit(node(p), 9)),
      banana: ['Banana_B091', 'Banana_B092'].map(p => plantKit(node(p), 3.6)),
      monstera: ['Monstera_B072', 'Monstera_B071', 'Monstera_B073'].map(p => plantKit(node(p), 2.4)),
      fern: ['Fern_B0532', 'Fern_B0512', 'Fern_B052', 'Fern_B053'].map(p => plantKit(node(p), 1.1)),
    };
    const L = { tree: [[]], palms: [[], [], []], banana: [[], []], monstera: [[], [], []], fern: [[], [], [], []] };
    const put = (kind, x, z, s, tilt = 0) => { const l = L[kind]; (Array.isArray(l[0]) ? l[(Math.random() * l.length) | 0] : l).push([x, z, rnd(0, 6.28), s, tilt]); };
    const zone = (x0, x1, z0, z1, counts) => { for (const [kind, k, s0, s1] of counts) for (let i = 0; i < n(k); i++) put(kind, rnd(x0, x1), rnd(z0, z1), rnd(s0, s1)); };
    // behind the house: a wall of giant trees and palms rising over the roofs
    // (the house is 60 m deep, so only real giants show over its roofs from the beach)
    zone(X0 - 10, X1 + 10, zBack - 12, zBack - 1, [['tree', 14, 2.7, 3.3], ['palms', 10, 1.6, 2.2]]);
    zone(X0 - 45, X1 + 45, zBack - 50, zBack - 14, [['tree', 12, 0.9, 1.4], ['palms', 14, 1.1, 1.7]]);
    // either side of the estate, right up to the hedges
    for (const [a, b] of [[X0 - 50, X0 - 2], [X1 + 2, X1 + 50]]) {
      zone(a, b, zBack - 4, zBeach - 1, [['tree', 9, 0.8, 1.2], ['palms', 12, 0.9, 1.4], ['banana', 16, 0.8, 1.4], ['monstera', 18, 0.9, 1.6], ['fern', 30, 1, 1.8]]);
    }
    // the jungle edge along the top of the beach, out past both ends of the map
    for (const [a, b] of [[X0 - 120, X0 + 2 * S], [X1 - 2 * S, X1 + 120]]) {
      zone(a, b, zBeach - 6, zBeach + 1.5, [['palms', 14, 0.9, 1.5], ['banana', 12, 0.8, 1.3], ['monstera', 14, 1, 1.6], ['fern', 18, 1, 1.7]]);
    }
    // palms on the beach, leaning out to sea; a few you have to walk round
    for (const [c, r] of [[4, 32], [8, 31], [17, 32], [22, 31], [26, 32], [15, 31]]) {
      const x = cx(c) + rnd(-0.6, 0.6), z = cz(r) + rnd(-0.5, 0.5);
      L.palms[(Math.random() * 3) | 0].push([x, z, rnd(2.6, 3.6), rnd(1.0, 1.3), rnd(0.1, 0.22)]);
      addFootprint(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
    }
    for (let i = 0; i < n(14); i++) put('palms', rnd(X0 - 110, X1 + 110), rnd(zBeach + 1, cz(33)), rnd(0.9, 1.4), 0.15);
    // the lawn going wild: ferns and monstera creeping in along the hedges, the fence and the walls
    for (let r = HOUSE_ROW + 1; r < 30; r++) for (const c of [1, 2, 28, 29]) if (Math.random() < 0.8 * many + 0.2) put(Math.random() < 0.7 ? 'fern' : 'monstera', cx(c) + rnd(-0.9, 0.9), cz(r) + rnd(-0.9, 0.9), rnd(0.9, 1.5));
    for (let c = 1; c < COLS - 1; c++) {
      if (c >= 9 && c <= 15) continue;   // keep the drive and the gate clear
      if (Math.random() < 0.7 * many + 0.2) put('fern', cx(c) + rnd(-1, 1), cz(29) + rnd(0.2, 0.9), rnd(0.8, 1.4));
      if (c !== 3 && c !== 27 && Math.random() < 0.5 * many) put(Math.random() < 0.6 ? 'fern' : 'monstera', cx(c) + rnd(-1, 1), cz(HOUSE_ROW + 1) - 0.6, rnd(0.7, 1.2));
    }
    plantInstances(K.tree, L.tree[0]);
    for (const kind of ['palms', 'banana', 'monstera', 'fern']) K[kind].forEach((parts, i) => plantInstances(parts, L[kind][i]));
  }).catch(err => console.warn('jungle failed', err));
}

const FOG_IN = new THREE.Color(0x0b0908), FOG_OUT = new THREE.Color(0x182030), BG_IN = new THREE.Color(0x020202), BG_OUT = new THREE.Color(0x182030);
let stormFlash = 0;
const m4b = new THREE.Matrix4(), v3b = new THREE.Vector3(), q4b = new THREE.Quaternion(), e3b = new THREE.Euler(), s3b = new THREE.Vector3();
function updateOutdoors(dt) {
  const o = P.f === 0 && !P.hidden ? clamp((P.pos.z - FRONT_Z + S) / S, 0, 1) : 0;
  outdoor.o = o;
  outRoot.visible = state === 'won' || !(P.f !== 0 || P.pos.z < FRONT_Z - 15);
  scene.fog.density = Q.fog + (Q.fogOut - Q.fog) * o;
  scene.fog.color.copy(FOG_IN).lerp(FOG_OUT, o);
  scene.background.copy(BG_IN).lerp(BG_OUT, o);
  outdoor.moon.intensity = o * (0.85 + stormFlash * 5);
  outdoor.moonSpr.position.set(camera.position.x - 34, camera.position.y + 38, camera.position.z + 62);
  outdoor.moonSpr.visible = o > 0;
  outdoor.warm.emissiveIntensity = 0.75 + Math.sin(time * 3.1) * 0.08 + Math.sin(time * 11.7) * 0.06;
  outdoor.red.emissiveIntensity = 0.6 + Math.sin(time * 1.3) * 0.25 + (Math.random() < 0.03 ? -0.5 : 0);
  for (const m of outdoor.mist) m.s.position.x = m.x + Math.sin(time * 0.05 + m.ph) * 3;
  // the sea heaves, the surf washes up the sand, the boat knocks against the jetty
  const sea = outdoor.sea;
  if (sea && o > 0.01 && (sea.t += dt) > (GFX === 'low' ? 0.066 : 0.033)) {
    const p = sea.geo.attributes.position.array, b = sea.base, tt = time;
    for (let i = 0; i < p.length; i += 3) { const x = b[i], z = b[i + 2]; p[i + 1] = b[i + 1] + Math.sin(x * 0.11 + tt * 0.9) * 0.12 + Math.sin(z * 0.23 - tt * 1.3 + x * 0.05) * 0.09; }
    sea.geo.attributes.position.needsUpdate = true; sea.geo.computeVertexNormals(); sea.t = 0;
  }
  if (outdoor.foam) outdoor.foam.material.opacity = 0.03 + Math.max(0, Math.sin(time * 0.8)) * 0.1;
  if (outdoor.boat) { outdoor.boat.position.y = -0.18 + Math.sin(time * 1.1) * 0.07; outdoor.boat.rotation.z = Math.sin(time * 0.9) * 0.04; outdoor.boat.rotation.x = Math.sin(time * 0.7 + 1) * 0.025; }
  // the figure in the window: there when you glance, gone when you stare
  const fg = outdoor.figure;
  if (fg && fg.spots.length) {
    const fm = fg.mesh;
    if (fm.visible) {
      const dx = fm.position.x - camera.position.x, dy = fm.position.y - camera.position.y, dz = fm.position.z - camera.position.z, d = Math.hypot(dx, dy, dz);
      camera.getWorldDirection(fwd);
      const dot = (fwd.x * dx + fwd.y * dy + fwd.z * dz) / d;
      fg.stare = o > 0.5 && dot > 0.985 && d < 45 ? fg.stare + dt : Math.max(0, fg.stare - dt * 0.5);
      if (fg.stare > 0.7) { fm.visible = false; fg.stare = 0; fg.t = rnd(14, 30); if (sound.ready) sound.whisper(sound.fx, 0.3); }
    } else if (o > 0.5 && state === 'playing' && (fg.t -= dt) <= 0) {
      const sp = fg.spots[(Math.random() * fg.spots.length) | 0];
      fm.position.set(sp.x, sp.y - sp.h / 2 + 0.62, sp.z); fm.rotation.y = sp.ry; fm.visible = true;
    }
  }
  if (sound.ready) sound.setOutdoor(o);
  // rain falls around you, only on the outside of the house
  const rain = outdoor.rain;
  rain.visible = o > 0.02;
  if (rain.visible) {
    rain.position.set(camera.position.x, 0, camera.position.z);
    const p = rain.geometry.attributes.position.array, sp = outdoor.rainSpeed, ry = outdoor.rainY, n = sp.length, lim = FRONT_Z - rain.position.z;
    for (let i = 0; i < n; i++) {
      let y = ry[i] - sp[i] * dt; if (y < 0) y += 13; ry[i] = y;
      const j = i * 6, yy = p[j + 2] < lim ? -50 : y;   // never inside the house
      p[j + 1] = yy; p[j + 4] = yy - 0.5;
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  // Lily's open grave: stand over it and a child starts counting, a bell tolls somewhere, and the angels turn round
  const lg = outdoor.lilyGrave;
  if (lg && !lg.done && state === 'playing' && Math.hypot(P.pos.x - lg.x, P.pos.z - lg.z) < 2.3) {
    lg.done = true;
    const said = voices.enabled && voices.say([['child', 'Count with me…'], ['child', '…ninety-eight… ninety-nine…']], { volume: 0.8, where: 'from the grave', x: lg.x, y: -0.5, z: lg.z, onLine: (t, label, w) => showSub(t, label, w) });
    if (!said && sound.ready) sound.whisper(sound.fx, 0.6);
    if (sound.ready) setTimeout(() => sound.bell(sound.fx, 0.5), 2200);
    setTimeout(() => {   // when you next look up, every angel is facing you
      for (const a of outdoor.angels || []) {
        const ry = Math.atan2(P.pos.x - a.x, P.pos.z - a.z);
        for (const im of a.meshes) { im.setMatrixAt(0, m4b.compose(v3b.set(a.x, -0.05, a.z), q4b.setFromEuler(e3b.set(0, ry, 0)), s3b.set(1, 1, 1))); im.instanceMatrix.needsUpdate = true; }
      }
    }, 3500);
  }
  // the scarecrow moves when you aren't looking
  const sc = outdoor.scarecrow;
  if (sc && state === 'playing') {
    const g = sc.g, dx = P.pos.x - g.position.x, dz = P.pos.z - g.position.z, d = Math.hypot(dx, dz);
    camera.getWorldDirection(fwd);
    const looking = P.f === 0 && (fwd.x * dx + fwd.z * dz) / (d || 1) < -0.35 && d < 40;
    sc.t -= dt;
    if (!looking && sc.t <= 0 && d > 5) {
      sc.t = rnd(5, 11);
      if (Math.random() < 0.4) { sc.i = (sc.i + 1) % sc.spots.length; g.position.set(sc.spots[sc.i][0], 0, sc.spots[sc.i][1]); }
      g.rotation.y = Math.atan2(P.pos.x - g.position.x, P.pos.z - g.position.z);
    }
  }
  if (state !== 'playing') return;
  // step inside and the doors slam shut behind you; once they're open again, run for the boat
  if (!front.trapped && P.f === 0 && P.pos.z < exitDoor.z - 1.2) slamFront();
  if (front.escaped && P.f === 0 && P.pos.z > cz(37)) win();   // back down the jetty to the boat
}

function slamFront(quiet = false) {
  front.trapped = true; G[0][exitCell[1]][exitCell[2]] = 'E';
  const chained = !(story.active && story.ch >= 5);
  exitDoor.locks.forEach(([a, b]) => { a.visible = b.visible = chained; });
  if (quiet) { exitDoor.halves.forEach(h => { h.rotation.y = 0; }); return; }
  exitDoor.closing = true;
  sound.bigDoor(); setTimeout(() => sound.locked(), 600);
  toast('The doors slam shut behind you. Somewhere, a lock turns.', 3.5);
  if (!story.active) setTimeout(() => state === 'playing' && toast('Find 3 keys, on both floors, to unlock the front door. Stay quiet…', 5), 3800);
  else storyCheck();
}

function openFront() {
  if (front.escaped) return;
  front.escaped = true; G[0][exitCell[1]][exitCell[2]] = 'e';
  exitDoor.opening = true; exitDoor.closing = false;
  exitDoor.locks.forEach(([a, b]) => { scene.remove(a); scene.remove(b); });
  sound.locked(); setTimeout(() => sound.bigDoor(), 300);
  makeNoise(exitDoor.x, exitDoor.z, 40, 'door', 0);   // she heard that
  $('objective').textContent = '◆ RUN! Through the gate, down to the boat';
  toast('The doors groan open. RUN! Out through the gate and down the jetty to the boat!', 4);
}

function buildGrandChandelier() {
  const big = runs.filter(r => r.n >= 3);
  if (!big.length) return;
  let x = 0, z = 0, n = 0;
  big.forEach(r => r.cells.forEach(([a, b]) => { x += cx(b); z += cz(a); n++; }));
  x /= n; z /= n;
  buildLamp(1, x, z, true);
}

function buildDoor(f, r, c) {
  const x = cx(c), z = cz(r);
  const dir = (ch(f, r, c - 1) === '#' && ch(f, r, c + 1) === '#') ? 'h' : 'v';
  const gap = 0.75, fill = (S / 2 - gap), dh = 2.3;
  const g = new THREE.Group(); g.position.set(x, fy(f), z);
  if (dir === 'v') g.rotation.y = -Math.PI / 2;
  scene.add(g);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(fill, H, 0.36), wallMat);
    fl.position.set(s * (gap + fl.geometry.parameters.width / 2), H / 2, 0); fl.castShadow = fl.receiveShadow = true; g.add(fl);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(gap * 2, H - dh, 0.36), wallMat);
  lintel.position.set(0, dh + (H - dh) / 2, 0); g.add(lintel);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, dh, 0.42), darkWood); p.position.set(s * gap, dh / 2, 0); g.add(p); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 + 0.08, 0.08, 0.42), darkWood); top.position.set(0, dh, 0); g.add(top);
  const pivot = new THREE.Group(); pivot.position.set(-gap, 0, 0); g.add(pivot);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(gap * 2 - 0.04, dh - 0.03, 0.07), woodMat);
  panel.position.set(gap, dh / 2, 0); panel.castShadow = panel.receiveShadow = true; pivot.add(panel);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), brass);
    knob.position.set(gap * 2 - 0.15, 1.0, 0.06 * s); pivot.add(knob);
  }
  const d = { f, r, c, x, z, dir, open: false, angle: 0, target: 0, pivot, group: g };
  panel.userData = { type: 'door', door: d };
  interactables.push(panel);
  doors.set(key(f, r, c), d);
}

function setDoor(d, open, opener) {
  d.open = open;
  if (open) {
    const lz = d.dir === 'h' ? opener.z - d.z : -(opener.x - d.x);
    d.target = lz > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else d.target = 0;
}

function wardrobeFacing(f, r, c) {
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (FLOORISH.includes(ch(f, r + dr, c + dc)) && !stairAt(r + dr, c + dc)) return [dr, dc];
  return [1, 0];
}

function buildWardrobe(f, r, c) {
  if (closetCells.has(key(f, r, c))) return buildCloset(f, r, c);
  const x = cx(c), z = cz(r), [dr, dc] = wardrobeFacing(f, r, c);
  const g = new THREE.Group(); g.position.set(x, fy(f), z); g.rotation.y = Math.atan2(dc, dr); scene.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.8), darkWood);
  body.position.y = 1.15; body.castShadow = body.receiveShadow = true; g.add(body);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 0.9), darkWood); crown.position.y = 2.36; g.add(crown);
  const slitMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.1, 0.04), woodMat);
    door.position.set(s * 0.37, 1.17, 0.41); g.add(door);
    for (let k = 0; k < 6; k++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.01), slitMat);
      slit.position.set(s * 0.37, 1.5 + k * 0.06, 0.435); g.add(slit);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), brass); knob.position.set(s * 0.06, 1.2, 0.45); g.add(knob);
  }
  const w = { f, r, c, x, z, dr, dc, group: g };
  g.children.forEach(o => { o.userData = { type: 'wardrobe', w }; });
  interactables.push(g);
  wardrobes.set(key(f, r, c), w);
}

// a tall built-in closet against the wall, with louvred doors you can peer through
function buildCloset(f, r, c) {
  const { fr, fc } = backToWall(f, r, c), off = S / 2 - 0.4 - 0.04;
  const x = cx(c) - fc * off, z = cz(r) - fr * off;
  const g = new THREE.Group(); g.position.set(x, fy(f), z); g.rotation.y = Math.atan2(fc, fr); scene.add(g);
  const paint = new THREE.MeshStandardMaterial({ color: 0x6f675c, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.6, 0.78), paint); body.position.y = 1.3; body.castShadow = body.receiveShadow = true; g.add(body);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.14, 0.86), paint); crown.position.y = 2.64; g.add(crown);
  const dark = new THREE.MeshBasicMaterial({ color: 0x050403 });
  for (const s of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.04), paint); door.position.set(s * 0.41, 1.28, 0.4); g.add(door);
    for (let k = 0; k < 20; k++) { const slat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.01), dark); slat.position.set(s * 0.41, 1.25 + k * 0.05, 0.425); g.add(slat); }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), brass); knob.position.set(s * 0.07, 1.2, 0.45); g.add(knob);
  }
  const w = { f, r, c, x, z, dr: fr, dc: fc, group: g, closet: true, hw: 0.86, hd: 0.4 };
  g.children.forEach(o => { o.userData = { type: 'wardrobe', w }; });
  interactables.push(g);
  wardrobes.set(key(f, r, c), w);
}

function buildTable(f, x, z) {
  const g = new THREE.Group(); g.position.set(x, fy(f), z); scene.add(g);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.2), darkWood); top.position.y = 0.8; g.add(top);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), darkWood); leg.position.set(sx * 0.85, 0.4, sz * 0.52); g.add(leg);
  }
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.02, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a0c0c, roughness: 1 }));
  cloth.position.y = 0.85; g.add(cloth);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.3, 10), brass); base.position.set(0.3, 0.99, 0); g.add(base);
  for (let i = -1; i <= 1; i++) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), candleMat);
    candle.position.set(0.3 + i * 0.1, 1.22, 0); g.add(candle);
  }
  for (let i = 0; i < 4; i++) {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: [0x3b1a10, 0x10202a, 0x222210, 0x301010][i] }));
    book.position.set(-0.5 + rnd(-0.05, 0.05), 0.87 + i * 0.05, rnd(-0.1, 0.1)); book.rotation.y = rnd(-0.4, 0.4); g.add(book);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
}

function buildVase(f, x, z) {
  const pts = [[0, 0], [0.12, 0], [0.16, 0.08], [0.2, 0.25], [0.16, 0.42], [0.08, 0.52], [0.07, 0.6], [0.11, 0.66]].map(p => new THREE.Vector2(p[0], p[1]));
  const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), new THREE.MeshStandardMaterial({ color: 0xd8dde8, roughness: 0.25, metalness: 0.05 }));
  const px = x + rnd(-0.4, 0.4), pz = z + rnd(-0.4, 0.4);
  vase.position.set(px, fy(f), pz); vase.castShadow = true; scene.add(vase);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 6, 24), new THREE.MeshStandardMaterial({ color: 0x1d3c7a }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.25; vase.add(band);
  vases.push({ mesh: vase, f, x: px, z: pz, broken: false });
}

function breakVase(v) {
  v.broken = true; scene.remove(v.mesh);
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8dde8, roughness: 0.3 });
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(rnd(0.03, 0.08)), mat);
    s.position.set(v.x + rnd(-0.6, 0.6), fy(v.f) + 0.02, v.z + rnd(-0.6, 0.6)); s.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
    scene.add(s);
  }
}

function backToWall(f, r, c) {
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (ch(f, r + dr, c + dc) === '#') return { fr: -dr, fc: -dc, wall: true };
  return { fr: 1, fc: 0, wall: false };
}
function placeFootprint(f, r, c, w, d, g) {
  const { fr, fc, wall } = backToWall(f, r, c);
  const off = wall ? S / 2 - d / 2 - 0.08 : 0;
  const x = cx(c) - fc * off, z = cz(r) - fr * off;
  g.position.set(x, fy(f), z); g.rotation.y = Math.atan2(fc, fr);
  const hx = fr ? w / 2 : d / 2, hz = fr ? d / 2 : w / 2;
  furniture.set(key(f, r, c), [[x - hx, x + hx, z - hz, z + hz]]);
  return { f, x, z, y: fy(f), fr, fc };
}

function buildBottles(f, x, z) {
  const g = new THREE.Group(); scene.add(g);
  const glassMats = [0x1f4a22, 0x4a2a10, 0x2a3a40].map(col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
  const items = [];
  const bx = x + rnd(-0.5, 0.5), bz = z + rnd(-0.5, 0.5);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), glassMats[i % 3]); body.position.y = 0.1; b.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.09, 8), glassMats[i % 3]); neck.position.y = 0.245; b.add(neck);
    b.position.set(bx + rnd(-0.25, 0.25), fy(f), bz + rnd(-0.25, 0.25));
    if (Math.random() < 0.3) { b.rotation.z = Math.PI / 2; b.position.y = fy(f) + 0.04; b.rotation.y = rnd(0, 6); }
    b.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(b); items.push({ obj: b, vx: 0, vz: 0, spin: 0 });
  }
  bottles.push({ f, x: bx, z: bz, items, kicked: false });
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
function buildGlass(f, x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshStandardMaterial({ map: glassTex, transparent: true, roughness: 0.05, metalness: 0.6, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(0, 6); m.position.set(x, fy(f) + 0.006, z); scene.add(m);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.04), darkWood);
  frame.position.set(x + rnd(-0.6, 0.6), fy(f) + 0.4, z + rnd(-0.6, 0.6)); frame.rotation.set(-0.3, rnd(0, 6), 0); frame.castShadow = true; scene.add(frame);
}

function buildPuddle(f, x, z) {
  const shape = new THREE.Shape();
  const n = 14, base = rnd(0.55, 0.8);
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, rr = base * (0.75 + Math.random() * 0.4);
    i ? shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.02, metalness: 0.7, transparent: true, opacity: 0.85 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x + rnd(-0.3, 0.3), fy(f) + 0.008, z + rnd(-0.3, 0.3)); scene.add(m);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.3, 12, 1, true), steel);
  bucket.position.set(x + rnd(-0.9, 0.9), fy(f) + 0.15, z + rnd(-0.9, 0.9)); bucket.castShadow = true; scene.add(bucket);
}

function buildPiano(f, r, c) {
  const g = new THREE.Group(); scene.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.25, 0.62), new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 0.25, metalness: 0.1 }));
  body.position.set(0, 0.625, -0.05); g.add(body);
  const keysW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.2), new THREE.MeshStandardMaterial({ color: 0xc8bfa6, roughness: 0.5 }));
  keysW.position.set(0, 0.78, 0.33); g.add(keysW);
  const blackKey = new THREE.MeshStandardMaterial({ color: 0x050505 });
  for (let i = 0; i < 20; i++) {
    if ([2, 6, 9, 13, 16].includes(i)) continue;
    const bk = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.11), blackKey);
    bk.position.set(-0.66 + i * 0.07, 0.81, 0.29); g.add(bk);
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.66), body.material); lid.position.set(0, 1.27, -0.05); g.add(lid);
  const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), candleMat); cand.position.set(0.6, 1.38, -0.1); g.add(cand);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.35), darkWood); bench.position.set(0, 0.48, 0.75); g.add(bench);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const pi = { ...placeFootprint(f, r, c, 1.62, 0.8, g), last: -99, panner: null };
  g.traverse(o => { o.userData = { type: 'piano', pi }; });
  interactables.push(g); pianos.push(pi);
}

function buildGramophone(f, r, c) {
  const g = new THREE.Group(); scene.add(g);
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.5), darkWood); table.position.y = 0.35; g.add(table);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.4), woodMat); box.position.y = 0.78; g.add(box);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.01, 24), new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.2 }));
  disc.position.y = 0.86; g.add(disc);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), brass); arm.position.set(0.12, 0.98, 0); arm.rotation.z = 0.6; g.add(arm);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xa07a35, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }));
  horn.position.set(0.15, 1.18, 0.05); horn.rotation.set(0, 0, -2.0); g.add(horn);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const lu = { ...placeFootprint(f, r, c, 0.62, 0.52, g), kind: 'gramophone', spin: disc, dur: 12, radius: 38, cooldown: 45, until: 0, ready: 0, panner: null, pulse: 0 };
  g.traverse(o => { o.userData = { type: 'lure', lu }; });
  interactables.push(g); lures.push(lu);
}

function buildMusicBox(f, r, c) {
  const g = new THREE.Group(); scene.add(g);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.75, 12), darkWood); stand.position.y = 0.375; g.add(stand);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0x4a1424, roughness: 0.4 })); box.position.y = 0.82; g.add(box);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.22), box.material); lid.position.set(0, 0.96, -0.11); lid.geometry.translate(0, 0, 0.11); lid.rotation.x = -1.2; g.add(lid);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.17), new THREE.MeshStandardMaterial({ color: 0x8899aa, metalness: 1, roughness: 0.05 })); mirror.position.set(0, 0.012, 0.11); mirror.rotation.x = -Math.PI / 2; lid.add(mirror);
  const spin = new THREE.Group(); spin.position.set(0, 0.9, 0.02); g.add(spin);
  const dancer = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0xe8d8e0 })); dancer.position.y = 0.03; spin.add(dancer);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), dancer.material); head.position.y = 0.075; spin.add(head);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const lu = { ...placeFootprint(f, r, c, 0.5, 0.5, g), kind: 'music box', spin, dur: 16, radius: 28, cooldown: 50, until: 0, ready: 0, panner: null, pulse: 0 };
  g.traverse(o => { o.userData = { type: 'lure', lu }; });
  interactables.push(g); lures.push(lu);
}

function buildClock(f, r, c) {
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
  clocks.push({ ...placeFootprint(f, r, c, 0.6, 0.42, g), g, pend, hand, next: rnd(40, 90), panner: null });
}

function buildArmor(f, r, c) {
  const g = new THREE.Group(); scene.add(g);
  const body = new THREE.Group(); g.add(body);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.45), darkWood); plinth.position.y = 0.06; g.add(plinth);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.85, 10), steel); leg.position.set(s * 0.1, 0.55, 0); body.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), steel); boot.position.set(s * 0.1, 0.16, 0.03); body.add(boot);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 10), steel); arm.position.set(s * 0.27, 1.2, 0); arm.rotation.z = s * 0.12; body.add(arm);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel); pauldron.position.set(s * 0.25, 1.5, 0); body.add(pauldron);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.6, 14), steel); torso.position.y = 1.25; body.add(torso);
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.3, 14), steel); helm.position.y = 1.72; body.add(helm);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 })); visor.position.set(0, 1.74, 0.125); body.add(visor);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x5a0e0e })); plume.position.y = 1.97; body.add(plume);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 6), darkWood); pole.position.set(0.36, 1.1, 0.05); body.add(pole);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 4), steel); blade.position.set(0.36, 2.3, 0.05); body.add(blade);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  armors.push({ ...placeFootprint(f, r, c, 0.75, 0.5, g), body, last: -99, wob: 0, panner: null });
}

function buildChimes(f, x, z) {
  const g = new THREE.Group(); g.position.set(x, fy(f) + H, z); scene.add(g);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4), darkWood); string.position.y = -0.45; g.add(string);
  const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), darkWood); disk.position.y = -0.9; g.add(disk);
  const tubes = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, len = 0.35 + i * 0.06;
    const piv = new THREE.Group(); piv.position.set(Math.cos(a) * 0.12, -0.92, Math.sin(a) * 0.12); g.add(piv);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 8), brass); tube.position.y = -0.1 - len / 2; piv.add(tube);
    tubes.push(piv);
  }
  chimes.push({ f, x, z, y: fy(f), tubes, last: -99, swing: 0, panner: null, warned: false });
}

function buildToy(f, x, z) {
  const g = new THREE.Group(); scene.add(g);
  if (Math.random() < 0.5) {   // rubber duck
    const mat = new THREE.MeshStandardMaterial({ color: 0xd8b020, roughness: 0.5 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), mat); b.scale.set(1.2, 0.8, 1); b.position.y = 0.06; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat); h.position.set(0.06, 0.14, 0); g.add(h);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0xc05010 })); beak.rotation.z = -Math.PI / 2; beak.position.set(0.12, 0.14, 0); g.add(beak);
  } else {                     // battered teddy
    const mat = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 1 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat); b.scale.set(1, 1.15, 0.9); b.position.y = 0.11; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mat); h.position.y = 0.26; g.add(h);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), mat); e.position.set(s * 0.055, 0.32, 0); g.add(e); }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshBasicMaterial({ color: 0x000000 })); eye.position.set(-0.025, 0.27, 0.07); g.add(eye);
  }
  const px = x + rnd(-0.6, 0.6), pz = z + rnd(-0.6, 0.6);
  g.position.set(px, fy(f), pz); g.rotation.y = rnd(0, 6);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  toys.push({ f, x: px, z: pz, obj: g, last: -99 });
}

function buildPhone(f, r, c) {
  const g = new THREE.Group(); scene.add(g);
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.4), darkWood); table.position.y = 0.4; g.add(table);
  const black = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.18), black); base.position.y = 0.85; g.add(base);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 16), new THREE.MeshStandardMaterial({ color: 0xd8ccaa })); dial.position.set(0, 0.9, 0.05); dial.rotation.x = 0.5; g.add(dial);
  const handset = new THREE.Group(); handset.position.set(0, 0.93, -0.02); g.add(handset);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.04), black); handset.add(grip);
  for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.04, 10), black); cup.position.set(s * 0.1, -0.02, 0); handset.add(cup); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const ph = { ...placeFootprint(f, r, c, 0.52, 0.42, g), handset, ringing: 0, next: rnd(70, 130), ringT: 0, pulse: 0, panner: null };
  g.traverse(o => { o.userData = { type: 'phone', ph }; });
  interactables.push(g); phones.push(ph);
}

// ============================================================ Sketchfab props
const propCells = new Set(), propInstances = [];
const propLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const propSources = {};   // name -> Promise<gltf>
function loadProp(name) {
  if (!propSources[name]) propSources[name] = propLoader.loadAsync(`assets/models/${Q.smallTex ? 'm/' : ''}${name}.glb`);   // phones: 256-512 px textures
  return propSources[name];
}
// a fresh copy of a model, scaled into its box, front facing +z, base at y = 0
function makeProp(name, gltf, override) {
  const cfg = override || PROP_MODELS[name];
  const obj = SkeletonUtils.clone(gltf.scene);
  const inner = new THREE.Group(); inner.add(obj); inner.rotation.y = cfg.yaw || 0;
  const holder = new THREE.Group(); holder.add(inner);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder, true), size = box.getSize(new THREE.Vector3());
  const [w, h, d] = cfg.box;
  inner.scale.setScalar(Math.min(w / size.x, h / size.y, d / size.z));
  holder.updateMatrixWorld(true); box.setFromObject(holder, true);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  let mixer = null;
  if (gltf.animations.length) { mixer = new THREE.AnimationMixer(obj); mixer.clipAction(gltf.animations[0]).play(); }
  return { holder, inner, mixer };
}
function placeProps() {
  const keyset = new Set(keyCands.map(k => key(...k)));   // every key spot stays clear: the daily run may use any of them
  for (const [name, f, r, c, opt = {}] of PROPS) {
    const cfg = PROP_MODELS[name];
    if (!cfg || keyset.has(key(f, r, c)) || stairAt(r, c)) continue;
    if (Q.props === 'few' && !FEW_PROPS.has(name)) continue;   // low graphics: only the scares
    if (!opt.side && !opt.table && '#WTDEo'.includes(ch(f, r, c))) continue;
    const g = new THREE.Group(); scene.add(g);
    const inst = { name, f, g, opt, x: 0, z: 0, rock: 0, ph: Math.random() * 10 };
    const [w, , d] = cfg.box;
    if (opt.side) {
      // a chair pulled up to the table in this cell
      const dir = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[opt.side], off = dir[0] ? 0.98 + 0.32 : 0.63 + 0.3;
      inst.x = cx(c) + dir[0] * off; inst.z = cz(r) + dir[1] * off;
      g.position.set(inst.x, fy(f), inst.z); g.rotation.y = Math.atan2(-dir[0], -dir[1]);
      const [pr, pc] = cellOf(inst.x, inst.z), k = key(f, pr, pc);
      furniture.set(k, [...(furniture.get(k) || []), [inst.x - 0.25, inst.x + 0.25, inst.z - 0.25, inst.z + 0.25]]);
    } else if (opt.table) {
      inst.x = cx(c) + (opt.dx ?? -0.55); inst.z = cz(r); g.position.set(inst.x, fy(f) + 0.84, inst.z);
    } else if (opt.wall) {
      const { fr, fc } = backToWall(f, r, c);
      inst.x = cx(c) - fc * (S / 2 - d / 2 - 0.02); inst.z = cz(r) - fr * (S / 2 - d / 2 - 0.02);
      g.position.set(inst.x, fy(f) + (opt.y || 0), inst.z); g.rotation.y = Math.atan2(fc, fr);
    } else if (cfg.collide) {
      const p = placeFootprint(f, r, c, w, d, g); inst.x = p.x; inst.z = p.z; propCells.add(key(f, r, c));
    } else {
      const { fr, fc, wall } = backToWall(f, r, c), off = wall ? S / 2 - d / 2 - 0.08 - (opt.front || 0) : 0;
      inst.x = cx(c) - fc * off; inst.z = cz(r) - fr * off;
      g.position.set(inst.x, fy(f) + (opt.y || 0), inst.z); g.rotation.y = Math.atan2(fc, fr);
    }
    if (cfg.pedestal) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.42, cfg.pedestal, 0.42), new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 0.6 }));
      ped.position.y = cfg.pedestal / 2; ped.castShadow = ped.receiveShadow = true; g.add(ped);
    }
    propInstances.push(inst);
    loadProp(name).then(gltf => {
      const p = makeProp(name, gltf);
      p.holder.position.y = cfg.pedestal || 0;
      g.add(p.holder); inst.holder = p.holder; inst.inner = p.inner; inst.mixer = p.mixer;
      if (p.mixer) p.mixer.update(rnd(0, 2));
      if (opt.inside) loadProp(opt.inside.model).then(g2 => {
        const q = makeProp(opt.inside.model, g2, opt.inside);
        q.holder.position.y = opt.inside.y || 0; p.holder.add(q.holder);
      }).catch(() => {});
    }).catch(err => console.warn('prop failed', name, err));
  }
  // public-domain horror paintings in gilded frames
  const gilt = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 0.85, roughness: 0.35 });
  for (const [img, f, r, c, w, aspect] of PAINTINGS) {
    const { fr, fc } = backToWall(f, r, c), h = w / aspect, g = new THREE.Group();
    g.position.set(cx(c) - fc * (S / 2 - 0.04), fy(f) + 1.75, cz(r) - fr * (S / 2 - 0.04)); g.rotation.y = Math.atan2(fc, fr);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), gilt); frame.castShadow = true; g.add(frame);
    const tex = texLoader.load(`assets/paintings/${img}.jpg`); tex.colorSpace = THREE.SRGBColorSpace;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    pic.position.z = 0.032; g.add(pic); scene.add(g);
  }
  // the chapel: a circle of salt and candles on the floor
  const room = ROOMS.find(rm => rm[5] === SAFE_ROOM.room);
  if (room) {
    const [f, r0, r1, c0, c1] = room, x = cx((c0 + c1) / 2), z = cz((r0 + r1) / 2), y = fy(f);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.25, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8e2d4, transparent: true, opacity: 0.8 }));
    ring.position.set(x, y + 0.01, z); scene.add(ring);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, cxp = x + Math.cos(a) * 1.2, czp = z + Math.sin(a) * 1.2;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.18 + Math.random() * 0.12, 8), candleMat); candle.position.set(cxp, y + 0.12, czp); scene.add(candle);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 6), flameMat); fl.position.set(cxp, y + 0.3, czp); scene.add(fl);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
      spr.scale.setScalar(0.35); spr.position.set(cxp, y + 0.3, czp); scene.add(spr);
    }
  }
  // real grandfather clocks and the grand chandelier replace the hand-built ones
  loadProp('clock').then(gltf => clocks.forEach(cl => {
    cl.g.children.forEach(o => { o.visible = false; });
    const p = makeProp('clock', gltf); cl.g.add(p.holder);
  })).catch(() => {});
  loadProp('chandelier').then(gltf => lamps.filter(l => l.grand).forEach(l => {
    l.g.children.forEach(o => { if (!o.isSprite) o.visible = false; });
    const p = makeProp('chandelier', gltf); p.holder.position.y = -1.85; l.g.add(p.holder);
  })).catch(() => {});
}
function updateProps(dt) {
  for (const p of propInstances) {
    if (!p.holder) continue;
    const near = state === 'playing' && L.f === p.f && Math.hypot(L.pos.x - p.x, L.pos.z - p.z) < 7;
    if (PROP_MODELS[p.name].rocks) {
      // rocking chairs and horses start rocking by themselves when she's close
      p.rock += ((near || p.opt.always ? 1 : 0) - p.rock) * Math.min(1, dt * 0.8);
      p.inner.rotation.x = Math.sin(time * 2.4 + p.ph) * 0.14 * p.rock;
    }
    if (p.mixer) p.mixer.update(dt * (p.name === 'skeleton' ? 0.15 : 0.6));
    if (state !== 'playing' || p.f !== P.f) continue;
    const dP = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    if (p.opt.scare && !p.scared && dP < 2.3) {
      p.scared = true; sound.oneShot(p.x, fy(p.f) + 1, p.z, d => sound.hiss(d));
      setTimeout(() => toast('…was it breathing?', 2.5), 600);
    }
    if (PROP_MODELS[p.name].creeps) {
      // the dress form shifts a little whenever you're not looking at it
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), dx = p.x - P.pos.x, dz = p.z - P.pos.z;
      const looking = (fx * dx + fz * dz) / (dP || 1) > 0.3;
      if (!looking && dP > 3 && Math.random() < dt * 0.15) p.g.rotation.y += rnd(-0.6, 0.6);
    }
  }
}

// ============================================================ rugs, runners and furniture so no room feels empty
function decorate() {
  const keyset = new Set([...keyCands.map(k => key(...k)), ...ITEMS.map(it => key(it.where[0], it.where[1], it.where[2]))]);   // never cover keys or story items
  const rugMats = [0, 1, 2, 3].map(i => new THREE.MeshStandardMaterial({ map: TX.rug(i), roughness: 0.95 }));
  const runnerTex = TX.runner(), runnerMat = (len) => { const t = runnerTex.clone(); t.needsUpdate = true; t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / 1.7); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); };
  const corridors = new Set(['main hall', 'upstairs corridor']);
  const stairIn = (f, x0, x1, z0, z1) => { for (let x = x0; x <= x1; x += 0.6) for (let z = z0; z <= z1; z += 0.6) if (stairAt(...cellOf(x, z))) return true; return false; };
  // a rug in the middle of each room
  ROOMS.forEach(([f, r0, r1, c0, c1, name], i) => {
    if (corridors.has(name) || name === SAFE_ROOM.room || name.startsWith('balcony') || r0 > HOUSE_ROW || f === CRYPT) return;   // no rugs on the lawn or in the crypt
    const w = Math.min((c1 - c0 + 1) * S - 1.6, 4.4), d = Math.min((r1 - r0 + 1) * S - 1.6, 3.2);
    if (w < 1.4 || d < 1.4) return;
    let x = cx((c0 + c1) / 2), z = cz((r0 + r1) / 2);
    if (name === 'foyer') z = cz(20);
    for (const shift of [0, 1, -1, 2, -2]) {
      const xs = x + shift * S * 0.5;
      if (!stairIn(f, xs - w / 2, xs + w / 2, z - d / 2, z + d / 2)) { x = xs; break; }
      if (shift === -2) return;
    }
    const long = w >= d, rug = new THREE.Mesh(new THREE.PlaneGeometry(long ? d : w, long ? w : d), rugMats[i % 4]);
    rug.rotation.x = -Math.PI / 2; if (long) rug.rotation.z = Math.PI / 2;
    rug.position.set(x, fy(f) + 0.003, z); rug.receiveShadow = true; scene.add(rug);
  });
  // runners down the halls and the gallery
  const run = (f, x0, x1, z, wid = 1.3) => {
    const len = x1 - x0, m2 = new THREE.Mesh(new THREE.PlaneGeometry(wid, len), runnerMat(len));
    m2.rotation.x = -Math.PI / 2; m2.rotation.z = Math.PI / 2; m2.position.set((x0 + x1) / 2, fy(f) + 0.003, z); m2.receiveShadow = true; scene.add(m2);
  };
  run(0, cx(1) - 0.6, cx(29) + 0.6, cz(8)); run(1, cx(1) - 0.6, cx(29) + 0.6, cz(8)); run(1, cx(7) - 0.4, cx(17) + 0.4, cz(12), 1.1);
  const foyerRun = new THREE.Mesh(new THREE.PlaneGeometry(1.4, S * 2.4), runnerMat(S * 2.4)); foyerRun.rotation.x = -Math.PI / 2; foyerRun.position.set(cx(12), 0.003, cz(20.4)); scene.add(foyerRun);

  if (!Q.furniture) return;   // low graphics: keep the rugs, skip the extra furniture
  // furniture along the walls
  const free = (f, r, c) => {
    if (ch(f, r, c) !== '.' || stairAt(r, c) || furniture.has(key(f, r, c)) || propCells.has(key(f, r, c)) || keyset.has(key(f, r, c))) return false;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (ch(f, r + dr, c + dc) === 'D' || stairAt(r + dr, c + dc)) return false;
    return backToWall(f, r, c).wall;
  };
  const book = new THREE.MeshStandardMaterial({ map: TX.bookcase(), roughness: 0.85 });
  const cushion = new THREE.MeshStandardMaterial({ color: 0x5a1416, roughness: 1 });
  const clay = new THREE.MeshStandardMaterial({ color: 0x6a3a24, roughness: 0.9 });
  const PIECES = {
    console: [1.3, 0.45, g => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.42), darkWood); top.position.y = 0.86; g.add(top);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.36), darkWood); shelf.position.y = 0.25; g.add(shelf);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.05), darkWood); leg.position.set(sx * 0.6, 0.43, sz * 0.17); g.add(leg); }
      for (const sx of [-0.4, 0.35]) {
        const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.2 + Math.random() * 0.1, 8), candleMat); cd.position.set(sx, 0.99, 0); g.add(cd);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.045, 6), flameMat); fl.position.set(sx, 1.13, 0); g.add(fl);
      }
    }],
    bench: [1.4, 0.5, g => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.45), darkWood); seat.position.y = 0.44; g.add(seat);
      const cu = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.4), cushion); cu.position.y = 0.51; g.add(cu);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.05), darkWood); back.position.set(0, 0.75, -0.2); g.add(back);
      for (const sx of [-0.62, 0.62]) for (const sz of [-0.17, 0.17]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), darkWood); leg.position.set(sx, 0.21, sz); g.add(leg); }
    }],
    bookcase: [1.5, 0.45, g => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.42), darkWood); body.position.y = 1.15; g.add(body);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.12), book); front.position.set(0, 1.15, 0.212); g.add(front);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.48), darkWood); crown.position.y = 2.33; g.add(crown);
    }],
    plant: [0.5, 0.5, g => {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 14), clay); pot.position.y = 0.2; g.add(pot);
      const stick = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 1 });
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.6 + Math.random() * 0.5, 5), stick); b.position.set(rnd(-0.06, 0.06), 0.65, rnd(-0.06, 0.06)); b.rotation.set(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5)); g.add(b); }
    }],
  };
  const place = (kind, f, r, c) => {
    const [w, d, build] = PIECES[kind], g = new THREE.Group(); build(g);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g); placeFootprint(f, r, c, w, d, g); propCells.add(key(f, r, c));
  };
  // halls: something every few metres along both walls
  const hallSeq = ['console', 'bench', 'plant', 'bookcase'];
  for (const f of [0, 1]) for (const r of [7, 9]) {
    let last = -9, n = (r + f) % 4;
    for (let c = 2; c <= 28; c++) if (c - last >= 4 && free(f, r, c)) { place(hallSeq[n++ % 4], f, r, c); last = c; }
  }
  // rooms: a bookcase or two against a free wall
  ROOMS.forEach(([f, r0, r1, c0, c1, name], i) => {
    if (corridors.has(name) || /bath|chapel|balcony|kitchen|pantry/.test(name) || r0 > HOUSE_ROW || f === CRYPT) return;
    let placed = 0;
    for (let r = r0; r <= r1 && placed < (name === 'library' || name === 'study' ? 3 : 1); r++) for (let c = c0; c <= c1 && placed < (name === 'library' || name === 'study' ? 3 : 1); c++) {
      if ((r === r0 || r === r1 || c === c0 || c === c1) && (r + c + i) % 3 === 0 && free(f, r, c)) { place(i % 3 === 2 ? 'console' : 'bookcase', f, r, c); placed++; }
    }
  });
}

function buildLamp(f, x, z, grand = false) {
  const drop = grand ? 1.3 : 0.5, radius = grand ? 0.75 : 0.32, candles = grand ? 14 : 6;
  const g = new THREE.Group(); g.position.set(x, fy(f) + H, z); scene.add(g);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, drop, 4), brass); chain.position.y = -drop / 2; g.add(chain);
  const rings = grand ? [radius, radius * 0.6] : [radius];
  rings.forEach((rr, i) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.022, 6, 32), brass); ring.rotation.x = Math.PI / 2; ring.position.y = -drop - 0.05 + i * 0.25; g.add(ring); });
  if (grand) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, s = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 4), brass); s.position.set(Math.cos(a) * radius / 2, -drop + 0.35, Math.sin(a) * radius / 2); s.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); g.add(s); }
  const flames = [];
  for (let i = 0; i < candles; i++) {
    const a = i / candles * Math.PI * 2;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), candleMat);
    candle.position.set(Math.cos(a) * radius, -drop + 0.02, Math.sin(a) * radius); g.add(candle);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 6), flameMat); fl.position.set(Math.cos(a) * radius, -drop + 0.11, Math.sin(a) * radius); g.add(fl);
    flames.push(fl);
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffaa55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  spr.scale.setScalar(grand ? 3 : 1.4); spr.position.y = -drop + 0.08; g.add(spr);
  lamps.push({ g, grand, flames, spr, x, y: fy(f) + H - drop - 0.1, z, f, base: grand ? 24 : 14, dist: grand ? 20 : 14, ph: Math.random() * 100, dead: 0, flick: 1 });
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

function buildKey(f, x, z) {
  const g = new THREE.Group(); g.position.set(x, fy(f) + 0.35, z); scene.add(g);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, emissive: 0x6a4210, metalness: 0.9, roughness: 0.3 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 20), gold); bow.position.x = -0.12; g.add(bow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), gold); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.02; g.add(shaft);
  for (const o of [0.08, 0.11]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.012), gold); tooth.position.set(o, -0.03, 0); g.add(tooth); }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  spr.scale.set(0.7, 0.7, 1); g.add(spr);
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 12), darkWood); stool.position.set(x, fy(f) + 0.14, z); stool.castShadow = true; scene.add(stool);
  const k = { g, f, x, z, taken: false, stool };
  g.traverse(o => { o.userData = { type: 'key', k }; });
  interactables.push(g);
  keyItems.push(k);
}

buildWorld();

// ============================================================ loot: throwables and batteries
const ITEM_NAMES = { bottle: 'bottle', can: 'tin can', book: 'book', battery: 'battery', firecracker: 'firecracker' };
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function makeItemMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'bottle') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x1f5a2a, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), mat); b.position.y = 0.1; g.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.09, 8), mat); n.position.y = 0.245; g.add(n);
  } else if (kind === 'can') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.12, 12), steel); c.position.y = 0.06; g.add(c);
    const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.07, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a2a1a, roughness: 0.8 })); lab.position.y = 0.06; g.add(lab);
  } else if (kind === 'book') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.23), new THREE.MeshStandardMaterial({ color: [0x3b1a10, 0x10202a, 0x2a2a10][(Math.random() * 3) | 0], roughness: 0.8 })); b.position.y = 0.023; g.add(b);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.215), new THREE.MeshStandardMaterial({ color: 0xd8ccaa })); pages.position.set(0.006, 0.023, 0); g.add(pages);
  } else if (kind === 'firecracker') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0xb01818, roughness: 0.6 })); c.position.y = 0.07; g.add(c);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.05, 4), new THREE.MeshStandardMaterial({ color: 0xd8c8a0 })); fuse.position.y = 0.165; g.add(fuse);
  } else {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 })); c.position.y = 0.04; g.add(c);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.0225, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xc8a020, emissive: 0x3a2a00, roughness: 0.4 })); band.position.y = 0.065; g.add(band);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), brass); tip.position.y = 0.084; g.add(tip);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const coins = [];
const coinGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.012, 20).rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xf0c040, emissive: 0x7a5200, metalness: 0.9, roughness: 0.25 });
function addCoin(f, x, z) {
  const g = new THREE.Group(); g.position.set(x, fy(f) + 0.3, z);
  g.add(new THREE.Mesh(coinGeo, coinMat));
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 }));
  spr.scale.setScalar(0.45); g.add(spr);
  scene.add(g); coins.push({ f, x, z, g, taken: false });
}
function addPickup(kind, f, x, z, y = fy(f)) {
  const g = makeItemMesh(kind);
  g.position.set(x, y, z); g.rotation.y = rnd(0, 6);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), hitMat); hit.position.y = 0.15; g.add(hit);
  if (kind === 'battery') {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb8e070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }));
    spr.scale.setScalar(0.35); spr.position.y = 0.06; g.add(spr);
  }
  const pk = { kind, f, x, z, g, taken: false };
  g.traverse(o => { o.userData = { type: 'pickup', pk }; });
  scene.add(g); interactables.push(g); pickups.push(pk);
  return pk;
}
(() => {
  const keyset = new Set(keyCands.map(k => key(...k)));   // every key spot stays clear: the daily run may use any of them
  for (let f = 0; f < NF; f++) {
    const cands = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (G[f][r][c] !== '.' || stairAt(r, c) || keyset.has(key(f, r, c)) || propCells.has(key(f, r, c))) continue;
      if (f === playerStart[0] && Math.abs(r - playerStart[1]) + Math.abs(c - playerStart[2]) < 2) continue;
      cands.push([r, c]);
    }
    cands.sort(() => Math.random() - 0.5);
    const kinds = ['battery', 'battery', 'battery', 'bottle', 'bottle', 'bottle', 'can', 'can', 'can', 'book', 'book'];
    kinds.forEach((kind, i) => { const [r, c] = cands[i]; addPickup(kind, f, cx(c) + rnd(-0.7, 0.7), cz(r) + rnd(-0.7, 0.7)); });
    for (let i = kinds.length; i < kinds.length + 16; i++) { const [r, c] = cands[i]; addCoin(f, cx(c) + rnd(-0.8, 0.8), cz(r) + rnd(-0.8, 0.8)); }
  }
  // something to throw right at the start
  addPickup('can', playerStart[0], cx(playerStart[2]) + 0.9, cz(playerStart[1]) + 0.3);
  // a few coins in the long grass out front
  for (const [r, c] of [[24, 2], [28, 26], [25, 16], [29, 7]]) addCoin(0, cx(c) + rnd(-0.6, 0.6), cz(r) + rnd(-0.6, 0.6));
})();

// distance culling: props far away are lost in the fog anyway, so don't draw them (big win on phones)
const CULL_DIST = Q.cull;
const cullables = scene.children.filter(o => {
  if (o === camera || o.isLight || o.isInstancedMesh || o.userData.noCull) return false;
  if (o.isMesh) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius > 6) return false; }
  return true;
});
// Compile every shader and upload every texture up front, while the menu is showing, so nothing stalls the first
// time a room, a prop or the outside comes into view (the hitches people get on phones).
function warmUp() {
  const shown = [];
  scene.traverse(o => { if (!o.visible && !o.isLight) { o.visible = true; shown.push(o); } });
  try { renderer.compile(scene, camera); } catch (e) { console.warn('warm-up failed', e); }
  const seen = new Set();
  scene.traverse(o => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) for (const k in m) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } }
  });
  shown.forEach(o => { o.visible = false; });
}
setTimeout(() => Promise.allSettled(Object.values(propSources)).then(() => setTimeout(warmUp, 800)), 500);
let cullT = 0;
function cullProps(dt) {
  cullT -= dt; if (cullT > 0) return; cullT = 0.3;
  const cp = camera.position, d2 = CULL_DIST * CULL_DIST;
  for (const o of cullables) {
    const dx = o.position.x - cp.x, dy = (o.position.y - cp.y) * 1.5, dz = o.position.z - cp.z;
    o.visible = dx * dx + dy * dy + dz * dz < d2;
  }
  levelCull();
}
// The crypt lies under the house: from down there nothing upstairs can be seen, and from upstairs nothing down
// there, so draw only the level you're on (the crypt tunnels run right under the busiest rooms).
let levelSplit = null;
const levelHidden = new Set(), cullSet = new Set(cullables);
function levelCull() {
  if (!levelSplit) {
    const box = new THREE.Box3();
    levelSplit = scene.children.filter(o => o !== camera && !o.isLight && o !== outRoot && o !== ladyModel.root && !roamers.some(R => R.g === o)).map(o => {
      box.setFromObject(o);
      return [o, box.isEmpty() ? 0 : box.max.y < -0.8 ? 1 : box.min.y > -0.8 ? 0 : -1];
    }).filter(a => a[1] >= 0);
  }
  const inCrypt = P.f === CRYPT;
  for (const [o, lv] of levelSplit) {
    const want = (lv === 1) === inCrypt;
    if (!want) { if (o.visible) { o.visible = false; levelHidden.add(o); } }
    else if (levelHidden.has(o)) { levelHidden.delete(o); if (!cullSet.has(o)) o.visible = true; }
  }
}

// a fixed pool of point lights that follows you around, so the light count never changes
const LIGHT_POOL = Q.lights;
const lightPool = Array.from({ length: LIGHT_POOL }, () => { const l = new THREE.PointLight(0xffa860, 0, 14, 1.6); scene.add(l); return l; });

// ============================================================ collision / sight / paths
const stairBoxCache = new Map();
function stairBoxes(f, r, c) {
  const k = key(f, r, c);
  if (stairBoxCache.has(k)) return stairBoxCache.get(k);
  const x = cx(c), z = cz(r), h = S / 2, t = 0.06, out = [];
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (edgeOpen(r, c, dr, dc, f)) continue;
    if (dr) out.push([x - h, x + h, z + dr * h - t, z + dr * h + t]);
    else out.push([x + dc * h - t, x + dc * h + t, z - h, z + h]);
  }
  stairBoxCache.set(k, out);
  return out;
}

function cellBoxes(f, r, c) {
  if (stairAt(r, c)) return stairBoxes(f, r, c);
  const t = ch(f, r, c), x = cx(c), z = cz(r), h = S / 2;
  if (t === '#' || t === 'E' || t === 'H' || t === 'B' || t === 'J' || t === '%') return [[x - h, x + h, z - h, z + h]];
  if (t === 'e') return [[x - h, x - 1.0, z - h, z + h], [x + 1.0, x + h, z - h, z + h]];   // the open doorway: just the jambs
  if (t === '|') return [[x - h, x + h, z - 0.14, z + 0.14]];                                  // iron railings
  if (t === 'Z') return [[x - 1.55, x + 1.55, z - h, z + 0.55]];                                 // the corner tower
  if (t === 'W') { const w = wardrobes.get(key(f, r, c)), hw = w.hw || 0.78, hd = w.hd || 0.45; return w.dr ? [[w.x - hw, w.x + hw, w.z - hd, w.z + hd]] : [[w.x - hd, w.x + hd, w.z - hw, w.z + hw]]; }
  if (t === 'T') return [[x - 0.98, x + 0.98, z - 0.63, z + 0.63]];
  const fu = furniture.get(key(f, r, c)); if (fu) return fu;
  if (t === 'D') {
    const d = doors.get(key(f, r, c)), g = 0.75, th = 0.2, out = [];
    const add = (a0, a1, b0, b1) => out.push(d.dir === 'h' ? [x + a0, x + a1, z + b0, z + b1] : [x + b0, x + b1, z + a0, z + a1]);
    add(-h, -g, -th, th); add(g, h, -th, th);
    if (!d.open) add(-g, g, -th, th);
    return out;
  }
  return [];
}

function resolve(pos, rad, f) {
  const [r0, c0] = cellOf(pos.x, pos.z);
  for (let it = 0; it < 2; it++)
    for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) for (const b of cellBoxes(f, r, c)) {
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

function blocksSight(f, r, c) {
  if (stairAt(r, c)) return false;
  const t = ch(f, r, c);
  if (t === '#' || t === 'E' || t === 'W' || t === 'H' || t === 'Z' || t === 'J') return true;
  if (t === 'D') return !doors.get(key(f, r, c)).open;
  return false;
}
function los(f, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz), steps = Math.ceil(dist / 0.2);
  for (let i = 1; i < steps; i++) {
    const [r, c] = cellOf(ax + dx * i / steps, az + dz * i / steps);
    if (blocksSight(f, r, c)) return false;
  }
  return true;
}

// lady navigation graph: nodes are [floor,row,col]; stair cells belong to the ground floor graph
function ladyPassable(f, r, c) {
  if (safeDoor && safeDoor.barred && safeDoor.f === f && safeDoor.r === r && safeDoor.c === c) return false;   // bolted from inside
  const t = ch(f, r, c);
  if (t === '#' || t === 'W' || t === 'E' || t === 'H' || t === '|' || t === 'B' || t === 'Z' || t === 'J' || t === '%') return false;
  if ((t === 'e' || OUTDOOR.includes(t)) && !front.escaped) return false;   // she stays in the house until the doors are open again
  if (f > 0 && stairAt(r, c)) return false;
  return true;
}
function neighbours(f, r, c) {
  const out = [];
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nr = r + dr, nc = c + dc;
    if (!ladyPassable(f, nr, nc)) continue;
    if (f === 0 && !edgeOpen(r, c, dr, dc, 0)) continue;   // stairs: only along the run or out of the bottom
    out.push([f, nr, nc]);
  }
  const st = f === 0 ? stairAt(r, c) : null;
  if (st && st.i === st.run.n - 1) out.push([1, ...st.run.landing]);
  if (f === 1) { const run = landingOf.get(rc(r, c)); if (run) out.push([0, ...run.top]); }
  return out;
}
function bfs(start, target) {
  let [tf, tr, tc] = target;
  if (!ladyPassable(tf, tr, tc)) {
    const alt = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => [tf, tr + dr, tc + dc]).find(n => ladyPassable(...n));
    if (!alt) return []; [tf, tr, tc] = alt;
  }
  const sk = key(...start), tk = key(tf, tr, tc);
  if (sk === tk) return [];
  const prev = new Map([[sk, null]]), q = [start];
  for (let qi = 0; qi < q.length; qi++) {
    const n = q[qi];
    if (key(...n) === tk) break;
    const nb = neighbours(...n); nb.sort(() => Math.random() - 0.5);
    for (const m of nb) { const k = key(...m); if (!prev.has(k)) { prev.set(k, n); q.push(m); } }
  }
  if (!prev.has(tk)) return [];
  const path = []; let cur = [tf, tr, tc];
  while (cur && key(...cur) !== sk) { path.unshift(cur); cur = prev.get(key(...cur)); }
  return path;
}
const nodeAt = (x, z, f) => { const [r, c] = cellOf(x, z); return [stairAt(r, c) ? 0 : f, r, c]; };

// ============================================================ player
const P = {
  pos: new THREE.Vector3(cx(playerStart[2]), 0, cz(playerStart[1])), f: playerStart[0], y: fy(playerStart[0]),
  yaw: 0, pitch: 0, crouch: false, stamina: 1, eye: 1.65, bob: 0,
  stepAcc: 0, cell: -1, light: true, hidden: null, keys: 0, noise: 0,
  battery: 1, batteryWarned: false, holding: null, lean: 0, leanOff: 0,
  freeHints: 1, hintT: 0, charm: false, quiet: 1, stamDrain: 0.22, stamRegen: 1, batLife: 170,
};
const flashlight = new THREE.SpotLight(0xfff1d6, FLASH, 30, 0.55, 0.45, 1.2);
flashlight.position.set(0.18, -0.15, 0.05);
flashlight.castShadow = Q.shadows;
flashlight.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
flashlight.shadow.camera.near = 0.2; flashlight.shadow.bias = -0.0015;
camera.add(flashlight);
flashlight.target.position.set(0, -0.3, -5);
camera.add(flashlight.target);
const near = (o, d) => o.f === P.f && !stairAt(...cellOf(P.pos.x, P.pos.z)) === !stairAt(...cellOf(o.x, o.z)) && Math.hypot(o.x - P.pos.x, o.z - P.pos.z) < d;

// ============================================================ lady
const lady = buildLady();
scene.add(lady.root);
const L = {
  pos: new THREE.Vector3(cx(ladyStart[2]), 0, cz(ladyStart[1])), f: ladyStart[0], y: fy(ladyStart[0]),
  state: 'wander', path: [], facing: 0, lastSeen: -99, lastKnown: new THREE.Vector3(), lastKnownF: 0,
  searchT: 0, repath: 0, voiceT: 8, stepAcc: 0, grace: 12, glitch: 0,
};
const ladyDist = () => Math.hypot(P.pos.x - L.pos.x, P.pos.z - L.pos.z, (P.y - L.y) * 1.5);

const LADY_MODEL = 'assets/ghosts-hooded-horror-woman.glb';
const LADY_H = 2.5;   // she's tall: a head and a half above you, stooping under the doorframes
const ladyModel = { mixer: null, action: null, root: null, headY: 1.98 };
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(LADY_MODEL).then(gltf => {
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
  const s = LADY_H / size.y; model.scale.setScalar(s);
  model.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    if (o.material) o.material.emissive = new THREE.Color(0x0d0c0b);
  });
  lady.body.children.forEach(c => { c.visible = false; });
  lady.body.add(model);
  ladyModel.root = model; ladyModel.headY = 1.78 * LADY_H / 1.9;
  ladyModel.head = model.getObjectByName('Head_18') || null;
  possess(model);
  if (gltf.animations.length) {
    ladyModel.mixer = new THREE.AnimationMixer(model);
    ladyModel.action = ladyModel.mixer.clipAction(gltf.animations[0]);
    ladyModel.action.play();
  }
}).catch(err => console.warn('Lady model not loaded, using procedural lady.', err));

// ============================================================ the possessed look (original design)
// Repaints the ghost: a pale, blood-stained nightgown and grey bruised skin, milky glowing eyes,
// and wet dark-red hair hanging over her face. Eyes and hair ride on the head bone.
function possess(model) {
  const done = new Set();
  model.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.map || done.has(o.material)) return;
    done.add(o.material);
    const img = o.material.map.image, w = img.width, h = img.height;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    const id = g.getImageData(0, 0, w, h), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 765;
      const v = 0.32 + 0.55 * Math.pow(lum, 0.7);      // dark cloth -> pale, dirty fabric; folds keep their shading
      d[i] = Math.min(255, 196 * v); d[i + 1] = Math.min(255, 190 * v); d[i + 2] = Math.min(255, 182 * v);
    }
    g.putImageData(id, 0, 0);
    // grime, dried blood and dark veins scattered across the gown and skin
    g.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const blood = Math.random() < 0.55;
      gr.addColorStop(0, blood ? 'rgba(110,10,8,0.85)' : 'rgba(70,72,80,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = 'rgba(60,30,50,0.5)'; g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 18; y += (Math.random() - 0.5) * 18; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(cv);
    t.flipY = o.material.map.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = o.material.map.wrapS; t.wrapT = o.material.map.wrapT;
    o.material.map = t; o.material.color.set(0xffffff); o.material.roughness = 0.75;
    o.material.emissive = new THREE.Color(0x14100e); o.material.needsUpdate = true;
  });

  const head = model.getObjectByName('Head_18'), front = model.getObjectByName('headfront_17'), top = model.getObjectByName('head_end_16');
  if (!head || !front || !top) return;
  model.updateMatrixWorld(true);
  const ws = new THREE.Vector3(); head.getWorldScale(ws);
  // a "face" frame on the head bone in metres: +x across the face, +y up the skull, +z out of the face
  const pf = head.worldToLocal(front.getWorldPosition(new THREE.Vector3())).multiplyScalar(ws.x);
  const pt = head.worldToLocal(top.getWorldPosition(new THREE.Vector3())).multiplyScalar(ws.x);
  const fwd = pf.clone().normalize(), up = pt.clone().normalize();
  const lat = new THREE.Vector3().crossVectors(up, fwd).normalize(); up.crossVectors(fwd, lat).normalize();
  ladyModel.faceFwd = fwd.clone();   // the way her face points, in head-bone space
  const face = new THREE.Group();
  face.scale.setScalar(1 / ws.x);
  face.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lat, up, fwd));
  face.position.copy(pf).divideScalar(ws.x);
  head.add(face);
  // a visible face just inside the hood, slightly curved and faintly self-lit so it shows in the dark
  const faceTex = TX.possessedFace();
  const fg = new THREE.PlaneGeometry(0.17, 0.212, 10, 1), fp = fg.attributes.position;
  for (let k = 0; k < fp.count; k++) { const x = fp.getX(k); fp.setZ(k, -x * x * 4.2); }
  fg.computeVertexNormals();
  const faceMesh = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: faceTex, color: 0x9a948c, emissiveMap: faceTex, emissive: 0x6a6460, emissiveIntensity: 0.18, transparent: true, alphaTest: 0.05, roughness: 0.7, depthWrite: true }));
  faceMesh.position.set(0, 0, 0.006); face.add(faceMesh);
  ladyModel.faceMesh = faceMesh;
  // milky eyes with a red, glowing rim
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xd6d2c2 });
  const rimTex = TX.glow('255,40,30');
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), eyeMat); eye.position.set(s * 0.033, 0.035, 0.012); face.add(eye);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: rimTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
    glow.scale.setScalar(0.075); glow.position.copy(eye.position); glow.position.z += 0.01; face.add(glow);
    ladyModel.eyes = (ladyModel.eyes || []).concat(glow);
  }
  // wet, matted dark-red hair hanging over the face
  const hairMat = new THREE.MeshBasicMaterial({ color: 0x1a0404, side: THREE.DoubleSide });   // unlit: reads as a dark, wet mass even under the flashlight
  ladyModel.hair = [];
  for (let i = 0; i < 90; i++) {
    const x = (Math.random() - 0.5) * 0.17, len = 0.08 + Math.random() * 0.17, wid = 0.0025 + Math.random() * 0.006;
    if (Math.abs(x) < 0.055 && Math.random() < 0.9) continue;     // hair frames the face; eyes and grin show through
    const geo = new THREE.PlaneGeometry(wid, len, 1, 5); geo.translate(0, -len / 2, 0);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(-p.getY(k) * 9 + i) * 0.008);   // clumped, wavy strands
    const strand = new THREE.Mesh(geo, hairMat);
    strand.position.set(x, 0.09 + Math.random() * 0.02, 0.012 + Math.random() * 0.02 - Math.abs(x) * 0.25);
    strand.rotation.set(-0.12 - Math.random() * 0.12, 0, (Math.random() - 0.5) * 0.25);
    strand.userData.base = strand.rotation.x; strand.userData.ph = Math.random() * 10;
    face.add(strand); ladyModel.hair.push(strand);
  }
}

const _hq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _hp = new THREE.Vector3(), _cur = new THREE.Vector3(), _want = new THREE.Vector3(), _idq = new THREE.Quaternion();
function aimHead(target, amount) {
  const h = ladyModel.head;
  h.updateWorldMatrix(true, false);
  h.getWorldPosition(_hp); h.getWorldQuaternion(_hq);
  _cur.copy(ladyModel.faceFwd).applyQuaternion(_hq).normalize();
  _want.copy(target).sub(_hp).normalize();
  _dq.setFromUnitVectors(_cur, _want);
  _idq.identity().slerp(_dq, amount);
  h.parent.getWorldQuaternion(_pq);
  h.quaternion.copy(_pq.invert().multiply(_idq.multiply(_hq)));
}

// ============================================================ input
const keysDown = new Set();
let state = 'menu', time = 0, startTime = 0, deadT = 0, msgT = 0;
const touch = { mx: 0, my: 0, run: false };

addEventListener('keydown', e => {
  keysDown.add(e.code);
  if (state === 'reading' && overlay && !e.repeat && ['KeyE', 'Enter', 'Space', 'KeyJ', 'Escape'].includes(e.code)) { if (overlay !== 'journal' || e.code !== 'KeyE') closeOverlay(); return; }
  if (state !== 'playing') return;
  if (e.code === 'KeyE' && !e.repeat) usePress();
  if (e.code === 'KeyG' && !e.repeat) throwItem();
  if (e.code === 'KeyH' && !e.repeat) useHint();
  if (e.code === 'KeyJ' && !e.repeat) openJournal();
  if (e.code === 'KeyN' && !e.repeat) { toggleSound(); toast(save.muted ? 'Sound off' : 'Sound on', 1.5); }
  if (e.code === 'KeyV' && !e.repeat) { toggleVoices(); toast(voices.enabled ? 'Voices on' : 'Voices off', 1.5); }
  if (e.code === 'KeyF') toggleLight();
  if (e.code === 'KeyC' || e.code === 'ControlLeft') P.crouch = !P.crouch;
  if (e.code === 'KeyM') { $('minimap').classList.toggle('off'); $('floorLabel').classList.toggle('off'); }
});
addEventListener('keyup', e => { keysDown.delete(e.code); if (e.code === 'KeyE') useRelease(); });
addEventListener('contextmenu', e => e.preventDefault());
// FPS mouse look. With pointer lock the cursor is hidden and you can turn forever; if the browser
// refuses the lock (embedded previews, before a click), moving the mouse still turns the camera.
addEventListener('mousemove', e => {
  if (state !== 'playing' || isTouch) return;
  if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;   // ignore the jump some browsers report on lock
  look(e.movementX * 0.0022, e.movementY * 0.0022);
});
addEventListener('mousedown', e => {
  if (state !== 'playing') return;
  if (document.pointerLockElement !== renderer.domElement) { if (e.target === renderer.domElement) lockPointer(); return; }
  if (e.button === 0) usePress();
  if (e.button === 2) throwItem();
});
addEventListener('mouseup', e => { if (e.button === 0) useRelease(); });

// tap USE on a closed door to open it; hold it to press your ear against the door
let useHold = null, listening = null;
function usePress() {
  if (state !== 'playing') return;
  if (focus && focus.type === 'door' && !focus.door.open) { useHold = { door: focus.door, t: time }; return; }
  interact();
}
function useRelease() {
  if (!useHold) return;
  const h = useHold; useHold = null;
  if (listening) { stopListening(); return; }
  if (state === 'playing' && focus && focus.type === 'door' && focus.door === h.door) interact();
}
function startListening(d) {
  listening = d; sound.setListening(true);
  $('listen').classList.remove('hidden');
}
function stopListening() {
  if (!listening) return;
  listening = null; sound.setListening(false);
  $('listen').classList.add('hidden');
}
function listenReadout(d) {
  if (L.f !== d.f) return [L.f > d.f ? 'Footsteps on the floor above…' : 'Something moves below you…', false];
  const dd = Math.hypot(L.pos.x - d.x, L.pos.z - d.z);
  const n = d.dir === 'h' ? [0, 1] : [1, 0];
  const side = (x, z) => Math.sign((x - d.x) * n[0] + (z - d.z) * n[1]);
  const farSide = side(L.pos.x, L.pos.z) !== side(P.pos.x, P.pos.z);
  if (dd < 3.5) return farSide ? ['She is right behind this door.', true] : ['…the breathing isn\'t coming from the door. It\'s behind YOU.', true];
  if (dd < 9) return [farSide ? 'Slow, dragging footsteps. Close.' : 'Footsteps… on your side of the door.', farSide ? false : true];
  if (dd < 16) return ['Faint shuffling, somewhere beyond…', false];
  return ['Silence.', false];
}
function look(dx, dy) {
  P.yaw -= dx; P.pitch = clamp(P.pitch - dy, -1.35, 1.35);
  if (P.hidden) {
    const base = Math.atan2(-P.hidden.w.dc, -P.hidden.w.dr) + Math.PI;
    const d = ((P.yaw - base + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    P.yaw = base + clamp(d, -0.9, 0.9); P.pitch = clamp(P.pitch, -0.5, 0.5);
  }
}

function toggleLight() {
  if (P.hidden) return;
  if (!P.light && P.battery <= 0) { sound.click(); toast('The battery is dead. Find another one.', 2); return; }
  P.light = !P.light; sound.click();
  flashlight.visible = P.light;
}

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== renderer.domElement && state === 'playing' && !isTouch && performance.now() - overlayClosedAt > 600) {
    state = 'paused'; $('pause').classList.remove('hidden'); voices.cancel();
  }
});
function lockPointer() {
  if (isTouch) return;
  const p = renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}

let runMode = 'endless', runSeen = 0;
// The daily challenge: today's date seeds where the keys are, so everyone in the world searches the same house.
function placeDailyKeys() {
  for (const k of keyItems.splice(0)) { scene.remove(k.g, k.stool); const i = interactables.indexOf(k.g); if (i >= 0) interactables.splice(i, 1); }
  const rand = LB.seededRandom('scaryvilla-' + LB.today());
  pickKeys(LB.shuffled(keyCands.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), rand)).forEach(([f, r, c]) => buildKey(f, cx(c) + (rand() - 0.5), cz(r) + (rand() - 0.5)));
}
function startGame(mode) {
  runMode = mode; runSeen = 0;
  if (mode === 'daily') placeDailyKeys();
  setTimeout(() => Promise.allSettled(Object.values(propSources)).then(warmUp), 200);   // anything that loaded since
  sound.init();
  if (sound.ctx.state === 'suspended') sound.ctx.resume();
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('touch').classList.remove('hidden');
  state = 'playing'; startTime = time;
  lockPointer();
  storm.next = 6;
  if (mode !== 'daily') applyLoadout();   // the daily run is the same for everyone: no store items
  voices.prime();
  if (mode === 'story' && (save.storyCh || 1) > 1) {   // a later chapter: you're already inside, and the doors are shut
    P.pos.set(cx(foyerStart[2]), 0, cz(foyerStart[1])); P.yaw = Math.PI; slamFront(true);
  }
  if (mode === 'story') { beginStory(save.storyCh || 1); return; }
  if (mode === 'daily') setTimeout(() => state === 'playing' && toast(`Daily challenge · ${LB.today()}. Same house, same keys, for everyone today. No store items.`, 4.5), 6500);
  toast('The boatman left you on the jetty and rowed off into the dark. Up the beach, the old Ashgrove house waits, its doors open…', 6);
  setTimeout(() => state === 'playing' && sound.hum(), 4000);
}
$('startBtn').addEventListener('click', () => startGame('endless'));
$('dailyBtn').addEventListener('click', () => startGame('daily'));

// ---------- the online leaderboard
if (!save.player) { save.player = crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)); persist(); }
if (!LB.enabled) document.querySelectorAll('.boardBtn').forEach(b => b.classList.add('hidden'));
let boardFrom = 'start', boardTab = 'daily', lastRun = null;
const esc = t => String(t).replace(/[&<>"']/g, ch2 => `&#${ch2.charCodeAt(0)};`);
async function renderBoard() {
  document.querySelectorAll('.boardTab').forEach(b => b.classList.toggle('on', b.dataset.tab === boardTab));
  $('boardTitle').textContent = boardTab === 'daily' ? `Today's daily challenge · ${LB.today()}` : 'Endless mode · all time';
  const list = $('boardList'); list.innerHTML = '<div class="boardMsg">Asking the dead…</div>';
  try {
    const rows = await LB.topScores(save.player, boardTab, boardTab === 'daily' ? LB.today() : null, 20);
    list.innerHTML = rows.length ? rows.map(r => `<div class="boardRow${r.me ? ' me' : ''}"><span>${r.rank}</span><span>${esc(r.name)}</span><span>${fmtTime(r.ms / 1000)}</span><span>👁 ${r.seen}</span></div>`).join('')
      : `<div class="boardMsg">${boardTab === 'daily' ? 'Nobody has escaped today\'s house yet. Be the first.' : 'No escapes yet.'}</div>`;
  } catch (e) { list.innerHTML = `<div class="boardMsg">Couldn't reach the leaderboard: ${esc(e.message)}</div>`; }
}
function openBoard(from, tab) {
  boardFrom = from; if (tab) boardTab = tab;
  ['start', 'dead', 'won', 'ending'].forEach(id => $(id).classList.add('hidden'));
  $('board').classList.remove('hidden'); renderBoard();
}
document.querySelectorAll('.boardBtn').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openBoard(b.dataset.from); }));
document.querySelectorAll('.boardTab').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); boardTab = b.dataset.tab; renderBoard(); }));
$('boardBack').addEventListener('click', e => { e.stopPropagation(); $('board').classList.add('hidden'); $(boardFrom).classList.remove('hidden'); });
function showSubmit(secs) {
  const box = $('submitBox');
  lastRun = { ms: secs * 1000, seen: runSeen, mode: runMode === 'daily' ? 'daily' : 'endless', day: LB.today() };
  if (!LB.enabled || secs < 60) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  $('submitLabel').textContent = lastRun.mode === 'daily' ? `Put your time on today's daily board (she saw you ${runSeen}×)` : `Put your time on the endless board (she saw you ${runSeen}×)`;
  $('nameInput').value = save.name || ''; $('submitBtn').disabled = false; $('submitMsg').textContent = '';
}
$('submitBtn').addEventListener('click', async e => {
  e.stopPropagation();
  const name = LB.cleanName($('nameInput').value);
  if (name.length < 2) { $('submitMsg').textContent = 'Your name: 2 to 16 letters or digits.'; return; }
  save.name = name; persist();
  $('submitBtn').disabled = true; $('submitMsg').textContent = 'Carving your name…';
  try {
    const res = await LB.submitScore(save.player, { name, ...lastRun });
    $('submitMsg').textContent = `You're #${res.rank} ${lastRun.mode === 'daily' ? 'today' : 'of all time'}.`;
    setTimeout(() => openBoard('won', lastRun.mode), 1200);
  } catch (err) { $('submitBtn').disabled = false; $('submitMsg').textContent = err.message; }
});
['keydown', 'keyup', 'click', 'touchstart'].forEach(ev => $('nameInput').addEventListener(ev, e => e.stopPropagation(), { passive: true }));
$('storyBtn').addEventListener('click', () => startGame('story'));
$('restartStory').addEventListener('click', e => { e.preventDefault(); save.storyCh = 1; persist(); startGame('story'); });
(() => {
  const ch = save.storyCh || 1, roman = ['I', 'II', 'III', 'IV', 'V'];
  $('storyBtn').textContent = ch > 1 ? `Continue story · Chapter ${roman[ch - 1]}` : 'Story mode';
  $('restartStory').classList.toggle('hidden', ch <= 1);
})();
function applyLoadout() {
  const used = [];
  if (owned('shoes')) P.quiet = 0.55;
  if (owned('lungs')) { P.stamDrain = 0.13; P.stamRegen = 1.6; }
  if (owned('cell')) P.batLife = 300;
  if (owned('lens')) { flashlight.angle = 0.68; flashlight.userData.boost = 1.3; }
  if (owned('map') > 0) { save.items.map--; explored.forEach(a => a.fill(1)); used.push('floor plan'); }
  if (owned('firecracker') > 0) { save.items.firecracker--; setHeld('firecracker'); used.push('firecracker'); }
  if (owned('charm') > 0) { P.charm = true; used.push('charm (worn)'); }
  persist(); updateCoinsHud();
  if (used.length) setTimeout(() => state === 'playing' && toast(`From the store: ${used.join(', ')}`, 3), 5200);
}
function hintsLeft() { return P.freeHints + owned('hint'); }
function useHint() {
  if (state !== 'playing' || P.hintT > 0) return;
  if (P.freeHints > 0) P.freeHints--;
  else if (owned('hint') > 0) { save.items.hint--; persist(); }
  else { toast('No hints left. Buy more in the store with coins.', 2.5); return; }
  P.hintT = 6; sound.hintPing();
}
function hintText() {
  const dx = L.pos.x - P.pos.x, dz = L.pos.z - P.pos.z, d = Math.hypot(dx, dz);
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  const ang = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);   // + = to your right
  const dir = Math.abs(ang) < 0.5 ? 'ahead of you' : Math.abs(ang) > 2.6 ? 'behind you' : ang > 0 ? 'to your right' : 'to your left';
  const floor = L.f === P.f ? '' : L.f > P.f ? 'upstairs, ' : 'downstairs, ';
  const up = (L.ceil || 0) > 0.5 ? ' She is crawling on the ceiling.' : '';
  const room = roomAt(L.f, L.pos.x, L.pos.z), same = room === roomAt(P.f, P.pos.x, P.pos.z) && L.f === P.f;
  const where = same ? 'in this room with you' : `in the ${room}`;
  return { text: `She is ${where}, ${floor}${Math.round(d)} m away, ${dir}.${up}`, ang, near: (d < 8 && L.f === P.f) || same };
}

$('pause').addEventListener('click', () => { $('pause').classList.add('hidden'); state = 'playing'; lockPointer(); });
document.querySelectorAll('.retry').forEach(b => b.addEventListener('click', () => location.reload()));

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
  btn('tUse', () => usePress(), () => useRelease());
  btn('tThrow', () => throwItem());
  btn('tHint', () => useHint());
  btn('tJournal', () => openJournal());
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
  if (f.type === 'story') { if (f.it.kind === 'note') readNote(f.it); else takeItem(f.it); return; }
  if (f.type === 'passage') { if (f.end.open) travel(f.end); else openPassage(f.end); return; }
  if (f.type === 'circle') {
    if (story.active && story.items.has('locket') && !story.ended) endingRest();
    else if (story.active) toast('A circle of salt and candles. Something belongs here.', 2.5);
    return;
  }
  if (f.type === 'door') {
    const d = f.door;
    if (d.storyLocked) {
      if (story.items.has('nkey')) {
        NURSERY_DOORS.forEach(k => { const dd = doors.get(key(...k)); if (dd) dd.storyLocked = false; });
        sound.click(); toast('The nursery key turns in the lock.', 2.5);
      } else { sound.locked(); toast('Locked. The nursery key must be somewhere in the house.', 2.5); return; }
    }
    if (d === safeDoor) {
      const inside = inChapel();
      if (d.barred && !inside) { sound.locked(); toast('It is bolted from the inside.', 2); return; }
      setDoor(d, !d.open, P.pos);
      d.barred = !d.open && inside;
      if (d.barred) { sound.locked(); toast('You slide the bolt. She cannot get in here… while you stay inside.', 3.5); }
      sound.creak(0.25, sound.fx, true);
      return;
    }
    setDoor(d, !d.open, P.pos);
    sound.creak(P.crouch ? 0.18 : 0.4, sound.fx, true);
    makeNoise(d.x, d.z, P.crouch ? 3.5 : 7, 'door', d.f);
  } else if (f.type === 'key') {
    f.k.taken = true; scene.remove(f.k.g); P.keys++; addCoins(5);
    sound.chime(); updateKeysHud();
    const left = KEYS_NEEDED - P.keys;
    toast(left ? `You found a key. ${left} more…` : 'All keys found! Get to the front door!', 4);
    if (left === 0) { sound.scream(0.7); L.state = 'chase'; L.lastSeen = time; L.lastKnown.copy(P.pos); L.lastKnownF = P.f; sound.stinger(); }
    else if (Math.random() < 0.6) setTimeout(() => sound.whisper(), 1200);
  } else if (f.type === 'wardrobe') hide(f.w);
  else if (f.type === 'unhide') unhide();
  else if (f.type === 'piano') playPiano(f.pi, true);
  else if (f.type === 'lure') {
    const lu = f.lu;
    if (time < lu.until) toast(`The ${lu.kind} is already playing…`, 2);
    else if (time < lu.ready) toast(`The ${lu.kind}'s spring needs time to rewind…`, 2);
    else {
      lu.until = time + lu.dur; lu.ready = time + lu.cooldown; lu.pulse = 0;
      if (!lu.panner) lu.panner = sound.panner(lu.x, lu.y + 1, lu.z);
      if (lu.kind === 'gramophone') sound.gramophone(lu.panner, lu.dur); else sound.musicBox(lu.panner, lu.dur);
      toast(`The ${lu.kind} starts to play… she will come to it. Hide or run!`, 4);
    }
  } else if (f.type === 'phone') {
    const ph = f.ph;
    if (ph.ringing > 0) {
      ph.ringing = 0; ph.next = rnd(90, 160);
      sound.click(); setTimeout(() => sound.whisper(sound.fx, 0.5), 400);
      toast('You lift the receiver… someone is breathing on the line.', 3.5);
    } else toast('The line is dead.', 2);
  } else if (f.type === 'pickup') {
    const pk = f.pk;
    if (pk.kind === 'battery') {
      pk.taken = true; scene.remove(pk.g); sound.pickup();
      P.battery = Math.min(1, P.battery + 0.5); P.batteryWarned = false;
      toast('Fresh battery. Your flashlight brightens.', 2.5);
      if (!P.light) { P.light = true; flashlight.visible = true; }
    } else {
      if (P.holding) addPickup(P.holding, P.f, P.pos.x + rnd(-0.2, 0.2), P.pos.z + rnd(-0.2, 0.2), P.y);
      pk.taken = true; scene.remove(pk.g); sound.pickup();
      setHeld(pk.kind);
      toast(`You picked up a ${ITEM_NAMES[pk.kind]}. ${isTouch ? 'Tap THROW' : 'Press G or right-click'} to throw it and lure her away.`, 3.5);
    }
  } else if (f.type === 'exit') {
    if (!front.trapped || front.escaped) return;   // standing open
    if (story.active) {
      if (story.ch >= 5 && !story.ended) openFront();
      else { sound.locked(); toast('The doors will not open. Not yet.', 2.5); }
      return;
    }
    if (P.keys < KEYS_NEEDED) { sound.locked(); makeNoise(exitDoor.x, exitDoor.z, 6, 'door', 0); toast(`Locked tight. ${KEYS_NEEDED - P.keys} padlock${KEYS_NEEDED - P.keys > 1 ? 's' : ''} remain.`, 3); }
    else openFront();
  }
}

const held = new THREE.Group(); held.position.set(0.24, -0.24, -0.45); camera.add(held);
function setHeld(kind) {
  P.holding = kind;
  held.clear();
  if (!kind) return;
  const m = makeItemMesh(kind); m.scale.setScalar(kind === 'book' ? 0.9 : 1.1); m.rotation.set(0.3, 0.6, -0.2); held.add(m);
}
function throwItem() {
  if (state !== 'playing' || !P.holding || P.hidden) return;
  const kind = P.holding; setHeld(null);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const mesh = makeItemMesh(kind); scene.add(mesh);
  const pos = camera.position.clone().addScaledVector(dir, 0.35);
  mesh.position.copy(pos);
  projectiles.push({ kind, mesh, pos, vel: dir.multiplyScalar(11).add(new THREE.Vector3(0, 2, 0)), bounces: 0, life: 6, spin: new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)) });
  sound.swish();
}
const levelOf = y => y < -1 ? CRYPT : y >= FH - 0.15 ? 1 : 0;
function solidAt(f, x, z, y) {
  const [r, c] = cellOf(x, z);
  if (stairAt(r, c)) return false;
  const t = ch(f, r, c), boxes = cellBoxes(f, r, c);
  if (!boxes.length) return false;
  const h = '#EDeHZJ'.includes(t) ? 99 : t === 'W' ? 2.3 : t === '|' ? 1.9 : 1.1;
  if (y - fy(f) > h) return false;
  return boxes.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
}
function impact(p, strength) {
  const f = levelOf(p.pos.y), { x, y, z } = p.pos;
  if (p.kind === 'firecracker') {
    bangs.push({ x, z, f, y: groundAt(x, z, f).y + 0.1, t: 4, next: 0, pulse: 0 });
    p.done = true; scene.remove(p.mesh); return;
  }
  if (p.kind === 'bottle') {
    sound.oneShot(x, y, z, d => sound.crash(0.8, d)); makeNoise(x, z, 22, 'throw', f);
    const shards = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: glassTex, transparent: true, roughness: 0.05, metalness: 0.6, depthWrite: false }));
    shards.rotation.x = -Math.PI / 2; shards.position.set(x, groundAt(x, z, f).y + 0.007, z); scene.add(shards);
    p.done = true; scene.remove(p.mesh); return;
  }
  if (p.bounces > 4 || strength < 1.5) return;
  p.bounces++;
  const first = p.bounces === 1;
  if (p.kind === 'can') { sound.oneShot(x, y, z, d => sound.canClang(d, first ? 0.7 : 0.35)); makeNoise(x, z, first ? 15 : 8, 'throw', f); }
  else if (first) { sound.oneShot(x, y, z, d => sound.thud(d, 0.8)); makeNoise(x, z, 11, 'throw', f); }
}
function settle(p) {
  p.done = true; scene.remove(p.mesh);
  if (p.kind !== 'bottle') addPickup(p.kind, levelOf(p.pos.y), p.pos.x, p.pos.z, p.pos.y - 0.04);
}
const bangs = [];
const bangLight = new THREE.PointLight(0xffc070, 0, 8, 2); scene.add(bangLight);   // one light reused for every flash
function updateBangs(dt) {
  bangLight.intensity *= Math.max(0, 1 - dt * 25);
  for (let i = bangs.length - 1; i >= 0; i--) {
    const b = bangs[i]; b.t -= dt; b.next -= dt; b.pulse -= dt;
    if (b.next <= 0) {
      b.next = rnd(0.12, 0.35);
      sound.oneShot(b.x, b.y, b.z, d => sound.pop(d, rnd(0.6, 1)));
      bangLight.position.set(b.x + rnd(-0.3, 0.3), b.y + 0.3, b.z + rnd(-0.3, 0.3)); bangLight.intensity = 18;
    }
    if (b.pulse <= 0) { b.pulse = 1; makeNoise(b.x, b.z, 40, 'throw', b.f); }
    if (b.t <= 0) bangs.splice(i, 1);
  }
}
function updateProjectiles(dt) {
  updateBangs(dt);
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.life -= dt;
    const sub = 3, h = dt / sub;
    for (let s = 0; s < sub && !p.done; s++) {
      p.vel.y -= 9.8 * h;
      const lvl = levelOf(p.pos.y);
      const nx = p.pos.x + p.vel.x * h, nz = p.pos.z + p.vel.z * h; let ny = p.pos.y + p.vel.y * h;
      if (solidAt(lvl, nx, nz, ny)) {
        const hitX = solidAt(lvl, nx, p.pos.z, ny), hitZ = solidAt(lvl, p.pos.x, nz, ny);
        const sp = Math.hypot(p.vel.x, p.vel.z);
        if (hitX || !hitZ) p.vel.x *= -0.35;
        if (hitZ || !hitX) p.vel.z *= -0.35;
        impact(p, sp);
        continue;
      }
      p.pos.x = nx; p.pos.z = nz;
      const ceil = fy(lvl) + H - 0.05;
      if (ny > ceil && !stairAt(...cellOf(nx, nz))) { ny = ceil; p.vel.y = -Math.abs(p.vel.y) * 0.3; }
      const gy = groundAt(nx, nz, lvl).y + 0.04;
      if (ny <= gy) {
        ny = gy; const vy = -p.vel.y;
        if (vy > 1.2) impact(p, vy);
        p.vel.y = vy * 0.3; p.vel.x *= 0.55; p.vel.z *= 0.55;
        if (!p.done && Math.hypot(p.vel.x, p.vel.z) < 0.25 && p.vel.y < 0.6) { p.pos.y = ny; settle(p); }
      }
      if (!p.done) p.pos.y = ny;
    }
    if (!p.done && p.life <= 0) settle(p);
    if (p.done) { projectiles.splice(i, 1); continue; }
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
  }
}

// ============================================================ story mode
const story = { active: false, ch: 1, step: 0, t: 0, items: new Set(), notes: new Set(), meshes: new Map(), visited: new Set(), room: '', speedMul: 1, watch: 0, app: null, ended: false };
const NURSERY_DOORS = [[1, 12, 6], [1, 16, 3]];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
let overlay = null;          // 'chapter' | 'reader' | 'journal'
var overlayClosedAt = -1e9;
let overlayDone = null;      // what happens when the open overlay closes

const paperTex = (() => {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 170; const g = cv.getContext('2d');
  g.fillStyle = '#d6c8a4'; g.fillRect(0, 0, 128, 170);
  for (let i = 0; i < 8; i++) { const x = Math.random() * 128, y = Math.random() * 170, r = 10 + Math.random() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(120,90,50,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.strokeStyle = 'rgba(40,30,30,0.7)'; g.lineWidth = 1.2;
  for (let y = 18; y < 160; y += 9) { g.beginPath(); let x = 12; g.moveTo(x, y); while (x < 112) { x += 3 + Math.random() * 5; g.lineTo(x, y + (Math.random() - 0.5) * 2.5); } g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function spawnStoryItem(it) {
  const [f, r, c, dx = 0, dz = 0, y = 0] = it.where;
  const g = new THREE.Group(); g.position.set(cx(c) + dx, fy(f) + y, cz(r) + dz);
  if (it.kind === 'note') {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9, side: THREE.DoubleSide }));
    p.rotation.set(-Math.PI / 2, 0, rnd(-0.6, 0.6)); p.position.y = 0.005; g.add(p);
  } else if (it.id === 'nkey') {
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3836, metalness: 0.8, roughness: 0.45 });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 18), iron); bow.position.x = -0.1; g.add(bow);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8), iron); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.02; g.add(shaft);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.005), new THREE.MeshStandardMaterial({ color: 0xc87a8a })); ribbon.position.set(-0.14, -0.04, 0); g.add(ribbon);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 12), darkWood); stool.position.y = -0.21; g.add(stool);
  } else {
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, emissive: 0x5a3a08, metalness: 0.9, roughness: 0.3 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 20), gold); disc.position.y = 0.006; g.add(disc);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.003, 4, 24), gold); chain.rotation.x = Math.PI / 2; chain.position.set(0.05, 0.003, 0); g.add(chain);
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: it.kind === 'note' ? 0xfff0d0 : 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 }));
  spr.scale.setScalar(0.5); spr.position.y = 0.08; g.add(spr);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), hitMat); hit.position.y = 0.1; g.add(hit);
  g.traverse(o => { o.userData = { type: 'story', it }; });
  scene.add(g); interactables.push(g); story.meshes.set(it.id, g);
}

function beginStory(ch) {
  story.active = true; document.body.classList.add('story');
  keyItems.forEach(k => { k.taken = true; scene.remove(k.g); });
  ITEMS.filter(i => i.ch < ch).forEach(i => (i.kind === 'note' ? story.notes : story.items).add(i.id));
  if (ch < 3) NURSERY_DOORS.forEach(k => { const d = doors.get(key(...k)); if (d) { d.open = false; d.target = 0; d.storyLocked = true; } });
  // the circle in the chapel, where the locket must go
  const room = ROOMS.find(rm => rm[5] === SAFE_ROOM.room);
  if (room) {
    const [f, r0, r1, c0, c1] = room, hit = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 16), hitMat);
    hit.position.set(cx((c0 + c1) / 2), fy(f) + 0.3, cz((r0 + r1) / 2)); hit.userData = { type: 'circle' };
    scene.add(hit); interactables.push(hit);
  }
  story.step = STEPS.findIndex(s => s.ch === ch);
  showChapter(ch);
}

function openOverlay(kind, done) {
  voices.cancel();
  overlay = kind; overlayDone = done || null; state = 'reading';
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeOverlay() {
  if (!overlay) return;
  ['chapterCard', 'reader', 'journal'].forEach(id => $(id).classList.add('hidden'));
  overlay = null; state = 'playing'; overlayClosedAt = performance.now(); lockPointer();
  const done = overlayDone; overlayDone = null; if (done) done();
}
['chapterGo', 'readerClose', 'journalClose'].forEach(id => $(id).addEventListener('click', e => { e.stopPropagation(); closeOverlay(); }));

function showChapter(ch) {
  story.ch = ch; save.storyCh = ch; persist();
  const c = CHAPTERS[ch];
  $('chapterNum').textContent = `Chapter ${ROMAN[ch - 1]}`; $('chapterTitle').textContent = c.title; $('chapterText').textContent = c.text;
  $('chapterCard').classList.remove('hidden');
  openOverlay('chapter', () => { spawnChapterItems(ch); chapterBegins(ch); setObjective(); });
}
function spawnChapterItems(ch) { ITEMS.filter(i => i.ch === ch && !story.notes.has(i.id) && !story.items.has(i.id) && !story.meshes.has(i.id)).forEach(spawnStoryItem); }

function chapterBegins(ch) {
  story.t = 0;
  if (ch === 1) {          // she only watches, for now
    story.speedMul = 1; L.grace = 1e9; L.state = 'wander'; L.path = []; L.f = 1; L.y = FH; L.pos.set(cx(26), 0, cz(3));
    setTimeout(() => state === 'playing' && sound.whisper(sound.fx, 0.35), 5000);
  }
  if (ch === 2) { story.speedMul = 0.85; L.grace = 10; }
  if (ch === 3) { story.speedMul = 1; L.grace = 4; }
  if (ch === 4) { story.speedMul = 1.05; L.grace = 3; }
  if (ch === 5) {
    story.speedMul = 1.15; L.grace = 3;
    exitDoor.locks.forEach(([a, b]) => { scene.remove(a); scene.remove(b); });
    sound.locked(); setTimeout(() => state === 'playing' && toast('Somewhere below, chains clatter to the floor.', 3), 1500);
  }
}

function setObjective() {
  const s = STEPS[story.step];
  if (!s) { $('objective').textContent = ''; return; }
  let text = s.obj;
  if (s.until.type === 'notes') text += ` (${s.until.ids.filter(i => story.notes.has(i)).length}/${s.until.ids.length})`;
  $('objective').textContent = `◆ ${text}`;
  $('objective').classList.remove('flash'); void $('objective').offsetWidth; $('objective').classList.add('flash');
}

function storyCheck() {
  if (!story.active || story.ended) return;
  const s = STEPS[story.step]; if (!s) return;
  const u = s.until;
  const done = u.type === 'note' ? story.notes.has(u.id) : u.type === 'item' ? story.items.has(u.id)
    : u.type === 'notes' ? u.ids.every(i => story.notes.has(i)) : u.type === 'room' ? story.room === u.room
    : u.type === 'time' ? story.t >= u.t : u.type === 'inside' ? front.trapped : false;
  if (!done) { setObjective(); return; }
  story.step++; story.t = 0;
  const next = STEPS[story.step];
  if (next && next.ch !== story.ch) { $('objective').textContent = ''; setTimeout(() => { if (state === 'playing') showChapter(next.ch); else story.pendingCh = next.ch; }, 1500); }
  else setObjective();
}

function readNote(it) {
  story.notes.add(it.id);
  const g = story.meshes.get(it.id); if (g) scene.remove(g);
  sound.pickup();
  $('readerTitle').textContent = it.title; $('readerText').textContent = it.text;
  $('reader').classList.remove('hidden');
  openOverlay('reader', storyCheck);
}
function takeItem(it) {
  story.items.add(it.id);
  const g = story.meshes.get(it.id); if (g) scene.remove(g);
  sound.chime(); toast(`You take ${it.title}. ${it.text}`, 4.5);
  if (it.id === 'locket') {      // she knows
    setTimeout(() => { if (state !== 'playing') return; sound.scream(0.8); sound.stinger(); L.grace = 0; L.state = 'chase'; L.lastSeen = time; L.lastKnown.copy(P.pos); L.lastKnownF = P.f; toast('She knows what you have taken.', 3, true); }, 1800);
  }
  storyCheck();
}
function openJournal() {
  if (!story.active || state !== 'playing') return;
  const list = $('journalList'); list.innerHTML = '';
  const read = ITEMS.filter(i => i.kind === 'note' && story.notes.has(i.id));
  if (!read.length) list.innerHTML = '<p class="story">Nothing yet. Letters and pages you find will be kept here.</p>';
  for (const it of read) {
    const b = document.createElement('button'); b.className = 'jItem'; b.textContent = it.title;
    b.addEventListener('click', e => { e.stopPropagation(); $('journalTitle').textContent = it.title; $('journalText').textContent = it.text; });
    list.appendChild(b);
  }
  $('journalTitle').textContent = read.length ? 'Select a page' : ''; $('journalText').textContent = '';
  $('journal').classList.remove('hidden'); openOverlay('journal');
}

const silhouetteTex = (child) => {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const g = cv.getContext('2d');
  g.filter = 'blur(3px)'; g.fillStyle = 'rgba(200,215,255,0.9)';
  const s = child ? 0.62 : 1;
  g.beginPath(); g.arc(64, 256 - 230 * s, 18 * s, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(64 - 22 * s, 256 - 205 * s); g.lineTo(64 + 22 * s, 256 - 205 * s); g.lineTo(64 + 36 * s, 256); g.lineTo(64 - 36 * s, 256); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
};
function apparition(f, x, z) {
  // the family at the table, as they were
  const spots = [[0, -0.95, false], [-1.3, 0, false], [1.3, 0, true], [0.4, 0.95, true]];
  const sprites = spots.map(([dx, dz, child]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: silhouetteTex(child), transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    const h = child ? 1.15 : 1.75; s.scale.set(h * 0.5, h, 1); s.position.set(x + dx, fy(f) + h / 2, z + dz); scene.add(s); return s;
  });
  story.app = { sprites, t: 0 };
}

function roomEvent(ch, room) {
  if (ch === 1 && room === 'main hall') {      // a figure at the far end of the hall
    const [, pc] = cellOf(P.pos.x, P.pos.z), col = pc < 15 ? 27 : 3;
    L.f = 0; L.y = 0; L.pos.set(cx(col), 0, cz(8)); L.state = 'search'; L.searchT = 4; L.path = []; L.ceil = 0; L.onCeil = false;
    story.watch = 2.4; sound.oneShot(L.pos.x, 1.6, L.pos.z, d => sound.whisper(d, 0.7));
  }
  if (ch === 1 && room === 'library') toast('The cushions on the sofa are still dented, as if someone just stood up.', 3.5);
  if (ch === 2 && room === 'upstairs nursery') {
    const mb = lures.find(lu => lu.kind === 'music box' && lu.f === P.f && roomAt(lu.f, lu.x, lu.z) === room);
    if (mb) { mb.until = time + mb.dur; mb.ready = time + mb.cooldown; mb.pulse = 0; if (!mb.panner) mb.panner = sound.panner(mb.x, mb.y + 1, mb.z); sound.musicBox(mb.panner, mb.dur); }
    toast('The music box starts to play by itself…', 3, true); L.grace = 0;
  }
  if (ch === 3 && room === 'dining room') { apparition(0, cx(9), cz(13)); sound.whisper(sound.fx, 0.5); toast('For a moment, the table is set for four.', 3.5); }
  if (ch === 3 && room === 'master bedroom') { sound.moan(sound.fx); toast('Somewhere close, a woman is crying.', 3); }
  if (ch === 4 && room === 'attic') { const c = propInstances.find(p => p.name === 'coffin'); if (c) sound.knock(c.x, fy(c.f) + 0.5, c.z); toast('Something knocks from inside the coffins.', 3, true); }
  if (ch === 4 && room === SAFE_ROOM.room) toast('The candle flames lean toward you.', 3);
  if (ch === 5 && room === 'playroom') { sound.hum(sound.fx); toast('A child is humming. It is coming from the closet.', 3.5); }
  const mem = MEMORIES.find(([mc, mr]) => mc === ch && mr === room);
  if (mem) setTimeout(() => { if (state === 'playing') { const rm = ROOMS.find(x => x[5] === room); const src = rm ? { f: rm[0], x: cx((rm[3] + rm[4]) / 2), z: cz((rm[1] + rm[2]) / 2) } : { f: P.f, x: P.pos.x, z: P.pos.z }; speakFrom(mem[2], src, room, true); } }, 1600);
}

function updateStory(dt) {
  if (!story.active || story.ended) return;
  if (story.pendingCh && state === 'playing') { const c = story.pendingCh; story.pendingCh = 0; showChapter(c); return; }
  story.t += dt;
  const room = roomAt(P.f, P.pos.x, P.pos.z);
  if (room !== story.room) {
    story.room = room;
    const k = `${story.ch}:${room}`;
    if (!story.visited.has(k)) { story.visited.add(k); roomEvent(story.ch, room); }
  }
  const s = STEPS[story.step];
  if (s && (s.until.type === 'time' || s.until.type === 'room')) storyCheck();
  if (story.watch > 0) {
    story.watch -= dt; L.facing = Math.atan2(P.pos.x - L.pos.x, P.pos.z - L.pos.z);
    if (story.watch <= 0) { L.glitch = 0.2; L.f = 1; L.y = FH; L.pos.set(cx(26), 0, cz(3)); L.state = 'wander'; L.path = []; }
  }
  if (story.app) {
    const a = story.app; a.t += dt;
    const op = a.t < 1 ? a.t * 0.35 : a.t < 4 ? 0.35 : Math.max(0, 0.35 - (a.t - 4) * 0.18);
    a.sprites.forEach(s2 => { s2.material.opacity = op * (0.8 + Math.random() * 0.2); });
    if (a.t > 6.2) { a.sprites.forEach(s2 => scene.remove(s2)); story.app = null; }
  }
}

function endingRest() {
  story.ended = true; state = 'ending';
  if (document.pointerLockElement) document.exitPointerLock();
  const room = ROOMS.find(rm => rm[5] === SAFE_ROOM.room), [f, r0, r1, c0, c1] = room;
  L.f = f; L.y = fy(f); L.ceil = 0; L.onCeil = false; L.pos.set(cx((c0 + c1) / 2) + 1.4, 0, cz((r0 + r1) / 2)); L.state = 'search'; L.searchT = 99;
  L.facing = Math.atan2(P.pos.x - L.pos.x, P.pos.z - L.pos.z);
  sound.charm(); setTimeout(() => sound.charm(), 900);
  const fl = $('flash'); fl.classList.remove('on'); fl.classList.add('holy');
  showEnding('rest', 3200);
}
function showEnding(kind, delay) {
  voices.cancel();
  story.ended = true;
  const e = ENDINGS[kind];
  addCoins(kind === 'rest' ? 60 : 40);
  save.storyCh = 1; save.endings = Array.from(new Set([...(save.endings || []), kind])); persist();
  setTimeout(() => {
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    $('endTitle').textContent = e.title; $('endText').textContent = e.text;
    $('endFound').textContent = `Endings found: ${save.endings.length} of 2`;
    $('ending').classList.remove('hidden');
  }, delay);
}

// ============================================================ voices of the house
let voiceT = 25, reactT = 0;
voices.playClip = (url, opts) => sound.playClip(url, opts.x, opts.y, opts.z, opts.volume ?? 0.9);
function showSub(text, label, where) {
  const el = $('voiceSub');
  el.innerHTML = `<span class="vtext">“${text}”</span><span class="vwho">${label}${where ? `, ${where}` : ''}</span>`;
  el.classList.add('show'); clearTimeout(showSub.t); showSub.t = setTimeout(() => el.classList.remove('show'), 1800 + text.length * 70);
}
// speak from a spot in the house; quieter with distance and through floors
function speakFrom(lines, src, room, memory = false) {
  if (!voices.enabled || state !== 'playing') return false;
  const d = Math.hypot(src.x - P.pos.x, src.z - P.pos.z, (fy(src.f) - P.y) * 1.5);
  const volume = memory ? 0.9 : clamp(1 - d / 26, 0.25, 0.9) * (src.f !== P.f ? 0.6 : 1);
  const here = room === roomAt(P.f, P.pos.x, P.pos.z) && src.f === P.f;
  const where = memory ? '' : here ? 'right beside you' : src.f !== P.f ? (src.f > P.f ? 'from upstairs' : 'from downstairs') : `from the ${room}`;
  const ok = voices.say(lines, { volume, where, x: src.x, y: fy(src.f) + 1.6, z: src.z, onLine: (t, label, w) => showSub(t, label, w) });
  if (ok && !voices.clips.size) sound.oneShot(src.x, fy(src.f) + 1.6, src.z, dd => sound.whisper(dd, 0.5));   // direction cue for synthetic voices
  return ok;
}
// a random spot in another room, close enough to overhear
function nearbySource(minD = 6, maxD = 18) {
  const myRoom = roomAt(P.f, P.pos.x, P.pos.z);
  for (let i = 0; i < 60; i++) {
    const f = Math.random() < 0.8 ? P.f : 1 - P.f, r = (Math.random() * ROWS) | 0, c = (Math.random() * COLS) | 0;
    if (f < 0 || f >= NF || !'.lxgwqhbv'.includes(ch(f, r, c)) || stairAt(r, c)) continue;
    const x = cx(c), z = cz(r), d = Math.hypot(x - P.pos.x, z - P.pos.z);
    const room = roomAt(f, x, z);
    if (d < minD || d > maxD || (room === myRoom && f === P.f)) continue;
    return { f, x, z, room };
  }
  return null;
}
function react(kind, close = false) {
  if (reactT > 0 || state !== 'playing') return;
  const line = REACT[kind][(Math.random() * REACT[kind].length) | 0];
  const src = close ? { f: P.f, x: P.pos.x + rnd(-1, 1), z: P.pos.z + rnd(-1, 1), room: roomAt(P.f, P.pos.x, P.pos.z) } : nearbySource(4, 14);
  if (src && speakFrom([line], src, src.room)) reactT = 14;
}
function updateVoices(dt) {
  reactT -= dt;
  if (!voices.enabled || voices.busy) return;
  voiceT -= dt;
  if (voiceT > 0) return;
  voiceT = rnd(32, 58);
  if (story.active && story.ch === 1 && story.t < 20) return;
  const src = nearbySource();
  if (!src) return;
  const herRoom = roomAt(L.f, L.pos.x, L.pos.z);
  const convo = CHATTER[(Math.random() * CHATTER.length) | 0].map(([who, text]) => [who, text.replace('{room}', herRoom)]);
  speakFrom(convo, src, src.room);
}

// ============================================================ other horrors that roam the house
// They rarely kill. They give you away: if they notice you, *she* knows where you are.
const ROAMER_TYPES = {
  physician: { model: 'r_doctor', height: 1.85, speed: 1.05, label: 'The Physician', dropBase: true },
  girl:      { model: 'r_girl', height: 1.15, speed: 4.2, label: 'The Girl' },
  crawler:   { model: 'r_crawler', maxDim: 1.7, speed: 0.75, label: 'The Crawler' },
  faceless:  { model: 'r_faceless', height: 2.25, speed: 0, label: 'The Faceless' },
};
const roamers = [];
function alertLady(x, z, f, why) {
  if (state !== 'playing' || (story.active && story.ch === 1) || f === CRYPT) return;
  L.lastKnown.set(x, fy(f), z); L.lastKnownF = f;
  if (L.state !== 'chase') { L.state = 'investigate'; L.path = pathTo(f, x, z); L.grace = 0; }
  lastHeard = { x: L.pos.x, z: L.pos.z, f: L.f, t: time };
  if (why) toast(why, 3, true);
}
function randomCell(f, minDist, maxDist = 999) {
  for (let i = 0; i < 80; i++) {
    const ff = f ?? ((Math.random() * 2) | 0), r = (Math.random() * ROWS) | 0, c = (Math.random() * COLS) | 0;
    if (!'.lxgwqhbv'.includes(ch(ff, r, c)) || stairAt(r, c) || (story.active && roomAt(ff, cx(c), cz(r)) === SAFE_ROOM.room)) continue;
    const d = Math.hypot(cx(c) - P.pos.x, cz(r) - P.pos.z) + (ff !== P.f ? 8 : 0);
    if (d < minDist || d > maxDist) continue;
    return [ff, r, c];
  }
  return null;
}
function spawnRoamer(kind) {
  const T = ROAMER_TYPES[kind], at = randomCell(null, 14) || [1, 2, 2];
  const R = { kind, T, f: at[0], pos: new THREE.Vector3(cx(at[2]), 0, cz(at[1])), y: fy(at[0]), facing: rnd(0, 6), path: [], mode: 'idle', t: rnd(5, 15), cool: 10, g: new THREE.Group(), seen: 0 };
  scene.add(R.g); roamers.push(R);
  loadProp(T.model).then(gltf => {
    const obj = SkeletonUtils.clone(gltf.scene), inner = new THREE.Group(); inner.add(obj); R.g.add(inner);
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    if (T.dropBase) {   // the model comes on a display plinth: remove flat, wide parts
      const drop = [];
      obj.traverse(o => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z; if (sy < 0.2 * Math.max(sx, sz)) drop.push(o); });
      drop.forEach(o => o.parent.remove(o));
    }
    if (gltf.animations.length) { R.mixer = new THREE.AnimationMixer(obj); R.action = R.mixer.clipAction(gltf.animations[0]); R.action.play(); R.mixer.update(0.4); }
    // measure the animated pose, then scale to a real size with the feet on the floor
    R.g.position.set(0, 0, 0); R.g.rotation.set(0, 0, 0); R.g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner, true), size = box.getSize(new THREE.Vector3());
    const s = T.height ? T.height / size.y : T.maxDim / Math.max(size.x, size.z);
    inner.scale.setScalar(s); R.g.updateMatrixWorld(true); box.setFromObject(inner, true);
    inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    R.inner = inner; R.ready = true;
    if (kind === 'girl' || kind === 'faceless') R.g.visible = false;
  }).catch(err => console.warn('roamer failed', kind, err));
  return R;
}
// can this roamer see you? (short range, needs a clear line, mostly in front of it)
function roamerSees(R, range, cone = 0.35) {
  if (P.hidden || playerSafe() || R.f !== P.f || Math.abs(R.y - P.y) > 1.6) return false;
  const dx = P.pos.x - R.pos.x, dz = P.pos.z - R.pos.z, d = Math.hypot(dx, dz);
  if (d > (P.light ? range : range * 0.6)) return false;
  if (d > 2 && (dx * Math.sin(R.facing) + dz * Math.cos(R.facing)) / d < cone) return false;
  return los(P.f, R.pos.x, R.pos.z, P.pos.x, P.pos.z);
}
function playerLooksAt(R) {
  if (R.f !== P.f || P.hidden) return false;
  const v = new THREE.Vector3(); camera.getWorldDirection(v);
  const to = new THREE.Vector3(R.pos.x - camera.position.x, R.y + 1.2 - camera.position.y, R.pos.z - camera.position.z);
  const d = to.length(); to.normalize();
  return v.dot(to) > 0.7 && d < 30 && los(P.f, P.pos.x, P.pos.z, R.pos.x, R.pos.z);
}
function roamerStep(R, tx, tz, speed, dt) {
  const dx = tx - R.pos.x, dz = tz - R.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-3) return 0;
  const s = Math.min(d, speed * dt);
  R.pos.x += dx / d * s; R.pos.z += dz / d * s;
  const want = Math.atan2(dx, dz), df = ((want - R.facing + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  R.facing += df * Math.min(1, dt * 5);
  const gnd = groundAt(R.pos.x, R.pos.z, R.f); R.y = gnd.y; R.f = gnd.f;
  return d - s;
}
function roamerFollow(R, speed, dt) {
  if (!R.path.length) return false;
  const [f, r, c] = R.path[0];
  if (ch(f, r, c) === 'D') {
    const d = doors.get(key(f, r, c));
    if (d && !d.open && !d.barred && !d.storyLocked && Math.hypot(d.x - R.pos.x, d.z - R.pos.z) < S * 0.95) { setDoor(d, true, R.pos); sound.doorCreakAt(d.x, fy(f) + 1.2, d.z, 0.35); }
    if (d && d.barred) { R.path = []; return false; }
  }
  if (roamerStep(R, cx(c), cz(r), speed, dt) < 0.1) R.path.shift();
  return true;
}
const roamerPath = (R, f, x, z) => bfs(nodeAt(R.pos.x, R.pos.z, R.f), nodeAt(x, z, f));
function placeRoamer(R, at) { R.f = at[0]; R.pos.set(cx(at[2]), 0, cz(at[1])); R.y = fy(at[0]); R.path = []; }

function updateRoamer(R, dt) {
  if (!R.ready) return;
  R.t -= dt; R.cool -= dt;
  const dP = Math.hypot(P.pos.x - R.pos.x, P.pos.z - R.pos.z) + (R.f !== P.f ? 10 : 0);
  let moving = 0;
  if (R.kind === 'physician') {
    // walks the halls with his lantern; if he spots you, he rings his bell
    if (R.mode === 'ring') { if (R.t <= 0) R.mode = 'idle'; R.facing = Math.atan2(P.pos.x - R.pos.x, P.pos.z - R.pos.z); }
    else {
      if (!R.path.length) { const at = randomCell(R.f, 4, 30); if (at) R.path = roamerPath(R, at[0], cx(at[2]), cz(at[1])); }
      moving = roamerFollow(R, R.T.speed, dt) ? R.T.speed : 0;
      if (R.cool <= 0 && roamerSees(R, 10)) {
        R.mode = 'ring'; R.t = 3; R.cool = 25;
        sound.oneShot(R.pos.x, R.y + 1.5, R.pos.z, d => sound.bell(d, 0.9));
        alertLady(P.pos.x, P.pos.z, P.f, 'The Physician rings his bell. She knows where you are!');
      }
    }
  } else if (R.kind === 'girl') {
    // she appears at the edge of your light, giggles, and runs; get too close and she screams
    if (R.mode === 'idle' && R.t <= 0) {
      const at = randomCell(P.f, 7, 15);
      if (at && los(P.f, P.pos.x, P.pos.z, cx(at[2]), cz(at[1]))) {
        placeRoamer(R, at); R.g.visible = true; R.mode = 'watch'; R.t = rnd(3, 5);
        sound.oneShot(R.pos.x, R.y + 1, R.pos.z, d => sound.giggle(d, 0.7));
      } else R.t = 2;
    } else if (R.mode === 'watch') {
      R.facing = Math.atan2(P.pos.x - R.pos.x, P.pos.z - R.pos.z);
      if (dP < 2.2) {
        R.mode = 'flee'; R.t = 1.4;
        sound.oneShot(R.pos.x, R.y + 1, R.pos.z, d => sound.scream(0.6, d, 0.9));
        alertLady(P.pos.x, P.pos.z, P.f, 'The Girl screams! She gives you away.');
      } else if (dP < 5 || R.t <= 0) { R.mode = 'flee'; R.t = 1.4; sound.oneShot(R.pos.x, R.y + 1, R.pos.z, d => sound.giggle(d, 0.5)); }
    } else if (R.mode === 'flee') {
      const ax = R.pos.x - P.pos.x, az = R.pos.z - P.pos.z, n = Math.hypot(ax, az) || 1;
      const nx = R.pos.x + ax / n * 2, nz = R.pos.z + az / n * 2;
      if (!blocksSight(R.f, ...cellOf(nx, nz))) moving = R.T.speed, roamerStep(R, nx, nz, R.T.speed, dt);
      if (R.t <= 0) { R.mode = 'idle'; R.g.visible = false; R.t = rnd(35, 70); }
    }
  } else if (R.kind === 'crawler') {
    // drags itself through the dark; if it reaches you it holds on and wails
    if (R.mode === 'grab') {
      if (R.t <= 0) { R.mode = 'idle'; const at = randomCell(R.f, 16); if (at) placeRoamer(R, at); R.cool = 30; }
    } else {
      if (R.cool <= 0 && dP < 5 && R.f === P.f && !P.hidden && !playerSafe()) {
        if (R.t <= 0) { R.path = roamerPath(R, P.f, P.pos.x, P.pos.z); R.t = 0.6; }
      } else if (!R.path.length) { const at = randomCell(R.f, 3, 18); if (at) R.path = roamerPath(R, at[0], cx(at[2]), cz(at[1])); }
      moving = roamerFollow(R, R.T.speed, dt) ? R.T.speed : 0;
      if (R.cool <= 0 && dP < 0.9 && !P.hidden && !playerSafe()) {
        R.mode = 'grab'; R.t = 2.6; P.grabbed = 2.4;
        sound.oneShot(R.pos.x, R.y + 0.5, R.pos.z, d => sound.wail(d, 0.9));
        alertLady(P.pos.x, P.pos.z, P.f, 'Something has your ankle! It wails for her…');
      }
    }
  } else if (R.kind === 'faceless') {
    // never moves while you look at it; look away and it is closer
    if (R.mode === 'idle' && R.t <= 0) { const at = randomCell(P.f, 10, 20); if (at) { placeRoamer(R, at); R.g.visible = true; R.mode = 'stalk'; R.t = 4; } else R.t = 3; }
    else if (R.mode === 'stalk') {
      R.facing = Math.atan2(P.pos.x - R.pos.x, P.pos.z - R.pos.z);
      const watched = playerLooksAt(R);
      if (watched) R.seen += dt;
      if (!watched && R.t <= 0 && R.f === P.f) {
        R.t = rnd(3, 5);
        // jump to a spot on its route that is genuinely closer to you (but never right next to you)
        const path = roamerPath(R, P.f, P.pos.x, P.pos.z), d0 = Math.hypot(P.pos.x - R.pos.x, P.pos.z - R.pos.z);
        const hop = path.find(([pf, pr, pc]) => { const dd = Math.hypot(cx(pc) - P.pos.x, cz(pr) - P.pos.z); return pf === P.f && dd <= d0 - 2.5 && dd >= 1.6; });
        if (hop) { R.pos.set(cx(hop[2]), 0, cz(hop[1])); const gnd = groundAt(R.pos.x, R.pos.z, R.f); R.y = gnd.y; R.f = gnd.f; }
      }
      if (dP < 1.8 && watched) {
        sound.oneShot(R.pos.x, R.y + 1.6, R.pos.z, d => sound.hiss(d));
        toast('It was right in front of you…', 2.5, true);
        if (Math.random() < 0.35) alertLady(P.pos.x, P.pos.z, P.f);
        R.g.visible = false; R.mode = 'idle'; R.t = rnd(30, 60); R.seen = 0;
      }
      if (R.seen > 12 || R.f !== P.f) { R.g.visible = false; R.mode = 'idle'; R.t = rnd(20, 45); R.seen = 0; }
    }
  }
  R.g.position.set(R.pos.x, R.y, R.pos.z); R.g.rotation.y = R.facing;
  if (R.mixer) { R.action.timeScale = R.kind === 'faceless' ? 0 : R.kind === 'girl' ? (moving ? 1.6 : 0.35) : moving ? 1 : 0.15; R.mixer.update(dt); }
}
function updateRoamers(dt) {
  if (story.active && story.ch < 2) { roamers.forEach(R => { R.g.visible = false; }); return; }
  for (const R of roamers) {
    if (R.kind !== 'girl' && R.kind !== 'faceless' && R.ready) R.g.visible = true;
    updateRoamer(R, dt);
  }
}
['physician', 'girl', 'crawler', 'faceless'].forEach(spawnRoamer);

function hide(w) {
  const caught = L.state === 'chase' && time - L.lastSeen < 1.0 && ladyDist() < 12;
  P.hidden = { w, caught, lightWas: P.light };
  P.light = false; flashlight.visible = false;
  P.yaw = Math.atan2(-w.dc, -w.dr) + Math.PI; P.pitch = 0;
  sound.creak(0.2); makeNoise(w.x, w.z, 2.5, 'hide', w.f);
  $('hideOverlay').classList.remove('hidden');
  toast(caught ? '…she saw you get in.' : 'Hold your breath.', 2.5);
  if (!caught && Math.random() < 0.45) setTimeout(() => P.hidden && react('hide', true), 1800);
}
function unhide() {
  const w = P.hidden.w;
  P.pos.set(w.x + w.dc * 1.15, 0, w.z + w.dr * 1.15); P.f = w.f; P.y = fy(w.f); resolve(P.pos, 0.32, P.f);
  P.light = P.hidden.lightWas; flashlight.visible = P.light;
  P.hidden = null; sound.creak(0.25); makeNoise(w.x, w.z, 4, 'hide', w.f);
  $('hideOverlay').classList.add('hidden');
}

// ============================================================ noise / AI
function playPiano(pi, deliberate) {
  if (time - pi.last < 2.5) return;
  pi.last = time;
  if (!pi.panner) pi.panner = sound.panner(pi.x, pi.y + 1, pi.z);
  sound.piano(pi.panner, deliberate ? 0.7 : 0.45);
  makeNoise(pi.x, pi.z, deliberate ? 22 : 16, 'piano', pi.f);
  if (!deliberate) toast('You bumped the piano!', 2, true);
}

const safeDoor = doors.get(key(...SAFE_ROOM.door)) || null;
const inChapel = () => roomAt(P.f, P.pos.x, P.pos.z) === SAFE_ROOM.room && !stairAt(...cellOf(P.pos.x, P.pos.z));
const playerSafe = () => !!(safeDoor && safeDoor.barred && inChapel());
// she reaches the bolted door, pounds on it for a while, then gives up
function besiege(dt, speed) {
  const [f, r, c] = SAFE_ROOM.door, d = safeDoor, ox = cx(c) - (d.dir === 'v' ? 1 : 0) * 1.7, oz = cz(r) - (d.dir === 'h' ? 1 : 0) * 1.7;   // just outside, in the next room
  if (Math.hypot(ox - L.pos.x, oz - L.pos.z) > 0.5 || L.f !== f) {
    L.repath -= dt; if (L.repath <= 0 || !L.path.length) { L.path = pathTo(f, ox, oz); L.repath = 0.6; }
    if (!followPath(speed, dt) && L.f === f) stepToward(ox, oz, speed, dt, true);
    return;
  }
  L.pound = (L.pound || 0) + dt; L.poundBeat = (L.poundBeat || 0) - dt;
  L.facing = Math.atan2(d.x - L.pos.x, d.z - L.pos.z);
  if (L.poundBeat <= 0) { L.poundBeat = rnd(0.5, 1.1); sound.knock(d.x, fy(f) + 1.3, d.z); d.pivot.rotation.y = rnd(-0.03, 0.03); if (Math.random() < 0.3) sound.hiss(); }
  if (L.pound > 8) { L.pound = 0; L.state = 'wander'; L.path = []; L.grace = 6; toast('The pounding stops… for now.', 3); }
  else if (L.pound < dt * 1.5) toast('She is pounding on the door!', 2.5, true);
}

function makeNoise(x, z, radius, kind, f = P.f) {
  if (story.active && story.ch === 1) { if (kind !== 'lure' && kind !== 'world' && kind !== 'throw') P.noise = Math.max(P.noise, clamp(radius / 18, 0, 1)); return; }
  if (playerSafe() && kind !== 'lure' && kind !== 'world' && kind !== 'throw') radius *= 0.35;   // the chapel muffles you
  if (kind !== 'lure' && kind !== 'world' && kind !== 'throw') P.noise = Math.max(P.noise, clamp(radius / 18, 0, 1));
  if (state !== 'playing' || f === CRYPT) return;   // the earth swallows every sound down there
  const d = Math.hypot(x - L.pos.x, z - L.pos.z, fy(f) - L.y);
  // sound carries through floors, but much weaker
  const eff = f !== L.f ? radius * 0.45 : los(f, L.pos.x, L.pos.z, x, z) ? radius : radius * 0.65;
  if (d > eff) return;
  L.lastKnown.set(x, fy(f), z); L.lastKnownF = f;
  if (L.state !== 'chase') {
    L.state = 'investigate'; L.path = pathTo(f, x, z); L.grace = 0;
    if (Math.random() < 0.6) sound.hiss(); else sound.moan();
    lastHeard = { x: L.pos.x, z: L.pos.z, f: L.f, t: time };
    if (kind === 'lure') toast('…she heard the music.', 2, true);
    else if (kind === 'world') { /* she goes to check on it */ }
    else if (radius >= 6) toast(f !== L.f ? (L.f > f ? '…something stirs upstairs.' : '…something stirs downstairs.') : '…she heard that.', 2, true);
    if (radius >= 13 && kind !== 'lure' && kind !== 'world' && kind !== 'throw' && Math.random() < 0.3) setTimeout(() => react('noise'), 900);
  }
}

const pathTo = (f, x, z) => bfs(nodeAt(L.pos.x, L.pos.z, L.f), nodeAt(x, z, f));

function canSeePlayer() {
  if (P.hidden || P.f !== L.f || Math.abs(P.y - L.y) > 1.6) return false;
  let range = P.light ? 15 : 8.5;
  if (P.crouch) range *= 0.75;
  const sees = (px, pz, rng) => {
    const dx = px - L.pos.x, dz = pz - L.pos.z, d = Math.hypot(dx, dz);
    if (d > rng) return false;
    const dot = (dx * Math.sin(L.facing) + dz * Math.cos(L.facing)) / (d || 1);
    let lit = false;
    if (P.light && d < 13) {
      const v = new THREE.Vector3(); camera.getWorldDirection(v);
      const to = new THREE.Vector3(L.pos.x - px, L.y + 1.5 - camera.position.y, L.pos.z - pz).normalize();
      lit = v.dot(to) > 0.92;
    }
    if (d > 2.8 && dot < 0.3 && !lit) return false;
    return los(P.f, L.pos.x, L.pos.z, px, pz);
  };
  if (sees(P.pos.x, P.pos.z, range)) return true;
  if (Math.abs(P.leanOff) > 0.2) {
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    return sees(P.pos.x + rx * P.leanOff, P.pos.z + rz * P.leanOff, range * 0.6);
  }
  return false;
}

function pickWander() {
  for (let i = 0; i < 40; i++) {
    let f, r, c;
    if (Math.random() < 0.4) { const [pr, pc] = cellOf(P.pos.x, P.pos.z); f = P.f; r = pr + ((Math.random() * 11) | 0) - 5; c = pc + ((Math.random() * 11) | 0) - 5; }
    else { f = (Math.random() * 2) | 0; r = (Math.random() * ROWS) | 0; c = (Math.random() * COLS) | 0; }
    if (!ladyPassable(f, r, c) || ch(f, r, c) === 'D' || stairAt(r, c)) continue;
    const p = pathTo(f, cx(c), cz(r));
    if (p.length > 3) return p;
  }
  return [];
}

function startChase() {
  L.state = 'chase'; runSeen++;
  sound.scream(0.75); sound.stinger();
  toast('RUN!', 1.5, true);
  if (Math.random() < 0.5) setTimeout(() => react('chase'), 700);
}

function ladyGround() {
  const g = groundAt(L.pos.x, L.pos.z, L.f);
  L.y = g.y; L.f = g.f;
}

function stepToward(tx, tz, speed, dt, direct = false) {
  const dx = tx - L.pos.x, dz = tz - L.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-4) return 0;
  const s = Math.min(d, speed * dt);
  const nx = L.pos.x + dx / d * s, nz = L.pos.z + dz / d * s;
  // when charging straight at you, never cut sideways onto a staircase
  if (direct && stairAt(...cellOf(nx, nz)) && !stairAt(...cellOf(L.pos.x, L.pos.z))) return d;
  L.pos.x = nx; L.pos.z = nz;
  const want = Math.atan2(dx, dz);
  const df = ((want - L.facing + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  L.facing += df * Math.min(1, dt * 6);
  L.stepAcc += s;
  ladyGround();
  return d - s;
}

function followPath(speed, dt) {
  if (!L.path.length) return false;
  const [f, r, c] = L.path[0];
  if (ch(f, r, c) === 'D') {
    const d = doors.get(key(f, r, c));
    if (d.barred) { L.path = []; return false; }
    if (!d.open && !d.storyLocked && Math.hypot(d.x - L.pos.x, d.z - L.pos.z) < S * 0.95) {   // a locked door doesn't stop a ghost
      setDoor(d, true, L.pos); sound.doorCreakAt(d.x, fy(f) + 1.2, d.z, 0.6);
    }
  }
  if (stepToward(cx(c), cz(r), speed, dt) < 0.1) L.path.shift();
  return true;
}

// now and then she climbs the walls and crawls upside down along the ceiling
function updateCeiling(dt, dist) {
  L.ceil = L.ceil || 0;
  L.ceilT = (L.ceilT ?? rnd(12, 25)) - dt;
  const onStairs = !!stairAt(...cellOf(L.pos.x, L.pos.z));
  if (L.ceilT <= 0) {
    if (L.onCeil) { L.onCeil = false; L.ceilT = rnd(15, 35); }
    else if (!onStairs && Math.random() < (L.state === 'chase' ? 0.4 : 0.65)) {
      L.onCeil = true; L.ceilT = rnd(7, 14);
      sound.oneShot(L.pos.x, L.y + 2, L.pos.z, d => sound.creak(0.45, d, true));
      if (dist < 12 && L.f === P.f) setTimeout(() => state === 'playing' && toast('…something is scratching across the ceiling.', 2.5, true), 400);
    } else L.ceilT = rnd(8, 15);
  }
  if (onStairs) L.onCeil = false;                       // no ceiling over the stairwell
  if (L.onCeil && L.state === 'chase' && dist < 2.6 && L.f === P.f) {
    L.onCeil = false; L.ceilT = rnd(15, 30);           // she drops down right in front of you
    sound.hiss(); toast('She drops from the ceiling!', 1.5, true);
  }
  L.ceil += ((L.onCeil ? 1 : 0) - L.ceil) * Math.min(1, dt * (L.onCeil ? 2.2 : 7));
}

function updateLady(dt) {
  if (L.grace > 0) L.grace -= dt;
  const sees = L.grace <= 0 && canSeePlayer();
  if (sees) {
    if (L.state !== 'chase') startChase();
    L.lastSeen = time; L.lastKnown.copy(P.pos); L.lastKnownF = P.f;
  }
  const dist = ladyDist();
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
      speed = (3.15 + 0.25 * P.keys) * (story.active ? story.speedMul : 1);
      L.burstT = (L.burstT ?? rnd(2, 4)) - dt;
      if (L.burstT <= 0) { L.burstT = rnd(2.5, 5); L.burst = Math.random() < 0.7 ? 0.55 : -0.4; if (L.burst > 0 && ladyDist() < 16) sound.hiss(); }
      if (L.burst > 0) { L.burst -= dt; speed *= 1.8; }        // a sudden lunge
      else if (L.burst < 0) { L.burst += dt; speed *= 0.15; }  // she freezes, twitching
      if (playerSafe()) { besiege(dt, speed); break; }
      const since = time - L.lastSeen;
      if (P.hidden) {
        if (P.hidden.caught) {
          const w = P.hidden.w, fx = w.x + w.dc * 1.0, fz = w.z + w.dr * 1.0;
          L.repath -= dt; if (L.repath <= 0) { L.path = pathTo(w.f, fx, fz); L.repath = 0.5; }
          if (!followPath(speed, dt)) stepToward(fx, fz, speed, dt, true);
          if (L.f === w.f && Math.hypot(fx - L.pos.x, fz - L.pos.z) < 0.6) { L.facing = Math.atan2(w.x - L.pos.x, w.z - L.pos.z); caught(); return; }
        } else { L.state = 'investigate'; L.path = pathTo(L.lastKnownF, L.lastKnown.x, L.lastKnown.z); }
      } else if (sees && dist < 7) {
        if (stepToward(P.pos.x, P.pos.z, speed, dt, true) > 0 && !L.path.length) L.path = pathTo(P.f, P.pos.x, P.pos.z);
        else L.path = [];
      } else if (since < 2.5) {
        L.repath -= dt; if (L.repath <= 0 || !L.path.length) { L.path = pathTo(P.f, P.pos.x, P.pos.z); L.repath = 0.35; }
        if (!followPath(speed, dt)) stepToward(P.pos.x, P.pos.z, speed, dt, true);
      } else {
        L.state = 'investigate'; L.path = pathTo(L.lastKnownF, L.lastKnown.x, L.lastKnown.z);
        toast('You lost her… for now.', 2);
        if (Math.random() < 0.6) setTimeout(() => react('lost'), 1500);
      }
      L.voiceT -= dt;
      if (L.voiceT <= 0) { sound.hiss(); L.voiceT = rnd(1.2, 2.2); }
      break;
    }
  }
  if (L.state !== 'chase') {
    L.voiceT -= dt;
    if (L.voiceT <= 0) {
      const r = Math.random();
      if (r < 0.35) sound.hum(); else if (r < 0.7) sound.whisper(); else sound.moan();
      if (ladyDist() < 22) lastHeard = { x: L.pos.x, z: L.pos.z, f: L.f, t: time };
      L.voiceT = rnd(6, 12);
    }
  }
  updateCeiling(dt, dist);
  if (L.stepAcc > (L.state === 'chase' ? 0.9 : 0.7)) {
    L.stepAcc = 0;
    if (L.ceil > 0.5) sound.crunch(0.18, sound.ladyP); else sound.shuffle(L.state === 'chase' ? 0.45 : 0.25);
  }
  if (!P.hidden && L.ceil < 0.3 && L.f === P.f && Math.abs(L.y - P.y) < 1 && Math.hypot(P.pos.x - L.pos.x, P.pos.z - L.pos.z) < 0.95 && L.grace <= 0) caught();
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
    case 'door':
      if (f.door.storyLocked) return story.items.has('nkey') ? `[${k}] Unlock with the nursery key` : 'Locked';
      if (f.door === safeDoor && inChapel()) return f.door.open ? `[${k}] Close and bolt the door (safe room)` : (listening ? '' : `[${k}] Unbolt and open  ·  hold to listen`);
      if (f.door === safeDoor && f.door.barred) return 'Bolted from the inside';
      return f.door.open ? `[${k}] Close door` : (listening ? '' : `[${k}] Open door  ·  hold to listen`);
    case 'pickup': return f.pk.kind === 'battery' ? `[${k}] Take battery` : `[${k}] Pick up ${ITEM_NAMES[f.pk.kind]}${P.holding ? ' (swap)' : ''}`;
    case 'key': return `[${k}] Take key`;
    case 'wardrobe': return `[${k}] Hide in ${f.w.closet ? 'closet' : 'wardrobe'}`;
    case 'unhide': return `[${k}] Leave wardrobe`;
    case 'piano': return `[${k}] Play the piano (very loud)`;
    case 'lure': return time < f.lu.until ? 'Playing…' : `[${k}] Wind up the ${f.lu.kind} (lures her here)`;
    case 'phone': return f.ph.ringing > 0 ? `[${k}] Answer the phone!` : `[${k}] Telephone`;
    case 'exit':
      if (story.active) return story.ch >= 5 ? `[${k}] Run out into the night` : 'Front door (locked)';
      return P.keys >= KEYS_NEEDED ? `[${k}] Unlock and escape` : `[${k}] Front door (${P.keys}/${KEYS_NEEDED} keys)`;
    case 'story': return f.it.kind === 'note' ? `[${k}] Read: ${f.it.title}` : `[${k}] Take ${f.it.title}`;
    case 'passage': return f.end.open ? `[${k}] ${f.end.goLabel}` : `[${k}] ${f.end.openLabel}`;
    case 'circle': return story.active ? (story.items.has('locket') ? `[${k}] Lay the locket in the circle` : 'A circle of salt and candles') : '';
  }
  return '';
}

// ============================================================ end states
function repelWithCharm() {
  P.charm = false; save.items.charm = Math.max(0, owned('charm') - 1); persist();
  sound.charm(); sound.scream(0.6);
  const fl = $('flash'); fl.classList.remove('on'); fl.classList.add('holy'); setTimeout(() => fl.classList.remove('holy'), 900);
  if (P.hidden) unhide();
  // she vanishes somewhere far away and needs a moment
  for (let i = 0; i < 200; i++) {
    const f = (Math.random() * 2) | 0, r = (Math.random() * ROWS) | 0, c = (Math.random() * COLS) | 0;
    if (!ladyPassable(f, r, c) || stairAt(r, c) || ch(f, r, c) === 'D') continue;
    if (Math.hypot(cx(c) - P.pos.x, cz(r) - P.pos.z) + Math.abs(f - P.f) * 10 < 25) continue;
    L.pos.set(cx(c), 0, cz(r)); L.f = f; L.y = fy(f); break;
  }
  L.state = 'wander'; L.path = []; L.grace = 8;
  toast('The charm shatters! She shrieks and vanishes.', 3.5, true);
}
function caught() {
  if (state !== 'playing') return;
  if (P.charm) { repelWithCharm(); return; }
  voices.cancel();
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
    $('deadStory').textContent = story.active ? `Your story continues from Chapter ${ROMAN[story.ch - 1]}.` : '';
  }, 1900);
}

// you made it out through the gate
function win() {
  if (state === 'won') return;
  state = 'won';
  const bonus = 30 + Math.max(0, 20 - Math.floor((time - startTime) / 30));   // faster escapes pay more
  addCoins(bonus); $('wonCoins').textContent = bonus;
  if (document.pointerLockElement) document.exitPointerLock();
  if (story.active) { showEnding('alone', 2600); return; }
  setTimeout(() => {
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    $('won').classList.remove('hidden'); $('wonTime').textContent = fmtTime(time - startTime);
    showSubmit(time - startTime);
  }, 2600);
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ============================================================ main loop
const clock = new THREE.Clock();
const fwd = new THREE.Vector3();
let hbT = 0, ambT = 15;
const storm = { next: 9999, t: -1 };

function pointBlocked(f, x, z, rad) {
  const [r0, c0] = cellOf(x, z);
  for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) for (const b of cellBoxes(f, r, c)) {
    const qx = clamp(x, b[0], b[1]), qz = clamp(z, b[2], b[3]);
    if ((x - qx) ** 2 + (z - qz) ** 2 < rad * rad) return true;
  }
  return false;
}

function updateBattery(dt) {
  if (!P.light || P.hidden) return;
  P.battery = Math.max(0, P.battery - dt / P.batLife);
  if (P.battery < 0.2 && !P.batteryWarned) { P.batteryWarned = true; toast('Your flashlight is fading… find a battery.', 3, true); }
  if (P.battery <= 0) { P.light = false; flashlight.visible = false; sound.click(); toast('The flashlight dies. Darkness.', 3, true); }
}

function updatePlayer(dt) {
  if (useHold && !listening && time - useHold.t > 0.35) startListening(useHold.door);
  updateBattery(dt);
  if (P.hidden) {
    const w = P.hidden.w;
    camera.position.set(w.x + w.dc * 0.15, fy(w.f) + 1.55, w.z + w.dr * 0.15);
    camera.rotation.set(P.pitch, P.yaw, 0);
    return;
  }
  let mx = 0, mz = 0;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) mz -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) mz += 1;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) mx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) mx += 1;
  mx += touch.mx; mz += touch.my;
  if (P.grabbed > 0) { P.grabbed -= dt; mx = mz = 0; }   // the crawler has you
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const moving = len > 0.1;
  const wantsRun = (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || touch.run) && moving && P.stamina > 0.05;
  const running = wantsRun && !P.crouch;
  if (running) P.stamina = Math.max(0, P.stamina - dt * P.stamDrain);
  else P.stamina = Math.min(1, P.stamina + dt * (moving ? 0.1 : 0.18) * P.stamRegen);
  const speed = P.crouch ? 1.3 : running ? 4.6 : 2.5;
  const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
  const vx = (mx * cos + mz * sin) * speed, vz = (-mx * sin + mz * cos) * speed;
  const ox = P.pos.x, oz = P.pos.z;
  P.pos.x += vx * dt; P.pos.z += vz * dt;
  resolve(P.pos, 0.32, P.f);
  const g = groundAt(P.pos.x, P.pos.z, P.f);
  const onStairs = !!stairAt(...cellOf(P.pos.x, P.pos.z));
  if (g.f !== P.f) toast(FLOORS[g.f].name, 1.5);
  P.y = g.y; P.f = g.f;
  const moved = Math.hypot(P.pos.x - ox, P.pos.z - oz);
  if (listening && (moved > 0.02 || listening.open)) stopListening();
  const [r, c] = cellOf(P.pos.x, P.pos.z), cell = onStairs ? '^' : ch(P.f, r, c);

  // footsteps (stairs creak a little; puddles splash)
  P.stepAcc += moved;
  const stride = P.crouch ? 0.9 : running ? 1.9 : 1.35;
  if (P.stepAcc > stride) {
    P.stepAcc = 0;
    const wet = cell === 'w';
    if (wet) { sound.splash(P.crouch ? 0.12 : running ? 0.55 : 0.35); makeNoise(P.pos.x, P.pos.z, P.crouch ? 3 : running ? 15 : 8); }
    else if (P.crouch) { sound.footstep(0.06); P.noise = Math.max(P.noise, 0.05); }
    else if (running) { sound.footstep(0.6 * P.quiet); makeNoise(P.pos.x, P.pos.z, (onStairs ? 17 : 15) * (P.quiet < 1 ? 0.75 : 1)); }
    else { sound.footstep(0.28 * P.quiet); makeNoise(P.pos.x, P.pos.z, 5 * P.quiet); }
    if (onStairs && !P.crouch && Math.random() < 0.3) { sound.creak(0.25); makeNoise(P.pos.x, P.pos.z, 8); }
    if (cell === ':' || cell === 'G') sound.crunch(P.crouch ? 0.05 : running ? 0.3 : 0.16);   // gravel underfoot
  }
  const k = key(P.f, r, c);
  if (k !== P.cell) {
    P.cell = k;
    if (cell === 'x' || cell === '=') { sound.creak(P.crouch ? 0.2 : 0.5); makeNoise(P.pos.x, P.pos.z, P.crouch ? 4 : 10); }
    if (cell === 'g') { sound.crunch(P.crouch ? 0.15 : 0.45); makeNoise(P.pos.x, P.pos.z, P.crouch ? 3 : 9); }
    if (cell === 'w') { sound.splash(P.crouch ? 0.1 : 0.35); makeNoise(P.pos.x, P.pos.z, P.crouch ? 2 : 7); }
  } else if (cell === 'g' && moved > 0 && Math.random() < dt * (P.crouch ? 0.6 : 3)) {
    sound.crunch(P.crouch ? 0.08 : 0.25); makeNoise(P.pos.x, P.pos.z, P.crouch ? 2 : 6);
  }
  // bottles: kicked unless you sneak past
  for (const b of bottles) {
    if (b.kicked || !near(b, 0.6)) continue;
    if (P.crouch) { if (!b.warned) { b.warned = true; sound.clatter(0.12); makeNoise(b.x, b.z, 3); toast('Careful… bottles.', 2); } continue; }
    b.kicked = true; sound.clatter(running ? 0.9 : 0.6); makeNoise(b.x, b.z, running ? 18 : 13);
    const dir = Math.atan2(vz, vx);
    b.items.forEach(it => { const a = dir + rnd(-0.8, 0.8), sp = rnd(1.5, 3.5) * (running ? 1.5 : 1); it.vx = Math.cos(a) * sp; it.vz = Math.sin(a) * sp; it.spin = rnd(-12, 12); it.obj.rotation.z = Math.PI / 2; it.obj.position.y = fy(b.f) + 0.04; });
  }
  if (running) for (const pi of pianos) if (near(pi, 1.25)) playPiano(pi, false);
  for (const v of vases) if (!v.broken && near(v, 0.55)) { breakVase(v); sound.crash(); makeNoise(v.x, v.z, 22); }
  // armour: brush past it and it comes crashing
  for (const a of armors) {
    if (time - a.last < 4 || P.crouch || !near(a, running ? 1.15 : 0.92)) continue;
    a.last = time; a.wob = 1;
    if (!a.panner) a.panner = sound.panner(a.x, a.y + 1.2, a.z);
    sound.armor(a.panner, running ? 1 : 0.75); makeNoise(a.x, a.z, running ? 20 : 16, 'armor', a.f);
    toast('You knocked the armour!', 2, true);
  }
  // wind chimes: duck (sneak) to pass under them silently
  for (const h of chimes) {
    if (!near(h, 0.8)) continue;
    if (P.crouch) { if (!h.warned) { h.warned = true; toast('You duck under the chimes…', 2); } continue; }
    if (time - h.last < 2.5) continue;
    h.last = time; h.swing = 1;
    if (!h.panner) h.panner = sound.panner(h.x, h.y + 2, h.z);
    sound.chimes(h.panner, 0.6); makeNoise(h.x, h.z, 11, 'chimes', h.f);
    if (!h.warned) { h.warned = true; toast('Wind chimes! Sneak to duck under them.', 2.5, true); }
  }
  // coins: walk over them
  for (const cn of coins) {
    if (cn.taken || !near(cn, 0.7)) continue;
    cn.taken = true; scene.remove(cn.g); sound.coin(); addCoins(1);
  }
  // squeaky toys
  for (const t of toys) {
    if (time - t.last < 1.5 || !near(t, 0.5)) continue;
    t.last = time; sound.squeak(P.crouch ? 0.25 : 0.55); makeNoise(t.x, t.z, P.crouch ? 5 : 11);
    const a = Math.atan2(t.z - P.pos.z, t.x - P.pos.x); t.x += Math.cos(a) * 0.35; t.z += Math.sin(a) * 0.35;
    t.obj.position.x = t.x; t.obj.position.z = t.z; t.obj.rotation.y += rnd(-1, 1);
  }

  const eyeT = P.crouch ? 1.0 : 1.65; P.eye += (eyeT - P.eye) * Math.min(1, dt * 8);
  if (moving) P.bob += moved * (running ? 4.2 : 5.2);
  const bobA = running ? 0.06 : P.crouch ? 0.015 : 0.035;
  // peek: lean the head sideways, but never into a wall
  const leanT = (keysDown.has('KeyR') ? 1 : 0) - (keysDown.has('KeyQ') ? 1 : 0);
  P.lean += (leanT - P.lean) * Math.min(1, dt * 8);
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  let amt = P.lean * 0.55;
  for (let i = 0; i < 6 && Math.abs(amt) > 0.01; i++) { if (!pointBlocked(P.f, P.pos.x + rx * amt, P.pos.z + rz * amt, 0.14)) break; amt *= 0.6; }
  P.leanOff = amt;
  camera.position.set(P.pos.x + rx * amt, P.y + P.eye + Math.sin(P.bob) * bobA - Math.abs(amt) * 0.12, P.pos.z + rz * amt);
  camera.rotation.set(P.pitch, P.yaw, Math.sin(P.bob * 0.5) * bobA * 0.25 - amt * 0.35);
}

let lightSortT = 0, activeLamps = [];
function updateWorld(dt) {
  updatePassages(dt);
  updateHorror(dt);
  for (const d of doors.values()) { d.angle += (d.target - d.angle) * Math.min(1, dt * 5); d.pivot.rotation.y = d.angle; }
  for (const b of bottles) if (b.kicked) for (const it of b.items) {
    if (Math.abs(it.vx) + Math.abs(it.vz) < 0.01) continue;
    const p = it.obj.position; p.x += it.vx * dt; p.z += it.vz * dt;
    const [r, c] = cellOf(p.x, p.z);
    if (cellBoxes(b.f, r, c).some(bb => p.x > bb[0] && p.x < bb[1] && p.z > bb[2] && p.z < bb[3])) { p.x -= it.vx * dt * 2; p.z -= it.vz * dt * 2; it.vx *= -0.4; it.vz *= -0.4; }
    it.vx *= 1 - dt * 1.8; it.vz *= 1 - dt * 1.8; it.obj.rotation.y += it.spin * dt; it.spin *= 1 - dt * 1.8;
  }
  for (const lu of lures) if (time < lu.until) {
    lu.spin.rotation.y += dt * 3.5;
    lu.pulse -= dt; if (lu.pulse <= 0) { lu.pulse = 1; makeNoise(lu.x, lu.z, lu.radius, 'lure', lu.f); }
  }
  for (const cl of clocks) {
    cl.pend.rotation.z = Math.sin(time * 2.2) * 0.15;
    cl.hand.rotation.z = -time * 0.02;
    if (state !== 'playing') continue;
    cl.next -= dt;
    if (cl.next <= 0) {
      cl.next = rnd(70, 130);
      if (!cl.panner) cl.panner = sound.panner(cl.x, cl.y + 2, cl.z);
      sound.clockChime(cl.panner, 3);
      makeNoise(cl.x, cl.z, 12, 'world', cl.f);
    }
  }
  // telephones ring out of nowhere and draw her to them
  for (const ph of phones) {
    if (state !== 'playing') break;
    if (ph.ringing > 0) {
      ph.ringing -= dt; ph.ringT -= dt; ph.pulse -= dt;
      ph.handset.position.y = 0.93 + (Math.sin(time * 60) > 0 ? 0.004 : 0);
      if (ph.ringT <= 0) { ph.ringT = 3; if (!ph.panner) ph.panner = sound.panner(ph.x, ph.y + 1, ph.z); sound.phoneRing(ph.panner); }
      if (ph.pulse <= 0) { ph.pulse = 1; makeNoise(ph.x, ph.z, 30, 'world', ph.f); }
      if (ph.ringing <= 0) ph.next = rnd(90, 160);
    } else {
      ph.next -= dt;
      if (ph.next <= 0) {
        ph.ringing = 15; ph.ringT = 0; ph.pulse = 0;
        if (Math.hypot(ph.x - P.pos.x, ph.z - P.pos.z) < 25) toast(ph.f === P.f ? 'A telephone is ringing… she will come to answer it.' : `A telephone is ringing ${ph.f > P.f ? 'upstairs' : 'downstairs'}…`, 3);
      }
    }
  }
  for (const a of armors) { a.wob *= 1 - dt * 1.5; a.body.rotation.z = Math.sin(time * 18) * 0.12 * a.wob; a.body.rotation.x = Math.cos(time * 14) * 0.06 * a.wob; }
  for (const h of chimes) { h.swing *= 1 - dt * 0.8; h.tubes.forEach((t, i) => { t.rotation.x = Math.sin(time * 6 + i) * 0.35 * h.swing; t.rotation.z = Math.cos(time * 5 + i * 2) * 0.35 * h.swing; }); }
  updateProjectiles(dt);
  updateProps(dt);
  for (const cn of coins) if (!cn.taken) { cn.g.rotation.y += dt * 2.5; cn.g.position.y = fy(cn.f) + 0.3 + Math.sin(time * 2.5 + cn.x) * 0.04; }
  for (const pk of pickups) if (!pk.taken && pk.kind === 'battery') pk.g.rotation.y += dt * 1.2;
  for (const kk of keyItems) if (!kk.taken) { kk.g.rotation.y += dt * 1.5; kk.g.position.y = fy(kk.f) + 0.38 + Math.sin(time * 2 + kk.x) * 0.03; }

  // lamps flicker (violently near her); the nearest ones get the real lights
  for (const l of lamps) {
    const dl = Math.hypot(l.x - L.pos.x, l.z - L.pos.z, l.y - L.y - 2);
    let fl = 0.85 + Math.sin(time * 7 + l.ph) * 0.06 + Math.sin(time * 23 + l.ph * 2) * 0.05;
    if (dl < 6.5) fl *= Math.random() < 0.35 ? 0.05 : rnd(0.3, 1.1);
    else if (Math.random() < 0.002) l.dead = rnd(0.05, 0.25);
    if (l.dead > 0) { l.dead -= dt; fl *= 0.08; }
    l.flick = fl;
    l.spr.material.opacity = 0.55 * fl;
    l.flames.forEach(f => f.scale.y = 0.8 + Math.random() * 0.4 * fl);
  }
  lightSortT -= dt;
  if (lightSortT <= 0) {
    lightSortT = 0.25;
    const cp = camera.position;
    activeLamps = lamps.map(l => [l, Math.hypot(l.x - cp.x, (l.y - cp.y) * 2.5, l.z - cp.z)]).sort((a, b) => a[1] - b[1]).slice(0, LIGHT_POOL).map(a => a[0]);
  }
  lightPool.forEach((pl, i) => {
    const l = activeLamps[i];
    if (!l) { pl.intensity = 0; return; }
    pl.position.set(l.x, l.y, l.z); pl.distance = l.dist; pl.intensity = l.base * l.flick;
  });

  if (state === 'dead') flashlight.intensity = 14;
  else if (P.light && !P.hidden) {
    const bat = clamp(P.battery / 0.3, 0, 1), base = FLASH * (flashlight.userData.boost || 1) * (0.3 + 0.7 * bat);
    const flick = (ladyDist() < 7 && Math.random() < 0.25) || (P.battery < 0.12 && Math.random() < 0.12);
    flashlight.intensity = flick ? rnd(0, base * 0.4) : base;
    flashlight.distance = 16 + 14 * bat;
  }
  if (exitDoor.opening) exitDoor.halves.forEach((h, i) => { h.rotation.y += ((i ? -1 : 1) * 1.6 - h.rotation.y) * dt * 1.2; });
  if (exitDoor.closing) exitDoor.halves.forEach(h => { h.rotation.y *= Math.max(0, 1 - dt * 16); });
  // the storm outside: lightning through the windows, thunder a moment later
  storm.next -= dt;
  if (storm.next <= 0) { storm.next = rnd(18, 45); storm.t = 0; if (sound.ready) sound.thunder(rnd(0.6, 2.2), rnd(0.5, 0.9)); }
  let flash = 0;
  if (storm.t >= 0) {
    storm.t += dt;
    const t = storm.t;
    flash = (t < 0.08 ? 1 : 0) + (t > 0.18 && t < 0.24 ? 0.7 : 0) + (t > 0.3 && t < 0.6 ? (0.6 - t) * 1.5 : 0);
    if (t > 0.7) storm.t = -1;
  }
  hemi.intensity = HEMI + flash * 2.5;
  stormFlash = flash;
  windowMat.emissiveIntensity = 0.25 + flash * 8;
}

function render3dLady(dt) {
  const mode = state === 'dead' ? 'scare' : L.state === 'chase' ? 'chase' : 'walk';
  if (state === 'dead') {
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    lady.root.position.set(camera.position.x + fwd.x * 0.5, camera.position.y - ladyModel.headY + Math.random() * 0.03, camera.position.z + fwd.z * 0.5);
    lady.root.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0); L.ceil = 0; L.onCeil = false;
    lady.root.visible = true;
    if (ladyModel.head) {
      lady.root.updateMatrixWorld(true);
      const hp = ladyModel.head.getWorldPosition(new THREE.Vector3());
      lady.root.position.x += camera.position.x + fwd.x * 0.75 - hp.x;
      lady.root.position.z += camera.position.z + fwd.z * 0.75 - hp.z;
      lady.root.position.y += camera.position.y + 0.12 - hp.y;
    }
  } else {
    const c = L.ceil || 0;
    lady.root.position.set(L.pos.x, L.y + c * (H - 0.02), L.pos.z);
    lady.root.rotation.set(0, L.facing, c * Math.PI);   // feet on the ceiling, head hanging down
    L.glitch -= dt;
    if (L.state === 'chase' && Math.random() < 0.01) L.glitch = 0.06;
    // beyond the fog (or a floor away) she can't be seen, so don't pay for drawing her 40k triangles
    const far = Math.hypot(L.pos.x - camera.position.x, L.pos.z - camera.position.z) > Q.cull + 8 || Math.abs(L.y - P.y) > 2;
    lady.root.visible = L.glitch <= 0 && !far;
  }
  lady.animate(time, dt, mode);
  const moved = L.prevX === undefined ? 0 : Math.hypot(L.pos.x - L.prevX, L.pos.z - L.prevZ);
  L.prevX = L.pos.x; L.prevZ = L.pos.z;
  const v = dt > 0 ? moved / dt : 0;
  L.vel = (L.vel || 0) + (v - (L.vel || 0)) * Math.min(1, dt * 6);
  if (ladyModel.root) {
    lady.body.position.y = 0; lady.body.rotation.z = 0;
    if (ladyModel.mixer) {
      // jerky, broken timing: the run cycle stutters now and then
      let ts = state === 'dead' ? 1.4 : Math.max(0.12, L.vel / 3.2);
      if (Math.random() < 0.04) ts *= rnd(0, 2.5);
      ladyModel.action.timeScale = ts;
      ladyModel.mixer.update(dt);
    }
    if (ladyModel.head && ladyModel.faceFwd) {
      // she turns her face toward you: fully when she's on top of you, partly while she hunts
      const dP = ladyDist();
      const amt = state === 'dead' ? 1 : L.state === 'chase' ? (dP < 10 ? 0.9 : 0.5) : dP < 8 ? 0.6 : 0.25;
      aimHead(camera.position, amt);
    }
    if (ladyModel.head) {
      // the head twitches and snaps sideways (added on top of the animation)
      L.twitch = (L.twitch || 0) - dt;
      if (L.twitch <= 0) { L.twitch = rnd(0.4, 2.2); L.snap = rnd(-0.7, 0.7); }
      L.snapV = (L.snapV || 0) + ((L.snap || 0) - (L.snapV || 0)) * Math.min(1, dt * 18);
      const h = ladyModel.head, k = L.state === 'chase' || state === 'dead' ? 1 : 0.45;
      h.rotation.z += (L.snapV + Math.sin(time * 31) * 0.05) * k;
      h.rotation.x += Math.sin(time * 23 + 1) * 0.04 * k;
    }
    if (ladyModel.eyes) ladyModel.eyes.forEach(e => { e.material.opacity = 0.6 + Math.sin(time * 6) * 0.2 + (L.state === 'chase' ? 0.2 : 0); });
    if (ladyModel.hair) ladyModel.hair.forEach(s => { s.rotation.x = s.userData.base + Math.sin(time * 3 + s.userData.ph) * 0.05; });
  }
}

function updateAudio(dt) {
  if (!sound.ready) return;
  camera.getWorldDirection(fwd);
  sound.setListener(camera.position, fwd);
  sound.setPos(sound.ladyP, L.pos.x, L.y + ((L.ceil || 0) > 0.5 ? H - 0.8 : 1.8), L.pos.z);
  const d = ladyDist();
  sound.setTension(state === 'playing' ? clamp(1 - d / 14, 0, 1) + (L.state === 'chase' ? 0.6 : 0) : 0);
  hbT -= dt;
  if (state === 'playing' && (d < 14 || L.state === 'chase') && hbT <= 0) {
    const k = L.state === 'chase' ? 1 : clamp(1 - d / 14, 0, 1);
    sound.heartbeat(0.25 + k * 0.5); hbT = 1.1 - k * 0.65;
  }
  ambT -= dt;
  if (state === 'playing' && ambT <= 0) {
    ambT = rnd(18, 35);
    const a = rnd(0, Math.PI * 2), r = rnd(8, 14), x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
    const y = P.y + (Math.random() < 0.3 ? (P.f ? -FH : FH) : 0) + 1.5;   // sometimes from the other floor
    if (Math.random() < 0.6) sound.knock(x, y, z); else sound.doorCreakAt(x, y, z, 0.35);
  }
}

// ============================================================ minimap
const MM_CELL = isTouch ? 4 : 6;
const mm = $('minimap'), mmx = mm.getContext('2d');
mm.width = COLS * MM_CELL; mm.height = ROWS * MM_CELL;
document.documentElement.style.setProperty('--mmh', mm.height + 'px');
const explored = FLOORS.map(() => new Uint8Array(ROWS * COLS));
let lastHeard = null;

function exploreAround() {
  const f = P.hidden ? P.hidden.w.f : P.f, ex = explored[f];
  const [pr, pc] = cellOf(P.pos.x, P.pos.z);
  for (let r = pr - 3; r <= pr + 3; r++) for (let c = pc - 3; c <= pc + 3; c++) {
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS || ex[r * COLS + c]) continue;
    if (Math.abs(r - pr) <= 1 && Math.abs(c - pc) <= 1) { ex[r * COLS + c] = 1; continue; }
    const t = ch(f, r, c);
    if (t === '#' || t === 'E' || t === 'W') {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (!blocksSight(f, nr, nc) && Math.abs(nr - pr) + Math.abs(nc - pc) < Math.abs(r - pr) + Math.abs(c - pc) && los(f, P.pos.x, P.pos.z, cx(nc), cz(nr))) { ex[r * COLS + c] = 1; break; }
      }
    } else if (los(f, P.pos.x, P.pos.z, cx(c), cz(r))) ex[r * COLS + c] = 1;
  }
}

const MM_COL = { s: '#6a6048', '=': '#5a3c22', '%': '#0c1a24', J: '#0e2412', ',': '#1e2a1a', ':': '#4a4438', '-': '#38383a', '~': '#1c1c20', '|': '#70707a', G: '#9a7a40', H: '#14301a', B: '#8a3a20', Z: '#5a1c18', e: '#6b4a2e', '#': '#5a1c18', W: '#2c4a66', T: '#4a3020', p: '#4a2a55', r: '#9a7a2a', m: '#a0507a', c: '#5a4220', a: '#7a8088', j: '#2a2a2a' };
function drawMinimap() {
  if (mm.classList.contains('off')) return;
  const k = MM_CELL, f = P.hidden ? P.hidden.w.f : P.f, ex = explored[f];
  mmx.clearRect(0, 0, mm.width, mm.height);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!ex[r * COLS + c]) continue;
    const t = ch(f, r, c), st = stairAt(r, c);
    let col = MM_COL[t] || '#3a3530';
    if (st) col = f === 0 ? '#6a625a' : '#120e0c';
    else if (t === 'E') col = P.keys >= KEYS_NEEDED ? '#7fd07a' : '#c9a043';
    else if (t === 'D') col = doors.get(key(f, r, c)).open ? '#6b4a2e' : '#9a6a3a';
    else if (t === 'w') col = '#2a3a4a';
    mmx.fillStyle = col; mmx.fillRect(c * k, r * k, k, k);
    if (st) { mmx.fillStyle = f === 0 ? '#3a342e' : '#4a4038'; for (let i = 1; i < 3; i++) st.run.dr ? mmx.fillRect(c * k, r * k + i * k / 3, k, 1) : mmx.fillRect(c * k + i * k / 3, r * k, 1, k); }
    if (t === 'x') { mmx.fillStyle = '#1a1410'; mmx.fillRect(c * k + 2, r * k + k / 2 - 1, k - 4, 2); }
    if (t === 'g') { mmx.fillStyle = '#9fd4ff'; mmx.fillRect(c * k + 1, r * k + 1, 1.5, 1.5); mmx.fillRect(c * k + k - 2.5, r * k + k / 2, 1.5, 1.5); mmx.fillRect(c * k + k / 2, r * k + k - 2.5, 1.5, 1.5); }
    if (t === 'h') { mmx.fillStyle = '#d8b860'; mmx.fillRect(c * k + k / 2 - 1, r * k + k / 2 - 1, 2, 2); }
  }
  const tx = x => x / S * k + k / 2, tz = z => z / S * k + k / 2;
  const seen = o => o.f === f && ex[cellOf(o.x, o.z).reduce((r, c) => r * COLS + c)];
  const dot = (o, color, s = 3) => { mmx.fillStyle = color; mmx.fillRect(tx(o.x) - s / 2, tz(o.z) - s / 2, s, s); };
  bottles.forEach(b => !b.kicked && seen(b) && dot(b, '#5fae5a'));
  vases.forEach(v => !v.broken && seen(v) && dot(v, '#c8d4ee'));
  toys.forEach(t => seen(t) && dot(t, '#e0c040', 2.5));
  coins.forEach(cn => !cn.taken && seen(cn) && dot(cn, '#ffd040', 2.5));
  pickups.forEach(pk => !pk.taken && seen(pk) && dot(pk, pk.kind === 'battery' ? '#9fe070' : '#8a8a8a', pk.kind === 'battery' ? 3 : 2));
  for (const lu of lures) if (lu.f === f && time < lu.until) {
    mmx.strokeStyle = `rgba(255,210,120,${1 - (time % 1)})`; mmx.lineWidth = 1;
    mmx.beginPath(); mmx.arc(tx(lu.x), tz(lu.z), 2 + (time % 1) * 8, 0, Math.PI * 2); mmx.stroke();
  }
  for (const ph of phones) if (ph.f === f && ph.ringing > 0) {
    mmx.strokeStyle = `rgba(255,255,255,${1 - (time * 2 % 1)})`; mmx.lineWidth = 1;
    mmx.beginPath(); mmx.arc(tx(ph.x), tz(ph.z), 2 + (time * 2 % 1) * 6, 0, Math.PI * 2); mmx.stroke();
  }
  for (const kk of keyItems) {
    if (kk.taken || !seen(kk)) continue;
    mmx.fillStyle = `rgba(255,210,90,${0.6 + Math.sin(time * 5) * 0.4})`;
    mmx.beginPath(); mmx.arc(tx(kk.x), tz(kk.z), 2.6, 0, Math.PI * 2); mmx.fill();
  }
  // the lady: filled on your floor, a hollow ring when she's above/below you
  const dl = ladyDist();
  if (state === 'playing' && (dl < 9 || L.state === 'chase' || P.hintT > 0)) {
    const a = 0.55 + Math.sin(time * 9) * 0.45;
    mmx.beginPath(); mmx.arc(tx(L.pos.x), tz(L.pos.z), 3.2, 0, Math.PI * 2);
    if (L.f === f) { mmx.fillStyle = `rgba(230,40,30,${a})`; mmx.fill(); }
    else { mmx.strokeStyle = `rgba(230,40,30,${a})`; mmx.lineWidth = 1.5; mmx.setLineDash([2, 2]); mmx.stroke(); mmx.setLineDash([]); }
  } else if (lastHeard && time - lastHeard.t < 4) {
    const a = 1 - (time - lastHeard.t) / 4, rr = 3 + (time - lastHeard.t) * 4;
    mmx.strokeStyle = `rgba(230,40,30,${a})`; mmx.lineWidth = 1.5;
    if (lastHeard.f !== f) mmx.setLineDash([2, 3]);
    mmx.beginPath(); mmx.arc(tx(lastHeard.x), tz(lastHeard.z), rr, 0, Math.PI * 2); mmx.stroke(); mmx.setLineDash([]);
  }
  const px = tx(P.pos.x), pz = tz(P.pos.z), a = Math.atan2(-Math.cos(P.yaw), -Math.sin(P.yaw));
  mmx.save(); mmx.translate(px, pz); mmx.rotate(a);
  mmx.fillStyle = '#f2ead8';
  mmx.beginPath(); mmx.moveTo(5, 0); mmx.lineTo(-3.5, 3.2); mmx.lineTo(-1.5, 0); mmx.lineTo(-3.5, -3.2); mmx.closePath(); mmx.fill();
  mmx.restore();
  $('floorLabel').textContent = `${FLOORS[f].name} · ${P.hidden ? 'wardrobe' : roomAt(f, P.pos.x, P.pos.z)}`.toUpperCase();
}

function updateHud(dt) {
  exploreAround();
  drawMinimap();
  P.noise = Math.max(0, P.noise - dt * 0.6);
  $('noiseFill').style.width = (P.noise * 100) + '%';
  $('noiseFill').style.background = P.noise > 0.6 ? '#d4302a' : P.noise > 0.3 ? '#d49a2a' : '#8a8a8a';
  $('stamFill').style.width = (P.stamina * 100) + '%';
  $('batFill').style.width = (P.battery * 100) + '%';
  $('batFill').style.background = P.battery < 0.2 ? '#c8402a' : '#d8c070';
  $('holding').textContent = P.holding ? `HOLDING: ${ITEM_NAMES[P.holding].toUpperCase()}  ·  ${isTouch ? 'TAP THROW' : 'G / RIGHT-CLICK TO THROW'}` : '';
  if (isTouch) $('tThrow').classList.toggle('hidden', !P.holding);
  if (listening) {
    const [txt, danger] = listenReadout(listening);
    $('listenText').textContent = txt; $('listen').classList.toggle('danger', danger);
  }
  // hint arrow + text
  const hb = $('hintBox');
  if (P.hintT > 0 && state === 'playing') {
    P.hintT -= dt;
    const h = hintText();
    hb.classList.remove('hidden'); hb.classList.toggle('danger', h.near);
    $('hintArrow').style.transform = `rotate(${h.ang}rad)`; $('hintText').textContent = h.text;
  } else hb.classList.add('hidden');
  $('hintCount').textContent = hintsLeft();
  if (isTouch) $('tHint').classList.toggle('dim', hintsLeft() === 0);
  $('stance').textContent = P.hidden ? 'HIDDEN' : P.crouch ? 'SNEAKING' : 'WALKING';
  focus = state === 'playing' ? findFocus() : null;
  if (listening && (!focus || focus.door !== listening)) stopListening();
  const pt = promptText(focus), pe = $('prompt');
  pe.textContent = pt; pe.style.opacity = pt ? 1 : 0;
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('toast').classList.remove('show'); }
  const d = ladyDist();
  $('vignette').style.opacity = state === 'playing' ? clamp(0.3 + (1 - d / 10) * 0.5 + (L.state === 'chase' ? 0.25 : 0), 0.3, 1) : 0.5;
}

const lag = { t: 0, frames: 0, warned: false };
function watchLag(raw) {
  // after ~8 s of play, suggest Low graphics if the frame rate is poor
  if (lag.warned || state !== 'playing' || document.hidden) return;
  lag.t += raw; lag.frames++;
  if (lag.t < 8) return;
  const fps = lag.frames / lag.t; lag.t = 0; lag.frames = 0;
  if (fps < 28 && GFX !== 'low') { lag.warned = true; toast(`Running slowly (${Math.round(fps)} fps). Choose "Graphics: Low" on the start screen for smoother play.`, 6); }
}

function loop() {
  requestAnimationFrame(loop);
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  watchLag(raw);
  time += dt;
  if (state === 'playing') {
    updatePlayer(dt);
    updateLady(dt);
    updateStory(dt);
    updateVoices(dt);
    updateRoamers(dt);
  } else if (state === 'menu') {
    camera.position.set(P.pos.x, P.y + 1.6, P.pos.z);
    camera.rotation.set(Math.sin(time * 0.2) * 0.05 + 0.15, P.yaw + Math.PI + Math.sin(time * 0.15) * 0.5, 0);
  } else if (state === 'dead') {
    deadT += dt;
    camera.position.x += (Math.random() - 0.5) * 0.04; camera.position.y += (Math.random() - 0.5) * 0.04;
  } else if (state === 'won') {
    // drifting out on the boat, looking back at the island one last time
    P.pos.z = Math.min(P.pos.z + dt * 1.1, cz(39) + 16);
    camera.position.set(P.pos.x, 1.6, P.pos.z);
    const dy = ((0 - P.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    P.yaw += dy * dt * 1.5; P.pitch += (0.14 - P.pitch) * dt;
    camera.rotation.set(P.pitch, P.yaw, 0);
  }
  updateWorld(dt);
  updateOutdoors(dt);
  render3dLady(dt);
  updateAudio(dt);
  if (state !== 'menu') updateHud(dt);
  cullProps(dt);
  renderer.render(scene, camera);
}
loop();

// debug hook for testing
window.__game = { passages, horror, HORROR_EVENTS, renderer, GFX, Q, roamers, updateRoamers, alertLady, voices, speakFrom, nearbySource, react, story, beginStory, showChapter, closeOverlay, storyCheck, startGame, safeDoor, inChapel, playerSafe, roomAt, propInstances, save, coins, useHint, openStore, pickups, projectiles, throwItem, usePress, useRelease, setHeld, keysDown, getFocus: () => focus, getListening: () => listening, findFocus, P, L, G, runs, stairAt, bfs, nodeAt, phones, lures, armors, chimes, toys, bottles, ladyModel, doors, keyItems, camera, explored, lamps, state: () => state, setState: s => { state = s; },
  tick: (dt, n = 1) => { for (let i = 0; i < n; i++) { time += dt; if (state === 'playing') { updatePlayer(dt); updateLady(dt); updateStory(dt); updateRoamers(dt); } updateWorld(dt); updateOutdoors(dt); cullT = 0; cullProps(dt); scene.updateMatrixWorld(); updateHud(dt); } } };
