// The primary suite of the Ideal Furnishing: the French bedroom, the marble bathroom and the closet.
import * as THREE from 'three';
import { define } from '../catalog.js';
import { rect } from '../kit.js';
import { random } from '../textures.js';
import { cabriole, crest, curtain, cushion, hanging, leg, legs, loft, neutral, pillow, spin, taper, towel, tufted, warm } from './parts.js';

const WOODS = { Cream: { wood: 'ivory', metal: 'gilt' }, White: { wood: 'whiteWood', metal: 'gilt' }, Walnut: { wood: 'walnut', metal: 'agedBrass' }, Ebony: { wood: 'espresso', metal: 'gilt' }, Sage: { wood: ['cabinet', { color: '#aeb1a0' }], metal: 'gilt' } };

// ---- Bedroom ---------------------------------------------------------------------------------

define('king-bed', { name: 'Low king bed', group: 'Beds', styles: {
  'Ivory and gold': { cloth: ['velvet', { color: '#e6dccb' }], frame: 'gilt', wood: 'ivory', quilt: 'quilt', sheet: 'linen', sham: ['linen', { color: '#d9cfbd' }], small: ['velvet', { color: '#b0b09c' }], throw: ['velvet', { color: '#b0b09c', both: true }] },
  Sage: { cloth: ['velvet', { color: '#979a84' }], small: ['velvet', { color: '#cfae86' }], throw: ['teddy', { color: '#ded3c2', both: true }] }, 'Dusty rose': { cloth: ['velvet', { color: '#c39a92' }], small: ['velvet', { color: '#8c5a58' }], throw: ['velvet', { color: '#c39a92', both: true }] },
  Navy: { cloth: ['velvet', { color: '#2f3f5e' }], small: ['velvet', { color: '#b98e4a' }], throw: ['velvet', { color: '#2f3f5e', both: true }] }, Walnut: { frame: 'walnut', wood: 'walnut', cloth: 'linen' } },
  // The mattress is 76 by 80 inches. It lies on a platform that is 4 inches high.
  draw(kit, s, M) {
    const w = 3.72, top = x => 3.35 + 0.42 * (0.5 + 0.5 * Math.cos(Math.PI * x / w)) + 0.42 * Math.max(0, Math.cos(Math.PI * x / 3.6)) ** 2, e = 3.42;
    kit.at(0, -3.5, 0, 0, () => {
      kit.box(s.wood, [-3.2, 3.2], [0.25, 6.7], [0, 0.12]);
      kit.box(s.wood, [-3.6, 3.6], [-0.15, 6.75], [0.1, 0.36], 0.05);
      for (const x of [-3.58, 3.58]) kit.bar(s.frame, [x, -0.1, 0.3], [x, 6.7, 0.3], 0.05, 0.03);
      kit.bar(s.frame, [-3.58, -0.13, 0.3], [3.58, -0.13, 0.3], 0.05, 0.03);
      cushion(kit, s.sheet, [-3.17, 3.17], [0.05, 6.7], [0.36, 1.2], 0.2, { puff: 0.05 });
      hanging(kit, s.quilt, 6.5, [-0.04, 5.0], 1.33, 0.72);
      cushion(kit, s.quilt, [-3.28, 3.28], [4.45, 5.2], [1.3, 1.5], 0.09, { puff: 0.05 });
      hanging(kit, s.throw, 6.66, [-0.14, 1.75], 1.37, 0.62, 4);
      for (const x of [-1.62, 1.62]) { pillow(kit, s.sheet, x, 6.32, 2.1, 2.95, 1.7, 70); pillow(kit, s.sham, x, 5.92, 2.0, 2.7, 1.6, 62); }
      for (const x of [-0.95, 0.95]) pillow(kit, s.cloth, x, 5.5, 1.92, 1.75, 1.4, 58);
      pillow(kit, s.small, 0, 5.12, 1.74, 1.9, 0.95, 54);
      // The headboard: soft cloth with buttons in a carved frame.
      const line = []; for (let i = 0; i <= 40; i++) line.push([-e + 2 * e * i / 40, top(-e + 2 * e * i / 40)]);
      kit.profile(s.wood, [[-w, 0.1], [w, 0.1], ...[...line].reverse().map(([x, z]) => [x * w / e, z + 0.13])], [6.92, 7.12], 0.02);
      tufted(kit, s.cloth, s.cloth, [-e, e], [0.7, 0], 6.94, { cell: 0.36, deep: 0.24, top, edge: 0.2 });
      const F = s.frame, at = ([x, z], y = 6.86) => [x, y, z];
      kit.tube(F, line.map(p => at(p)), 0.085, 10, 90); kit.tube(F, line.map(([x, z]) => at([x * w / e, z + 0.14], 6.93)), 0.055, 8, 90);
      for (const x of [-1, 1]) { kit.bar(F, [x * e, 6.86, 0.7], [x * e, 6.86, top(e) + 0.02], 0.16, 0.16, 0.06); kit.turned(s.wood, x * (w - 0.02), 7.0, 0, [[0.13, 0], [0.14, 0.3], [0.1, 0.5], [0.12, 1.8], [0.1, 3.1], [0.15, 3.3], [0.1, 3.42], [0.15, 3.56], [0.12, 3.7], [0, 3.8]], 16); kit.ball(F, x * (w - 0.02), 7.0, 3.86, 0.09, 1, 1, 1.2, 12); }
      kit.bar(F, [-e, 6.86, 0.7], [e, 6.86, 0.7], 0.14, 0.14, 0.05);
      crest(kit, F, 0, 6.86, top(0) + 0.05, 1.25);
      kit.block([-3.6, 3.6], [-0.2, 7.1], [0, 3]);
    });
  } });

