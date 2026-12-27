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
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);

// Draws on a separate sheet and blurs it one time. A filter on each shape is thousands of times slower.
function soft(g, w, h, blur, paint) {
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  paint(sheet.getContext('2d'));
  g.filter = `blur(${blur}px)`;
  g.drawImage(sheet, 0, 0);
  g.filter = 'none';
}

// Changes each pixel by a small random amount.
function grain(g, w, h, r, amount, blur = 1) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let y = 0; y < h; y += blur) for (let x = 0; x < w; x += blur) {
    const n = (r() - 0.5) * amount;
    for (let j = 0; j < blur; j++) for (let i = 0; i < blur; i++) { const k = ((y + j) % h * w + (x + i) % w) * 4; p[k] += n; p[k + 1] += n; p[k + 2] += n; }
  }
  g.putImageData(d, 0, 0);
}

// Oak strips, 2 1/4 inches wide, that go left to right.
const oakTones = [[186, 118, 64], [172, 102, 52], [198, 132, 78], [160, 92, 46], [190, 124, 72], [178, 108, 58]];
export function oak(tones = oakTones, stain = [70, 34, 12]) {
  const r = random(7), W = 2048, H = 1024, rows = 16;
  return draw(W, H, g => {
    const h = H / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 500;
      while (x < W) {
        const w = 380 + r() * 620, tone = mix(tones[Math.floor(r() * tones.length)], tones[0], r() * 0.5);
        for (const shift of [0, -W, W]) {
          g.save();
          g.beginPath();
          g.rect(x + shift, i * h, w, h);
          g.clip();
          g.fillStyle = rgb(tone);
          g.fillRect(x + shift, i * h, w, h);
          const q = random(Math.floor(x * 13 + i * 977));
          // Long fine grain, and on some boards the arches of flat-sawn oak.
          for (let n = 0; n < 26; n++) {
            const y = i * h + q() * h, k = 0.72 + q() * 0.5;
            g.strokeStyle = `rgba(${mix(tone, stain, 0.55).map(Math.round).join()},${0.10 + q() * 0.22})`;
            g.lineWidth = 0.6 + q() * 1.6;
            g.beginPath();
            g.moveTo(x + shift, y);
            g.bezierCurveTo(x + shift + w * 0.3, y + (q() - 0.5) * 14 * k, x + shift + w * 0.6, y + (q() - 0.5) * 14 * k, x + shift + w, y + (q() - 0.5) * 8);
            g.stroke();
          }
          if (q() < 0.4) {
            const cx = x + shift + w * (0.2 + q() * 0.5), cy = i * h + h * (0.3 + q() * 0.4);
            for (let n = 1; n < 8; n++) {
              g.strokeStyle = `rgba(92,48,20,${0.26 - n * 0.02})`;
              g.lineWidth = 1.4;
              g.beginPath();
              g.ellipse(cx, cy, n * 26, n * 4.2, 0, 0, 7);
              g.stroke();
            }
          }
          g.fillStyle = 'rgba(58,26,10,.55)';
          g.fillRect(x + shift, i * h, 1.6, h);
          g.restore();
        }
        x += w;
      }
      g.fillStyle = 'rgba(58,26,10,.6)';
      g.fillRect(0, i * h, W, 1.8);
    }
    grain(g, W, H, r, 10, 2);
  }, [6, 3]);
}
// A pale version of the boards. The tint of a finish makes the other wood floors from it.
export const paleBoards = () => oak([[222, 196, 162], [212, 184, 148], [230, 206, 174], [204, 174, 138], [224, 198, 164], [216, 190, 154]], [120, 84, 52]);

export const carpet = (base = [214, 204, 190], seed = 3) => draw(512, 512, (g, w, h) => {
  const r = random(seed);
  g.fillStyle = rgb(base);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = r() * w, y = r() * h, s = 40 + r() * 70, light = r() < 0.5 ? '255,250,240' : '120,104,84';
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const f = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s);
      f.addColorStop(0, `rgba(${light},.022)`);
      f.addColorStop(1, `rgba(${light},0)`);
      g.fillStyle = f;
      g.fillRect(0, 0, w, h);
    }
  }
  grain(g, w, h, r, 34, 2);
  grain(g, w, h, r, 22);
}, [3, 3]);

