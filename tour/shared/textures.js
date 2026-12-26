// Patterns that the page draws itself. Each one repeats and has a true size in feet.
import * as THREE from 'three';

// The same random numbers each time, so the house always looks the same.
export function random(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function draw(w, h, paint, size, { color = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / size[0], 1 / size[1]);
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const rgb = (c, k = 1) => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join()})`;

// Changes each pixel by a small random amount.
function grain(g, w, h, r, amount, blur = 1) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let y = 0; y < h; y += blur) for (let x = 0; x < w; x += blur) {
    const n = (r() - 0.5) * amount;
    for (let j = 0; j < blur; j++) for (let i = 0; i < blur; i++) { const k = ((y + j) % h * w + (x + i) % w) * 4; p[k] += n; p[k + 1] += n; p[k + 2] += n; }
  }
  g.putImageData(d, 0, 0);
}

// The 2 by 4 foot panels of the basement ceiling.
export const ceilingPanels = () => draw(512, 1024, (g, w, h) => {
  const r = random(41);
  g.fillStyle = '#f1efea';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(120,112,100,${0.25 + r() * 0.5})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2.4);
  }
  g.fillStyle = '#bdb9b1';
  g.fillRect(0, 0, w, 15); g.fillRect(0, 0, 15, h);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 3, w, 7); g.fillRect(3, 0, 7, h);
}, [2, 4]);

export const plaid = () => draw(512, 512, (g, w, h) => {
  g.fillStyle = '#b9a588';
  g.fillRect(0, 0, w, h);
  const bands = [[0, 60, '70,52,44', 0.72], [70, 10, '236,224,196', 0.8], [92, 34, '58,62,72', 0.55], [140, 8, '236,224,196', 0.8], [230, 14, '120,52,44', 0.6], [256, 60, '70,52,44', 0.72], [326, 10, '236,224,196', 0.8], [350, 34, '84,78,52', 0.6], [470, 10, '58,62,72', 0.5]];
  for (const [at, size, c, a] of bands) { g.fillStyle = `rgba(${c},${a * 0.62})`; g.fillRect(at, 0, size, h); g.fillRect(0, at, w, size); }
  grain(g, w, h, random(61), 22);
}, [1.5, 1.5]);

export const swirl = () => draw(512, 512, (g, w, h) => {
  const r = random(71), d = g.createImageData(w, h), colors = [[240, 234, 222], [176, 138, 104], [110, 100, 98], [214, 192, 164], [70, 62, 62]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x / w * Math.PI * 2, b = y / h * Math.PI * 2;
    const v = Math.sin(a * 2 + 2.2 * Math.sin(b * 2 + Math.cos(a))) + Math.cos(b * 3 + 2 * Math.sin(a * 2 - b)), k = Math.floor((v + 2) * 2.6) % colors.length, o = (y * w + x) * 4;
    const c = colors[k];
    d.data.set([c[0], c[1], c[2], 255], o);
  }
  g.putImageData(d, 0, 0);
  grain(g, w, h, r, 14);
}, [1.6, 1.6]);

// The black and white scroll pattern of the laundry rug.
export const scroll = () => draw(512, 512, (g, w, h) => {
  g.fillStyle = '#e9e8e3';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#1b1c22';
  g.lineCap = 'round';
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const x = (i + (j % 2) / 2 + 0.25) * 128, y = (j + 0.5) * 128;
    for (let k = 0; k < 4; k++) { g.lineWidth = 15 - k * 2; g.beginPath(); g.arc(x + s * (22 + k * 7), y - 34 + k * 21, 19 - k * 2, s > 0 ? 2.6 : -2.2, s > 0 ? 5.4 : 0.6); g.stroke(); }
  }
  grain(g, w, h, random(111), 14);
}, [1.7, 1.7]);

// The white quilt with small flowers.
export const sprig = () => draw(512, 512, (g, w, h) => {
  g.fillStyle = '#efeae2';
  g.fillRect(0, 0, w, h);
  const n = 8, s = w / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + (j % 2) / 2 + 0.25) * s, y = (j + 0.5) * s;
    g.fillStyle = '#6f7fae';
    for (let k = 0; k < 5; k++) { const a = k * 1.257; g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 4.4, 0, 7); g.fill(); }
    g.fillStyle = '#b08a5a';
    g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
  }
  grain(g, w, h, random(81), 10);
}, [2.2, 2.2]);

// The pale woven pattern of the dining chairs and the living room chairs.
export const damask = (base = [214, 198, 172], line = [188, 168, 138]) => draw(512, 512, (g, w, h) => {
  g.fillStyle = rgb(base);
  g.fillRect(0, 0, w, h);
  g.strokeStyle = rgb(line);
  g.lineWidth = 5;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = (i + (j % 2) / 2 + 0.25) * 128, y = (j + 0.5) * 128;
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + side * (16 + k * 6), y - k * 10, 12 + k * 8, side > 0 ? 2 : -1, side > 0 ? 5 : 2); g.stroke(); }
  }
  grain(g, w, h, random(91), 18);
}, [1.1, 1.1]);

export const wicker = () => draw(256, 256, (g, w, h) => {
  g.fillStyle = '#3c2720';
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { g.fillStyle = (i + j) % 2 ? '#8a6554' : '#6a4a3e'; g.fillRect(i * 16 + 2, j * 16 + 2, 12, 12); }
}, [0.7, 0.7]);

// ---- Outside ----

export const siding = () => draw(256, 512, (g, w, h) => {
  g.fillStyle = '#d6d1cf';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const y = i * h / 4, f = g.createLinearGradient(0, y, 0, y + h / 4);
    f.addColorStop(0, 'rgba(255,255,255,.12)'); f.addColorStop(0.86, 'rgba(0,0,0,0)'); f.addColorStop(0.93, 'rgba(40,36,40,.32)'); f.addColorStop(1, 'rgba(40,36,40,.5)');
    g.fillStyle = f;
    g.fillRect(0, y, w, h / 4);
  }
  grain(g, w, h, random(121), 8, 2);
}, [2, 2]);

export const shingles = () => draw(512, 512, (g, w, h) => {
  const r = random(131);
  g.fillStyle = '#6d675e';
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < 12; j++) for (let i = -1; i < 12; i++) {
    const k = 0.8 + random(j * 41 + (i + 12) % 12)() * 0.42;
    g.fillStyle = rgb([118, 110, 98], k);
    g.fillRect(i * w / 12 + (j % 3) * 15, j * h / 12, w / 12 - 1.5, h / 12 - 3);
  }
  grain(g, w, h, r, 46, 2);
}, [6, 5]);

export const lattice = () => draw(256, 256, (g, w, h) => {
  g.fillStyle = '#2b1c14';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b3713f';
  g.lineWidth = 17;
  for (let i = -4; i <= 8; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 64, s > 0 ? 0 : h); g.lineTo(i * 64 + h, s > 0 ? h : 0); g.stroke(); }
}, [1.6, 1.6]);

// ---- Rugs ----
// Each picture is one whole rug, so it has no size of its own.

// A rose with leaves, and a leaf by itself.
function leafAt(g, x, y, a, size, color) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.45, -size * 0.36, size, 0); g.quadraticCurveTo(size * 0.45, size * 0.36, 0, 0); g.fill(); g.restore(); }
function roseAt(g, x, y, r, colors, q) {
  for (let i = 0; i < 6; i++) leafAt(g, x, y, i * 1.05 + q(), r * 1.75, i % 2 ? '#8d9a7d' : '#a3ab8d');
  for (let k = 0; k < 4; k++) { const n = 7 - k; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + k * 0.7; g.fillStyle = colors[(i + k) % colors.length]; g.beginPath(); g.ellipse(x + Math.cos(a) * r * (0.62 - k * 0.17), y + Math.sin(a) * r * (0.62 - k * 0.17), r * (0.46 - k * 0.07), r * (0.34 - k * 0.05), a + 1.57, 0, 7); g.fill(); } }
}
function scrollAt(g, x, y, a, size, color) {
  g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const f = i / 25, t = f * 5.2, r = size * (1 - f * 0.86) * 0.5; g.lineWidth = size * (0.09 - f * 0.05); const at = v => [size * 0.5 + Math.cos(3.1416 + v) * size * (1 - v / 5.2 * 0.86) * 0.5, -Math.sin(3.1416 + v) * size * (1 - v / 5.2 * 0.86) * 0.5]; g.beginPath(); g.moveTo(...at(t)); g.lineTo(...at(t + 0.24)); g.stroke(); if (i % 5 === 2 && i < 18) { const p = at(t); leafAt(g, p[0], p[1], Math.atan2(p[1], p[0] - size * 0.5) + 0.5, r * 0.75, color); } }
  g.restore();
}

export const rugFrench = () => draw(1408, 1152, (g, w, h) => {
  const q = random(311), gold = '#b59c6c', blush = ['#c99e92', '#d8b4a6', '#b98679', '#e0c4b7'];
  g.fillStyle = '#b7b5a4'; g.fillRect(0, 0, w, h);
  const ring = (d, color, line = 0) => { if (line) { g.strokeStyle = color; g.lineWidth = line; g.strokeRect(d, d, w - 2 * d, h - 2 * d); } else { g.fillStyle = color; g.fillRect(d, d, w - 2 * d, h - 2 * d); } };
  ring(26, gold, 5); ring(38, '#dcd2be', 3); ring(136, '#e4dac7'); ring(136, gold, 7); ring(152, '#b7b5a4', 4);
  for (let i = 0; i < 14; i++) for (const e of [0, 1]) { const x = 88 + (i + 0.5) * (w - 176) / 14; scrollAt(g, x - 30, e ? h - 87 : 87, i % 2 ? 0 : 3.14, 58, '#dcd2be'); leafAt(g, x + 18, e ? h - 87 : 87, e ? 0.6 : -0.6, 34, gold); }
  for (let i = 0; i < 10; i++) for (const e of [0, 1]) { const y = 88 + (i + 0.5) * (h - 176) / 10; scrollAt(g, e ? w - 87 : 87, y - 26, i % 2 ? 1.57 : -1.57, 56, '#dcd2be'); leafAt(g, e ? w - 87 : 87, y + 20, 1.57, 32, gold); }
  for (const [x, y, a] of [[190, 190, 0.785], [w - 190, 190, 2.356], [w - 190, h - 190, 3.927], [190, h - 190, 5.498]]) { for (const d of [-0.62, 0.62]) { scrollAt(g, x, y, a + d, 190, gold); scrollAt(g, x + Math.cos(a + d) * 110, y + Math.sin(a + d) * 110, a + d * 1.9, 120, '#b7b5a4'); } roseAt(g, x + Math.cos(a) * 34, y + Math.sin(a) * 34, 40, blush, q); }
  // The garland and the middle.
  const cx = w / 2, cy = h / 2;
  g.strokeStyle = '#a3ab8d'; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, cy, 372, 268, 0, 0, 7); g.stroke();
  for (let i = 0; i < 120; i++) { const a = i / 120 * 6.2832; leafAt(g, cx + Math.cos(a) * 372, cy + Math.sin(a) * 268, a + (i % 2 ? 1.1 : 2.1), 34, i % 3 ? '#a3ab8d' : '#8d9a7d'); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; roseAt(g, cx + Math.cos(a) * 372, cy + Math.sin(a) * 268, i % 3 ? 25 : 38, blush, q); }
  g.fillStyle = '#cbcabb'; g.beginPath(); g.ellipse(cx, cy, 214, 156, 0, 0, 7); g.fill(); g.strokeStyle = gold; g.lineWidth = 7; g.stroke(); g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, 196, 140, 0, 0, 7); g.stroke();
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832 + 0.39; scrollAt(g, cx + Math.cos(a) * 66, cy + Math.sin(a) * 50, a, 88, '#e4dac7'); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; roseAt(g, cx + Math.cos(a) * 44, cy + Math.sin(a) * 34, 27, blush, q); } roseAt(g, cx, cy, 34, blush, q);
  grain(g, w, h, q, 20);
}, [1, 1]);

export const rugModern = () => draw(1024, 768, (g, w, h) => {
  const q = random(331); g.fillStyle = '#e3dbcd'; g.fillRect(0, 0, w, h);
  for (const [x, y, r, c] of [[250, 250, 230, '#d3c4ae'], [760, 520, 280, '#cfd1c6'], [620, 120, 150, '#c9ab8e'], [160, 640, 170, '#b8bdb2']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * 0.72, x * 0.01, 0, 7); g.fill(); }
  g.strokeStyle = '#5c5650'; g.lineWidth = 5; g.lineCap = 'round';
  for (const p of [[40, 420, 300, 180, 520, 700, 980, 330], [90, 90, 420, 330, 540, 40, 960, 640], [380, 740, 470, 420, 830, 480, 900, 60]]) { g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(...p.slice(2)); g.stroke(); }
  grain(g, w, h, q, 22);
}, [1, 1]);

// A red and blue rug with a middle star, for the living room.
export const rugPersian = () => draw(1280, 960, (g, w, h) => {
  const q = random(341), navy = '#26344c', red = '#8b3b32', cream = '#d9c7a6', gold = '#b98f55', rose = ['#b5665a', '#d9a08a', '#8b3b32', '#d9c7a6'];
  g.fillStyle = navy; g.fillRect(0, 0, w, h);
  const band = (d, c) => { g.fillStyle = c; g.fillRect(d, d, w - 2 * d, h - 2 * d); };
  band(16, cream); band(26, red); band(52, cream); band(60, navy); band(150, cream); band(158, red); band(184, gold); band(190, '#7d342c');
  for (let i = 0; i < 18; i++) for (const e of [0, 1]) { const x = 105 + i * (w - 210) / 17; roseAt(g, x, e ? h - 105 : 105, i % 2 ? 17 : 26, rose, q); if (i < 17) scrollAt(g, x + 22, e ? h - 105 : 105, i % 2 ? 0.5 : -0.5, 42, gold); }
  for (let i = 1; i < 12; i++) for (const e of [0, 1]) { const y = 105 + i * (h - 210) / 12; roseAt(g, e ? w - 105 : 105, y, i % 2 ? 17 : 26, rose, q); scrollAt(g, e ? w - 105 : 105, y + 22, i % 2 ? 1.1 : 2, 40, gold); }
  for (let i = 0; i < 150; i++) { const x = 230 + q() * (w - 460), y = 230 + q() * (h - 460); if (((x - w / 2) / 330) ** 2 + ((y - h / 2) / 250) ** 2 < 1.1) continue; if (i % 3) scrollAt(g, x, y, q() * 6.28, 34 + q() * 20, i % 2 ? gold : '#c0937a'); else roseAt(g, x, y, 12 + q() * 6, rose, q); }
  const star = (rx, ry, c, n = 16) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4) * 6.2832, k = 0.86 + 0.14 * Math.abs(Math.cos(a * n / 2)); g.lineTo(w / 2 + Math.cos(a) * rx * k, h / 2 + Math.sin(a) * ry * k); } g.fill(); };
  star(330, 250, cream); star(316, 238, navy); star(226, 168, gold); star(218, 160, red); star(112, 84, cream); star(104, 76, navy);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; roseAt(g, w / 2 + Math.cos(a) * 258, h / 2 + Math.sin(a) * 194, i % 2 ? 15 : 23, rose, q); if (i % 2) scrollAt(g, w / 2 + Math.cos(a) * 120, h / 2 + Math.sin(a) * 90, a, 70, cream); }
  roseAt(g, w / 2, h / 2, 40, rose, q);
  grain(g, w, h, q, 26);
}, [1, 1]);

// The round rug of the nursery: a rainbow, three clouds and stars.
export const rugNursery = () => draw(1024, 1024, (g, w, h) => {
  const q = random(351); g.fillStyle = '#f0e9df'; g.fillRect(0, 0, w, h);
  g.lineCap = 'butt';
  for (const [i, c] of ['#d9a79a', '#e6c39a', '#efe0b0', '#b9c9ae', '#a9c0cf', '#c3b5d2'].entries()) { g.strokeStyle = c; g.lineWidth = 40; g.beginPath(); g.arc(w / 2, 600, 300 - i * 42, Math.PI, 0); g.stroke(); }
  const cloud = (x, y, s) => { g.fillStyle = '#fbf8f3'; for (const [a, b, r] of [[-70, 0, 46], [-25, -30, 58], [35, -22, 52], [78, 4, 42], [0, 14, 52]]) { g.beginPath(); g.arc(x + a * s, y + b * s, r * s, 0, 7); g.fill(); } };
  cloud(225, 620, 1.05); cloud(800, 620, 1.05); cloud(512, 800, 0.9);
  g.fillStyle = '#d8b978'; for (let i = 0; i < 26; i++) { const a = q() * 6.283, r = 340 + q() * 130, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r, s = 9 + q() * 11; if (Math.abs(y - 610) < 120 && Math.abs(x - 512) > 160) continue; g.beginPath(); for (let k = 0; k < 10; k++) { const b = k * 0.6283 - 1.57, t = k % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(b) * t, y + Math.sin(b) * t); } g.fill(); }
  g.strokeStyle = '#d9a79a'; g.lineWidth = 16; g.beginPath(); g.arc(w / 2, h / 2, 494, 0, 7); g.stroke();
  grain(g, w, h, q, 16);
}, [1, 1]);

// ---- Screens ----

// Mountains at a lake in the evening, for the TV.
export const screenLake = () => draw(1024, 588, (g, w, h) => {
  const q = random(401), sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, '#2c4a78'); sky.addColorStop(0.45, '#8f86a8'); sky.addColorStop(0.75, '#f0a878'); sky.addColorStop(1, '#ffd9a0'); g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.62);
  const sun = g.createRadialGradient(w * 0.62, h * 0.52, 4, w * 0.62, h * 0.52, 330); sun.addColorStop(0, 'rgba(255,246,214,1)'); sun.addColorStop(0.09, 'rgba(255,226,160,.85)'); sun.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = sun; g.fillRect(0, 0, w, h * 0.62);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,${190 + q() * 40 | 0},${170 + q() * 40 | 0},${0.05 + q() * 0.1})`; g.beginPath(); g.ellipse(q() * w, h * (0.08 + q() * 0.3), 90 + q() * 190, 5 + q() * 12, 0, 0, 7); g.fill(); }
  const ridge = (base, tall, color, seed, rough) => { const r = random(seed), a = [r() * 6, r() * 6, r() * 6, r() * 6]; g.fillStyle = color; g.beginPath(); g.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += 4) { const u = x / w; g.lineTo(x, h * base - h * tall * (0.45 + 0.3 * Math.sin(u * 5 + a[0]) + 0.16 * Math.sin(u * 13 + a[1]) + rough * (0.07 * Math.sin(u * 37 + a[2]) + 0.04 * Math.sin(u * 91 + a[3])))); } g.lineTo(w, h * 0.62); g.fill(); };
  ridge(0.6, 0.42, '#8a7f9e', 3, 1); ridge(0.61, 0.32, '#655f86', 11, 1); ridge(0.62, 0.2, '#3f4566', 8, 1.4);
  g.fillStyle = '#1d2a35'; for (let x = 0; x < w; x += 5) { const t = 14 + 30 * Math.abs(Math.sin(x * 0.013)) + q() * 20; g.beginPath(); g.moveTo(x - 6, h * 0.625); g.lineTo(x, h * 0.625 - t); g.lineTo(x + 6, h * 0.625); g.fill(); }
  // The water shows the picture upside down, with waves.
  const top = Math.round(h * 0.62), image = g.getImageData(0, 0, w, top), water = g.createImageData(w, h - top);
  for (let y = 0; y < h - top; y++) for (let x = 0; x < w; x++) { const s = 1 + y * 0.09, sy = Math.max(0, Math.min(top - 1, Math.round(top - 2 - y * 1.55 + Math.sin(y * 1.9 / (1 + y * 0.012) + Math.sin(x * 0.012) * 2) * s))), sx = Math.max(0, Math.min(w - 1, Math.round(x + Math.sin(y * 0.7) * s * 0.7))), k = (sy * w + sx) * 4, o = (y * w + x) * 4; for (let c = 0; c < 3; c++) water.data[o + c] = image.data[k + c] * 0.78 + [6, 14, 26][c]; water.data[o + 3] = 255; }
  g.putImageData(water, 0, top);
}, [1, 1]);