// A chest with a curved front, curved legs and a marble top. rows is a list of heights, and each row has a list of drawers.
function commode(kit, s, M, w, d, h, rows, foot = 0.62) {
  const front = (x, out = 0) => -d / 2 - out - 0.17 * (0.5 + 0.5 * Math.cos(2 * Math.PI * x / w)) + 0.05, n = 24, body = [[w / 2, d / 2], [-w / 2, d / 2]], slab = [[w / 2 + 0.09, d / 2 + 0.02], [-w / 2 - 0.09, d / 2 + 0.02]];
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n; body.push([x, front(x)]); slab.push([x * (1 + 0.18 / w), front(x, 0.1)]); }
  kit.solid(s.wood, body, [foot, h - 0.1]); kit.solid(s.top ?? M.carrara, slab, [h - 0.1, h]);
  const total = rows.reduce((a, r) => a + r[0], 0), G = s.metal;
  let z = h - 0.14;
  for (const [size, parts] of rows) {
    const high = size / total * (h - foot - 0.2), all = parts.reduce((a, b) => a + b, 0);
    let x = -w / 2 + 0.1;
    for (const p of parts) {
      const wide = p / all * (w - 0.2), a = x + 0.03, b = x + wide - 0.03, z0 = z - high + 0.03, z1 = z - 0.02, face = [], mid = (a + b) / 2, zm = (z0 + z1) / 2;
      for (let i = 0; i <= 10; i++) { const q = a + (b - a) * i / 10; face.push([q, front(q, 0.045)]); }
      kit.solid(s.wood, [...face, [b, front(b, -0.05)], [a, front(a, -0.05)]], [z0, z1]);
      const inset = Math.min(0.1, high * 0.17), edge = (zz, k) => { const out = []; for (let i = 0; i <= 8; i++) { const q = a + inset + (b - a - 2 * inset) * i / 8; out.push([q, front(q, 0.055), zz + (k ? 0.05 * Math.sin(Math.PI * i / 8) * k : 0)]); } return out; };
      kit.tube(G, edge(z0 + inset, 1), 0.014, 5, 16); kit.tube(G, edge(z1 - inset, -1), 0.014, 5, 16);
      for (const q of [a + inset, b - inset]) kit.bar(G, [q, front(q, 0.055), z0 + inset], [q, front(q, 0.055), z1 - inset], 0.026, 0.026);
      const pulls = wide > 1.7 ? [mid - wide * 0.27, mid + wide * 0.27] : [mid];
      for (const q of pulls) { for (const e of [-0.14, 0.14]) kit.ball(G, q + e, front(q + e, 0.07), zm + 0.03, 0.035, 1, 0.8, 1.2, 8); kit.tube(G, [[q - 0.14, front(q, 0.09), zm + 0.02], [q - 0.1, front(q, 0.12), zm - 0.06], [q + 0.1, front(q, 0.12), zm - 0.06], [q + 0.14, front(q, 0.09), zm + 0.02]], 0.015, 6, 14); }
      if (pulls.length > 1) crest(kit, G, mid, front(mid, 0.05), zm - 0.02, 0.24);
      x += wide;
    }
    z -= high;
  }
  // The lower edge has a curve with a gilded shell, and the corners have gilded lines.
  for (const x of [-1, 1]) for (const y of [-1, 1]) cabriole(kit, s.wood, x * (w / 2 - 0.09), y < 0 ? -d / 2 + 0.1 : d / 2 - 0.1, foot + 0.05, x, y * 0.8, { r: 0.1, shoe: G });
  kit.tube(s.wood, [-0.42, -0.25, 0, 0.25, 0.42].map((f, i) => [f * w, front(f * w, 0.0), foot + [0.02, -0.03, -0.1, -0.03, 0.02][i]]), 0.045, 8, 24);
  crest(kit, G, 0, front(0, 0.03), foot - 0.07, 0.36);
  for (const x of [-1, 1]) { taper(kit, G, [[x * (w / 2 - 0.02), front(w / 2, 0.02), h - 0.13], [x * (w / 2 + 0.02), front(w / 2, 0.05), h - 0.3], [x * (w / 2 - 0.01), front(w / 2, 0.02), h - 0.6]], [0.055, 0.06, 0.012], 8, 12); }
  kit.block([-w / 2, w / 2], [-d / 2, d / 2], [0, h]);
}
define('french-nightstand', { name: 'French night table', group: 'Storage', styles: WOODS, draw(kit, s, M) { commode(kit, s, M, 2.1, 1.4, 1.95, [[0.8, [1]], [1, [1]]], 0.55); } });
define('french-commode', { name: 'French chest of drawers', group: 'Storage', styles: WOODS, draw(kit, s, M) { commode(kit, s, M, 4.5, 1.65, 2.95, [[0.75, [1, 1.3, 1]], [1, [1]], [1, [1]]], 0.66); } });

define('velvet-bench', { name: 'Curved velvet bench', group: 'Seating', styles: { Ivory: { cloth: ['velvet', { color: '#e6dccb' }], frame: 'gilt' }, Sage: { cloth: ['velvet', { color: '#979a84' }] }, Rose: { cloth: ['velvet', { color: '#c39a92' }] }, Navy: { cloth: ['velvet', { color: '#2f3f5e' }] } }, draw(kit, s) {
  const w = 2.3, d = 0.72, up = 0.92;
  for (const x of [-1, 1]) for (const y of [-1, 1]) cabriole(kit, s.frame, x * (w - 0.14), y * (d - 0.12), up, x, y, { r: 0.09 });
  for (const y of [-1, 1]) { kit.tube(s.frame, [-1, -0.6, 0, 0.6, 1].map((f, i) => [f * (w - 0.1), y * (d - 0.03), up - [0, 0.05, 0.1, 0.05, 0][i]]), 0.05, 8, 24); crest(kit, s.frame, 0, y * (d - 0.02), up - 0.1, y < 0 ? 0.3 : 0.001); }
  kit.box(s.frame, [-w, w], [-d, d], [up - 0.05, up + 0.07], 0.04);
  kit.box(s.cloth, [-w + 0.03, w - 0.03], [-d + 0.03, d - 0.03], [up + 0.04, up + 0.3], 0.08);
  kit.with(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0, up + 0.28), () => tufted(kit, s.cloth, s.cloth, [-w + 0.03, w - 0.03], [-d + 0.03, d - 0.03], 0, { cell: 0.29, deep: 0.17, edge: 0.15 }));
  kit.block([-w, w], [-d, d], [0, 1.3]);
} });

const SEAT = { Cream: { tint: [1.55, 1.4, 1.18] }, Rose: { tint: [1.5, 1.05, 0.95] }, Sage: { tint: [1.1, 1.2, 0.92] }, Blue: { tint: [0.95, 1.12, 1.4] } };
const model = (scan, name, group, high, more = {}) => define(more.id, { name, group, ...more, model: { high, ...scan, ...more.model } });
model({ file: 'armchair' }, 'Carved armchair', 'Seating', 3.35, { id: 'french-armchair', styles: SEAT });
model({ file: 'settee' }, 'Carved settee', 'Seating', 3.15, { id: 'french-settee', styles: SEAT });
model({ file: 'console' }, 'Carved console table', 'Tables', 2.75, { id: 'french-console' });
model({ file: 'vase' }, 'White vase', 'Decor', 1.2, { id: 'white-vase', on: 'table' });
model({ file: 'bluevase' }, 'Blue and white vase', 'Decor', 1.2, { id: 'blue-vase', on: 'table' });
model({ file: 'mantelclock' }, 'Mantel clock', 'Decor', 0.78, { id: 'mantel-clock', on: 'table' });
model({ file: 'bust' }, 'Marble bust', 'Decor', 1.5, { id: 'marble-bust', on: 'table' });
model({ file: 'crystal' }, 'Crystal chandelier', 'Lamps', 2.1, { id: 'crystal-chandelier', on: 'ceiling', model: { finish: { 'Chandelier_03_glass': 'crystalGlass' } }, styles: { Small: {}, Large: { high: 3.2, power: 6 } }, more(kit, s) { kit.lamp([0, 0, -(s.high ?? 2.1) * 0.72], warm(s.power ?? 4.2), { r: 0.6 }); } });
model({ file: 'monstera' }, 'Tall tree in a pot', 'Plants', 5.6, { id: 'tall-tree', model: { only: '_c' }, styles: { White: { pot: 'porcelain' }, Stone: { pot: 'concrete' }, Black: { pot: 'black' } }, more(kit, s, M) { kit.turned(s.pot, 0, 0, 0, [[0.5, 0], [0.62, 0.1], [0.74, 1.05], [0.78, 1.15], [0.72, 1.15], [0.68, 0.95], [0, 0.95]], 32); kit.block([-0.7, 0.7], [-0.7, 0.7], [0, 5]); } });

define('french-table', { name: 'Small marble table', group: 'Tables', styles: { Gold: { frame: 'gilt', top: 'carrara' }, White: { frame: 'whiteWood' }, Black: { frame: 'blackMetal', top: 'goldvein' } }, draw(kit, s) {
  kit.turned(s.top, 0, 0, 2.04, [[0, 0], [0.92, 0], [1.0, 0.03], [1.0, 0.09], [0.96, 0.12], [0, 0.12]], 44);
  kit.turned(s.frame, 0, 0, 1.9, [[0.82, 0], [0.88, 0.05], [0.88, 0.14]], 40);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2, c = Math.cos(a), e = Math.sin(a); cabriole(kit, s.frame, c * 0.76, e * 0.76, 1.95, c, e, { r: 0.075 }); kit.tube(s.frame, [[c * 0.72, e * 0.72, 0.72], [c * 0.3, e * 0.3, 0.86], [0, 0, 0.8]], 0.028, 6, 14); }
  kit.ball(s.frame, 0, 0, 0.88, 0.1, 1, 1, 1.4, 12);
  kit.block([-0.8, 0.8], [-0.8, 0.8], [0, 2.1]);
} });