// Gray noise for a soft surface.
export const fuzz = (size = 0.6, seed = 5, amount = 150) => draw(256, 256, (g, w, h) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, w, h);
  grain(g, w, h, random(seed), amount, 2);
  grain(g, w, h, random(seed + 1), amount * 0.6);
}, [size, size], { color: false });

// Square tiles with a joint. shift moves every second row. accent puts a small diamond on each corner.
export const tiles = ({ base, joint, size, count = 4, shift = 0, seed = 11, change = 0.04, line = 5, accent }) => draw(512, 512, (g, w, h) => {
  const r = random(seed), s = w / count;
  g.fillStyle = rgb(joint);
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < count; j++) for (let i = -1; i <= count; i++) {
    g.fillStyle = rgb(base, 1 - change / 2 + random(seed + j * 31 + (i + count) % count)() * change);
    g.fillRect(i * s + (j % 2) * shift * s + line / 2, j * s + line / 2, s - line, s - line);
  }
  if (accent) for (let j = 0; j <= count; j++) for (let i = 0; i <= count; i++) for (const [color, d] of [[joint, 0.19], [accent, 0.16]]) {
    g.fillStyle = rgb(color);
    g.beginPath();
    for (const [x, y] of [[d, 0], [0, d], [-d, 0], [0, -d]]) g.lineTo((i + x) * s, (j + y) * s);
    g.fill();
  }
  grain(g, w, h, r, 5, 2);
}, [size * count, size * count]);

// Small hexagons in rows. An even number of rows repeats without a seam.
export const hexagons = ({ base, joint, size, count = 12, rows = 14, seed = 13 }) => draw(512, 512, (g, w, h) => {
  const r = random(seed), s = w / count, radius = (s - 2.5) / Math.sqrt(3);
  g.fillStyle = rgb(joint);
  g.fillRect(0, 0, w, h);
  for (let j = 0; j <= rows; j++) for (let i = -1; i <= count; i++) {
    g.fillStyle = rgb(base, 0.92 + random(seed + j % rows * 31 + (i + count) % count)() * 0.12);
    g.beginPath();
    for (let k = 0; k < 6; k++) g.lineTo((i + (j % 2) / 2 + 0.5) * s + Math.sin(k * Math.PI / 3) * radius, j * h / rows + Math.cos(k * Math.PI / 3) * radius);
    g.fill();
  }
  grain(g, w, h, r, 5, 2);
}, [size * count, size * count]);

// The black, gray and cream granite of the kitchen.
export function granite() {
  const S = 640, r = random(21), n = 1500, cells = [];
  for (let i = 0; i < n; i++) cells.push([r() * S, r() * S, r()]);
  const grid = 24, step = S / grid, bins = Array.from({ length: grid * grid }, () => []);
  for (const c of cells) bins[Math.floor(c[1] / step) * grid + Math.floor(c[0] / step)].push(c);
  return draw(S, S, g => {
    const d = g.createImageData(S, S), p = d.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let a = 1e9, b = 1e9, id = 0;
      const wx = x + Math.sin(y / 6) * 2.5 + Math.sin(y / 14 + x / 19) * 3, wy = y + Math.sin(x / 7) * 2.5 + Math.cos(x / 17 - y / 12) * 3;
      const gx = Math.floor(wx / step), gy = Math.floor(wy / step);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const c of bins[(gy + j + grid) % grid * grid + (gx + i + grid) % grid]) {
        let dx = Math.abs(c[0] - ((wx % S) + S) % S), dy = Math.abs(c[1] - ((wy % S) + S) % S);
        dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
        const l = dx * dx + dy * dy;
        if (l < a) { b = a; a = l; id = c[2]; } else if (l < b) b = l;
      }
      const edge = Math.sqrt(b) - Math.sqrt(a), k = Math.min(1, Math.max(0, (edge - 0.1) / 2.8));
      const stone = id < 0.13 ? [58, 55, 54] : id < 0.3 ? [138, 134, 126] : id < 0.46 ? [200, 178, 142] : [228, 219, 198];
      const c = mix([74, 70, 66], stone, k), s = 0.93 + r() * 0.14, o = (y * S + x) * 4;
      p[o] = c[0] * s; p[o + 1] = c[1] * s; p[o + 2] = c[2] * s; p[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }, [1.45, 1.45]);
}

