// The office in the basement of the Ideal Furnishing: the desk, the screens and the computers.
import * as THREE from 'three';
import { define } from '../catalog.js';
import { rect } from '../kit.js';
import { bookRow, loft, neutral, spin, taper, warm } from './parts.js';

define('office-desk', { name: 'Large desk with paper drawers', group: 'Office', styles: { Walnut: { wood: 'walnut', frame: 'blackMetal' }, Oak: { wood: 'paleWood' }, White: { wood: 'white', frame: 'steel' }, Black: { wood: 'espresso' } }, draw(kit, s, M) {
  // 7.6 by 2.6 feet. Two deep drawers for files and flat drawers for paper are at the left, and flat drawers are at the right.
  const w = 3.8, d = 1.3, h = 2.45, m = s.wood, F = s.frame; kit.box(m, [-w, w], [-d, d], [h - 0.12, h], 0.02);
  const unit = (x0, x1, rows) => { kit.box(m, [x0, x1], [-d + 0.18, d - 0.12], [0.1, h - 0.12], 0.01); kit.box(F, [x0 + 0.05, x1 - 0.05], [-d + 0.24, d - 0.18], [0, 0.1]); let z = 0.13; const all = rows.reduce((a, b) => a + b, 0); for (const r of rows) { const z1 = z + r / all * (h - 0.28); kit.box(m, [x0 + 0.02, x1 - 0.02], [-d + 0.12, -d + 0.18], [z + 0.008, z1 - 0.008], 0.008); kit.box(F, [(x0 + x1) / 2 - 0.3, (x0 + x1) / 2 + 0.3], [-d + 0.09, -d + 0.13], [z1 - 0.075, z1 - 0.045], 0.008); if (r > 1.5) kit.box(M.paper, [(x0 + x1) / 2 - 0.17, (x0 + x1) / 2 + 0.17], [-d + 0.112, -d + 0.121], [(z + z1) / 2 - 0.05, (z + z1) / 2 + 0.05]); z = z1; } };
  unit(-w + 0.08, -w + 1.62, [2.1, 2.1, 1, 1]); unit(w - 1.62, w - 0.08, [1, 1, 1, 1, 1, 1]);
  kit.box(m, [-w + 1.62, w - 1.62], [d - 0.2, d - 0.14], [0.9, h - 0.12]); kit.post(F, 1.35, d - 0.35, [h - 0.01, h + 0.012], 0.13, 0.13, 24); kit.post(F, -1.35, d - 0.35, [h - 0.01, h + 0.012], 0.13, 0.13, 24);
  kit.box(M.like('leather', { color: '#2a2b2d' }), [-1.75, 1.75], [-d + 0.12, 0.05], [h, h + 0.014], 0.006);
  kit.block([-w, w], [-d, d], [0, h]);
} });

define('asus-monitor', { name: 'Asus ProArt monitor, 32 inch', group: 'Office', on: 'table', styles: { 'House model': { screen: 'screen-model' }, Code: { screen: 'screen-code' }, Off: { screen: 'blackGlass' } }, draw(kit, s, M) {
  // 28.1 by 16.6 inches, on a stand with a round scale.
  const w = 1.17, z0 = 0.52, z1 = 1.92, y = -0.12, B = M.like('black', { rough: 0.5 }); kit.box(B, [-w, w], [y, y + 0.09], [z0, z1], 0.012); kit.box(B, [-0.62, 0.62], [y + 0.08, y + 0.2], [z0 + 0.3, z1 - 0.3], 0.05);
  kit.picture(s.screen, [-w + 0.02, w - 0.02], y - 0.001, [z0 + 0.075, z1 - 0.02]); kit.box(M.silver, [-0.09, 0.09], [y - 0.0015, y], [z0 + 0.026, z0 + 0.044]);
  kit.box(B, [-0.13, 0.13], [y + 0.18, y + 0.27], [0.04, 1.45], 0.03); kit.box(B, [-0.42, 0.42], [-0.3, 0.42], [0, 0.045], 0.018); kit.post(M.agedBrass, 0, y + 0.225, [0.045, 0.053], 0.17, 0.17, 30);
  if (s.screen !== M.blackGlass) kit.lamp([0, y - 0.16, 1.2], [0.24, 0.26, 0.3], { half: [0.95, 0.55], down: [0, -1, 0], cone: 1 });
} });