// Soft waves of color, as on the screen of a new computer.
const waves = colors => () => draw(960, 540, (g, w, h) => {
  g.fillStyle = colors[0]; g.fillRect(0, 0, w, h);
  colors.slice(1).forEach((c, i) => { const f = g.createLinearGradient(0, h * (0.1 + i * 0.13), w, h * (0.5 + i * 0.14)); f.addColorStop(0, c); f.addColorStop(1, colors[(i + 2) % colors.length]); g.globalAlpha = 0.86; g.fillStyle = f; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.24 + i * 0.15) + Math.sin(x / w * 4.6 + i * 1.25) * h * 0.13 + Math.sin(x / w * 9 + i) * h * 0.03); g.lineTo(w, h); g.fill(); });
  g.globalAlpha = 0.55; g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, 15); g.globalAlpha = 1; g.fillStyle = '#26323d'; g.font = '600 10px Segoe UI, sans-serif'; ['Finder', 'File', 'Edit', 'View', 'Go', 'Window', 'Help'].forEach((t, i) => g.fillText(t, 26 + i * 44, 11)); g.fillText('Sat 10:09', w - 62, 11);
  g.globalAlpha = 0.4; g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(w * 0.27, h - 46, w * 0.46, 38, 10); g.fill(); g.globalAlpha = 1;
  ['#3b8df0', '#43c463', '#f5b73c', '#f0604d', '#8f6bea', '#ffffff', '#34b7c9', '#ef7ab0', '#8b9298', '#f0f0f0', '#2f3f5e'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect(w * 0.27 + 10 + i * 39, h - 42, 30, 30, 7); g.fill(); });
}, [1, 1]);
export const screenBlue = waves(['#8fc3ea', '#4f93cf', '#2a5f9e', '#79b8e6', '#163e73']);
export const screenGold = waves(['#f7d98c', '#e8a83c', '#c9762c', '#f2c25e', '#8e4a1f']);