const mirrorLine = (w, h, n = 40) => { const p = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; p.push([w * Math.cos(a), h - w + w * Math.sin(a)]); } return p; };
define('gilt-mirror', { name: 'Arched gilded mirror', group: 'Wall', on: 'wall', mirror: { at: [0, -0.09, 0], size: [2.48, 3.54], shape: 'arch' }, styles: { Gold: { frame: 'gilt' }, Silver: { frame: 'silver' }, White: { frame: 'whiteWood' } }, draw(kit, s, M) {
  const arch = (w, low, high) => [[-w, low], [w, low], ...mirrorLine(w, high)];
  kit.profile(s.frame, arch(1.44, -1.97, 1.97), [-0.07, 0], 0.01); kit.profile(M.mirror, arch(1.24, -1.77, 1.77), [-0.085, -0.02]);
  for (const [w, low, high, r] of [[1.4, -1.93, 1.93, 0.07], [1.28, -1.81, 1.81, 0.035]]) kit.tube(s.frame, [[-w, -0.09, low], [-w, -0.09, 0], [-w, -0.09, high - w], ...mirrorLine(w, high, 16).reverse().slice(1, -1).map(([x, z]) => [x, -0.09, z]), [w, -0.09, high - w], [w, -0.09, 0], [w, -0.09, low]], r, 8, 90);
  for (const [w, low] of [[1.4, -1.93], [1.28, -1.81]]) kit.bar(s.frame, [-w, -0.09, low], [w, -0.09, low], 0.12, 0.12, 0.04);
  crest(kit, s.frame, 0, -0.08, 2.0, 1.1); for (const x of [-1.4, 1.4]) crest(kit, s.frame, x, -0.08, -1.9, 0.35);
} });

define('french-drapes', { name: 'Long linen curtains', group: 'Curtains', on: 'wall', styles: { Linen: { cloth: 'curtain', metal: 'agedBrass', w: 10, h: 7.45, side: 1.7, sheer: 1 }, Sage: { cloth: ['curtain', { color: '#b7c0ad' }] }, Rose: { cloth: ['curtain', { color: '#dcbcb2' }] }, Velvet: { cloth: ['velvet', { color: '#3f5546', both: true }] } }, draw(kit, s, M) {
  // z is the height of the lower edge. w is the length of the rod, and side is the width of each curtain.
  const e = s.w / 2, rod = -0.33;
  kit.with(spin('Y', 90, -e, rod, s.h + 0.06), () => kit.post(s.metal, 0, 0, [0, s.w], 0.045, 0.045, 14));
  for (const x of [-1, 1]) { kit.turned(s.metal, x * (e + 0.06), rod, s.h - 0.03, [[0, -0.02], [0.08, 0.02], [0.11, 0.09], [0.08, 0.16], [0, 0.2]], 14); kit.bar(s.metal, [x * (e - 0.12), 0, s.h + 0.06], [x * (e - 0.12), rod, s.h + 0.06], 0.06); }
  kit.at(0, -0.02, 0, 0, () => {
    for (const x of [[-e + 0.08, -e + 0.08 + s.side], [e - 0.08 - s.side, e - 0.08]]) { curtain(kit, s.cloth, x, [0.03, s.h - 0.02], { depth: 0.26, folds: Math.round(s.side * 3.6) }); for (let q = x[0] + 0.1; q < x[1]; q += 0.24) kit.put(s.metal, new THREE.TorusGeometry(0.075, 0.012, 6, 16).rotateY(Math.PI / 2).translate(q, rod + 0.02, s.h + 0.05)); }
    if (s.sheer) kit.at(0, 0.13, 0, 0, () => curtain(kit, M.sheer, [-e + 0.1 + s.side * 0.7, e - 0.1 - s.side * 0.7], [0.03, s.h - 0.02], { depth: 0.1, folds: Math.round(s.w * 2.2) }));
  });
} });

define('large-rug', { name: 'Large rug', group: 'Rugs', free: true, styles: { French: { cloth: 'rug-french', w: 11, h: 9 }, 'Pale wool': { cloth: ['teddy', { color: '#e6ded0' }] }, 'Gray wool': { cloth: 'shag' }, Modern: { cloth: 'rug-modern' }, Persian: { cloth: 'rug-persian' } }, draw(kit, s) {
  const x = [-s.w / 2, s.w / 2], y = [-s.h / 2, s.h / 2]; kit.box(s.cloth, x, y, [0, 0.03], 0.012); kit.mat(s.cloth, [x[0] + 0.01, x[1] - 0.01], [y[0] + 0.01, y[1] - 0.01], 0.036);
} });

// ---- Bathroom ----------------------------------------------------------------------------------------

const cross = (kit, m, x, y, z) => { kit.post(m, x, y, [z, z + 0.16], 0.05, 0.035, 14); kit.ball(m, x, y, z + 0.2, 0.045, 1, 1, 1, 10); for (const [a, b] of [[0.13, 0], [0, 0.13]]) { kit.bar(m, [x - a, y - b, z + 0.2], [x + a, y + b, z + 0.2], 0.03, 0.03, 0.012); for (const e of [-1, 1]) kit.ball(m, x + a * e, y + b * e, z + 0.2, 0.028, 1, 1, 1, 8); } };
const spout = (kit, m, x, y, z) => { kit.turned(m, x, y, z, [[0.1, 0], [0.1, 0.025], [0.055, 0.05], [0.045, 0.3]], 16); taper(kit, m, [[x, y, z + 0.28], [x, y - 0.02, z + 0.62], [x, y - 0.2, z + 0.82], [x, y - 0.42, z + 0.74], [x, y - 0.47, z + 0.56]], [0.042, 0.038, 0.036, 0.036, 0.04], 12, 30); };

