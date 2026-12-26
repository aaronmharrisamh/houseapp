// The nursery for triplets of the Ideal Furnishing.
import * as THREE from 'three';
import { define } from '../catalog.js';
import { rect } from '../kit.js';
import { bookRow, cushion, loft, neutral, pillow, spin, taper, tufted, warm } from './parts.js';

const PASTEL = ['#d9a79a', '#e6c39a', '#b9c9ae', '#a9c0cf', '#c3b5d2', '#efe0b0'];
const CRIB = { White: { wood: 'cabinet', sheet: ['linen', { color: '#f4efe6' }], quilt: ['teddy', { color: '#e8d4c4' }] }, Oak: { wood: 'paleWood', quilt: ['teddy', { color: '#c9d3bf' }] }, Walnut: { wood: 'walnut', quilt: ['teddy', { color: '#bfcdd6' }] } };

define('crib', { name: 'Crib', group: 'Nursery', styles: CRIB, draw(kit, s, M) {
  const w = 1.58, d = 1.02, h = 3.0, m = s.wood, rail = 2.85;
  for (const x of [-w, w]) for (const y of [-d, d]) { kit.turned(m, x, y, 0, [[0.05, 0], [0.075, 0.3], [0.085, 0.75], [0.085, h], [0.06, h + 0.02], [0.095, h + 0.08], [0.1, h + 0.14], [0.05, h + 0.2], [0, h + 0.21]], 16); }
  for (const y of [-d, d]) { kit.box(m, [-w, w], [y - 0.05, y + 0.05], [rail - 0.13, rail + 0.03], 0.04); kit.box(m, [-w, w], [y - 0.045, y + 0.045], [0.75, 0.92], 0.02); for (let x = -w + 0.2; x < w - 0.1; x += 0.2) kit.post(m, x, y, [0.9, rail - 0.1], 0.031, 0.031, 8); }
  for (const x of [-w, w]) { kit.box(m, [x - 0.05, x + 0.05], [-d, d], [0.75, 0.92], 0.02); const top = []; for (let i = 0; i <= 16; i++) { const f = i / 16; top.push([x, -d + 2 * d * f, rail - 0.05 + 0.34 * Math.sin(Math.PI * f) ** 1.4]); } kit.tube(m, top, 0.062, 10, 40); for (let i = 1; i < 10; i++) { const f = i / 10; kit.post(m, x, -d + 2 * d * f, [0.9, rail - 0.08 + 0.34 * Math.sin(Math.PI * f) ** 1.4], 0.031, 0.031, 8); } }
  kit.box(m, [-w, w], [-d, d], [1.0, 1.08]); cushion(kit, s.sheet, [-w + 0.07, w - 0.07], [-d + 0.06, d - 0.06], [1.08, 1.52], 0.1, { puff: 0.03 });
  cushion(kit, s.quilt, [-w + 0.12, -0.15], [-d + 0.1, d - 0.1], [1.5, 1.62], 0.05, { puff: 0.05, folds: 2 });
  kit.at(1.05, 0.1, 1.55, 250, () => bear(kit, M, 0.42, { color: '#c9a27a' }));
  kit.block([-w, w], [-d, d], [0, 3]);
} });