define('thinkpad', { name: 'Lenovo ThinkPad', group: 'Office', on: 'table', styles: { Open: { screen: 'screen-code' }, 'House model': { screen: 'screen-model' } }, draw(kit, s, M) {
  const w = 0.6, d = 0.42, B = M.like('black', { rough: 0.62 }), key = M.like('black', { rough: 0.45, color: '#26272a' }), red = M.like('cabinet', { color: '#c3221f' });
  kit.box(B, [-w, w], [-d, d], [0.012, 0.075], 0.012); for (const x of [-w + 0.1, w - 0.1]) for (const y of [-d + 0.08, d - 0.08]) kit.post(M.black, x, y, [0, 0.014], 0.025);
  for (let r = 0; r < 6; r++) { const n = r === 5 ? 9 : 14, y = d - 0.12 - r * 0.068; for (let i = 0; i < n; i++) { const wide = 2 * (w - 0.05) / n; kit.box(key, [-w + 0.05 + i * wide + 0.004, -w + 0.05 + (i + 1) * wide - 0.004], [y - 0.029, y + 0.029], [0.075, 0.082]); } }
  kit.ball(red, -0.03, d - 0.29, 0.085, 0.013, 1, 1, 0.7, 10); kit.box(key, [-0.2, 0.16], [-d + 0.04, -d + 0.27], [0.075, 0.077]); for (const x of [-0.14, 0.1]) kit.box(red, [x - 0.03, x + 0.03], [-d + 0.29, -d + 0.293], [0.075, 0.08]);
  kit.with(spin('X', -16, 0, d - 0.01, 0.07), () => { kit.box(B, [-w, w], [0, 0.028], [0, 0.82], 0.01); kit.picture(s.screen, [-w + 0.03, w - 0.03], -0.001, [0.05, 0.79]); kit.box(B, [-w + 0.05, w - 0.05], [-0.02, 0.03], [-0.02, 0.02], 0.01); });
  kit.lamp([0, d - 0.2, 0.5], [0.07, 0.075, 0.085], { half: [0.5, 0.35], down: [0, -1, 0], cone: 1 });
} });

define('thinkcentre', { name: 'Lenovo ThinkCentre tower, Threadripper', group: 'Office', styles: { Black: { case: ['black', { rough: 0.5 }] } }, draw(kit, s, M) {
  const w = 0.27, d = 0.72, h = 1.45, B = s.case, G = M.like('darkSteel', { rough: 0.45 }), red = M.like('cabinet', { color: '#c3221f' }); for (const y of [-d + 0.2, d - 0.2]) kit.box(M.black, [-w + 0.03, w - 0.03], [y - 0.06, y + 0.06], [0, 0.04]);
  kit.box(B, [-w, w], [-d + 0.05, d], [0.04, h], 0.015); kit.box(G, [-w, w], [-d, -d + 0.06], [0.04, h], 0.015);
  // The front: a grille of small holes, the red line, the ports and the light.
  for (let r = 0; r < 26; r++) for (let c = 0; c < 9; c++) { const x = -0.2 + c * 0.05 + (r % 2) * 0.025, z = 0.14 + r * 0.035; if (x < 0.215) kit.box(M.black, [x - 0.015, x + 0.015], [-d - 0.002, -d + 0.001], [z - 0.011, z + 0.011]); }
  kit.box(red, [-w + 0.02, -w + 0.034], [-d - 0.006, -d], [0.12, h - 0.08]); for (const [x, wide] of [[-0.1, 0.05], [0, 0.05], [0.09, 0.03], [0.15, 0.03]]) kit.box(M.black, [x - wide / 2, x + wide / 2], [-d - 0.004, -d], [1.17, 1.19]); kit.with(spin('X', 90, 0.16, -d, 1.31), () => { kit.post(M.black, 0, 0, [0, 0.006], 0.036, 0.036, 20); kit.post(M.greenLight, 0, 0, [0.006, 0.008], 0.012, 0.012, 12); });
  kit.box(M.silver, [-0.17, 0.02], [-d - 0.004, -d], [1.285, 1.33]); kit.box(red, [-0.2, 0.0], [-d - 0.004, -d], [1.36, 1.366]);
  for (const x of [-w - 0.001, w - 0.001]) for (let i = 0; i < 9; i++) kit.box(M.black, [x, x + 0.002], [-0.35 + i * 0.085, -0.31 + i * 0.085], [0.25, 0.8]);
  kit.block([-w, w], [-d, d], [0, h]);
} });