define('double-vanity', { name: 'Double vanity with marble', group: 'Bath', styles: { Sage: { wood: ['cabinet', { color: '#8e9484' }], metal: 'agedBrass', top: 'carrara' }, White: { wood: 'cabinet' }, Navy: { wood: ['cabinet', { color: '#33435c' }] }, Oak: { wood: 'paleWood' }, Black: { wood: 'espresso', top: 'goldvein' } }, draw(kit, s, M) {
  const w = 3.05, d = 1.85, h = 2.78, m = s.wood, G = s.metal, sinks = [-1.55, 1.55];
  kit.at(0, d / 2, 0, 0, () => {
    // The cabinet has no top, so the basins are truly deep.
    kit.box(m, [-w, w], [-0.06, 0], [0.42, h - 0.12]); kit.box(m, [-w, w], [-d, 0], [0.4, 0.48]);
    for (const x of [[-w, -w + 0.08], [-0.62, -0.56], [0.56, 0.62], [w - 0.08, w]]) kit.box(m, x, [-d, 0], [0.42, h - 0.12]);
    for (const z of [[0.42, 0.56], [h - 0.24, h - 0.12]]) kit.box(m, [-w, w], [-d, -d + 0.08], z);
    for (const x of [-w + 0.1, -0.59, 0.59, w - 0.1]) { kit.box(m, [x - 0.09, x + 0.09], [-d - 0.03, -d + 0.09], [0.36, h - 0.12], 0.015); kit.turned(m, x, -d + 0.05, 0, [[0.055, 0], [0.075, 0.06], [0.05, 0.12], [0.085, 0.27], [0.06, 0.32], [0.09, 0.38]], 14); }
    for (const x of [-w + 0.1, w - 0.1]) kit.turned(m, x, -0.12, 0, [[0.055, 0], [0.075, 0.06], [0.05, 0.12], [0.085, 0.27], [0.06, 0.32], [0.09, 0.42]], 14);
    const door = (a, b, z0, z1, knob) => { kit.box(m, [a, b], [-d - 0.05, -d + 0.02], [z0, z1], 0.012); for (const [p, q, e] of [[[a, a + 0.18], [z0, z1]], [[b - 0.18, b], [z0, z1]], [[a, b], [z0, z0 + 0.18]], [[a, b], [z1 - 0.18, z1]]]) kit.box(m, p, [-d - 0.085, -d - 0.045], q, 0.01); kit.ball(G, knob[0], -d - 0.15, knob[1], 0.055, 1, 1, 1, 12); kit.bar(G, [knob[0], -d - 0.08, knob[1]], [knob[0], -d - 0.14, knob[1]], 0.035); };
    for (const x of sinks) for (const e of [-1, 1]) { const a = e < 0 ? x - 0.85 : x + 0.015, b = e < 0 ? x - 0.015 : x + 0.85; door(a, b, 0.58, h - 0.26, [e < 0 ? b - 0.1 : a + 0.1, 1.95]); }
    for (const [z0, z1] of [[0.58, 1.2], [1.24, 1.86], [1.9, h - 0.26]]) { kit.box(m, [-0.48, 0.48], [-d - 0.05, -d + 0.02], [z0, z1], 0.012); kit.bar(G, [-0.2, -d - 0.13, (z0 + z1) / 2], [0.2, -d - 0.13, (z0 + z1) / 2], 0.035, 0.035, 0.015); for (const x of [-0.17, 0.17]) kit.bar(G, [x, -d - 0.05, (z0 + z1) / 2], [x, -d - 0.13, (z0 + z1) / 2], 0.03); }
    // The marble top has a hole for each basin.
    const shape = new THREE.Shape(rect(-w - 0.07, w + 0.07, -d - 0.1, 0).map(p => new THREE.Vector2(...p))), RX = 0.78, RY = 0.52, cy = -d * 0.52;
    for (const x of sinks) { const hole = new THREE.Path(); hole.absellipse(x, cy, RX, RY, 0, Math.PI * 2, true); shape.holes.push(hole); }
    kit.put(s.top, new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 40 }).translate(0, 0, h - 0.115));
    kit.box(s.top, [-w - 0.07, w + 0.07], [-0.05, 0], [h, h + 0.34], 0.01);
    for (const x of sinks) {
      kit.with(new THREE.Matrix4().makeScale(RX, RY, 1).setPosition(x, cy, h - 0.1), () => kit.turned(M.porcelain, 0, 0, 0, [[0, -0.52], [0.3, -0.5], [0.66, -0.4], [0.88, -0.2], [0.98, -0.03], [1.05, 0.0]], 44, true));
      kit.post(G, x, cy, [h - 0.615, h - 0.6], 0.07, 0.07, 18);
      spout(kit, G, x, -0.26, h); for (const e of [-0.36, 0.36]) { kit.turned(G, x + e, -0.26, h, [[0.085, 0], [0.085, 0.02], [0.05, 0.05]], 14); cross(kit, G, x + e, -0.26, h + 0.03); }
    }
    kit.block([-w, w], [-d - 0.05, 0], [0, h]);
  });
} });

define('bath-mirror', { name: 'Slim brass mirror', group: 'Wall', on: 'wall', mirror: { at: [0, -0.075, 0], size: [2.1, 3.4], shape: 'arch' }, styles: { Brass: { frame: 'agedBrass' }, Black: { frame: 'blackMetal' }, Chrome: { frame: 'chrome' } }, draw(kit, s, M) {
  const w = 1.08, low = -1.73, high = 1.73;
  kit.profile(M.mirror, [[-w, low], [w, low], ...mirrorLine(w, high)], [-0.07, 0]);
  const p = [[0, -0.06, low], [w * 0.5, -0.06, low], [w - 0.06, -0.06, low], [w, -0.06, low + 0.06], [w, -0.06, 0], ...mirrorLine(w, high, 20).map(([x, z]) => [x, -0.06, z]), [-w, -0.06, 0], [-w, -0.06, low + 0.06], [-w + 0.06, -0.06, low], [-w * 0.5, -0.06, low], [0, -0.06, low]];
  kit.tube(s.frame, p, 0.04, 10, 160);
} });

define('wall-sconce', { name: 'Wall lamp', group: 'Lamps', on: 'wall', styles: { Brass: { metal: 'agedBrass', power: 0.9 }, Gold: { metal: 'gilt' }, Black: { metal: 'blackMetal' }, Chrome: { metal: 'chrome' } }, draw(kit, s, M) {
  const G = s.metal;
  kit.with(spin('X', 90, 0, 0, 0), () => kit.turned(G, 0, 0, 0, [[0.2, 0], [0.2, 0.02], [0.15, 0.05], [0.06, 0.07], [0, 0.08]], 24));
  taper(kit, G, [[0, -0.05, 0], [0, -0.22, -0.1], [0, -0.38, -0.02], [0, -0.38, 0.14]], [0.03, 0.026, 0.026, 0.035], 10, 20);
  kit.turned(G, 0, -0.38, 0.12, [[0.03, 0], [0.1, 0.04], [0.11, 0.07], [0.04, 0.09]], 16); kit.post(M.cream, 0, -0.38, [0.2, 0.42], 0.035);
  kit.turned(M.shade, 0, -0.38, 0.36, [[0.29, 0], [0.25, 0.2], [0.17, 0.5]], 26);
  kit.lamp([0, -0.42, 0.58], warm(s.power), { r: 0.2 });
} });

