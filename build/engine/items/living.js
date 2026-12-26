// The living room and the dining room of the Ideal Furnishing.
import * as THREE from 'three';
import { define } from '../catalog.js';
import { rect } from '../kit.js';
import { random } from '../textures.js';
import { bookRow, cushion, loft, neutral, pillow, spin, taper, warm } from './parts.js';

const LEATHER = { Cognac: { cloth: ['leather', { color: '#7d4a2b' }], wood: 'walnut', small: ['linen', { color: '#e6ddcd' }], other: ['velvet', { color: '#3f5546' }] }, Chocolate: { cloth: ['leather', { color: '#4a2f20' }] }, Cream: { cloth: ['leather', { color: '#d9c8ae' }], other: ['velvet', { color: '#8a5632' }] }, Black: { cloth: ['leather', { color: '#26231f' }], wood: 'espresso' }, Linen: { cloth: 'linen', wood: 'paleWood' } };

// An L-shaped sofa, 5.4 by 7.2 feet. The short part has its back at +y, and the long part is at the left (hand -1) or at
// the right (hand 1).
define('corner-sofa', { name: 'L-shaped leather sofa', group: 'Seating', styles: Object.fromEntries(['Left', 'Right'].flatMap((side, i) => Object.entries(LEATHER).map(([n, s]) => [`${n} ${side.toLowerCase()}`, { ...LEATHER.Cognac, ...s, hand: i ? 1 : -1 }]))), draw(kit, s) {
  const F = s.cloth, W = 2.7, L = 3.6, D = 3.05, e = s.hand, X = (a, b) => (e < 0 ? [a, b] : [-b, -a]), C = (x, y, z, r, more) => cushion(kit, F, X(...x), y, z, r, { piping: F, puff: 0.13, folds: 1.5, ...more });
  // The base and the feet
  kit.box(F, X(-W, W), [L - D + 0.12, L - 0.05], [0.32, 1.0], 0.1); kit.box(F, X(-W + 0.05, -W + D - 0.12), [-L, L - 0.05], [0.32, 1.0], 0.1);
  for (const [x, y] of [[-W + 0.25, L - 0.25], [W - 0.25, L - 0.25], [W - 0.25, L - D + 0.35], [-W + 0.25, -L + 0.25], [-W + D - 0.4, -L + 0.25], [-W + D - 0.4, 0]]) kit.post(s.wood, -e * x, y, [0, 0.36], 0.055, 0.095, 14);
  // The backs and the arms
  cushion(kit, F, X(-W, W), [L - 0.72, L], [0.7, 2.42], 0.2, { puff: 0.04 }); cushion(kit, F, X(-W, -W + 0.72), [-L + 0.1, L], [0.7, 2.42], 0.2, { puff: 0.04 });
  cushion(kit, F, X(W - 0.58, W), [L - D + 0.02, L - 0.12], [0.42, 1.98], 0.19, { puff: 0.06 }); cushion(kit, F, X(-W + 0.12, -W + D - 0.05), [-L, -L + 0.58], [0.42, 1.98], 0.19, { puff: 0.06 });
  // The seats: the corner, one at the short part and two at the long part
  const inner = -W + D - 0.12, z = [0.96, 1.52], front = L - D;
  C([-W + 0.7, inner], [front + 0.02, L - 0.7], z, 0.17); C([inner + 0.02, W - 0.56], [front - 0.04, L - 0.7], z, 0.17);
  const y0 = -L + 0.56, half = (front - y0) / 2; for (const i of [0, 1]) C([-W + 0.7, inner + 0.06], [y0 + i * half + 0.01, y0 + (i + 1) * half - 0.01], z, 0.17);
  // The back cushions lean back.
  const lean = (x, y, turn, w) => kit.with(new THREE.Matrix4().makeRotationZ(turn).setPosition(x, y, 1.5), () => kit.with(spin('X', -13, 0, 0, 0), () => cushion(kit, F, [-w / 2, w / 2], [-0.3, 0.3], [-0.1, 1.42], 0.26, { puff: 0.15, folds: 1.8, piping: F })));
  const sx = x => -e * x; lean(sx((inner + W - 0.56) / 2), L - 0.95, 0, W - 0.58 - inner); lean(sx(-W + 1.75), L - 0.92, 0, 1.4);
  for (const i of [0, 1]) lean(sx(-W + 0.95), y0 + (i + 0.5) * half, e < 0 ? Math.PI / 2 : -Math.PI / 2, half - 0.04);
  lean(sx(-W + 0.95), front + 0.55, e < 0 ? Math.PI / 2 : -Math.PI / 2, 1.2);
  // Loose pillows
  pillow(kit, s.small, sx(W - 1.0), L - 1.35, 2.1, 1.45, 1.35, 66); kit.with(new THREE.Matrix4().makeRotationZ(e < 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(sx(-W + 1.42), y0 + 0.55, 2.1), () => { pillow(kit, s.other, 0, 0, 0, 1.4, 1.3, 64); });
  kit.at(0, 0, 0, 0, () => { kit.block(X(-W, W), [L - D, L], [0, 2.4]); kit.block(X(-W, -W + D), [-L, L], [0, 2.4]); });
} });

define('game-table', { name: 'Low table for games', group: 'Tables', styles: { Walnut: { wood: 'walnut', metal: 'agedBrass' }, Oak: { wood: 'paleWood' }, Black: { wood: 'espresso' } }, draw(kit, s, M) {
  const w = 1.95, d = 1.35, h = 1.5, m = s.wood; const p = []; for (const [cx, cy, a0] of [[w - 0.3, d - 0.3, 0], [-w + 0.3, d - 0.3, 90], [-w + 0.3, -d + 0.3, 180], [w - 0.3, -d + 0.3, 270]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i * 11.25) * Math.PI / 180; p.push([cx + 0.3 * Math.cos(a), cy + 0.3 * Math.sin(a)]); }
  kit.solid(m, p, [h - 0.11, h]); kit.solid(m, p.map(([x, y]) => [x * 0.93, y * 0.91]), [h - 0.3, h - 0.1]); kit.solid(m, p.map(([x, y]) => [x * 0.86, y * 0.82]), [0.42, 0.49]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { taper(kit, m, [[x * (w - 0.12), y * (d - 0.12), 0.08], [x * (w - 0.3), y * (d - 0.28), h - 0.2]], [0.055, 0.1], 14, 10); kit.post(s.metal, x * (w - 0.115), y * (d - 0.115), [0, 0.1], 0.055, 0.057, 14); }
  for (const [x, y, z, sx, sy, sz, c] of [[-0.75, 0, 0.49, 0.9, 0.62, 0.17, '#7c3b36'], [-0.72, 0.02, 0.66, 0.84, 0.6, 0.15, '#2f4a5e'], [0.7, 0, 0.49, 0.75, 0.75, 0.18, '#51634f']]) kit.box(M.like('linen', { color: c }), [x - sx / 2, x + sx / 2], [y - sy / 2, y + sy / 2], [z, z + sz], 0.01);
  kit.block([-w, w], [-d, d], [0, h]);
} });

// A board of 19 hexagons with houses, roads, cards and dice.
define('board-game', { name: 'Board game', group: 'Leisure', on: 'table', draw(kit, s, M) {
  const colors = { wheat: '#d9b04c', forest: '#3f6b3a', field: '#93b45a', clay: '#b05f3a', rock: '#8b8d90', sand: '#d8c79a' }, kinds = 'wheat forest field clay rock wheat field forest rock sand clay forest wheat field clay rock field forest wheat'.split(' '), R = 0.17, q = random(9);
  const hex = (r, turn = 0) => Array.from({ length: 6 }, (_, i) => { const a = (i * 60 + 30 + turn) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; }), move = (p, x, y) => p.map(([a, b]) => [a + x, b + y]);
  kit.solid(M.like('cabinet', { color: '#5e8fae' }), hex(R * 5.05, 30), [0, 0.018]);
  let i = 0; for (let r = -2; r <= 2; r++) for (let c = Math.max(-2, -2 - r); c <= Math.min(2, 2 - r); c++) { const x = R * Math.sqrt(3) * (c + r / 2), y = R * 1.5 * r, k = kinds[i++]; kit.solid(M.like('cabinet', { color: colors[k] }), move(hex(R * 0.97), x, y), [0.018, 0.034]); if (k !== 'sand') kit.post(M.paper, x, y, [0.034, 0.042], 0.045, 0.045, 16); if (k === 'forest') for (let j = 0; j < 4; j++) kit.post(M.pineTree, x + (q() - 0.5) * 0.2, y + 0.08 + (q() - 0.5) * 0.07, [0.034, 0.1], 0.02, 0.002, 6); if (k === 'rock') for (let j = 0; j < 3; j++) kit.post(M.concrete, x + (q() - 0.5) * 0.18, y + 0.09, [0.034, 0.09], 0.035, 0.004, 5); }
  const teams = ['#b0332c', '#2f5a9c', '#efece4', '#d9842c'].map(color => M.like('cabinet', { color }));
  const spots = [[-0.29, 0.25], [0.147, 0.34], [0.44, 0.0], [0.147, -0.34], [-0.29, -0.255], [-0.44, 0.0], [0.0, 0.085], [0.295, -0.255]]; spots.forEach(([x, y], n) => { const m = teams[n % 4]; kit.at(x, y, 0.034, n * 37, () => { kit.box(m, [-0.022, 0.022], [-0.018, 0.018], [0, 0.03]); kit.solid(m, [[-0.02, -0.016], [0.02, -0.016], [0.02, 0.016], [-0.02, 0.016]], [0.03, 0.045]); }); kit.at(x, y, 0.034, n * 60 + 30, () => kit.box(m, [0.03, 0.14], [-0.009, 0.009], [0, 0.016])); });
  for (const [x, y, a, t] of [[-0.55, -1.02, 8, 0], [1.2, -0.3, 85, 1], [0.45, 1.02, 172, 2], [-1.25, 0.35, 268, 3]]) kit.at(x, y, 0, a, () => { for (let j = 0; j < 5; j++) kit.at((j - 2) * 0.075, 0, 0.002 + j * 0.003, (2 - j) * 7, () => kit.box(j % 2 ? M.paper : M.like('linen', { color: ['#d9b04c', '#3f6b3a', '#93b45a', '#b05f3a'][t] }), [-0.075, 0.075], [-0.115, 0.115], [0, 0.003])); for (let j = 0; j < 4; j++) kit.box(teams[t], [0.28 + j * 0.035, 0.3 + j * 0.035], [-0.06, 0.05], [0, 0.017]); });
  for (const [x, y, a] of [[0.98, 0.5, 20], [1.06, 0.38, 55]]) kit.at(x, y, 0, a, () => { kit.box(M.white, [-0.028, 0.028], [-0.028, 0.028], [0, 0.056], 0.008); kit.post(M.black, 0, 0, [0.056, 0.0575], 0.007, 0.007, 8); });
  for (const [k, x] of [-1.0, -0.82].entries()) for (let j = 0; j < 8; j++) kit.at(x, 0.72, 0.004 * j, (j * 7) % 5 - 2, () => kit.box(j % 2 ? M.paper : M.like('linen', { color: k ? '#2f4a5e' : '#7c3b36' }), [-0.075, 0.075], [-0.11, 0.11], [0, 0.004]));
} });
define('chess-set', { name: 'Chess set', group: 'Leisure', on: 'table', model: { file: 'chess', high: 0.32 } });

define('wall-tv', { name: 'Large TV on the wall', group: 'Leisure', on: 'wall', styles: { '75 inch': { w: 5.46, h: 3.13, screen: 'screen-lake' }, '65 inch': { w: 4.75, h: 2.73 }, '55 inch': { w: 4.03, h: 2.32 }, 'Off': { screen: 'blackGlass' } }, draw(kit, s, M) {
  const w = s.w / 2, h = s.h / 2; kit.box(M.black, [-0.9, 0.9], [-0.1, 0], [-0.6, 0.6]); kit.box(M.black, [-w, w], [-0.2, -0.08], [-h, h], 0.02); kit.box(M.darkSteel, [-w - 0.008, w + 0.008], [-0.203, -0.17], [-h - 0.008, h + 0.008], 0.006);
  kit.picture(s.screen, [-w + 0.03, w - 0.03], -0.206, [-h + 0.035, h - 0.03]); if (s.screen !== M.blackGlass) kit.lamp([0, -0.4, 0], [0.75, 0.72, 0.78], { half: [w * 0.8, h * 0.8], down: [0, -1, 0], cone: 1 });
} });
define('sound-bar', { name: 'Sound bar', group: 'Leisure', on: 'table', draw(kit, s, M) { kit.box(M.black, [-1.7, 1.7], [-0.17, 0.17], [0, 0.2], 0.06); } });

// ---- The desk with two iMacs -----------------------------------------------------------------

const COLORS = { Blue: { back: '#2d5b86', chin: '#a9c4da', stand: '#9dbbd3', screen: 'screen-blue' }, Gold: { back: '#d9a62c', chin: '#efd9a0', stand: '#e8cf92', screen: 'screen-gold' }, Silver: { back: '#c9cbcd', chin: '#dedfe0', stand: '#d5d6d8', screen: 'screen-blue' }, Pink: { back: '#c4505a', chin: '#f0c5c5', stand: '#e8b8ba', screen: 'screen-gold' } };
const alloy = (M, color) => M.like('steel', { color, metal: 0.35, rough: 0.38 });
define('imac', { name: 'iMac M1, 24 inch', group: 'Office', on: 'table', styles: COLORS, draw(kit, s, M) {
  // 547 by 461 mm, and 11.5 mm thin.
  const w = 0.897, z0 = 0.33, z1 = 1.512, y = -0.03, chin = alloy(M, s.chin), back = alloy(M, s.back), stand = alloy(M, s.stand);
  kit.box(back, [-w, w], [y, y + 0.03], [z0, z1], 0.014); kit.box(chin, [-w, w], [y - 0.008, y + 0.006], [z0, z0 + 0.2], 0.006); kit.box(M.white, [-w, w], [y - 0.008, y + 0.006], [z0 + 0.2, z1], 0.006);
  kit.picture(s.screen, [-w + 0.038, w - 0.038], y - 0.0095, [z0 + 0.24, z1 - 0.038]); kit.post(M.black, 0, y - 0.0092, [z1 - 0.022, z1 - 0.018], 0.006, 0.006, 8);
  kit.box(stand, [-0.24, 0.24], [0.0, 0.03], [0.02, 0.86], 0.01); kit.box(stand, [-0.24, 0.24], [-0.24, 0.24], [0, 0.026], 0.012); kit.box(stand, [-0.12, 0.12], [-0.005, 0.03], [0.72, 0.9], 0.01);
  kit.lamp([0, y - 0.12, 0.95], [0.16, 0.17, 0.19], { half: [0.7, 0.45], down: [0, -1, 0], cone: 1 });
} });
define('apple-keyboard', { name: 'Apple keyboard', group: 'Office', on: 'table', styles: COLORS, draw(kit, s, M) {
  const w = 0.458, d = 0.188; kit.with(spin('X', 1.6, 0, 0, 0.012), () => { kit.box(alloy(M, s.chin), [-w, w], [-d, d], [0, 0.02], 0.009); for (let r = 0; r < 6; r++) { const y = d - 0.03 - r * 0.0585, row = r === 5 ? [1, 1, 1, 1.3, 5.2, 1.3, 1, 1, 1] : r === 0 ? Array(14).fill(1) : r === 1 ? [...Array(13).fill(1), 1.5] : r === 2 ? [1.5, ...Array(13).fill(1)] : r === 3 ? [1.8, ...Array(11).fill(1), 1.8] : [2.35, ...Array(10).fill(1), 2.35], all = row.reduce((a, b) => a + b); let x = -w + 0.014; for (const k of row) { const wide = k / all * (2 * w - 0.028); kit.box(M.white, [x + 0.003, x + wide - 0.003], [y - 0.025, y + 0.025], [0.02, 0.027]); x += wide; } } });
} });
define('apple-mouse', { name: 'Apple mouse', group: 'Office', on: 'table', styles: COLORS, draw(kit, s, M) {
  const r = (z, x, y) => ({ z, x, y, p: 3 }); loft(kit, alloy(M, s.chin), [r(0.004, 0.088, 0.178), r(0.026, 0.093, 0.186)], { sides: 32 }); loft(kit, M.like('white', { rough: 0.12 }), [r(0.026, 0.093, 0.186), r(0.044, 0.089, 0.176), r(0.058, 0.074, 0.146), r(0.067, 0.045, 0.09), r(0.069, 0.01, 0.02)], { sides: 32, cap: [false, true] });
} });
define('small-desk', { name: 'Small desk', group: 'Office', styles: { Oak: { wood: 'paleWood', top: 'white', metal: 'agedBrass' }, Walnut: { wood: 'walnut', top: 'walnut' }, White: { wood: 'whiteWood' } }, draw(kit, s) {
  const w = 2.35, d = 1.0, h = 2.42; kit.box(s.wood, [-w, w], [-d, d], [h - 0.09, h], 0.02); kit.box(s.top, [-w + 0.06, w - 0.06], [-d + 0.05, d - 0.05], [h, h + 0.012], 0.005); kit.box(s.wood, [-w + 0.15, w - 0.15], [-d + 0.12, d - 0.06], [h - 0.46, h - 0.09], 0.01);
  for (const [a, b] of [[-w + 0.2, -0.78], [-0.74, 0.74], [0.78, w - 0.2]]) { kit.box(s.wood, [a, b], [-d + 0.075, -d + 0.12], [h - 0.43, h - 0.12], 0.01); kit.ball(s.metal, (a + b) / 2, -d + 0.035, h - 0.275, 0.04, 1, 1, 1, 12); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) taper(kit, s.wood, [[x * (w - 0.1), y * (d - 0.08), 0], [x * (w - 0.24), y * (d - 0.2), h - 0.4]], [0.05, 0.095], 14, 10);
  kit.block([-w, w], [-d, d], [0, h]);
} });
define('desk-chair', { name: 'Soft desk chair', group: 'Office', styles: { Cream: { cloth: ['teddy', { color: '#e9e0d1' }], metal: 'agedBrass' }, Blue: { cloth: ['velvet', { color: '#5e7c96' }] }, Cognac: { cloth: ['leather', { color: '#8a5632' }] }, Black: { cloth: ['leather', { color: '#26231f' }], metal: 'chrome' } }, draw(kit, s, M) {
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3, c = Math.cos(a), e = Math.sin(a); taper(kit, s.metal, [[0, 0, 0.42], [c * 0.5, e * 0.5, 0.32], [c * 0.92, e * 0.92, 0.2]], [0.06, 0.05, 0.035], 10, 10); kit.ball(M.black, c * 0.92, e * 0.92, 0.09, 0.09, 0.6, 1, 1, 12); } kit.post(s.metal, 0, 0, [0.4, 1.3], 0.05); kit.post(M.black, 0, 0, [1.18, 1.34], 0.2, 0.3, 20);
  loft(kit, s.cloth, [{ z: 1.3, x: 0.62, y: 0.6, p: 2.6 }, { z: 1.36, x: 0.8, y: 0.78, p: 2.6 }, { z: 1.56, x: 0.84, y: 0.82, p: 2.6 }, { z: 1.68, x: 0.74, y: 0.72, p: 2.5 }, { z: 1.72, x: 0.4, y: 0.4 }, { z: 1.725, x: 0.1, y: 0.1 }], { sides: 36 });
  // The round back: a soft shell around three sides.
  const n = 30, rows = 10, points = [], index = []; for (const side of [0, 1]) for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const f = i / n * 2 - 1, a = f * 1.95, t = j / rows, top = 1.02 - 0.42 * Math.abs(f) ** 2.2, edge = Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 8)) * Math.sqrt(Math.max(0, 1 - Math.abs(f) ** 10)), r = 0.86 + 0.12 * t + (side ? 1 : -1) * 0.1 * edge; points.push(Math.sin(a) * r, Math.cos(a) * r * 0.96, 1.42 + t * top); }
  for (const side of [0, 1]) { const from = side * (n + 1) * (rows + 1); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = from + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; index.push(...(side ? [a, c, d, a, d, b] : [a, d, c, a, b, d])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(index); g.computeVertexNormals(); kit.put(s.cloth, g);
  kit.block([-0.75, 0.75], [-0.75, 0.8], [0, 2.4]);
} });