export const brick = () => draw(1024, 1024, (g, w, h) => {
  const r = random(31), rows = 12, cols = 4, bh = h / rows, bw = w / cols, m = 9;
  g.fillStyle = '#b9aa9c';
  g.fillRect(0, 0, w, h);
  const tones = [[146, 86, 72], [128, 76, 68], [168, 112, 96], [112, 70, 68], [158, 98, 80], [140, 104, 98], [182, 134, 118]];
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
    const q = random(j * 17 + (i + cols) % cols * 5 + 3), x = i * bw + (j % 2) * bw / 2;
    g.fillStyle = rgb(tones[Math.floor(q() * tones.length)], 0.9 + q() * 0.2);
    g.beginPath();
    g.roundRect(x + m / 2, j * bh + m / 2, bw - m, bh - m, 5);
    g.fill();
  }
  grain(g, w, h, r, 40, 3);
  grain(g, w, h, r, 18);
}, [2.72, 2.68]);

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

// Furniture wood with the grain left to right.
export const wood = (base, dark, size = 2.5, seed = 51) => draw(1024, 512, (g, w, h) => {
  const r = random(seed);
  g.fillStyle = rgb(base);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const y = r() * h, a = (r() - 0.5) * 16;
    g.strokeStyle = `rgba(${dark.join()},${0.03 + r() * 0.14})`;
    g.lineWidth = 0.6 + r() * 3;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(w * 0.33, y + a, w * 0.66, y - a, w, y);
    g.stroke();
  }
  grain(g, w, h, r, 8, 2);
}, [size, size / 2]);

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

// Cream stone with soft veins, for the tub and the vanity tops.
export const marble = (base = '#e9e0d6', vein = '196,178,166,.35') => draw(1024, 1024, (g, w, h) => {
  const r = random(101);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  soft(g, w, h, 6, g => { for (let i = 0; i < 46; i++) {
    g.strokeStyle = r() < 0.6 ? 'rgba(255,252,248,.55)' : `rgba(${vein})`;
    g.lineWidth = 4 + r() * 22;
    let x = r() * w, y = r() * h;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.3) * 260; y += (r() - 0.5) * 180; g.quadraticCurveTo(x - 60, y + (r() - 0.5) * 120, x, y); }
    g.stroke();
  } });
}, [4, 4]);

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

export function stone() {
  const S = 384, G = 9, r = random(141), cells = [];
  // One stone in each square of a loose grid, so only the 9 nearest squares can matter.
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) cells.push([(i + 0.1 + r() * 0.8) * S / G, (j + 0.1 + r() * 0.8) * S / G, r(), 0.75 + r() * 0.5]);
  const colors = [[150, 150, 152], [122, 128, 136], [168, 150, 146], [196, 186, 172], [104, 112, 120], [146, 128, 126], [178, 176, 170]];
  return draw(S, S, g => {
    const d = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let a = 1e9, b = 1e9, near = null;
      const gx = Math.floor(x / S * G), gy = Math.floor(y / S * G);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const c = cells[(gy + j + G) % G * G + (gx + i + G) % G];
        let dx = Math.abs(c[0] - x), dy = Math.abs(c[1] - y);
        dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
        const l = Math.sqrt(dx * dx * 0.72 + dy * dy) * c[3];
        if (l < a) { b = a; a = l; near = c; } else if (l < b) b = l;
      }
      const k = Math.min(1, Math.max(0, (b - a - 1.5) / 4)), c = mix([176, 170, 160], colors[Math.floor(near[2] * colors.length)], k), s = 0.88 + r() * 0.2 - (1 - k) * 0.06, o = (y * S + x) * 4;
      d.data[o] = c[0] * s; d.data[o + 1] = c[1] * s; d.data[o + 2] = c[2] * s; d.data[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }, [6.5, 6.5]);
}