// A soft animal that sits and looks to -y. size is its height in feet.
function bear(kit, M, size, { color = '#b98d63', ears = 'round', belly = '#e9dcc6' } = {}) {
  const m = M.like('teddy', { color }), b = M.like('teddy', { color: belly }), k = size;
  kit.with(new THREE.Matrix4().makeScale(k, k, k), () => {
    kit.ball(m, 0, 0.02, 0.3, 0.27, 1, 0.88, 1.12, 22); kit.ball(b, 0, -0.12, 0.29, 0.18, 1, 0.75, 1.1, 18); kit.ball(m, 0, -0.02, 0.73, 0.23, 1.05, 0.95, 0.95, 22);
    kit.ball(b, 0, -0.2, 0.68, 0.1, 1.1, 0.8, 0.85, 14); kit.ball(M.black, 0, -0.285, 0.71, 0.032, 1.3, 0.8, 0.9, 10); for (const e of [-1, 1]) {
      kit.ball(M.black, e * 0.085, -0.225, 0.79, 0.024, 1, 1, 1, 10); kit.ball(m, e * 0.24, -0.1, 0.42, 0.09, 0.9, 1.2, 1.6, 14); kit.ball(m, e * 0.2, -0.27, 0.1, 0.11, 1, 1.7, 0.95, 16); kit.ball(b, e * 0.21, -0.445, 0.115, 0.075, 1, 0.35, 1, 12);
      if (ears === 'long') { kit.with(spin('Y', e * 12, e * 0.1, 0.01, 0.88), () => { kit.ball(m, 0, 0, 0.2, 0.09, 0.8, 0.45, 2.7, 14); kit.ball(b, 0, -0.03, 0.2, 0.06, 0.7, 0.3, 2.7, 12); }); }
      else if (ears === 'wide') { kit.ball(m, e * 0.31, 0.02, 0.76, 0.2, 0.95, 0.28, 1.1, 18); kit.ball(b, e * 0.31, -0.03, 0.76, 0.14, 0.9, 0.24, 1.1, 14); }
      else { kit.ball(m, e * 0.17, -0.01, 0.92, 0.082, 1, 0.6, 1, 14); kit.ball(b, e * 0.17, -0.045, 0.92, 0.05, 1, 0.5, 1, 10); }
    }
    if (ears === 'wide') taper(kit, m, [[0, -0.2, 0.7], [0, -0.36, 0.6], [0.02, -0.42, 0.42], [0.05, -0.5, 0.36]], [0.08, 0.06, 0.048, 0.045], 10, 18);
  });
}
define('teddy-bear', { name: 'Soft animal', group: 'Nursery', on: 'table', styles: { Bear: { size: 0.95, color: '#b98d63', ears: 'round' }, Bunny: { color: '#e4d8cb', ears: 'long' }, Elephant: { color: '#a9b3ba', ears: 'wide' }, 'Large bear': { size: 2.1 } }, draw(kit, s, M) { bear(kit, M, s.size, s); } });

const star = (r, k = 0.45) => Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, d = i % 2 ? r * k : r; return [Math.cos(a) * d, Math.sin(a) * d]; });
const cloud = (kit, m, x, y, z, k) => { for (const [a, b, r] of [[-0.2, 0, 0.14], [-0.06, 0.07, 0.18], [0.13, 0.05, 0.16], [0.25, -0.01, 0.12], [0.02, -0.03, 0.16]]) kit.ball(m, x + a * k, y, z + b * k, r * k, 1, 0.62, 1, 14); };
define('baby-mobile', { name: 'Mobile for a crib', group: 'Nursery', on: 'ceiling', styles: { Stars: { long: 2.7, shape: 'star' }, Clouds: { shape: 'cloud' }, Moons: { shape: 'moon' } }, draw(kit, s, M) {
  const L = s.long, T = M.paper; kit.post(M.white, 0, 0, [-0.05, 0], 0.13, 0.13, 20); kit.post(T, 0, 0, [-L, 0], 0.006, 0.006, 5);
  kit.put(M.paleWood, new THREE.TorusGeometry(0.62, 0.022, 8, 48).translate(0, 0, -L)); for (let i = 0; i < 3; i++) { const a = i * 2.094; kit.bar(T, [Math.cos(a) * 0.62, Math.sin(a) * 0.62, -L], [0, 0, -L + 0.42], 0.007, 0.007); }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.3, x = Math.cos(a) * 0.62, y = Math.sin(a) * 0.62, drop = 0.35 + (i % 3) * 0.14, m = M.like('teddy', { color: PASTEL[i] }); kit.post(T, x, y, [-L - drop, -L], 0.005, 0.005, 5);
    kit.at(x, y, -L - drop - 0.1, i * 60, () => { if (i % 2 || s.shape === 'star') { kit.profile(m, star(0.14), [-0.03, 0.03], 0.012); } else if (s.shape === 'cloud') cloud(kit, M.white, 0, 0, 0, 0.5); else { const p = []; for (let k = 0; k <= 14; k++) { const b = -2.2 + k / 14 * 4.4; p.push([-Math.cos(b) * 0.14, Math.sin(b) * 0.14]); } for (let k = 14; k >= 0; k--) { const b = -2.0 + k / 14 * 4.0; p.push([-Math.cos(b) * 0.1 + 0.05, Math.sin(b) * 0.105]); } kit.profile(m, p, [-0.03, 0.03], 0.008); } });
  }
  kit.post(T, 0, 0, [-L - 0.35, -L], 0.005, 0.005, 5); cloud(kit, M.white, 0, 0, -L - 0.42, 0.62);
} });