// A sample project on the computer screen: rooms at the left and the plan at the right. And a page of code.
export const screenModel = () => draw(1280, 720, (g, w, h) => {
  g.fillStyle = '#1c1f26'; g.fillRect(0, 0, w, h); g.fillStyle = '#282c35'; g.fillRect(0, 0, w, 34); g.fillRect(0, 34, 210, h); g.fillRect(w - 250, 34, 250, h);
  const f = g.createLinearGradient(0, 34, 0, h); f.addColorStop(0, '#49566a'); f.addColorStop(1, '#262c37'); g.fillStyle = f; g.fillRect(214, 38, w - 468, h - 42);
  g.save(); g.translate(610, 410); const P = (x, y, z) => [(x - y) * 22, (x + y) * 11 - z * 24], poly = (p, c) => { g.fillStyle = c; g.strokeStyle = 'rgba(20,24,32,.55)'; g.beginPath(); p.forEach((v, i) => (i ? g.lineTo(...v) : g.moveTo(...v))); g.closePath(); g.fill(); g.stroke(); };
  poly([P(-9, -9, 0), P(9, -9, 0), P(9, 9, 0), P(-9, 9, 0)], '#5b6a5e');
  for (const [x, y, a, b, z, c] of [[-7, -6, 8, 6, 5, 0], [1, -6, 6, 9, 5, 1], [-7, 0, 8, 7, 5, 2], [1, 3, 6, 5, 8, 1]]) { const t = [['#c98a5a', '#e9dfcf', '#cfc4b2'], ['#b9774a', '#e3e6e0', '#c4cbc2'], ['#a9b3a0', '#efe6d6', '#d4c8b4']][c]; poly([P(x, y, 0.1), P(x + a, y, 0.1), P(x + a, y + b, 0.1), P(x, y + b, 0.1)], t[0]); poly([P(x, y, 0), P(x + a, y, 0), P(x + a, y, z), P(x, y, z)], t[1]); poly([P(x, y, 0), P(x, y + b, 0), P(x, y + b, z), P(x, y, z)], t[2]); }
  g.restore(); g.font = '15px Segoe UI, sans-serif'; g.fillStyle = '#d7dbe2'; ['File', 'Edit', 'View', 'Model', 'Light', 'Render'].forEach((t, i) => g.fillText(t, 16 + i * 66, 23));
  ['House', 'Main floor', 'Living room', 'Dining room', 'Kitchen', 'Upper floor', 'Primary suite', 'Nursery', 'Basement', 'Office', 'Outside'].forEach((t, i) => { if (i === 7) { g.fillStyle = '#c9762c'; g.fillRect(8, 48 + i * 27, 194, 24); } g.fillStyle = '#d7dbe2'; g.fillText(t, 20 + (i % 5 ? 16 : 0), 65 + i * 27); });
  ['Color', 'Gloss', 'Bump', 'Light', 'Turn'].forEach((t, i) => { g.fillStyle = '#aab1bd'; g.fillText(t, w - 232, 66 + i * 50); g.fillStyle = '#3a404c'; g.fillRect(w - 232, 76 + i * 50, 212, 8); g.fillStyle = '#7fb2e6'; g.fillRect(w - 232, 76 + i * 50, 212 * [0.7, 0.35, 0.5, 0.85, 0.2][i], 8); });
}, [1, 1]);
export const screenCode = () => draw(1280, 720, (g, w, h) => {
  const q = random(431), tones = ['#c586c0', '#9cdcfe', '#dcdcaa', '#ce9178', '#d4d4d4', '#6a9955', '#4ec9b0', '#b5cea8']; g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#252526'; g.fillRect(0, 0, 220, h); g.fillStyle = '#333333'; g.fillRect(0, 0, w, 32); g.fillStyle = '#007acc'; g.fillRect(0, h - 22, w, 22);
  for (let i = 0; i < 24; i++) { g.fillStyle = i === 6 ? '#37373d' : 'rgba(0,0,0,0)'; g.fillRect(0, 44 + i * 25, 220, 24); g.fillStyle = i % 7 === 0 ? '#e2c08d' : '#bfc4ca'; g.fillRect(22 + (i % 5 ? 16 : 0), 53 + i * 25, 60 + q() * 90, 7); }
  for (let col = 0; col < 2; col++) for (let i = 0; i < 36; i++) { let x = 268 + col * 520 + (Math.round(2.4 + 2.2 * Math.sin(i * 0.55 + col)) * 20); g.fillStyle = '#5a5a5a'; g.fillRect(236 + col * 520, 46 + i * 18, 14, 6); if (q() < 0.1) continue; for (let k = 0; k < 2 + q() * 6; k++) { const l = 14 + q() * 72; if (x + l > 735 + col * 520) break; g.fillStyle = tones[q() * 8 | 0]; g.fillRect(x, 45 + i * 18, l, 8); x += l + 8; } }
}, [1, 1]);

