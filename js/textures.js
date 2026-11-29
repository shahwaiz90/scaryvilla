import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);

function make(w, h, draw, opts = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) t.repeat.set(...opts.repeat);
  return t;
}

function speckle(g, w, h, amt = 18) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function stains(g, w, h, n, maxA = 0.45) {
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), r = rnd(20, 120);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(15,8,2,${rnd(0.1, maxA)})`);
    gr.addColorStop(1, 'rgba(15,8,2,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

export function wallpaper() {
  return make(512, 512, (g, w, h) => {
    g.fillStyle = '#3a1616'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 20, h);
      g.fillStyle = 'rgba(160,100,60,0.08)'; g.fillRect(x + 30, 0, 3, h);
    }
    g.strokeStyle = 'rgba(170,110,70,0.22)'; g.lineWidth = 2;
    let row = 0;
    for (let y = 30; y < h * 0.66; y += 70, row++) {
      for (let x = (row % 2 ? 64 : 32); x < w + 32; x += 64) {
        g.beginPath(); g.ellipse(x, y, 9, 18, 0, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(x, y - 26, 4, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(x, y + 26, 4, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(x - 16, y); g.quadraticCurveTo(x, y - 8, x + 16, y); g.stroke();
      }
    }
    // wainscot
    const wy = h * 0.7;
    const gr = g.createLinearGradient(0, wy, 0, h);
    gr.addColorStop(0, '#2a1a10'); gr.addColorStop(1, '#170d07');
    g.fillStyle = gr; g.fillRect(0, wy, w, h - wy);
    g.fillStyle = '#4a2f1c'; g.fillRect(0, wy - 6, w, 10);
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3;
    for (let x = 16; x < w; x += 128) g.strokeRect(x, wy + 22, 96, h - wy - 44);
    stains(g, w, h, 16);
    // drips
    for (let i = 0; i < 10; i++) {
      const x = rnd(0, w), len = rnd(40, 220);
      const d = g.createLinearGradient(0, 0, 0, len);
      d.addColorStop(0, 'rgba(10,5,0,0.5)'); d.addColorStop(1, 'rgba(10,5,0,0)');
      g.fillStyle = d; g.fillRect(x, 0, rnd(2, 6), len);
    }
    speckle(g, w, h, 22);
  });
}

export function floor(rx, ry) {
  return make(512, 512, (g, w, h) => {
    const ph = 32;
    for (let y = 0; y < h; y += ph) {
      let x = -rnd(0, 200);
      while (x < w) {
        const len = rnd(140, 300);
        const l = rnd(12, 20);
        g.fillStyle = `hsl(${rnd(20, 30)},${rnd(30, 45)}%,${l}%)`;
        g.fillRect(x, y, len, ph);
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
        for (let k = 0; k < 5; k++) {
          const yy = y + rnd(3, ph - 3);
          g.beginPath(); g.moveTo(x, yy);
          g.bezierCurveTo(x + len * 0.3, yy + rnd(-3, 3), x + len * 0.6, yy + rnd(-3, 3), x + len, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.85)'; g.fillRect(x, y, 2, ph);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.9)'; g.fillRect(0, y, w, 2);
    }
    stains(g, w, h, 10, 0.5);
    speckle(g, w, h, 14);
  }, { repeat: [rx, ry] });
}

export function ceiling(rx, ry) {
  return make(256, 256, (g, w, h) => {
    g.fillStyle = '#2e2b28'; g.fillRect(0, 0, w, h);
    stains(g, w, h, 8, 0.6);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      let x = rnd(0, w), y = rnd(0, h);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += rnd(-20, 20); y += rnd(-20, 20); g.lineTo(x, y); }
      g.stroke();
    }
    speckle(g, w, h, 20);
  }, { repeat: [rx, ry] });
}

export function wood() {
  return make(256, 512, (g, w, h) => {
    g.fillStyle = '#2a170c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    for (let i = 0; i < 70; i++) {
      const x = rnd(0, w);
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-8, 8), h * 0.3, x + rnd(-8, 8), h * 0.6, x, h); g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 6;
    g.strokeRect(28, 28, w - 56, h * 0.42);
    g.strokeRect(28, h * 0.5, w - 56, h * 0.44);
    g.strokeStyle = 'rgba(120,80,50,0.18)'; g.lineWidth = 2;
    g.strokeRect(36, 36, w - 72, h * 0.42 - 16);
    g.strokeRect(36, h * 0.5 + 8, w - 72, h * 0.44 - 16);
    stains(g, w, h, 6);
    speckle(g, w, h, 12);
  });
}

export function painting(seed) {
  return make(256, 320, (g, w, h) => {
    const bg = g.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, h * 0.7);
    bg.addColorStop(0, ['#3b3020', '#2a2a30', '#302018'][seed % 3]); bg.addColorStop(1, '#080604');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0d0a08';
    g.beginPath(); g.ellipse(w / 2, h * 1.02, w * 0.45, h * 0.38, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9c917e';
    g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.17, h * 0.17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0a0806';
    g.beginPath(); g.ellipse(w / 2, h * 0.35, w * 0.2, h * 0.14, 0, Math.PI, 0); g.fill();
    if (seed % 2 === 0) { g.fillRect(w * 0.3, h * 0.35, w * 0.08, h * 0.35); g.fillRect(w * 0.62, h * 0.35, w * 0.08, h * 0.35); }
    g.fillStyle = '#000';
    g.beginPath(); g.ellipse(w * 0.44, h * 0.42, 9, 12, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.56, h * 0.42, 9, 12, 0, 0, Math.PI * 2); g.fill();
    if (seed % 3 === 1) { g.fillStyle = '#7a0a0a'; g.fillRect(w * 0.44 - 2, h * 0.44, 3, 40); g.fillRect(w * 0.56 - 1, h * 0.44, 3, 30); }
    g.fillStyle = '#1a0a08';
    g.beginPath(); g.ellipse(w / 2, h * 0.5, 7, 4 + seed % 3 * 4, 0, 0, Math.PI * 2); g.fill();
    stains(g, w, h, 6, 0.6);
    speckle(g, w, h, 30);
  });
}

export function cobweb() {
  const t = make(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(220,220,220,0.55)'; g.lineWidth = 1;
    const spokes = 9;
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI / 2;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * w * 1.2, Math.sin(a) * h * 1.2); g.stroke();
    }
    for (let r = 20; r < w; r += rnd(14, 26)) {
      g.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI / 2, rr = r * rnd(0.92, 1.05);
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function brokenBoards() {
  const t = make(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(10, 40, 108, 20);
    g.fillStyle = 'rgba(70,45,25,0.9)';
    g.beginPath(); g.moveTo(10, 62); g.lineTo(70, 58); g.lineTo(118, 66); g.lineTo(118, 86); g.lineTo(10, 84); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(40, 62); g.lineTo(48, 84); g.moveTo(80, 60); g.lineTo(74, 84); g.stroke();
    g.fillStyle = 'rgba(160,150,140,0.8)';
    for (let i = 0; i < 4; i++) g.fillRect(14 + i * 30, 70, 3, 3);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function glow(color = '255,200,90') {
  const t = make(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${color},1)`); gr.addColorStop(0.3, `rgba(${color},0.35)`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Wallpaper built from photo textures (Poly Haven, CC0): real grime and plaster underneath,
// a burgundy tint and damask print on top, and dark wood panelling for the lower third.
export function composeWall(wallImg, woodImg) {
  const w = 1024, h = 1024;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.drawImage(wallImg, 0, 0, w, h);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#b8786a'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // faded damask print
  g.strokeStyle = 'rgba(70,25,20,0.35)'; g.lineWidth = 3;
  let row = 0;
  for (let y = 60; y < h * 0.66; y += 140, row++) {
    for (let x = (row % 2 ? 128 : 64); x < w + 64; x += 128) {
      g.beginPath(); g.ellipse(x, y, 18, 36, 0, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(x, y - 52, 8, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(x, y + 52, 8, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(x - 32, y); g.quadraticCurveTo(x, y - 16, x + 32, y); g.stroke();
    }
  }
  // wainscot: photo wood panelling with a chair rail
  const wy = h * 0.7;
  g.drawImage(woodImg, 0, 0, woodImg.width, woodImg.height * 0.3, 0, wy, w, h - wy);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, wy, w, h - wy);
  g.fillStyle = '#3a2416'; g.fillRect(0, wy - 12, w, 20);
  g.fillStyle = 'rgba(255,220,180,0.12)'; g.fillRect(0, wy - 12, w, 4);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// A possessed face (original design): grey bruised skin, sunken red-rimmed sockets, veins,
// a too-wide cracked grin and blood. Transparent around the edges; eyes are added as meshes on top.
export function possessedFace() {
  const w = 256, h = 320;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const skin = g.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h / 2, w * 0.62);
  skin.addColorStop(0, '#c9c3b8'); skin.addColorStop(0.6, '#a39d96'); skin.addColorStop(1, '#6e6a66');
  g.save();
  g.beginPath(); g.ellipse(w / 2, h * 0.5, w * 0.46, h * 0.47, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = skin; g.fillRect(0, 0, w, h);
  // bruised, sunken sockets
  for (const ex of [78, 178]) {
    const s = g.createRadialGradient(ex, 112, 4, ex, 112, 44);
    s.addColorStop(0, 'rgba(60,10,14,0.95)'); s.addColorStop(0.45, 'rgba(90,30,40,0.7)'); s.addColorStop(1, 'rgba(90,60,70,0)');
    g.fillStyle = s; g.fillRect(ex - 50, 60, 100, 110);
    g.strokeStyle = 'rgba(150,20,20,0.9)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(ex, 110, 20, 14, 0, 0, Math.PI * 2); g.stroke();
    // bloody tears
    g.strokeStyle = 'rgba(100,0,0,0.8)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(ex - 4, 122); g.bezierCurveTo(ex - 8, 160, ex + 2, 190, ex - 3, 230); g.stroke();
  }
  // dark veins spreading from the eyes
  g.strokeStyle = 'rgba(55,25,50,0.55)'; g.lineWidth = 1.4;
  for (let i = 0; i < 40; i++) {
    let x = Math.random() < 0.5 ? 78 : 178, y = 112; g.beginPath(); g.moveTo(x, y);
    const a = Math.random() * Math.PI * 2;
    for (let k = 0; k < 7; k++) { x += Math.cos(a) * 7 + (Math.random() - 0.5) * 8; y += Math.sin(a) * 7 + (Math.random() - 0.5) * 8; g.lineTo(x, y); }
    g.stroke();
  }
  // nose shadow
  g.fillStyle = 'rgba(40,30,30,0.5)';
  g.beginPath(); g.ellipse(w / 2 - 8, 178, 5, 3, 0, 0, Math.PI * 2); g.ellipse(w / 2 + 8, 178, 5, 3, 0, 0, Math.PI * 2); g.fill();
  // the grin: far too wide, cracked lips, dark gums and teeth
  g.fillStyle = '#1a0606';
  g.beginPath(); g.moveTo(52, 214); g.quadraticCurveTo(w / 2, 268, 204, 214); g.quadraticCurveTo(w / 2, 236, 52, 214); g.fill();
  g.fillStyle = '#cfc6a8';
  for (let i = 0; i < 12; i++) { const x = 70 + i * 10, y = 222 + Math.sin(i / 11 * Math.PI) * 10; g.fillRect(x, y, 6, 7 + Math.random() * 4); }
  g.strokeStyle = '#5a0a0a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(52, 214); g.quadraticCurveTo(w / 2, 236, 204, 214); g.stroke();
  g.beginPath(); g.moveTo(52, 214); g.quadraticCurveTo(w / 2, 268, 204, 214); g.stroke();
  // blood from the mouth
  g.fillStyle = 'rgba(110,0,0,0.85)';
  for (const x of [80, 120, 150, 176]) { g.beginPath(); g.moveTo(x, 236); g.quadraticCurveTo(x + 3, 270, x - 1, 300 + Math.random() * 15); g.lineTo(x + 5, 236); g.fill(); }
  // grime
  for (let i = 0; i < 30; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 22, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${Math.random() < 0.5 ? '80,20,20' : '50,50,45'},0.35)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
  // soften the edge so it melts into the hood
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createRadialGradient(w / 2, h * 0.5, w * 0.3, w / 2, h * 0.5, w * 0.5);
  edge.addColorStop(0, 'rgba(0,0,0,1)'); edge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edge; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