define('changing-table', { name: 'Changing table', group: 'Nursery', styles: { White: { wood: 'cabinet', metal: 'agedBrass', cloth: ['quilt', { color: '#f2ece0' }] }, Oak: { wood: 'paleWood' }, Sage: { wood: ['cabinet', { color: '#aeb1a0' }] } }, draw(kit, s, M) {
  const w = 1.42, d = (s.depth ?? 1.64) / 2, h = 2.75, m = s.wood; for (const x of [-w + 0.1, w - 0.1]) for (const y of [-d + 0.1, d - 0.1]) kit.post(m, x, y, [0, 0.42], 0.045, 0.075, 12);
  kit.box(m, [-w, w], [-d, d], [0.4, h], 0.02); kit.box(m, [-w - 0.04, w + 0.04], [-d - 0.05, d], [h, h + 0.07], 0.02);
  for (const [z0, z1] of [[0.47, 1.18], [1.22, 1.93], [1.97, h - 0.05]]) { kit.box(m, [-w + 0.05, w - 0.05], [-d - 0.045, -d], [z0, z1], 0.015); for (const x of [-0.62, 0.62]) kit.ball(s.metal, x, -d - 0.1, (z0 + z1) / 2, 0.048, 1, 1, 1, 12); }
  for (const [x, y] of [[[-w, -w + 0.08], [-d, d]], [[w - 0.08, w], [-d, d]], [[-w, w], [d - 0.08, d]]]) kit.box(m, x, y, [h + 0.06, h + 0.42], 0.02);
  loft(kit, s.cloth, [{ z: h + 0.07, x: 1.0, y: 0.62, at: [-0.25, 0], p: 5 }, { z: h + 0.25, x: 1.04, y: 0.66, at: [-0.25, 0], p: 5, lift: 0 }, { z: h + 0.36, x: 0.96, y: 0.6, at: [-0.25, 0], p: 4.5 }, { z: h + 0.27, x: 0.72, y: 0.36, at: [-0.25, 0], p: 4 }, { z: h + 0.24, x: 0.3, y: 0.15, at: [-0.25, 0], p: 3 }], { sides: 48 });
  for (let i = 0; i < 5; i++) kit.box(M.paper, [0.92, 1.28], [-0.55, 0.1], [h + 0.08 + i * 0.075, h + 0.145 + i * 0.075], 0.025); kit.turned(M.porcelain, 1.1, 0.42, h + 0.07, [[0.09, 0], [0.09, 0.28], [0.05, 0.33], [0.03, 0.42]], 16);
  kit.block([-w, w], [-d, d], [0, 3]);
} });