// ---- Pictures for the nursery ----

const paperOf = (g, w, h, color) => { g.fillStyle = color; g.fillRect(0, 0, w, h); };
const animal = (kind, paper, fur, belly) => () => draw(512, 640, (g, w, h) => {
  const q = random(451), dot = (x, y, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); }; paperOf(g, w, h, paper);
  for (let i = 0; i < 22; i++) { g.fillStyle = '#e3cf9d'; const x = q() * w, y = q() * h * 0.6, s = 3 + q() * 5; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * 0.6283, t = k % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * t, y + Math.sin(a) * t); } g.fill(); }
  if (kind === 'bunny') for (const e of [-1, 1]) { dot(256 + e * 52, 150, 32, 104, fur, e * 0.16); dot(256 + e * 52, 158, 16, 78, belly, e * 0.16); }
  if (kind === 'elephant') for (const e of [-1, 1]) { dot(256 + e * 134, 285, 92, 104, fur); dot(256 + e * 134, 290, 64, 76, belly); }
  if (kind === 'bear') for (const e of [-1, 1]) { dot(256 + e * 92, 196, 44, 44, fur); dot(256 + e * 92, 198, 24, 24, belly); }
  dot(256, 545, 150, 160, fur); dot(256, 575, 98, 120, belly); dot(256, 292, 134, 122, fur);
  if (kind === 'elephant') { g.strokeStyle = fur; g.lineWidth = 58; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 330); g.bezierCurveTo(256, 420, 262, 470, 318, 468); g.stroke(); g.strokeStyle = 'rgba(70,74,84,.35)'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(236, 372 + i * 20); g.lineTo(276, 370 + i * 20); g.stroke(); } }
  else { dot(256, 338, 52, 42, belly); dot(256, 318, 19, 13, '#4a3a34'); g.strokeStyle = '#4a3a34'; g.lineWidth = 4; g.beginPath(); g.moveTo(256, 330); g.lineTo(256, 344); g.moveTo(236, 352); g.quadraticCurveTo(256, 368, 276, 352); g.stroke(); }
  for (const e of [-1, 1]) { dot(256 + e * 54, 282, 11, 13, '#3a302c'); dot(256 + e * 54 - 3, 277, 4, 4, '#ffffff'); dot(256 + e * 84, 326, 21, 13, 'rgba(226,150,138,.45)'); }
  g.fillStyle = '#c39a92'; g.beginPath(); g.moveTo(256, 424); g.lineTo(212, 400); g.lineTo(212, 450); g.closePath(); g.fill(); if (kind !== 'elephant') { g.beginPath(); g.moveTo(256, 424); g.lineTo(300, 400); g.lineTo(300, 450); g.closePath(); g.fill(); }
  grain(g, w, h, q, 14, 2);
}, [1, 1]);
export const artBear = animal('bear', '#efe7da', '#a9805a', '#e4cfae'), artBunny = animal('bunny', '#e6e9df', '#d3c4b4', '#f2e4da'), artElephant = animal('elephant', '#e4e9ec', '#9aa6ae', '#c9b8b6');