define('rgb-keyboard', { name: 'Logitech keyboard with colored light', group: 'Office', on: 'table', styles: { Rainbow: {} }, draw(kit, s, M) {
  const w = 0.74, d = 0.24, B = M.like('black', { rough: 0.4 }), key = M.like('black', { rough: 0.55, color: '#232427' });
  kit.with(spin('X', 2.2, 0, 0, 0.02), () => {
    kit.box(B, [-w, w], [-d, d], [0, 0.05], 0.014); kit.box(M.darkSteel, [-w + 0.02, w - 0.02], [-d + 0.02, d - 0.02], [0.05, 0.053]);
    const rows = [[13, 0], [15, 0.07], [14, 0.13], [13, 0.19], [12, 0.25], [8, 0.31]], main = 0.98;
    rows.forEach(([n], r) => { const y = d - 0.05 - r * 0.074, total = main + (r > 0 ? 0 : 0); for (let i = 0; i < n; i++) { const a = -w + 0.04 + i * total / n, b = a + total / n; key1(a, b, y); } for (let i = 0; i < 3; i++) if (r < 3 || r === 5 || (r === 4 && i === 1)) key1(-w + 0.04 + main + 0.03 + i * 0.066, -w + 0.04 + main + 0.03 + (i + 1) * 0.066, y); });
    function key1(a, b, y) { const f = Math.max(0, Math.min(5, Math.floor(((a + b) / 2 + w) / (2 * w) * 6))); kit.box(M[`rgb-${f}`], [a + 0.001, b - 0.001], [y - 0.034, y + 0.034], [0.053, 0.056]); kit.box(key, [a + 0.006, b - 0.006], [y - 0.029, y + 0.029], [0.056, 0.082], 0.006); const x = (a + b) / 2; kit.box(M[`rgb-${f}`], [x - 0.009, x + 0.009], [y + 0.004, y + 0.02], [0.082, 0.0826]); }
    for (let i = 0; i < 4; i++) kit.box(M[`rgb-${i + 1}`], [w - 0.24 + i * 0.05, w - 0.21 + i * 0.05], [d - 0.03, d - 0.024], [0.05, 0.054]);
  });
  kit.tube(M.black, [[0, d - 0.01, 0.03], [0.02, d + 0.2, 0.014], [0.25, d + 0.5, 0.012], [0.32, d + 0.85, 0.012]], 0.011, 6, 30);
} });
define('m650-mouse', { name: 'Logitech M650 mouse', group: 'Office', on: 'table', styles: { Graphite: { shell: ['black', { color: '#3a3d42', rough: 0.55 }] }, 'Off-white': { shell: ['black', { color: '#e6e4df', rough: 0.55 }] }, Rose: { shell: ['black', { color: '#dcb5b1', rough: 0.55 }] } }, draw(kit, s, M) {
  const r = (z, x, y, cy = 0) => ({ z, x, y, at: [0, cy], p: 2.5 }); kit.box(M.like('leather', { color: '#2a2b2d' }), [-0.42, 0.42], [-0.36, 0.36], [0, 0.008], 0.004);
  loft(kit, s.shell, [r(0.012, 0.094, 0.17), r(0.03, 0.102, 0.178), r(0.065, 0.1, 0.172, 0.004), r(0.1, 0.085, 0.14, 0.014), r(0.123, 0.055, 0.09, 0.025), r(0.129, 0.012, 0.02, 0.03)], { sides: 36 }); kit.with(spin('Y', 90, -0.014, -0.085, 0.098), () => kit.post(M.darkSteel, 0, 0, [0, 0.028], 0.03, 0.03, 20)); kit.box(M.black, [-0.002, 0.002], [-0.165, -0.11], [0.05, 0.088]); for (const y of [-0.01, 0.045]) kit.box(M.darkSteel, [-0.104, -0.092], [y - 0.022, y + 0.022], [0.06, 0.075], 0.004);
} });
define('office-chair', { name: 'Office chair with a mesh back', group: 'Office', styles: { Black: { frame: ['black', { rough: 0.45 }], cloth: ['weave-cloth', {}] }, Gray: { cloth: ['weave-cloth', { color: '#8b8e92' }], frame: 'darkSteel' } }, draw(kit, s, M) {
  const F = s.frame, C = s.cloth; for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.2, c = Math.cos(a), e = Math.sin(a); taper(kit, F, [[0, 0, 0.36], [c * 0.55, e * 0.55, 0.32], [c * 1.02, e * 1.02, 0.22]], [0.075, 0.065, 0.045], 10, 10); for (const k of [-0.05, 0.05]) kit.with(spin('Z', a * 57.3 + 20, c * 1.02, e * 1.02, 0.1), () => kit.with(spin('X', 90, 0, k, 0), () => kit.post(M.black, 0, 0, [-0.03, 0.03], 0.1, 0.1, 18))); }
  kit.post(M.darkSteel, 0, 0, [0.35, 1.25], 0.06); kit.box(F, [-0.3, 0.3], [-0.35, 0.4], [1.2, 1.36], 0.05); loft(kit, C, [{ z: 1.38, x: 0.8, y: 0.78, p: 3.4 }, { z: 1.44, x: 0.86, y: 0.84, p: 3.4 }, { z: 1.58, x: 0.86, y: 0.84, p: 3.4 }, { z: 1.66, x: 0.78, y: 0.76, p: 3.2 }, { z: 1.68, x: 0.3, y: 0.3 }]);
  // The back: a frame with cloth, and a bent support behind it.
  const at = (u, v) => { const x = u * (0.76 + 0.08 * Math.sin(v * 2.6) - 0.1 * v ** 4), y = 0.78 + 0.36 * v ** 1.4 - 0.1 * Math.sin(v * 3.1) + 0.13 * (1 - u * u) - 0.02; return [x, y, 1.9 + v * 1.85]; }, n = 16, points = [], uv = [], index = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { points.push(...at(i / n * 2 - 1, j / n)); uv.push(i / n * 1.6, j / n * 1.9); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); kit.put(C, g, true);
  const edge = []; for (let i = 0; i <= 10; i++) edge.push(at(-1, i / 10)); for (let i = 1; i < 8; i++) edge.push(at(-1 + i / 4, 1)); for (let i = 10; i >= 0; i--) edge.push(at(1, i / 10)); for (let i = 7; i > 0; i--) edge.push(at(-1 + i / 4, 0)); edge.push(edge[0]); kit.tube(F, edge, 0.042, 10, 110);
  kit.tube(F, [[0, 0.3, 1.3], [0, 0.95, 1.35], [0, 1.08, 1.9], [0, 0.98, 2.6]], 0.075, 10, 24); kit.bar(F, [-0.6, 0.98, 2.55], [0.6, 0.98, 2.55], 0.08, 0.14, 0.03);
  for (const e of [-1, 1]) { kit.tube(F, [[e * 0.35, 0.1, 1.32], [e * 0.98, 0.12, 1.4], [e * 1.02, 0.1, 2.0], [e * 1.0, 0.05, 2.2]], 0.05, 10, 24); kit.box(F, [e * 1.0 - 0.13, e * 1.0 + 0.13], [-0.45, 0.42], [2.2, 2.28], 0.035); }
  kit.block([-0.85, 0.85], [-0.85, 1.0], [0, 3.6]);
} });