// ---- Dining room ---------------------------------------------------------------------------------------

define('dining-table', { name: 'Dining table for ten', group: 'Tables', styles: { Oak: { wood: 'fruitwood' }, 'Pale oak': { wood: 'paleWood' }, Walnut: { wood: 'walnut' }, Black: { wood: 'espresso' }, White: { wood: 'whiteWood' } }, draw(kit, s) {
  // 8 by 3.5 feet, with four boards and two turned columns.
  const w = 4.0, d = 1.75, h = 2.5, m = s.wood; for (let i = 0; i < 4; i++) kit.box(m, [-w + 0.42, w - 0.42], [-d + i * d / 2 + 0.003, -d + (i + 1) * d / 2 - 0.003], [h - 0.15, h], 0.012); for (const e of [-1, 1]) kit.box(m, [Math.min(e * w, e * (w - 0.415)), Math.max(e * w, e * (w - 0.415))], [-d, d], [h - 0.15, h], 0.016);
  kit.box(m, [-w + 0.55, w - 0.55], [-d + 0.5, d - 0.5], [h - 0.36, h - 0.14], 0.015);
  for (const x of [-2.35, 2.35]) { kit.box(m, [x - 0.28, x + 0.28], [-1.25, 1.25], [h - 0.5, h - 0.3], 0.05); for (const y of [-0.42, 0.42]) kit.turned(m, x, y, 0.26, [[0.2, 0], [0.24, 0.08], [0.14, 0.18], [0.13, 0.26], [0.27, 0.62], [0.28, 0.82], [0.17, 1.12], [0.12, 1.22], [0.18, 1.3], [0.2, 1.36], [0.13, 1.46], [0.2, 1.76]], 28); kit.box(m, [x - 0.26, x + 0.26], [-1.3, 1.3], [0.1, 0.32], 0.06); for (const y of [-1.18, 1.18]) kit.ball(m, x, y, 0.07, 0.14, 1.2, 1, 0.55, 14); }
  kit.box(m, [-2.35, 2.35], [-0.11, 0.11], [0.5, 0.7], 0.03);
  kit.block([-w, w], [-d, d], [0, h]);
} });
define('cloth-chair', { name: 'Soft dining chair', group: 'Seating', styles: { Linen: { cloth: ['linen', { color: '#d9cfbd' }], wood: 'walnut', metal: 'agedBrass' }, Sage: { cloth: ['velvet', { color: '#979a84' }] }, Navy: { cloth: ['velvet', { color: '#2f3f5e' }] }, Rust: { cloth: ['velvet', { color: '#a5603c' }] }, Leather: { cloth: ['leather', { color: '#8a5632' }] } }, draw(kit, s) {
  const w = 0.76, F = s.cloth, m = s.wood; for (const x of [-1, 1]) { taper(kit, m, [[x * (w - 0.08), -0.68, 0], [x * (w - 0.12), -0.62, 1.3]], [0.04, 0.075], 12, 8); taper(kit, m, [[x * (w - 0.1), 0.9, 0], [x * (w - 0.14), 0.7, 0.9], [x * (w - 0.14), 0.66, 1.35]], [0.042, 0.065, 0.075], 12, 12); }
  cushion(kit, F, [-w, w], [-0.76, 0.76], [1.28, 1.62], 0.12, { puff: 0.09, piping: F });
  kit.with(spin('X', -10, 0, 0.68, 1.5), () => { cushion(kit, F, [-w + 0.02, w - 0.02], [-0.15, 0.15], [-0.05, 1.72], 0.13, { puff: 0.06, piping: F }); kit.put(s.metal, new THREE.TorusGeometry(0.11, 0.014, 8, 24).rotateX(Math.PI / 2 - 0.25).translate(0, 0.2, 1.42)); kit.ball(s.metal, 0, 0.19, 1.54, 0.032, 1, 1, 1, 10); });
  kit.block([-0.7, 0.7], [-0.7, 0.85], [0, 3]);
} });
define('table-runner', { name: 'Table runner with candles', group: 'Decor', on: 'table', styles: { Linen: { cloth: ['linen', { color: '#e6ddcd', both: true }] }, Sage: { cloth: ['linen', { color: '#a3a78f', both: true }] } }, draw(kit, s, M) {
  kit.box(s.cloth, [-3.1, 3.1], [-0.5, 0.5], [0, 0.012]); for (const x of [-3.1, 3.1]) for (let y = -0.47; y < 0.5; y += 0.07) kit.box(s.cloth, x < 0 ? [x - 0.14, x] : [x, x + 0.14], [y, y + 0.02], [0.002, 0.008]);
  for (const [x, y, h, r] of [[-1.35, 0.1, 0.55, 0.13], [-1.68, -0.12, 0.38, 0.13], [1.35, -0.08, 0.5, 0.13], [1.7, 0.12, 0.34, 0.13]]) { kit.turned(M.agedBrass, x, y, 0.012, [[0, 0], [0.2, 0], [0.22, 0.02], [0.2, 0.04], [0, 0.03]], 24); kit.post(M.cream, x, y, [0.04, h], r, r, 24); kit.post(M.black, x, y, [h, h + 0.05], 0.006, 0.006, 5); kit.ball(M.bulb, x, y, h + 0.075, 0.02, 1, 1, 2.1, 10); }
  for (const x of [-1.5, 1.5]) kit.lamp([x, 0, 0.7], warm(0.22), { r: 0.1 });
} });
define('sideboard', { name: 'Sideboard', group: 'Storage', styles: { Oak: { wood: 'fruitwood', metal: 'agedBrass' }, 'Pale oak': { wood: 'paleWood' }, White: { wood: 'whiteWood' }, Black: { wood: 'espresso' } }, draw(kit, s) {
  const w = 2.8, d = 0.75, h = 2.75, m = s.wood; for (const x of [-w + 0.15, w - 0.15]) for (const y of [-d + 0.12, d - 0.12]) taper(kit, m, [[x * 1.02, y * 1.1, 0], [x, y, 0.6]], [0.045, 0.085], 12, 8); kit.box(m, [-w, w], [-d, d], [0.55, h - 0.08], 0.02); kit.box(m, [-w - 0.06, w + 0.06], [-d - 0.06, d], [h - 0.08, h], 0.02);
  for (let i = 0; i < 4; i++) { const a = -w + 0.06 + i * (2 * w - 0.12) / 4, b = a + (2 * w - 0.12) / 4 - 0.03; kit.box(m, [a, b], [-d - 0.045, -d], [0.6, h - 0.13], 0.012); for (let k = 0; k < 12; k++) kit.box(m, [a + 0.05 + k * (b - a - 0.1) / 12, a + 0.05 + (k + 0.72) * (b - a - 0.1) / 12], [-d - 0.07, -d - 0.04], [0.65, h - 0.18], 0.012); const x = i % 2 ? a + 0.1 : b - 0.1; kit.bar(s.metal, [x, -d - 0.12, 1.55], [x, -d - 0.12, 2.15], 0.035, 0.035, 0.015); }
  kit.block([-w, w], [-d, d], [0, h]);
} });
define('long-chandelier', { name: 'Long lamp with glass balls', group: 'Lamps', on: 'ceiling', styles: { Brass: { metal: 'agedBrass', long: 4.8, drop: 2.75 }, Black: { metal: 'blackMetal' }, Chrome: { metal: 'chrome' } }, draw(kit, s, M) {
  const L = s.long / 2, z = -s.drop; kit.box(s.metal, [-1.0, 1.0], [-0.12, 0.12], [-0.09, 0], 0.03); for (const x of [-0.85, 0.85]) kit.post(s.metal, x, 0, [z, -0.05], 0.022); kit.with(spin('Y', 90, -L, 0, z), () => kit.post(s.metal, 0, 0, [0, 2 * L], 0.04, 0.04, 14)); for (const x of [-L, L]) kit.ball(s.metal, x, 0, z, 0.065, 1, 1, 1, 14);
  for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * (s.long - 0.5), up = i % 2 ? 1 : -1, y = (i % 2 ? 1 : -1) * 0.2; kit.tube(s.metal, [[x, 0, z], [x, y * 0.7, z + up * 0.08], [x, y, z + up * 0.24]], 0.02, 8, 14); kit.post(s.metal, x, y, [z + up * 0.22 - 0.03, z + up * 0.22 + 0.03], 0.075, 0.075, 18); kit.ball(M.bulb, x, y, z + up * 0.42, 0.065, 1, 1, 1.25, 14); kit.ball(M.glass, x, y, z + up * 0.43, 0.23, 1, 1, 1, 28); }
  for (const x of [-1.5, 0, 1.5]) kit.lamp([x, 0, z - 0.1], warm(1.9), { r: 0.35 });
} });
define('throw', { name: 'Folded blanket', group: 'Decor', on: 'table', styles: { Sage: { cloth: ['teddy', { color: '#b0b09c' }] }, Cream: { cloth: ['teddy', { color: '#ece3d4' }] } }, draw(kit, s) { for (let i = 0; i < 3; i++) kit.box(s.cloth, [-0.6 + i * 0.015, 0.6 - i * 0.015], [-0.42, 0.42], [i * 0.1, i * 0.1 + 0.105], 0.045); } });
define('book-stack', { name: 'Stack of books', group: 'Decor', on: 'table', styles: { Warm: { colors: ['#e8e2d5', '#a9604a', '#51634f'] }, Cool: { colors: ['#e8e2d5', '#2f3f5e', '#7f95a3'] } }, draw(kit, s, M) { let z = 0; s.colors.forEach((color, i) => { const m = M.like('linen', { color }), w = 0.4 - i * 0.03, d = 0.3 - i * 0.02, h = 0.1 + (i % 2) * 0.03; kit.at(0, 0, z, i * 9 - 6, () => { kit.box(m, [-w, w], [-d, d], [0, 0.012], 0.004); kit.box(m, [-w, w], [-d, d], [h - 0.012, h], 0.004); kit.box(m, [-w, -w + 0.015], [-d, d], [0, h], 0.004); kit.box(M.paper, [-w + 0.015, w - 0.02], [-d + 0.015, d - 0.015], [0.012, h - 0.012]); }); z += h; }); } });
const tidy = (id, scan, name, group, high, more = {}) => define(id, { name, group, ...more, model: { high, ...scan } });
tidy('fern-plant', { file: 'fern', only: 'fern_02_b' }, 'Fern', 'Plants', 1.5, { on: 'table', styles: { White: { pot: 'porcelain' }, Stone: { pot: 'concrete' } }, more(kit, s) { kit.turned(s.pot, 0, 0, 0, [[0.2, 0], [0.28, 0.05], [0.33, 0.4], [0.3, 0.4], [0.24, 0.32], [0, 0.32]], 26); } });
tidy('leaf-plant', { file: 'potplant' }, 'Plant in a clay pot', 'Plants', 2.2, { on: 'floor' });
tidy('candle-sticks', { file: 'candles' }, 'Brass candlesticks', 'Decor', 1.5, { on: 'table' });
tidy('lounge-chair', { file: 'lounge' }, 'Lounge chair', 'Seating', 3.3);
tidy('tufted-settee', { file: 'tufted' }, 'Buttoned leather settee', 'Seating', 2.7, { styles: { Brown: { tint: [3.4, 2.2, 1.5] }, Black: { tint: [1.4, 1.4, 1.4] } } });
tidy('leather-ottoman', { file: 'ottoman' }, 'Leather footstool', 'Seating', 1.45);
define('floor-lamp', { name: 'Floor lamp', group: 'Lamps', styles: { Brass: { metal: 'agedBrass' }, Black: { metal: 'blackMetal' }, Chrome: { metal: 'chrome' } }, draw(kit, s, M) {
  kit.turned(s.metal, 0, 0, 0, [[0, 0], [0.46, 0], [0.47, 0.05], [0.42, 0.09], [0.06, 0.13], [0.035, 0.2]], 36); kit.post(s.metal, 0, 0, [0.15, 4.75], 0.03, 0.03, 14); kit.ball(s.metal, 0, 0, 2.6, 0.06, 1, 1, 1.4, 14);
  kit.turned(M.shade, 0, 0, 4.4, [[0.68, 0], [0.6, 0.5], [0.52, 1.0]], 36); kit.ball(M.bulb, 0, 0, 4.85, 0.1, 1, 1, 1.3, 14); kit.ball(s.metal, 0, 0, 5.44, 0.045); kit.post(s.metal, 0, 0, [4.7, 5.44], 0.012);
  kit.lamp([0, 0, 4.9], warm(2.2), { r: 0.42 }); kit.block([-0.4, 0.4], [-0.4, 0.4], [0, 5]);
} });
// More pieces for the inventory
tidy('rocking-chair', { file: 'rocker' }, 'Rocking chair', 'Seating', 3.3);
tidy('carved-chest', { file: 'cabinet' }, 'Carved chest of drawers', 'Storage', 3.0);
tidy('carved-nightstand', { file: 'nightstand' }, 'Carved night table', 'Storage', 2.2);
tidy('old-clock', { file: 'tallclock', finish: { vintage_grandfather_clock_01_glass: 'glass' } }, 'Old standing clock', 'Decor', 7.2);
tidy('broad-leaf', { file: 'calathea', only: 'calathea_orbifolia_01_a' }, 'Plant with broad leaves', 'Plants', 1.3, { on: 'table', styles: { White: { pot: 'porcelain' }, Clay: { pot: ['concrete', { color: '#a5603c' }] } }, more(kit, s) { kit.turned(s.pot, 0, 0, 0, [[0.2, 0], [0.28, 0.05], [0.33, 0.4], [0.3, 0.4], [0.24, 0.32], [0, 0.32]], 26); } });
tidy('rubber-duck', { file: 'duck' }, 'Rubber duck', 'Bath', 0.35, { on: 'table' });
tidy('brass-chandelier', { file: 'chandelier' }, 'Brass chandelier with shades', 'Lamps', 2.6, { on: 'ceiling', more(kit) { kit.lamp([0, 0, -1.7], warm(4.5), { r: 0.6 }); } });