define('feeding-chair', { name: 'Feeding chair that rocks', group: 'Nursery', styles: { Cream: { cloth: ['teddy', { color: '#ece3d4' }], wood: 'paleWood', small: ['velvet', { color: '#c39a92' }] }, Sage: { cloth: ['velvet', { color: '#979a84' }] }, Blush: { cloth: ['velvet', { color: '#d3aea4' }], small: 'linen' }, Gray: { cloth: ['linen', { color: '#b9b8b4' }] } }, draw(kit, s, M) {
  const F = s.cloth, m = s.wood;
  for (const x of [-0.95, 0.95]) { const p = []; for (let i = 0; i <= 14; i++) { const f = i / 14 * 2 - 1; p.push([x, f * 1.45, 0.05 + f * f * 0.24]); } kit.tube(m, p, 0.055, 10, 40); for (const y of [-0.8, 0.7]) kit.bar(m, [x, y, 0.12], [x * 0.92, y * 0.95, 0.72], 0.09, 0.09, 0.03); }
  loft(kit, F, [{ z: 0.66, x: 1.12, y: 1.05, p: 4 }, { z: 0.72, x: 1.18, y: 1.12, p: 4 }, { z: 1.1, x: 1.2, y: 1.14, p: 4 }, { z: 1.16, x: 1.14, y: 1.08, p: 4 }]);
  cushion(kit, F, [-0.88, 0.88], [-1.2, 0.62], [1.12, 1.58], 0.16, { puff: 0.12 });
  // The back has ears at its sides.
  kit.with(spin('X', -13, 0, 0.82, 1.2), () => { cushion(kit, F, [-1.0, 1.0], [-0.24, 0.3], [-0.2, 2.5], 0.24, { puff: 0.12 }); for (const e of [-1, 1]) kit.with(spin('Z', e * 24, e * 0.98, -0.02, 0), () => cushion(kit, F, [-0.13, 0.13], [-0.62, 0.22], [1.05, 2.38], 0.12, { puff: 0.03 })); cushion(kit, F, [-0.62, 0.62], [-0.46, -0.18], [1.62, 2.2], 0.14, { puff: 0.08 }); });
  for (const e of [-1, 1]) cushion(kit, F, [e * 1.08 - 0.19, e * 1.08 + 0.19], [-1.08, 0.75], [1.0, 2.08], 0.17, { puff: 0.05 });
  pillow(kit, s.small, 0.1, 0.18, 2.0, 1.35, 0.95, 72);
  kit.block([-1.1, 1.1], [-1.15, 1.15], [0, 3]);
} });
define('nursery-ottoman', { name: 'Soft footstool', group: 'Nursery', styles: { Cream: { cloth: ['teddy', { color: '#ece3d4' }] }, Sage: { cloth: ['velvet', { color: '#979a84' }] }, Blush: { cloth: ['velvet', { color: '#d3aea4' }] } }, draw(kit, s) { loft(kit, s.cloth, [{ z: 0, x: 0.72, y: 0.62, p: 3 }, { z: 0.14, x: 0.82, y: 0.7, p: 3 }, { z: 0.9, x: 0.84, y: 0.72, p: 3 }, { z: 1.13, x: 0.76, y: 0.64, p: 3 }, { z: 1.2, x: 0.5, y: 0.4, p: 2.6 }, { z: 1.21, x: 0.1, y: 0.1 }]); kit.block([-0.8, 0.8], [-0.7, 0.7], [0, 1.2]); } });