define('paper-trays', { name: 'Paper trays', group: 'Office', on: 'table', styles: { Black: { metal: 'blackMetal' }, Brass: { metal: 'agedBrass' } }, draw(kit, s, M) { for (let i = 0; i < 3; i++) { const z = 0.03 + i * 0.24; for (const y of [-0.5, 0.5]) kit.bar(s.metal, [-0.4, y, z + 0.09], [0.4, y, z + 0.09], 0.014); for (const x of [-0.4, 0.4]) { kit.bar(s.metal, [x, -0.5, z + 0.09], [x, 0.5, z + 0.09], 0.014); kit.bar(s.metal, [x, -0.5, z], [x, 0.5, z], 0.014); } for (let k = 0; k < 7; k++) kit.bar(s.metal, [-0.4, -0.45 + k * 0.15, z], [0.4, -0.45 + k * 0.15, z], 0.01); kit.box(M.paper, [-0.35, 0.36], [-0.46, 0.46], [z + 0.008, z + 0.02 + (3 - i) * 0.02]); } for (const x of [-0.4, 0.4]) for (const y of [-0.5, 0.5]) kit.post(s.metal, x, y, [0, 0.66], 0.014, 0.014, 8); } });
define('pen-cup', { name: 'Cup with pens', group: 'Office', on: 'table', draw(kit, s, M) { kit.turned(M.like('leather', { color: '#7d4a2b' }), 0, 0, 0, [[0.12, 0], [0.13, 0.32], [0.115, 0.32], [0.105, 0.04], [0, 0.04]], 24); for (const [i, c] of ['#24408a', '#17181a', '#b0332c', '#d9b04c', '#17181a'].entries()) { const a = i * 1.3; kit.bar(M.like('cabinet', { color: c }), [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.05], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.52 + (i % 3) * 0.04], 0.022, 0.022, 0.008); } } });
define('note-book', { name: 'Notebook and pen', group: 'Office', on: 'table', draw(kit, s, M) { kit.box(M.like('leather', { color: '#33435c' }), [-0.27, 0.27], [-0.37, 0.37], [0, 0.05], 0.015); kit.box(M.paper, [-0.24, 0.275], [-0.35, 0.35], [0.008, 0.042]); kit.bar(M.blackMetal, [0.05, -0.3, 0.062], [0.16, 0.2, 0.062], 0.024, 0.024, 0.01); } });
define('mug', { name: 'Mug', group: 'Decor', on: 'table', styles: { White: { glaze: 'porcelain' }, Teal: { glaze: 'teal' }, Navy: { glaze: 'navy' } }, draw(kit, s, M) { kit.turned(s.glaze, 0, 0, 0, [[0.11, 0], [0.13, 0.02], [0.135, 0.3], [0.12, 0.3], [0.115, 0.05], [0, 0.04]], 28); kit.post(M.like('black', { color: '#3a2417' }), 0, 0, [0.24, 0.245], 0.12, 0.12, 24); kit.tube(s.glaze, [[0.13, 0, 0.25], [0.24, 0, 0.23], [0.24, 0, 0.1], [0.13, 0, 0.07]], 0.022, 8, 20); } });
define('desk-lamp', { name: 'Desk lamp with an arm', group: 'Lamps', on: 'table', styles: { Black: { finish: { desk_lamp_arm_01: 'blackMetal' } }, Orange: { finish: {} }, White: { finish: { desk_lamp_arm_01: 'white' } }, Brass: { finish: { desk_lamp_arm_01: 'agedBrass' } } }, model: { file: 'desklamp', high: 1.9 }, more(kit) { kit.lamp([0, -0.45, 1.5], neutral(1.6), { r: 0.12, cone: 1.2 }); } });