define('clawfoot-tub', { name: 'Clawfoot tub', group: 'Bath', styles: { White: { shell: 'porcelain', metal: 'agedBrass' }, Black: { shell: 'black' }, Sage: { shell: ['cabinet', { color: '#8e9484' }] }, Navy: { shell: ['cabinet', { color: '#33435c' }] }, Chrome: { metal: 'chrome' } }, draw(kit, s, M) {
  const W = 2.75, D = 1.3, G = s.metal, ring = (z, x, y, lift = 0) => ({ z, x, y, p: 2.35, lift });
  loft(kit, s.shell, [ring(0.5, 1.45, 0.55), ring(0.52, 1.75, 0.72), ring(0.62, 2.05, 0.9), ring(0.9, 2.34, 1.06), ring(1.3, 2.5, 1.14, 0.06), ring(1.7, 2.58, 1.18, 0.2), ring(1.84, 2.62, 1.2, 0.34)], { sides: 56, cap: [true, false] });
  loft(kit, M.porcelain, [ring(1.83, 2.6, 1.19, 0.34), ring(1.86, 2.7, 1.27, 0.35), ring(1.92, W, D, 0.36), ring(1.98, 2.7, 1.27, 0.36), ring(1.99, 2.6, 1.18, 0.36), ring(1.93, 2.53, 1.12, 0.35), ring(1.5, 2.4, 1.04, 0.16), ring(1.1, 2.24, 0.94, 0.04), ring(0.82, 1.98, 0.78), ring(0.7, 1.6, 0.58), ring(0.68, 1.0, 0.35)], { sides: 56, cap: [false, true] });
  // The four feet, with toes on a ball.
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const at = (o, z) => [x * (1.42 + o * 0.7), y * (0.62 + o * 0.6), z]; taper(kit, G, [at(0.1, 0.78), at(0.28, 0.62), at(0.22, 0.38), at(0.2, 0.2), at(0.3, 0.1)], [0.05, 0.17, 0.09, 0.075, 0.1], 12, 22); kit.ball(G, ...at(0.36, 0.09), 0.1, 1, 1, 0.9, 14); for (const e of [-0.35, 0, 0.35]) { const c = at(0.36, 0.13), a = Math.atan2(y * 0.6, x * 0.7) + e * 1.5; kit.ball(G, c[0] + Math.cos(a) * 0.09, c[1] + Math.sin(a) * 0.09, 0.09, 0.05, 1, 1, 1.5, 8); } }
  kit.post(G, 0.0, 0, [0.68, 0.7], 0.08, 0.08, 18);
  // The faucet stands on the floor behind the tub.
  const y = 1.52, r = 0.045;
  for (const x of [-0.32, 0.32]) { kit.turned(G, x, y, 0, [[0.16, 0], [0.15, 0.03], [0.07, 0.07], [0.05, 0.12]], 18); kit.post(G, x, y, [0.08, 2.62], r); kit.with(spin('X', 90, x, y, 2.62), () => kit.post(G, 0, 0, [-0.1, 0.14], 0.075, 0.075, 16)); kit.with(spin('X', 90, x, y - 0.12, 2.62), () => cross(kit, G, 0, 0, 0)); }
  kit.bar(G, [-0.32, y, 2.62], [0.32, y, 2.62], 0.11, 0.11, 0.05); taper(kit, G, [[0, y, 2.62], [0, y - 0.1, 2.72], [0, y - 0.45, 2.72], [0, y - 0.56, 2.52]], [0.05, 0.048, 0.044, 0.05], 12, 24);
  kit.post(G, 0, y, [2.62, 3.12], 0.035); kit.bar(G, [-0.22, y, 3.12], [0.22, y, 3.12], 0.05, 0.05, 0.02); kit.with(spin('Y', 78, -0.36, y, 3.24), () => { kit.post(G, 0, 0, [0, 0.62], 0.035, 0.03, 12); kit.post(M.porcelain, 0, 0, [0.16, 0.42], 0.05, 0.05, 14); }); kit.with(spin('X', 60, -0.4, y - 0.04, 3.22), () => kit.turned(G, 0, 0, 0, [[0.05, -0.1], [0.14, 0.02], [0.14, 0.05], [0, 0.05]], 18));
  kit.tube(G, [[0.28, y, 3.3], [0.5, y + 0.02, 2.9], [0.45, y + 0.03, 2.3], [0.2, y + 0.02, 2.2], [0.05, y, 2.55]], 0.02, 6, 30);
  kit.block([-2.6, 2.6], [-1.2, 1.5], [0, 2.2]);
} });

define('tub-tray', { name: 'Tub tray with a book', group: 'Bath', on: 'table', styles: { Oak: { wood: 'paleWood' }, Walnut: { wood: 'walnut' } }, draw(kit, s, M) {
  kit.with(spin('Z', 90, 0, 0, 0), () => { for (const y of [-0.32, -0.16, 0, 0.16, 0.32]) kit.box(s.wood, [-1.45, 1.45], [y - 0.065, y + 0.065], [0, 0.07], 0.015); for (const x of [-1.2, 1.2]) kit.box(s.wood, [x - 0.06, x + 0.06], [-0.4, 0.4], [-0.05, 0.01], 0.01); });
  kit.at(0, 0.55, 0.07, 14, () => { kit.box(M.gold, [-0.24, 0.24], [-0.33, 0.33], [0, 0.09], 0.01); kit.box(M.paper, [-0.22, 0.25], [-0.31, 0.31], [0.015, 0.075]); });
  kit.post(M.porcelain, 0.05, -0.25, [0.07, 0.32], 0.12, 0.12, 24); kit.post(M.cream, 0.05, -0.25, [0.3, 0.325], 0.1); kit.ball(M.bulb, 0.05, -0.25, 0.37, 0.018, 1, 1, 2, 8);
  kit.at(-0.02, -0.7, 0.07, 0, () => { kit.turned(M.glass, 0, 0, 0, [[0.1, 0], [0.1, 0.01], [0.012, 0.03], [0.012, 0.28], [0.1, 0.4], [0.13, 0.55], [0.1, 0.7]], 20); });
} });