// Ground: a base color with spots of other colors.
export const ground = (base, spots, size, seed, amount = 26) => draw(512, 512, (g, w, h) => {
  const r = random(seed);
  g.fillStyle = rgb(base);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${spots[Math.floor(r() * spots.length)].join()},${0.12 + r() * 0.3})`; g.fillRect(r() * w, r() * h, 2 + r() * 7, 2 + r() * 5); }
  grain(g, w, h, r, amount, 2);
}, [size, size]);

export const lattice = () => draw(256, 256, (g, w, h) => {
  g.fillStyle = '#2b1c14';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b3713f';
  g.lineWidth = 17;
  for (let i = -4; i <= 8; i++) for (const s of [1, -1]) { g.beginPath(); g.moveTo(i * 64, s > 0 ? 0 : h); g.lineTo(i * 64 + h, s > 0 ? h : 0); g.stroke(); }
}, [1.6, 1.6]);

// The sky with thin clouds, and the line of trees on the horizon.
export function sky() {
  const w = 2048, h = 1024, canvas = document.createElement('canvas'), g = canvas.getContext('2d'), r = random(151);
  canvas.width = w;
  canvas.height = h;
  const f = g.createLinearGradient(0, 0, 0, h / 2);
  f.addColorStop(0, '#3f7ccb'); f.addColorStop(0.6, '#79ace2'); f.addColorStop(1, '#cfe1ee');
  g.fillStyle = f;
  g.fillRect(0, 0, w, h / 2 + 2);
  g.fillStyle = '#8f8b76';
  g.fillRect(0, h / 2, w, h / 2);
  soft(g, w, h, 9, g => { for (let i = 0; i < 260; i++) {
    const x = r() * w, y = h * (0.14 + r() * 0.3), s = 30 + r() * 130;
    g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.16})`;
    for (const o of [-w, 0, w]) { g.beginPath(); g.ellipse(x + o, y, s, s * (0.08 + r() * 0.1), -0.12, 0, 7); g.fill(); }
  } });
  soft(g, w, h, 1, g => { for (let i = 0; i < 7000; i++) {
    const x = r() * w, top = 8 + r() * 20 + 6 * Math.sin(x / 60), c = [[104, 94, 84], [126, 112, 96], [92, 88, 76], [150, 118, 74], [72, 84, 66]][Math.floor(r() * 5)];
    g.fillStyle = `rgba(${c.join()},.5)`;
    g.fillRect(x, h / 2 - top, 1 + r() * 2.5, top + 3);
  } });
  const t = new THREE.CanvasTexture(canvas);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Drawings for the pictures that a PuttyPNG leaves out ----

// A navy wallpaper border with a vine. It fills the height of its strip.
export const vine = () => draw(768, 192, (g, w, h) => {
  g.fillStyle = '#18233f';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7f2632';
  for (const y of [5, h - 11]) g.fillRect(0, y, w, 6);
  const wave = x => h / 2 + Math.sin(x / w * Math.PI * 4) * 30;
  g.strokeStyle = '#9b8a66';
  g.lineWidth = 5;
  g.beginPath();
  for (let x = 0; x <= w; x += 8) g.lineTo(x, wave(x));
  g.stroke();
  const petals = (x, y, count, far, size, color) => {
    g.fillStyle = color;
    for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far, size, size * 0.56, a, 0, 7); g.fill(); }
  };
  for (let i = 0; i < 4; i++) {
    const x = (i + 0.5) * w / 4, y = wave(x);
    petals(x, y, 6, 40, 20, i % 2 ? '#48677d' : '#4d7060');
    petals(x, y, 8, 21, 17, i % 2 ? '#a63a42' : '#d6bf92');
    petals(x, y, 6, 8, 8, i % 2 ? '#e6d3a6' : '#a63a42');
    petals(x + w / 8, h - wave(x + w / 8 - 48), 5, 7, 6, '#7f9bb8');
  }
}, [1, 1]);