define('bookcase', { name: 'Bookcase', group: 'Storage', styles: { Walnut: { wood: 'walnut' }, Oak: { wood: 'paleWood' }, White: { wood: 'white' }, Black: { wood: 'espresso' } }, draw(kit, s, M) {
  const w = 1.75, d = 0.55, h = 6.4, m = s.wood; for (const x of [-w, w - 0.08]) kit.box(m, [x, x + 0.08], [-d, d], [0, h], 0.01); kit.box(m, [-w, w], [d - 0.04, d], [0.1, h]); kit.box(m, [-w, w], [-d + 0.04, d], [0, 0.2]);
  [0.2, 1.42, 2.55, 3.62, 4.62, 5.52].forEach((z, i) => { kit.box(m, [-w, w], [-d + 0.02, d], [z, z + 0.075]); const full = i % 2 ? [-w + 0.1, 0.35] : [-0.45, w - 0.1]; bookRow(kit, M, full, d - 0.06, z + 0.075, { seed: 20 + i, high: i === 0 ? 1.05 : 0.86, deep: 0.72 }); });
  kit.box(m, [-w, w], [-d, d], [h - 0.08, h], 0.01); kit.box(M.like('linen', { color: '#c7b79c' }), [-w + 0.15, -0.6], [-0.4, 0.4], [0.28, 1.1], 0.03); kit.turned(M.teal, 1.05, 0, 1.5, [[0.12, 0], [0.26, 0.25], [0.2, 0.52], [0.1, 0.62], [0.12, 0.68]], 24); kit.turned(M.porcelain, -1.15, 0, 2.63, [[0.14, 0], [0.3, 0.2], [0.24, 0.42], [0.15, 0.5]], 24);
  kit.at(1.05, 0, 3.7, 0, () => { kit.post(M.agedBrass, 0, 0, [0, 0.04], 0.2, 0.2, 24); kit.post(M.agedBrass, 0, 0, [0, 0.2], 0.02); kit.ball(M.navy, 0, 0, 0.42, 0.22, 1, 1, 1, 24); kit.put(M.agedBrass, new THREE.TorusGeometry(0.25, 0.012, 8, 36).rotateY(Math.PI / 2).translate(0, 0, 0.42)); });
  kit.block([-w, w], [-d, d], [0, h]);
} });
define('whiteboard', { name: 'Whiteboard with a plan', group: 'Office', on: 'wall', styles: { Plan: { w: 4.4, h: 3.0 } }, draw(kit, s, M) { const w = s.w / 2, h = s.h / 2; kit.box(M.steel, [-w - 0.05, w + 0.05], [-0.05, 0], [-h - 0.05, h + 0.05], 0.015); kit.picture(M['board-plan'], [-w, w], -0.052, [-h, h]); kit.box(M.steel, [-0.9, 0.9], [-0.22, -0.05], [-h - 0.1, -h - 0.06], 0.01); for (const [i, c] of ['#b0332c', '#24408a', '#17181a'].entries()) kit.bar(M.like('cabinet', { color: c }), [-0.6 + i * 0.45, -0.13, -h - 0.04], [-0.25 + i * 0.45, -0.13, -h - 0.04], 0.045, 0.045, 0.02); } });