define('stone-shower', { name: 'Stone shower with glass', group: 'Bath', styles: { Marble: { stone: 'showerStone', floor: 'hexTile', edge: 'carrara', metal: 'agedBrass' }, Dark: { stone: ['showerStone', { color: '#5d6063' }], edge: 'granite' }, Cream: { stone: ['showerStone', { scan: 'creamstone', color: '#e3d8c8' }], edge: 'marble' }, Chrome: { metal: 'chrome' } }, draw(kit, s, M) {
  // The stone is at the back and at the right. The glass is at the front and at the left.
  const w = 2.2, d = 1.72, high = 7.99, S = s.stone, G = s.metal, E = s.edge, back = d - 0.1, side = w - 0.1, glass = [0.42, 7.0];
  const niche = { x: [-0.75, 0.75], z: [3.9, 5.1] };
  for (const [x, z] of [[[-w, niche.x[0]], [0, high]], [[niche.x[1], w], [0, high]], [niche.x, [0, niche.z[0]]], [niche.x, [niche.z[1], high]]]) kit.box(S, x, [back, d], z);
  kit.box(S, [side, w], [-d, back], [0, high]);
  kit.box(S, niche.x, [d - 0.02, d], niche.z); kit.box(E, [niche.x[0], niche.x[1]], [back - 0.02, d], [niche.z[0] - 0.06, niche.z[0] + 0.02], 0.01);
  kit.box(s.floor, [-w + 0.1, side], [-d + 0.1, back], [0, 0.14]); kit.box(E, [-w, side], [-d, -d + 0.36], [0, 0.42], 0.02); kit.box(E, [-w, -w + 0.36], [-d, back], [0, 0.42], 0.02);
  kit.box(G, [-0.18, 0.18], [0.1, 0.46], [0.14, 0.15]); for (let i = 0; i < 6; i++) kit.box(M.black, [-0.15, 0.15], [0.14 + i * 0.05, 0.165 + i * 0.05], [0.15, 0.152]);
  // A bench in the corner.
  kit.solid(E, [[side, back - 1.35], [side, back], [side - 1.35, back]], [1.42, 1.55]); kit.solid(S, [[side, back - 1.22], [side, back], [side - 1.22, back]], [0.14, 1.42]);
  // The glass: a door at the front, a fixed part beside it and the left side.
  const y = -d + 0.18, x = -w + 0.18, hinge = side - 0.02;
  kit.box(M.showerGlass, [x, -0.3], [y - 0.02, y + 0.02], glass); kit.box(M.showerGlass, [-0.27, hinge], [y - 0.02, y + 0.02], [0.46, glass[1]]); kit.box(M.showerGlass, [x - 0.02, x + 0.02], [y, back], glass);
  for (const z of [1.1, 6.2]) kit.box(G, [hinge - 0.2, side], [y - 0.05, y + 0.05], [z, z + 0.3], 0.015);
  kit.bar(G, [x, y, glass[1]], [side, y, glass[1]], 0.07, 0.07); kit.bar(G, [x, y, glass[1]], [x, back, glass[1]], 0.07, 0.07);
  kit.tube(G, [[-0.08, y - 0.02, 3.3], [-0.08, y - 0.16, 3.36], [-0.08, y - 0.16, 4.5], [-0.08, y - 0.02, 4.56]], 0.035, 10, 24);
  // The rain shower, the valves and the hand shower.
  kit.with(spin('X', 90, 0, back, 6.9), () => kit.turned(G, 0, 0, 0, [[0.14, 0], [0.13, 0.03], [0.05, 0.05], [0, 0.05]], 18));
  taper(kit, G, [[0, back, 6.9], [0, back - 0.5, 6.98], [0, back - 1.1, 7.0], [0, back - 1.2, 6.86]], [0.045, 0.04, 0.04, 0.045], 12, 24);
  kit.turned(G, 0, back - 1.2, 6.68, [[0.5, 0], [0.5, 0.04], [0.2, 0.08], [0.06, 0.12], [0.05, 0.2]], 36); kit.post(M.darkSteel, 0, back - 1.2, [6.675, 6.682], 0.46, 0.46, 36);
  for (const z of [2.75, 3.4]) kit.with(spin('X', 90, 0, back, z), () => { kit.turned(G, 0, 0, 0, [[0.2, 0], [0.19, 0.03], [0.07, 0.05], [0.06, 0.1]], 22); cross(kit, G, 0, 0, 0.08); });
  kit.post(G, 1.25, back - 0.16, [3.4, 5.6], 0.035); for (const z of [3.5, 5.5]) kit.bar(G, [1.25, back, z], [1.25, back - 0.16, z], 0.05);
  kit.with(spin('X', 24, 1.25, back - 0.22, 4.95), () => { kit.post(G, 0, 0, [0, 0.5], 0.035, 0.04, 12); kit.with(spin('X', 80, 0, 0, 0.52), () => kit.turned(G, 0, 0, -0.04, [[0.05, 0], [0.16, 0.05], [0.16, 0.08], [0, 0.08]], 20)); }); kit.tube(G, [[1.25, back - 0.24, 4.95], [1.1, back - 0.3, 3.9], [0.7, back - 0.25, 2.6], [0.55, back - 0.1, 2.45], [0.5, back, 2.5]], 0.02, 6, 30);
  // Bottles in the niche.
  for (const [i, [bx, r, h, m]] of [[-0.5, 0.09, 0.5, 'cream'], [-0.25, 0.08, 0.42, 'porcelain'], [0.1, 0.09, 0.55, 'beige'], [0.42, 0.12, 0.16, 'porcelain']].entries()) { kit.turned(M[m], bx, back + 0.01 - 0.02 + 0.03, niche.z[0] + 0.02, [[r, 0], [r, h * 0.8], [r * 0.5, h * 0.9], [r * 0.4, h]], 16); if (i < 3) kit.post(M.black, bx, back + 0.02, [niche.z[0] + h, niche.z[0] + h + 0.08], 0.03); }
  kit.lamp([0, 0.2, 7.85], neutral(2.6), { r: 0.16, cone: 1.4 }); kit.post(M.bulb, 0, 0.2, [7.93, 7.95], 0.16, 0.16, 20); kit.box(S, [-w, w], [-d, d], [high - 0.05, high]);
  kit.block([-w, w], [-d, d], [0, 7]);
} });

define('modern-toilet', { name: 'Smooth toilet', group: 'Bath', styles: { White: { shell: 'porcelain', metal: 'agedBrass' }, Chrome: { metal: 'chrome' }, Black: { shell: 'black' } }, draw(kit, s) {
  const P = s.shell, r = (z, x, y, cy, p = 2.6) => ({ z, x, y, at: [0, cy], p });
  kit.at(0, 1.18, 0, 0, () => {
    loft(kit, P, [r(0, 0.42, 1.0, -1.16, 3.4), r(0.04, 0.44, 1.03, -1.17, 3.4), r(0.5, 0.46, 1.05, -1.18, 3.2), r(0.95, 0.56, 1.1, -1.2, 3), r(1.22, 0.62, 1.14, -1.22, 2.8), r(1.3, 0.62, 1.14, -1.22, 2.8)]);
    loft(kit, P, [r(1.31, 0.62, 0.88, -1.48, 2.5), r(1.34, 0.64, 0.9, -1.48, 2.5), r(1.42, 0.64, 0.9, -1.48, 2.5), r(1.46, 0.6, 0.86, -1.48, 2.5)]);
    kit.box(P, [-0.66, 0.66], [-0.66, -0.02], [1.25, 2.42], 0.12); kit.box(P, [-0.69, 0.69], [-0.69, 0], [2.42, 2.54], 0.05); kit.post(s.metal, 0, -0.34, [2.54, 2.56], 0.13, 0.13, 22);
    kit.block([-0.66, 0.66], [-2.3, 0], [0, 2.4]);
  });
} });

define('bath-stool', { name: 'Stool with towels', group: 'Bath', styles: { Oak: { wood: 'paleWood', cloth: 'whiteTowel' }, White: { wood: 'whiteWood' }, Walnut: { wood: 'walnut', cloth: ['whiteTowel', { color: '#b9c2b2' }] } }, draw(kit, s) {
  kit.turned(s.wood, 0, 0, 1.3, [[0, 0], [0.6, 0], [0.64, 0.04], [0.64, 0.1], [0.58, 0.13], [0, 0.1]], 32); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; kit.bar(s.wood, [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0], [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 1.32], 0.1, 0.1, 0.04); }
  for (const [y, z] of [[-0.2, 1.6], [0.2, 1.6], [0, 1.94]]) kit.with(spin('Y', 90, -0.42, y, z), () => { kit.post(s.cloth, 0, 0, [0, 0.84], 0.2, 0.2, 22); for (const [a, b] of [[-0.012, 0], [0.84, 0.852]]) for (const r of [0.17, 0.11, 0.05]) kit.put(s.cloth, new THREE.TorusGeometry(r, 0.022, 6, 22).translate(0, 0, (a + b) / 2)); });
  kit.block([-0.5, 0.5], [-0.5, 0.5], [0, 1.6]);
} });
define('towel-rail', { name: 'Towel rail with towels', group: 'Bath', on: 'wall', styles: { Brass: { metal: 'agedBrass', cloth: 'whiteTowel' }, Chrome: { metal: 'chrome' }, Black: { metal: 'blackMetal', cloth: 'grayTowel' } }, draw(kit, s) {
  const e = 0.95; for (const x of [-e, e]) { kit.with(spin('X', 90, x, 0, 0), () => kit.turned(s.metal, 0, 0, 0, [[0.12, 0], [0.11, 0.03], [0.045, 0.06], [0.04, 0.24]], 16)); kit.ball(s.metal, x, -0.24, 0, 0.06, 1, 1, 1, 12); }
  kit.bar(s.metal, [-e, -0.24, 0], [e, -0.24, 0], 0.06, 0.06, 0.028); kit.at(0, -0.04, 0, 0, () => { towel(kit, s.cloth, [-0.8, -0.05], 0.02, 1.9); towel(kit, s.cloth, [0.05, 0.8], 0.02, 1.9); });
} });
define('orchid', { name: 'White orchid', group: 'Plants', on: 'table', styles: { White: { flower: 'petal', pot: 'porcelain' }, Pink: { flower: 'pink' } }, draw(kit, s, M) {
  kit.turned(s.pot, 0, 0, 0, [[0.18, 0], [0.24, 0.05], [0.28, 0.38], [0.25, 0.38], [0.2, 0.3], [0, 0.3]], 24); const q = random(5);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, c = Math.cos(a), e = Math.sin(a), g = new THREE.PlaneGeometry(0.72, 0.2, 10, 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const f = (p.getX(k) + 0.36) / 0.72, v = p.getY(k) * Math.sin(Math.PI * (0.12 + f * 0.86)) * 1.1; p.setXYZ(k, c * (0.05 + f * 0.62) - e * v, e * (0.05 + f * 0.62) + c * v, 0.36 + 0.3 * Math.sin(f * 2.4) + Math.abs(v) * 0.5); } g.computeVertexNormals(); kit.put(M.leaf, g); }
  for (const [n, d] of [[0, 1], [1, -1]]) { const line = [[0, 0, 0.35], [0.06 * d, 0.05, 1.0], [0.22 * d, 0.02, 1.55], [0.55 * d, -0.04, 1.8], [0.85 * d, -0.1, 1.72]], curve = new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(...p))); kit.tube(M.leaf, line, 0.014, 5, 24); for (let i = 0; i < 6; i++) { const at = curve.getPoint(0.5 + i * 0.095); for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.3 + n, big = k % 2 ? 0.105 : 0.085; kit.with(new THREE.Matrix4().makeRotationX(1.35).setPosition(at.x, at.y - 0.06, at.z - 0.06), () => kit.with(new THREE.Matrix4().makeRotationZ(a), () => kit.ball(s.flower, big * 0.95, 0, 0.012 * (k % 2), big, 1, 0.72, 0.1, 10))); } kit.ball(M.pink, at.x, at.y - 0.09, at.z - 0.07, 0.028, 1, 1, 1, 8); } }
} });