// The glow in the fireplace.
export const flames = () => draw(240, 150, (g, w, h) => {
  g.fillStyle = '#0c0706';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  const r = random(191);
  const glow = (x, y, size, color, tall = 1) => {
    g.save();
    g.translate(x, y);
    g.scale(1, tall);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, size);
    f.addColorStop(0, `rgba(${color},.9)`);
    f.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = f;
    g.fillRect(-size, -size, size * 2, size * 2);
    g.restore();
  };
  glow(w / 2, h * 0.72, 118, '120,40,8', 0.62);
  for (let i = 0; i < 26; i++) glow(w * (0.2 + r() * 0.6), h * (0.62 + r() * 0.14), 7 + r() * 13, i % 3 ? '214,92,18' : '255,190,96', 1.5 + r() * 1.1);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#1d0f0a';
  for (const [x, y, turn] of [[62, 122, 0.06], [96, 128, -0.1]]) { g.save(); g.translate(x, y); g.rotate(turn); g.fillRect(0, 0, 88, 12); g.restore(); }
}, [1, 1]);

// The mountain lake on a television.
export const lake = () => draw(320, 180, (g, w, h) => {
  const f = g.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of [[0, '#6f9bc6'], [0.45, '#f0cfae'], [0.56, '#8fa9bd'], [1, '#33506b']]) f.addColorStop(at, color);
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  const shore = h * 0.56;
  for (const [color, tall, seed] of [['#7c86a6', 62, 1.1], ['#4c5f63', 26, 2.7]]) for (const way of [-1, 0.6]) {
    g.globalAlpha = way < 0 ? 1 : 0.5;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, shore);
    for (let x = 0; x <= w; x += 10) g.lineTo(x, shore + way * tall * (0.35 + 0.65 * Math.abs(Math.sin(x / 47 + seed)) * (0.7 + 0.3 * Math.cos(x / 13))));
    g.lineTo(w, shore);
    g.fill();
  }
}, [1, 1]);

// A rug with a plain field and two borders.
export const rug = (field, line) => draw(256, 256, (g, w, h) => {
  for (const [edge, color] of [[0, line], [16, field], [26, line], [32, field]]) { g.fillStyle = color; g.fillRect(edge, edge, w - edge * 2, h - edge * 2); }
  g.strokeStyle = line;
  g.lineWidth = 3;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(56 + i * 48, 56 + j * 48, 12, 17, (i + j) % 2 * 1.57, 0, 7); g.stroke(); }
  grain(g, w, h, random(201), 16);
}, [1, 1]);

// A quiet landscape for a picture frame. It needs no canvas.
export function print() {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const x = col / n, y = row / n;
    const color = y < 0.22 + 0.11 * Math.cos(x * 5) ? [68, 89, 81]
      : y < 0.37 + 0.1 * Math.sin(x * 6 - 2) ? [131, 150, 141]
      : y < 0.48 + 0.11 * Math.cos(x * 7 - 1) ? [204, 193, 168]
      : (x - 0.67) ** 2 + (y - 0.7) ** 2 < 0.014 ? [195, 127, 87] : [239, 230, 208];
    pixels.set([...color, 255], (row * n + col) * 4);
  }
  const t = new THREE.DataTexture(pixels, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

const loader = new THREE.TextureLoader(), pictures = [];
// A picture that crops.py cut from a listing photo. size gives a repeating fabric; without it the picture fills its shape.
// A PuttyPNG leaves these pictures out. draw then gives a drawing for the same place.
let artwork;
export function useAssets(assets) { artwork = assets; }
export function photo(name, draw, size = null) {
  const data = artwork['art/' + name + '.jpg'];
  if (!data) return draw();
  let ready;
  pictures.push(new Promise(done => { ready = done; }));
  const t = loader.load('data:image/jpeg;base64,' + data, ready, undefined, () => { console.error(`The picture ${name} is missing.`); ready(); });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (size) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size[0], 1 / size[1]); }
  return t;
}
export const picturesReady = () => Promise.all(pictures);