// Books that show their covers, on a narrow shelf with a rail.
define('book-ledge', { name: 'Shelf with picture books', group: 'Nursery', on: 'wall', styles: { Oak: { wood: 'paleWood', first: 0, w: 4.4 }, White: { wood: 'whiteWood' } }, draw(kit, s, M) {
  const w = s.w / 2; kit.box(s.wood, [-w, w], [-0.36, 0], [-0.05, 0], 0.01); kit.box(s.wood, [-w, w], [-0.05, 0], [0, 0.3], 0.01); kit.box(s.wood, [-w, w], [-0.37, -0.33], [-0.05, 0.16], 0.01);
  const n = Math.floor(s.w / 0.86); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * s.w / n, c = (i + s.first) % 8, h = 0.92 - (i * 3 % 4) * 0.05; kit.with(spin('X', -9, x, -0.24, 0.01), () => { kit.box(M[`cover-${c}`], [-0.34, 0.34], [0.004, 0.05], [0, h], 0.006); kit.picture(M[`cover-${c}`], [-0.34, 0.34], 0, [0, h]); }); }
} });
define('nursery-shelf', { name: 'Shelf with books and toys', group: 'Nursery', styles: { White: { wood: 'cabinet' }, Oak: { wood: 'paleWood' } }, draw(kit, s, M) {
  const w = 0.7, d = 0.5, m = s.wood; for (const x of [-w, w]) kit.box(m, [Math.max(-w, x - 0.06), Math.min(w, x + 0.06)], [-d, d], [0, 6.2], 0.01); kit.box(m, [-w, w], [d - 0.04, d], [0.1, 6.2]);
  const rows = [0.12, 1.32, 2.42, 3.42, 4.42, 5.3]; for (const z of [...rows, 6.14]) kit.box(m, [-w, w], [-d, d], [z, z + 0.06]);
  bookRow(kit, M, [-0.6, 0.28], d - 0.08, 2.48, { seed: 5, high: 0.8, colors: PASTEL }); bookRow(kit, M, [-0.6, 0.6], d - 0.08, 3.48, { seed: 6, high: 0.78, colors: [...PASTEL, '#f2ece0', '#7f95a3'] }); bookRow(kit, M, [-0.1, 0.6], d - 0.08, 1.38, { seed: 8, high: 0.86, colors: PASTEL });
  kit.at(0.44, 0.0, 2.48, 0, () => bear(kit, M, 0.6, { color: '#e4d8cb', ears: 'long' })); kit.at(-0.36, 0, 1.38, 15, () => bear(kit, M, 0.72, { color: '#a9b3ba', ears: 'wide' })); rings(kit, M, -0.3, 0, 4.48); kit.at(0.34, 0, 4.48, 0, () => blocks(kit, M, 0.2)); kit.at(0, 0, 5.36, 0, () => cloud(kit, M.white, 0, 0, 0.24, 1.4));
  for (const [i, x] of [-0.33, 0.33].entries()) { kit.turned(M.wicker, x, 0, 0.18, [[0.24, 0], [0.28, 0.5], [0.3, 0.85], [0.28, 0.85], [0.22, 0.1], [0, 0.1]], 20); kit.ball(M.like('teddy', { color: PASTEL[i + 1] }), x, 0, 0.95, 0.2, 1, 1, 0.7, 12); }
  kit.block([-w, w], [-d, d], [0, 6]);
} });
function rings(kit, M, x, y, z) { kit.post(M.paleWood, x, y, [z, z + 0.06], 0.2, 0.2, 24); kit.post(M.paleWood, x, y, [z, z + 0.62], 0.03); for (let i = 0; i < 5; i++) kit.put(M.like('cabinet', { color: PASTEL[i] }), new THREE.TorusGeometry(0.17 - i * 0.022, 0.05, 12, 30).translate(x, y, z + 0.11 + i * 0.1)); kit.ball(M.like('cabinet', { color: PASTEL[4] }), x, y, z + 0.64, 0.055); }
function blocks(kit, M, k) { for (const [i, [x, z, a]] of [[-0.7, 0, 6], [0.45, 0, -9], [-0.15, 1.02, 14]].entries()) kit.at(x * k * 1.2, 0, z * k, a, () => { kit.box(M.paleWood, [-k / 2, k / 2], [-k / 2, k / 2], [0, k], 0.015); kit.box(M.like('cabinet', { color: PASTEL[i * 2] }), [-k * 0.36, k * 0.36], [-k / 2 - 0.006, -k / 2], [k * 0.14, k * 0.86], 0.004); }); }
define('toy-rings', { name: 'Stacking rings', group: 'Nursery', on: 'table', draw(kit, s, M) { rings(kit, M, 0, 0, 0); } });
define('toy-blocks', { name: 'Toy blocks', group: 'Nursery', on: 'table', draw(kit, s, M) { blocks(kit, M, 0.24); } });
define('rocking-horse', { name: 'Rocking horse', group: 'Nursery', styles: { Oak: { wood: 'paleWood', cloth: ['teddy', { color: '#f0e8da' }] }, White: { wood: 'whiteWood', cloth: ['teddy', { color: '#d9c3b2' }] } }, draw(kit, s, M) {
  const m = s.wood, F = s.cloth; for (const x of [-0.42, 0.42]) { const p = []; for (let i = 0; i <= 14; i++) { const f = i / 14 * 2 - 1; p.push([x, f * 1.35, 0.06 + f * f * 0.36]); } kit.tube(m, p, 0.05, 10, 40); for (const y of [-0.62, 0.62]) kit.bar(m, [x, y, 0.14], [x * 0.5, y * 0.72, 1.12], 0.1, 0.1, 0.04); } for (const y of [-0.85, 0.85]) kit.bar(m, [-0.42, y, 0.2], [0.42, y, 0.2], 0.08, 0.08, 0.03);
  loft(kit, F, [{ z: 1.0, x: 0.2, y: 0.55 }, { z: 1.12, x: 0.3, y: 0.76 }, { z: 1.32, x: 0.33, y: 0.8 }, { z: 1.5, x: 0.28, y: 0.72 }, { z: 1.58, x: 0.12, y: 0.4 }], { sides: 28 });
  taper(kit, F, [[0, -0.55, 1.35], [0, -0.8, 1.75], [0, -0.92, 2.1]], [0.27, 0.2, 0.17], 14, 18); taper(kit, F, [[0, -0.86, 2.12], [0, -1.05, 2.08], [0, -1.25, 1.94]], [0.19, 0.16, 0.12], 14, 14); for (const e of [-1, 1]) { kit.with(spin('Y', e * 14, e * 0.1, -0.84, 2.24), () => kit.ball(F, 0, 0, 0.08, 0.06, 0.8, 0.5, 1.8, 10)); kit.ball(M.black, e * 0.14, -1.0, 2.15, 0.026, 1, 1, 1, 8); }
  for (let i = 0; i < 9; i++) { const f = i / 8; kit.ball(M.like('teddy', { color: '#a98a68' }), 0, -0.56 - f * 0.28 + 0.12, 1.62 + f * 0.62, 0.095, 0.75, 1, 1, 10); } taper(kit, M.like('teddy', { color: '#a98a68' }), [[0, 0.76, 1.42], [0, 1.0, 1.35], [0, 1.08, 0.95]], [0.07, 0.11, 0.03], 10, 14);
  kit.with(spin('Y', 90, -0.36, -0.82, 1.86), () => kit.post(m, 0, 0, [0, 0.72], 0.035, 0.035, 12)); cushion(kit, M.like('leather', { color: '#9a6a42' }), [-0.3, 0.3], [-0.3, 0.32], [1.5, 1.66], 0.07);
  kit.block([-0.45, 0.45], [-1.2, 1.2], [0, 2]);
} });
define('toy-basket', { name: 'Basket with soft toys', group: 'Nursery', styles: { Natural: { tint: [3.4, 2.7, 1.9] }, Dark: { tint: [1, 1, 1] } }, model: { file: 'basket', high: 0.75 }, more(kit, s, M) { kit.at(-0.35, 0.05, 0.5, 20, () => bear(kit, M, 0.85, { color: '#b98d63' })); kit.at(0.4, 0.1, 0.5, -20, () => bear(kit, M, 0.8, { color: '#e4d8cb', ears: 'long' })); kit.block([-0.9, 0.9], [-0.7, 0.7], [0, 1.2]); } });
define('round-rug', { name: 'Round rug', group: 'Rugs', free: true, styles: { Rainbow: { cloth: 'rug-nursery', d: 6.4 }, Cream: { cloth: ['teddy', { color: '#e9e0d1' }] } }, draw(kit, s) { const r = s.d / 2, g = new THREE.CircleGeometry(r, 72).translate(0, 0, 0.04); kit.put(s.cloth, g, true); kit.post(s.cloth, 0, 0, [0, 0.036], r, r - 0.02, 72); } });
define('cloud-lamp', { name: 'Cloud lamp', group: 'Nursery', on: 'ceiling', styles: { White: { count: 3 } }, draw(kit, s, M) {
  kit.post(M.white, 0, 0, [-0.08, 0], 0.4, 0.4, 32); for (const [x, y, z, k] of [[-0.55, 0.1, -0.75, 1.2], [0.5, -0.15, -1.05, 1.0], [0.1, 0.45, -1.3, 0.8]].slice(0, s.count)) { kit.post(M.paper, x, y, [z + 0.2, 0], 0.008, 0.008, 5); cloud(kit, M.cloudLight, x, y, z, k); }
  kit.lamp([0, 0, -1.0], warm(4.6), { r: 0.75 });
} });
define('wall-sign', { name: 'Name sign', group: 'Nursery', on: 'wall', styles: { 'Three little wonders': { text: 'sign-three', w: 3.6, h: 0.9 } }, draw(kit, s, M) { kit.box(M.paleWood, [-s.w / 2, s.w / 2], [-0.06, 0], [-s.h / 2, s.h / 2], 0.02); kit.picture(s.text, [-s.w / 2 + 0.03, s.w / 2 - 0.03], -0.063, [-s.h / 2 + 0.03, s.h / 2 - 0.03]); } });
define('nursery-picture', { name: 'Picture of an animal', group: 'Nursery', on: 'wall', styles: { Bear: { art: 'art-bear', w: 1.35, h: 1.65, wood: 'paleWood' }, Bunny: { art: 'art-bunny' }, Elephant: { art: 'art-elephant' } }, draw(kit, s, M) { const w = s.w / 2, h = s.h / 2; for (const [x, z] of [[[-w, w], [-h, -h + 0.07]], [[-w, w], [h - 0.07, h]], [[-w, -w + 0.07], [-h, h]], [[w - 0.07, w], [-h, h]]]) kit.box(s.wood, x, [-0.09, 0], z, 0.012); kit.picture(s.art, [-w + 0.05, w - 0.05], -0.04, [-h + 0.05, h - 0.05]); } });
define('bunting', { name: 'Garland', group: 'Nursery', on: 'wall', styles: { Pastel: { w: 6 } }, draw(kit, s, M) { const n = Math.round(s.w / 0.5), at = f => -0.05 - 0.5 * (1 - (f * 2 - 1) ** 2); const line = []; for (let i = 0; i <= 20; i++) line.push([(i / 20 - 0.5) * s.w, -0.05, at(i / 20)]); kit.tube(M.paper, line, 0.012, 5, 40); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = (f - 0.5) * s.w, z = at(f); kit.profile(M.like('linen', { color: PASTEL[i % 6], both: true }), [[x - 0.19, z], [x, z - 0.44], [x + 0.19, z]], [-0.058, -0.045]); } } });