// The covers of eight picture books.
export const kidsCover = i => draw(256, 340, (g, w, h) => {
  const q = random(470 + i), [paper, one, two] = [['#a9c0cf', '#f4efe6', '#2f3f5e'], ['#e6c39a', '#8a5632', '#fff6e6'], ['#b9c9ae', '#51634f', '#f4efe6'], ['#d9a79a', '#fff1e8', '#8c4a48'], ['#2f3f5e', '#efe0b0', '#a9c0cf'], ['#efe0b0', '#c9762c', '#51634f'], ['#c3b5d2', '#5b4a78', '#fff6ff'], ['#f0ebe0', '#a5603c', '#51634f']][i]; paperOf(g, w, h, paper);
  const dot = (x, y, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  if (i % 4 === 0) { dot(128, 200, 62, 62, one); if (i) dot(152, 184, 54, 54, paper); for (let k = 0; k < 24; k++) dot(q() * w, 80 + q() * 240, 2.4, 2.4, two); }
  else if (i % 4 === 1) { for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? one : two; g.beginPath(); g.moveTo(k * 62 - 40, 330); g.lineTo(k * 62 + 12, 170 + (k % 3) * 24); g.lineTo(k * 62 + 64, 330); g.fill(); } dot(190, 130, 24, 24, two); }
  else if (i % 4 === 2) { for (let k = 0; k < 9; k++) { const x = 28 + k * 25, t = 110 + q() * 90; g.strokeStyle = one; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 330); g.lineTo(x, 330 - t); g.stroke(); for (let j = 0; j < 6; j++) for (const e of [-1, 1]) dot(x + e * 10, 330 - t + j * 18, 11, 5, k % 2 ? one : two, e * 0.6); } }
  else { dot(128, 220, 66, 58, one); for (const e of [-1, 1]) { dot(128 + e * 48, 160, 22, 26, one); dot(128 + e * 24, 212, 6, 7, two); } dot(128, 236, 12, 8, two); }
  g.fillStyle = two; g.font = '700 31px Georgia, serif'; g.textAlign = 'center'; const t = ['Good Night Moon Boat', 'Up the Little Hill', 'In the Green Wood', 'Bear and Me', 'Stars for Three', 'One, Two, Three', 'The Sleepy Owl', 'Our First Garden'][i].split(' '), m = Math.ceil(t.length / 2); g.fillText(t.slice(0, m).join(' '), 128, 46, 236); g.fillText(t.slice(m).join(' '), 128, 80, 236);
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 9, h);
}, [1, 1]);
export const signThree = () => draw(1024, 256, (g, w, h) => { paperOf(g, w, h, '#f4eee3'); g.fillStyle = '#7a6656'; g.textAlign = 'center'; g.font = 'italic 104px Georgia, serif'; g.fillText('three little wonders', w / 2, 156, 740); g.fillStyle = '#c39a92'; for (const x of [70, w - 70]) { g.beginPath(); g.moveTo(x, 150); g.bezierCurveTo(x - 46, 112, x - 20, 78, x, 104); g.bezierCurveTo(x + 20, 78, x + 46, 112, x, 150); g.fill(); } grain(g, w, h, random(481), 10); }, [1, 1]);