// ---- Closet ------------------------------------------------------------------------------------------------

const DRESS = ['#e9e2d6', '#3a4150', '#8a8b7c', '#b59a8e', '#f3f0ea', '#3a3a3d', '#bfa684', '#9aa1a8', '#d9cbbf', '#5b4a42', '#efece4', '#2b2b2d'];
// One piece of clothing on a hanger, with folds that get larger toward its lower edge.
function garment(kit, m, w, long, thick, q) {
  const nx = 16, nz = 6, points = [], index = [], phase = q() * 6, count = 9 + q() * 8;
  for (const e of [-1, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const t = j / nz, u = i / nx * 2 - 1, z = -0.13 - (long - 0.13) * t, slope = Math.min(1, t * nz / 1.5), half = (0.17 + (w - 0.17) * slope) * (1 - 0.1 * Math.max(0, t - 0.25)), round = Math.sqrt(Math.max(0, 1 - u ** 4)), fold = Math.sin(u * count + phase + Math.sin(t * 2 + phase) * 0.6) * 0.035 * Math.min(1, t * 1.6);
    points.push(u * half, e * thick * (0.5 + 0.35 * t) * round + fold, z - 0.24 * slope * Math.abs(u) ** 1.5 * (1 - t));
  }
  for (const e of [0, 1]) { const from = e * (nx + 1) * (nz + 1); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = from + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; index.push(...(e ? [a, b, d, a, d, c] : [a, d, b, a, c, d])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(index); g.computeVertexNormals(); kit.put(m, g);
}
// Clothes on hangers between x[0] and x[1]. long is the length below the rod at z.
export function clothes(kit, M, x, y, z, long, seed, colors = DRESS) {
  const q = random(seed);
  for (let at = x[0] + 0.1; at < x[1] - 0.08; at += 0.15 + q() * 0.07) {
    const l = long * (0.82 + q() * 0.18), w = 0.62 + q() * 0.14, thick = 0.075 + q() * 0.03, m = M.like(q() < 0.6 || colors !== DRESS ? 'linen' : 'velvet', { color: colors[q() * colors.length | 0], both: true }), sway = (q() - 0.5) * 14;
    kit.at(at, y, z, 90 + sway, () => { kit.tube(M.steel, [[0, 0, -0.16], [0, 0, 0], [0.05, 0, 0.05], [0.0, 0, 0.09], [-0.05, 0, 0.05]], 0.009, 5, 12); garment(kit, m, w, l, thick, q); });
  }
}
export const folded = (kit, M, x, y, z, n, seed, colors = DRESS) => { const q = random(seed); for (let i = 0; i < n; i++) kit.box(M.like('linen', { color: colors[q() * colors.length | 0] }), [x - 0.42 + q() * 0.03, x + 0.42 - q() * 0.03], [y - 0.45, y + 0.45], [z + i * 0.13, z + 0.125 + i * 0.13], 0.05); };
export const shoes = (kit, M, x, y, z, color, heel) => { const m = M.like('leather', { color }); for (const e of [-0.15, 0.15]) { loft(kit, m, [{ z: z + (heel ? 0.05 : 0.02), x: 0.11, y: 0.38, at: [x + e, y], p: 2.4 }, { z: z + 0.07, x: 0.13, y: 0.4, at: [x + e, y], p: 2.4 }, { z: z + 0.16, x: 0.12, y: 0.36, at: [x + e, y + 0.02], p: 2.4 }, { z: z + 0.3, x: 0.09, y: 0.2, at: [x + e, y + 0.14], p: 2.2 }, { z: z + 0.34, x: 0.075, y: 0.16, at: [x + e, y + 0.16], p: 2.2 }], { sides: 16 }); if (heel) kit.box(M.black, [x + e - 0.06, x + e + 0.06], [y + 0.2, y + 0.34], [z, z + 0.08]); else kit.box(M.white, [x + e - 0.125, x + e + 0.125], [y - 0.38, y + 0.38], [z, z + 0.05], 0.02); } };
const bag = (kit, M, x, y, z, color, w = 0.9) => { const m = M.like('leather', { color }); kit.profile(m, [[x - w / 2, z], [x + w / 2, z], [x + w * 0.42, z + 0.68], [x - w * 0.42, z + 0.68]], [y - 0.2, y + 0.2], 0.03); kit.tube(m, [[x - 0.2, y, z + 0.66], [x - 0.18, y, z + 0.95], [x + 0.18, y, z + 0.95], [x + 0.2, y, z + 0.66]], 0.024, 6, 20); kit.box(M.gilt, [x - 0.06, x + 0.06], [y - 0.225, y - 0.2], [z + 0.36, z + 0.44], 0.01); };

define('wardrobe', { name: 'Open wardrobe with lights', group: 'Storage', styles: { Oak: { wood: 'paleWood', metal: 'agedBrass' }, White: { wood: 'whiteWood' }, Walnut: { wood: 'walnut' } }, draw(kit, s, M) {
  // 8.3 feet wide: long clothes, two rods, drawers with shelves, and two rods.
  const w = 4.15, d = 1.8, h = 7.6, W = s.wood, y = [-d / 2, d / 2], walls = [-w, -2.35, -0.95, 0.95, w];
  kit.box(W, [-w, w], [-d / 2 + 0.12, d / 2], [0, 0.26]); kit.box(W, [-w, w], [d / 2 - 0.05, d / 2], [0.26, h]); kit.box(W, [-w, w], y, [h - 0.1, h]);
  for (const x of walls) kit.box(W, [Math.max(-w, x - 0.04), Math.min(w, x + 0.04)], y, [0.26, h]);
  const shelf = (a, b, z) => { kit.box(W, [a, b], [y[0] + 0.03, y[1]], [z, z + 0.075]); kit.box(M.panelLight, [a + 0.05, b - 0.05], [y[0] + 0.09, y[0] + 0.13], [z - 0.015, z]); };
  for (let i = 0; i < 4; i++) { shelf(walls[i], walls[i + 1], 0.26); shelf(walls[i], walls[i + 1], 6.45); }
  const rod = (a, b, z) => { kit.with(spin('Y', 90, a, 0, z), () => kit.post(s.metal, 0, 0, [0, b - a], 0.045, 0.045, 12)); };
  rod(-w, -2.35, 6.2); clothes(kit, M, [-w + 0.05, -2.4], 0, 6.2, 4.6, 3); shoes(kit, M, -3.6, 0, 0.335, '#8a5a3a', true); shoes(kit, M, -2.85, 0, 0.335, '#ece8e0', false);
  rod(-2.35, -0.95, 6.2); rod(-2.35, -0.95, 3.2); shelf(-2.35, -0.95, 3.4); clothes(kit, M, [-2.3, -1.0], 0, 6.2, 2.45, 11); clothes(kit, M, [-2.3, -1.0], 0, 3.2, 2.3, 12); shoes(kit, M, -1.65, 0, 0.335, '#2a2a2c', true);
  for (const z of [0.34, 1.02, 1.7, 2.38]) { kit.box(W, [-0.89, 0.89], [y[0] - 0.02, y[0] + 0.05], [z, z + 0.64], 0.015); kit.bar(s.metal, [-0.28, y[0] - 0.09, z + 0.42], [0.28, y[0] - 0.09, z + 0.42], 0.035, 0.035, 0.015); for (const x of [-0.24, 0.24]) kit.bar(s.metal, [x, y[0] - 0.09, z + 0.42], [x, y[0], z + 0.42], 0.03); }
  kit.box(M.carrara, [-0.91, 0.91], [y[0] - 0.02, y[1] - 0.05], [3.04, 3.12], 0.01); for (const z of [4.35, 5.4]) shelf(-0.95, 0.95, z);
  bag(kit, M, -0.42, 0, 4.425, '#7d4a30'); bag(kit, M, 0.48, 0.05, 4.425, '#2c3a50', 0.7); folded(kit, M, -0.42, 0, 5.475, 5, 4); folded(kit, M, 0.46, 0, 5.475, 4, 9);
  kit.at(-0.4, 0.1, 3.12, 0, () => { kit.turned(M.crystal, 0, 0, 0, [[0.12, 0], [0.14, 0.2], [0.05, 0.28], [0.05, 0.32]], 8); kit.ball(M.gilt, 0, 0, 0.36, 0.05, 1, 1, 1, 10); }); kit.box(M.like('leather', { color: '#d9c7ae' }), [0.1, 0.7], [-0.25, 0.25], [3.12, 3.4], 0.03);
  rod(0.95, w, 6.2); rod(0.95, w, 3.2); shelf(0.95, w, 3.4); clothes(kit, M, [1.0, w - 0.05], 0, 6.2, 2.5, 21); clothes(kit, M, [1.0, w - 0.05], 0, 3.2, 2.3, 22);
  for (const [i, c] of ['#b98a80', '#e9e2d6', '#3a3a3d'].entries()) shoes(kit, M, 1.5 + i * 0.95, 0, 0.335, c, i !== 1);
  for (const [x, c] of [[-3.3, '#d9cdb8'], [-1.65, '#c7b79c'], [0, '#d9cdb8'], [1.7, '#c7b79c'], [3.2, '#d9cdb8']]) kit.box(M.like('linen', { color: c }), [x - 0.5, x + 0.5], [-0.6, 0.6], [6.525, 7.15], 0.04);
  kit.lamp([-2.6, y[0] - 0.05, 6.3], warm(1.1), { half: [1.4, 0.05] }); kit.lamp([2.4, y[0] - 0.05, 6.3], warm(1.1), { half: [1.4, 0.05] }); kit.lamp([0, y[0] - 0.05, 4.2], warm(0.6), { half: [0.8, 0.05] });
  kit.block([-w, w], y, [0, h]);
} });
define('shoe-shelf', { name: 'Shoe shelf with a bench', group: 'Storage', styles: { Oak: { wood: 'paleWood', cloth: ['velvet', { color: '#e6dccb' }] }, White: { wood: 'whiteWood' }, Walnut: { wood: 'walnut' } }, draw(kit, s, M) {
  const w = 2.4, d = 1.15, y = [-d / 2, d / 2], W = s.wood, colors = ['#8a5a3a', '#ece8e0', '#2a2a2c', '#b98a80', '#d8c3a2', '#5b4a42', '#33435c', '#c9b28f', '#f3f0ea', '#7c2f2f', '#3f5546', '#a9a49a'];
  kit.box(W, [-w, w], [y[1] - 0.05, y[1]], [0, 7.2]); for (const x of [-w, w]) kit.box(W, [Math.max(-w, x - 0.08), Math.min(w, x + 0.08)], y, [0, 7.2]); kit.box(W, [-w, w], y, [7.1, 7.2]);
  kit.box(W, [-w, w], [y[0] - 0.12, y[1]], [0.08, 1.35], 0.02); for (const x of [-1.6, 0, 1.6]) { kit.box(W, [x - 0.77, x + 0.77], [y[0] - 0.16, y[0] - 0.12], [0.16, 1.27], 0.012); kit.ball(M.agedBrass, x, y[0] - 0.2, 0.9, 0.05, 1, 1, 1, 10); }
  cushion(kit, s.cloth, [-w + 0.02, w - 0.02], [y[0] - 0.14, y[1] - 0.05], [1.35, 1.66], 0.1, { piping: s.cloth });
  let n = 0; for (const z of [2.75, 3.65, 4.55, 5.45]) { kit.box(W, [-w, w], y, [z, z + 0.07]); kit.box(M.panelLight, [-w + 0.1, w - 0.1], [y[0] + 0.05, y[0] + 0.09], [z - 0.015, z]); for (let i = 0; i < 5; i++) shoes(kit, M, -1.8 + i * 0.9, 0.02, z + 0.07, colors[(n * 5 + 3) % 12], n++ % 3 > 0); }
  kit.box(W, [-w, w], y, [6.35, 6.42]); bag(kit, M, -1.5, 0, 6.42, '#c9a679', 0.95 * 0.9); bag(kit, M, -0.3, 0, 6.42, '#3a3a3d', 0.7); bag(kit, M, 1.0, 0, 6.42, '#8d3a34', 0.9);
  kit.lamp([0, y[0], 5.3], warm(1.0), { half: [2, 0.05] });
  kit.block([-w, w], [y[0] - 0.12, y[1]], [0, 7]);
} });
define('pouf', { name: 'Round velvet stool', group: 'Seating', styles: { Rose: { cloth: ['velvet', { color: '#c39a92' }] }, Ivory: { cloth: ['velvet', { color: '#e6dccb' }] }, Sage: { cloth: ['velvet', { color: '#979a84' }] } }, draw(kit, s, M) {
  kit.post(M.agedBrass, 0, 0, [0, 0.12], 0.72, 0.72, 40); loft(kit, s.cloth, [{ z: 0.12, x: 0.78, y: 0.78 }, { z: 0.2, x: 0.84, y: 0.84 }, { z: 1.15, x: 0.84, y: 0.84 }, { z: 1.33, x: 0.76, y: 0.76 }, { z: 1.4, x: 0.5, y: 0.5 }, { z: 1.41, x: 0.1, y: 0.1 }], { sides: 44 });
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; kit.bar(s.cloth, [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0.2], [Math.cos(a) * 0.84, Math.sin(a) * 0.84, 1.15], 0.13, 0.05, 0.02); }
  kit.block([-0.75, 0.75], [-0.75, 0.75], [0, 1.4]);
} });