define('murphy-bed', { name: 'Murphy bed', group: 'Beds', moves: { key: 'open', steps: [['Close the bed', 0], ['Open the bed', 1]] }, styles: { White: { wood: 'cabinet', inside: 'paleWood', metal: 'agedBrass', open: 0, quilt: 'quilt', sheet: 'linen', throw: ['velvet', { color: '#b0b09c', both: true }] }, Oak: { wood: 'paleWood' }, Sage: { wood: ['cabinet', { color: '#aeb1a0' }] }, Walnut: { wood: 'walnut' } }, draw(kit, s, M) {
  // A bed of 54 by 75 inches that turns up into its cabinet. The wall is at y = 0.72.
  const w = 2.45, h = 7.1, back = 0.72, front = -0.72, m = s.wood;
  for (const x of [-w, w - 0.09]) kit.box(m, [x, x + 0.09], [front, back], [0, h]); kit.box(m, [-w, w], [front, back], [h - 0.1, h]); kit.box(m, [-w - 0.1, w + 0.1], [front - 0.12, back], [h, h + 0.09], 0.02); kit.box(m, [-w - 0.04, w + 0.04], [front - 0.05, back], [h - 0.02, h + 0.02]);
  kit.box(s.inside, [-w, w], [back - 0.05, back], [0, h]); kit.box(m, [-w, w], [front + 0.1, back], [0, 0.3]);
  const door = (x, z, y, side) => { kit.box(m, x, [y - 0.05, y], z, 0.01); };
  if (!s.open) {
    kit.box(m, [-w + 0.09, w - 0.09], [front + 0.02, front + 0.12], [0.3, h - 0.1]);
    for (const e of [0, 1]) { const x = e ? [0.01, w - 0.02] : [-w + 0.02, -0.01]; door(x, [0.32, h - 0.12], front, 1); for (const z of [[0.62, 2.6], [2.9, h - 0.42]]) { for (const [a, b] of [[[x[0] + 0.28, x[1] - 0.28], [z[0], z[0] + 0.07]], [[x[0] + 0.28, x[1] - 0.28], [z[1] - 0.07, z[1]]], [[x[0] + 0.28, x[0] + 0.35], z], [[x[1] - 0.35, x[1] - 0.28], z]]) kit.box(m, a, [front - 0.085, front - 0.045], b, 0.01); } kit.tube(s.metal, [[e ? 0.16 : -0.16, front - 0.05, 3.0], [e ? 0.16 : -0.16, front - 0.15, 3.05], [e ? 0.16 : -0.16, front - 0.15, 3.65], [e ? 0.16 : -0.16, front - 0.05, 3.7]], 0.024, 8, 20); }
    return kit.block([-w, w], [front - 0.1, back], [0, h]);
  }
  // Open: the inside with a shelf and a lamp, and the bed with its head at the wall.
  const long = 6.35, end = back - 0.25 - long; kit.box(s.inside, [-w + 0.09, w - 0.09], [back - 0.55, back - 0.05], [3.35, 3.43]); bookRow(kit, M, [-1.9, -0.9], back - 0.07, 3.43, { seed: 3, high: 0.72, deep: 0.42 });
  kit.at(1.6, back - 0.3, 3.43, 0, () => { kit.turned(M.porcelain, 0, 0, 0, [[0.12, 0], [0.18, 0.16], [0.06, 0.34], [0.03, 0.4]], 18); kit.turned(M.shade, 0, 0, 0.36, [[0.24, 0], [0.16, 0.34]], 22); kit.lamp([0, 0, 0.5], warm(1.2), { r: 0.18 }); });
  kit.box(m, [-w + 0.1, w - 0.1], [end - 0.06, back - 0.15], [0.86, 1.0], 0.02); kit.box(m, [-w + 0.1, w - 0.1], [end - 0.1, end - 0.03], [0.82, 1.4], 0.02); for (const x of [-w + 0.3, w - 0.3]) kit.box(s.metal, [x - 0.05, x + 0.05], [end + 0.1, end + 0.2], [0, 0.86], 0.015);
  cushion(kit, s.sheet, [-w + 0.2, w - 0.2], [end, back - 0.2], [1.0, 1.72], 0.16, { puff: 0.04 }); cushion(kit, s.quilt, [-w + 0.14, w - 0.14], [end - 0.02, back - 1.75], [1.42, 1.86], 0.14, { puff: 0.05, folds: 2 }); cushion(kit, s.throw, [-w + 0.12, w - 0.12], [end + 0.2, end + 1.5], [1.5, 1.9], 0.13, { puff: 0.04, folds: 1.5 });
  for (const x of [-1.1, 1.1]) pillow(kit, s.sheet, x, back - 0.85, 2.18, 2.0, 1.35, 52);
  kit.block([-w, w], [end - 0.1, back], [0, h]);
} });
export { bear, cloud };