// A whiteboard with a plan of the home and some notes.
export const boardPlan = () => draw(1024, 700, (g, w, h) => {
  paperOf(g, w, h, '#f6f7f7'); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#24408a'; const line = (...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) (i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1])); g.stroke(); };
  line(60, 120, 420, 118, 422, 320, 300, 322, 298, 470, 62, 468, 60, 120); line(60, 300, 180, 300); line(240, 300, 298, 300); line(300, 120, 300, 200); g.strokeStyle = '#b0332c'; line(100, 180, 180, 182, 178, 230, 102, 228, 100, 180); line(330, 220, 390, 220, 390, 280, 330, 280, 330, 220); line(110, 360, 200, 362, 198, 420, 112, 418, 110, 360);
  g.fillStyle = '#17181a'; g.font = 'italic 34px Segoe Print, Comic Sans MS, cursive'; ['Weekend list', '1. paint the trellis', '2. three name signs', '3. order the lamps', '4. film night on Friday'].forEach((t, i) => { g.fillStyle = i ? '#17181a' : '#24408a'; g.fillText(t, 500, 130 + i * 74); }); g.strokeStyle = '#24408a'; line(500, 146, 720, 144); g.strokeStyle = '#2f7a45'; line(470, 190, 482, 204, 500, 172);
  g.strokeStyle = 'rgba(60,70,80,.08)'; g.lineWidth = 26; for (let i = 0; i < 9; i++) line(80 + i * 100, 560 + (i % 3) * 20, 170 + i * 90, 610 - (i % 2) * 30);
}, [1, 1]);