// The rest of the basement
define('table-tennis', { name: 'Table tennis table', group: 'Leisure', styles: { Blue: { top: ['cabinet', { color: '#1f4a78' }] }, Green: { top: ['cabinet', { color: '#1f5a43' }] } }, draw(kit, s, M) {
  const w = 4.5, d = 2.5, h = 2.5; kit.box(s.top, [-w, w], [-d, d], [h - 0.07, h], 0.01); for (const [x, y] of [[[-w, w], [-d, -d + 0.065]], [[-w, w], [d - 0.065, d]], [[-w, w], [-0.01, 0.01]], [[-w, -w + 0.065], [-d, d]], [[w - 0.065, w], [-d, d]]]) kit.box(M.white, x, y, [h, h + 0.003]);
  kit.box(M.black, [-w + 0.1, w - 0.1], [-d + 0.1, d - 0.1], [h - 0.2, h - 0.07]); for (const x of [-3.4, -0.7, 0.7, 3.4]) for (const y of [-1.7, 1.7]) kit.box(M.blackMetal, [x - 0.07, x + 0.07], [y - 0.07, y + 0.07], [0, h - 0.15], 0.01); for (const x of [-3.4, 3.4]) kit.box(M.blackMetal, [x - 0.05, x + 0.05], [-1.7, 1.7], [0.5, 0.62]);
  for (const y of [-d - 0.2, d + 0.2]) kit.box(M.blackMetal, [-0.03, 0.03], [y - 0.04, y + 0.04], [h - 0.1, h + 0.5]); for (let i = 0; i <= 44; i++) kit.box(M.black, [-0.004, 0.004], [-d - 0.2 + i * (2 * d + 0.4) / 44 - 0.004, -d - 0.2 + i * (2 * d + 0.4) / 44 + 0.004], [h + 0.02, h + 0.46]); for (let i = 0; i < 7; i++) kit.box(M.black, [-0.004, 0.004], [-d - 0.2, d + 0.2], [h + 0.03 + i * 0.065, h + 0.038 + i * 0.065]); kit.box(M.white, [-0.012, 0.012], [-d - 0.2, d + 0.2], [h + 0.46, h + 0.5]);
  for (const [x, y, a, c] of [[-3.6, -0.6, 25, '#b0332c'], [3.5, 0.7, 200, '#17181a']]) kit.at(x, y, h, a, () => { kit.post(M.like('cabinet', { color: c }), 0, 0, [0.004, 0.05], 0.25, 0.25, 28); kit.box(M.paleWood, [-0.045, 0.045], [-0.62, -0.2], [0.004, 0.06], 0.02); }); kit.ball(M.white, -2.9, 0.4, h + 0.066, 0.065, 1, 1, 1, 16);
  kit.block([-w, w], [-d, d], [0, h]);
} });
define('yoga-mat', { name: 'Yoga mat', group: 'Leisure', free: true, styles: { Sage: { cloth: ['leather', { color: '#7f8b74', rough: 0.9 }] }, Plum: { cloth: ['leather', { color: '#6d4a63', rough: 0.9 }] } }, draw(kit, s) { kit.box(s.cloth, [-1.0, 1.0], [-2.8, 2.9], [0, 0.025], 0.01); kit.with(spin('Y', 90, -1.0, 2.95, 0.12), () => kit.post(s.cloth, 0, 0, [0, 2], 0.12, 0.12, 24)); } });
define('dumbbells', { name: 'Rack with dumbbells', group: 'Leisure', draw(kit, s, M) { for (const x of [-1.5, 1.5]) { kit.bar(M.blackMetal, [x, -0.5, 0], [x, 0.4, 2.3], 0.12, 0.16, 0.02); kit.box(M.blackMetal, [x - 0.07, x + 0.07], [-0.7, 0.5], [0, 0.1], 0.02); } for (const [r, y, z] of [[0, -0.2, 0.75], [1, 0.12, 1.55]]) { for (const k of [-0.16, 0.16]) kit.bar(M.blackMetal, [-1.5, y + k, z], [1.5, y + k, z], 0.06, 0.1); for (let i = 0; i < 5; i++) { const x = -1.15 + i * 0.575, k = 0.13 + i * 0.012 + r * 0.03; kit.with(spin('X', 90, x, y, z + 0.14), () => { kit.post(M.chrome, 0, 0, [-0.2, 0.2], 0.045, 0.045, 14); for (const e of [-1, 1]) kit.post(M.black, 0, 0, [e < 0 ? -0.36 : 0.18, e < 0 ? -0.18 : 0.36], k, k, 6); }); } } kit.block([-1.5, 1.5], [-0.6, 0.5], [0, 2.3]); } });