// Small prints for the catalog frames. Each title has its own palette and composition.
export const landscape = name => draw(480, 360, (g, w, h) => {
  const seed = [...name].reduce((v, c) => v * 31 + c.charCodeAt(0), 1);
  const roll = random(seed);
  const tones = [
    ['#eee3cd', '#d68c62', '#bdc2b7', '#828e82', '#476457', '#294443'],
    ['#e8e1d4', '#c5916f', '#bbc6cf', '#8897a6', '#63768b', '#344f64'],
    ['#f1dbbc', '#e7ad64', '#ceb098', '#b87663', '#814548', '#4d3743']
  ][Math.floor(roll() * 3)];
  g.fillStyle = tones[0];
  g.fillRect(0, 0, w, h);
  g.fillStyle = tones[1];
  g.beginPath();
  g.arc(w * (.18 + roll() * .64), h * .32, 26 + roll() * 28, 0, Math.PI * 2);
  g.fill();
  for (let layer = 0; layer < 4; layer++) {
    const phase = roll() * 6;
    g.fillStyle = tones[2 + layer];
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4)
      g.lineTo(x, h * (.43 + layer * .13) + 30 * Math.sin(x / 112 + phase) + 8 * Math.cos(x / 31 + phase));
    g.lineTo(w, h);
    g.fill();
  }
  grain(g, w, h, roll, 11);
}, [1, 1]);
