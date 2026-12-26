// The seller's furniture, from the listing photos. Each piece is one kind in the catalog, and most have other styles.
import * as THREE from 'three';
import { define } from '../shared/catalog.js';
import { rect } from '../shared/kit.js';
import { bush, chest, curtain, cushion, frame, hanging, lamp, leg, legs, pillow, spin, towel, turnedLeg, warm } from './parts.js';

// ---- Large shapes ------------------------------------------------------------------

function diningChair(kit, s, M) {
  const w = 0.72, d = 0.68, m = s.wood;
  for (const x of [-w + 0.12, w - 0.12]) turnedLeg(kit, m, x, -d + 0.1, 1.42, 0.11);
  for (const x of [-w + 0.1, w - 0.1]) {
    kit.bar(m, [x, d + 0.12, 0], [x, d - 0.06, 1.45], 0.12, 0.13, 0.02);
    kit.bar(m, [x, d - 0.06, 1.4], [x, d + 0.3, 3.0], 0.12, 0.11, 0.02);
  }
  kit.box(m, [-w, w], [-d, d], [1.3, 1.46], 0.03);
  cushion(kit, s.cloth, [-w + 0.05, w - 0.05], [-d - 0.02, d - 0.06], [1.44, 1.66], 0.09);
  kit.with(spin('X', -13, 0, d + 0.18, 2.5), () => {
    kit.box(m, [-w - 0.1, w + 0.1], [-0.05, 0.07], [0.22, 0.62], 0.05);
    kit.box(m, [-w + 0.1, w - 0.1], [-0.03, 0.05], [-0.42, -0.2], 0.03);
  });
  kit.block([-0.7, 0.7], [-0.7, 0.8]);
}

function ovalChair(kit, s, M) {
  const m = s.wood, w = 0.95;
  for (const x of [-w + 0.12, w - 0.12]) { turnedLeg(kit, m, x, -0.78, 1.25, 0.1); kit.bar(m, [x * 0.86, 0.95, 0], [x * 0.86, 0.72, 1.25], 0.11, 0.11, 0.02); }
  kit.box(m, [-w, w], [-0.85, 0.8], [1.12, 1.3], 0.05);
  cushion(kit, s.cloth, [-w + 0.08, w - 0.08], [-0.86, 0.72], [1.26, 1.6], 0.13, { piping: s.cloth, puff: 0.1 });
  kit.with(spin('X', 78, 0, 0.98, 2.55), () => kit.with(new THREE.Matrix4().makeScale(0.8, 0.92, 1), () => {
    kit.put(m, new THREE.TorusGeometry(1, 0.07, 10, 44));
    kit.with(new THREE.Matrix4().makeScale(1, 1, 0.11), () => kit.ball(s.cloth, 0, 0, 0, 0.95, 1, 1, 1, 28));
  }));
  for (const x of [-0.45, 0.45]) kit.bar(m, [x, 0.76, 1.25], [x * 1.1, 0.85, 1.85], 0.09, 0.09);
  for (const e of [-1, 1]) {
    kit.tube(m, [[e * 0.74, 0.92, 2.2], [e * 0.95, 0.4, 2.2], [e * 1.0, -0.2, 2.12], [e * 0.98, -0.42, 1.95], [e * 0.9, -0.3, 1.6], [e * 0.9, -0.35, 1.28]], 0.055, 8);
    cushion(kit, s.cloth, [e * 0.98 - 0.09, e * 0.98 + 0.09], [-0.2, 0.42], [2.18, 2.3], 0.05);
  }
  if (s.pillow) pillow(kit, s.pillow, 0.15, 0.4, 2.15, 1.25, 1.15);
  kit.block([-0.95, 0.95], [-0.85, 1.0]);
}

function floralSofa(kit, s, M) {
  const F = s.cloth, L = 2.95;
  legs(kit, (x, y) => leg(kit, s.wood, x, y, 0.55, 0.11, 0.06), L - 0.2, 1.05);
  kit.box(s.wood, [-L, L], [-1.2, 1.2], [0.5, 0.68], 0.03);
  kit.box(F, [-L, L], [-1.25, 1.2], [0.66, 1.15], 0.1);
  cushion(kit, F, [-L + 0.42, L - 0.42], [-1.35, 0.75], [1.1, 1.62], 0.18, { piping: F, puff: 0.1 });
  // The back is higher in the middle.
  const back = [[-L, 0.9]];
  for (let i = 0; i <= 24; i++) { const f = i / 24; back.push([-L + 2 * L * f, 2.35 + 0.55 * Math.sin(Math.PI * f) ** 0.8]); }
  back.push([L, 0.9]);
  kit.profile(F, back.reverse(), [0.62, 1.3], 0.14);
  for (const e of [-1, 1]) {
    kit.box(F, [Math.min(e * L, e * (L - 0.4)), Math.max(e * L, e * (L - 0.4))], [-1.2, 1.2], [0.9, 2.05], 0.12);
    kit.with(spin('X', 90, e * (L - 0.16), 0, 2.02), () => kit.post(F, 0, 0, [-1.15, 1.22], 0.28, 0.28, 24));
    kit.with(spin('X', 90, e * (L - 0.75), -0.15, 1.88), () => kit.post(F, 0, 0, [-0.7, 0.85], 0.28, 0.28, 20));
  }
  kit.block([-L, L], [-1.25, 1.3]);
}

function leatherSofa(kit, s, M) {
  const F = s.cloth, L = 2.95;
  kit.box(F, [-L, L], [-1.55, 1.55], [0.2, 1.25], 0.12);
  legs(kit, (x, y) => leg(kit, s.wood, x, y, 0.25, 0.12, 0.1), L - 0.25, 1.3);
  for (const e of [-1, 1]) kit.box(F, [Math.min(e * L, e * (L - 0.6)), Math.max(e * L, e * (L - 0.6))], [-1.6, 1.4], [0.3, 2.05], 0.2);
  for (const x of [[-L + 0.6, 0], [0, L - 0.6]]) {
    cushion(kit, F, [x[0] + 0.01, x[1] - 0.01], [-1.65, 0.7], [1.2, 1.75], 0.17, { piping: F, puff: 0.12, folds: 1.6 });
    kit.with(spin('X', -10, (x[0] + x[1]) / 2, 0.85, 1.7), () => cushion(kit, F, [-(x[1] - x[0]) / 2 + 0.02, (x[1] - x[0]) / 2 - 0.02], [-0.42, 0.4], [-0.2, 1.35], 0.3));
  }
  kit.box(F, [-L + 0.3, L - 0.3], [1.0, 1.6], [0.4, 2.55], 0.2);
  kit.block([-L, L], [-1.6, 1.6]);
}

function plaidChair(kit, s, M) {
  const F = s.cloth;
  legs(kit, (x, y) => leg(kit, M.espresso, x, y, 0.09, 0.12, 0.1), 1.35, 1.2);
  kit.box(F, [-1.6, 1.6], [-1.45, 1.45], [0.08, 1.15], 0.08);
  cushion(kit, F, [-1.05, 1.05], [-1.6, 0.7], [1.1, 1.65], 0.17, { piping: F, puff: 0.11 });
  for (const e of [-1, 1]) {
    kit.box(F, [Math.min(e * 1.05, e * 1.6), Math.max(e * 1.05, e * 1.6)], [-1.4, 1.1], [0.2, 1.85], 0.15);
    kit.with(spin('X', 90, e * 1.35, 0, 1.85), () => kit.post(F, 0, 0, [-1.2, 1.41], 0.3, 0.3, 20));
  }
  kit.with(spin('X', -14, 0, 0.95, 1.5), () => cushion(kit, F, [-1.2, 1.2], [-0.35, 0.45], [-0.4, 1.7], 0.28));
  if (s.pillow) pillow(kit, s.pillow, 0.1, 0.25, 2.1, 1.35, 0.9);
  kit.block([-1.6, 1.6], [-1.5, 1.5]);
}

function openArmchair(kit, s, M) {
  const m = s.wood, w = 0.98;
  for (const e of [-1, 1]) {
    kit.bar(m, [e * w, -1.05, 0], [e * w, -1.15, 1.95], 0.12, 0.14, 0.03);
    kit.bar(m, [e * w, 1.25, 0], [e * w, 0.65, 1.3], 0.12, 0.14, 0.03);
    kit.tube(m, [[e * w, -1.18, 1.92], [e * w, -0.4, 1.98], [e * w, 0.5, 1.9], [e * w, 1.0, 1.82]], 0.075, 8);
    kit.bar(m, [e * w, -1.05, 1.02], [e * w, 0.8, 0.95], 0.1, 0.16, 0.02);
  }
  for (const y of [-1.0, 0.72]) kit.bar(m, [-w, y, 1.0], [w, y, 1.0], 0.1, 0.16, 0.02);
  cushion(kit, s.cloth, [-w + 0.08, w - 0.08], [-1.12, 0.72], [1.08, 1.5], 0.14);
  kit.with(spin('X', -24, 0, 0.75, 1.15), () => {
    for (const x of [-w + 0.05, w - 0.05]) kit.box(m, [x - 0.06, x + 0.06], [-0.06, 0.06], [0, 1.9], 0.03);
    for (const z of [0.25, 1.82]) kit.box(m, [-w + 0.05, w - 0.05], [-0.06, 0.06], [z - 0.07, z + 0.07], 0.03);
    kit.box(M.wicker, [-w + 0.1, w - 0.1], [-0.02, 0.02], [0.3, 1.78]);
  });
  kit.block([-1.0, 1.0], [-1.15, 1.35]);
}

function windowChair(kit, s, M) {
  legs(kit, (x, y) => leg(kit, s.wood, x, y, 1.2, 0.09, 0.05), 0.62, 0.6);
  cushion(kit, s.cloth, [-0.8, 0.8], [-0.8, 0.7], [1.12, 1.55], 0.16);
  const side = [];
  for (let i = 0; i <= 20; i++) { const f = i / 20; side.push([-0.5 - 0.32 * Math.sin(f * 2.6), 1.3 + f * 2.1]); }
  const outline = [...side.map(([x, z]) => [-x, z]), ...side.reverse()];
  kit.with(spin('X', -9, 0, 0.62, 0), () => kit.profile(s.cloth, outline, [0, 0.32], 0.09));
  kit.block([-0.8, 0.8], [-0.75, 0.95]);
}

function slipperChair(kit, s, M) {
  legs(kit, (x, y) => leg(kit, M.espresso, x, y, 0.06, 0.1, 0.09), 0.64, 0.68);
  kit.box(s.cloth, [-0.85, 0.85], [-0.9, 0.9], [0.05, 1.5], 0.05);
  cushion(kit, s.cloth, [-0.88, 0.88], [-0.95, 0.75], [1.35, 1.75], 0.15);
  kit.with(spin('X', -8, 0, 0.75, 1.3), () => cushion(kit, s.cloth, [-0.82, 0.82], [-0.2, 0.2], [0, 2.2], 0.14));
  kit.block([-0.88, 0.88], [-0.95, 0.95]);
}

function barStool(kit, s, M) {
  const m = s.wood;
  legs(kit, (x, y) => kit.bar(m, [x * 1.35, y * 1.35, 0], [x, y, 2.35], 0.1, 0.1, 0.02), 0.42, 0.42);
  kit.put(m, new THREE.TorusGeometry(0.58, 0.035, 8, 32).translate(0, 0, 0.75));
  kit.post(m, 0, 0, [2.3, 2.42], 0.66, 0.66, 28);
  kit.with(new THREE.Matrix4().makeScale(1, 1, 0.24).setPosition(0, 0, 2.48), () => kit.ball(s.cloth, 0, 0, 0, 0.68, 1, 1, 1, 24));
  for (const e of [-1, 1]) kit.bar(m, [e * 0.5, 0.45, 2.35], [e * 0.62, 0.72, 3.75], 0.09, 0.09, 0.02);
  kit.with(spin('X', -10, 0, 0.68, 3.6), () => kit.box(m, [-0.72, 0.72], [-0.05, 0.05], [-0.05, 0.3], 0.04));
  for (const e of [-1, 1]) kit.bar(m, [e * 0.5, 0.48, 2.5], [-e * 0.5, 0.66, 3.55], 0.05, 0.05);
  kit.block([-0.6, 0.6], [-0.6, 0.7]);
}

function hutch(kit, s, M) {
  const m = s.wood;
  kit.at(0, 0.8, 0, 0, () => {
    const w = 2.15;
    kit.box(m, [-w, w], [-1.55, 0], [0.3, 2.75], 0.02);
    legs(kit, (x, y) => kit.turned(m, x, y - 0.8, 0, [[0.1, 0], [0.16, 0.12], [0.12, 0.3]], 12), w - 0.2, 0.55);
    kit.box(m, [-w - 0.08, w + 0.08], [-1.65, 0], [2.75, 2.95], 0.05);
    for (let i = 0; i < 3; i++) {
      const a = -w + 0.12 + i * 1.36, b = a + 1.3;
      kit.box(m, [a, b], [-1.6, -1.55], [0.45, 2.2], 0.02);
      kit.panel(m, rect(a + 0.18, b - 0.18, 0.62, 2.02), -1.6, -1, 0.03, 0.1);
      kit.box(m, [a, b], [-1.6, -1.55], [2.28, 2.7], 0.02);
      kit.ball(M.chrome, i ? a + 0.12 : b - 0.12, -1.66, 1.45, 0.055);
      // The glass door above.
      for (const x of [[a, a + 0.16], [b - 0.16, b]]) kit.box(m, x, [-1.12, -1.02], [3.0, 6.85], 0.01);
      for (const z of [[3.0, 3.2], [6.62, 6.85]]) kit.box(m, [a, b], [-1.12, -1.02], z, 0.01);
      kit.box(M.glass, [a + 0.16, b - 0.16], [-1.08, -1.06], [3.2, 6.62]);
      kit.ball(M.chrome, i ? a + 0.09 : b - 0.09, -1.16, 4.7, 0.05);
      for (const z of [3.25, 4.35, 5.45]) for (const x of [a + 0.36, b - 0.36]) kit.with(spin('X', 80, x, -0.3, z + 0.34), () => { kit.turned(M.porcelain, 0, 0, 0, [[0.16, 0], [0.2, 0.012], [0.29, 0.045], [0.295, 0.052], [0.2, 0.024], [0, 0.02]], 28); });
    }
    kit.box(m, [-w, w], [-0.06, 0], [2.95, 6.95]);
    for (const x of [[-w, -w + 0.1], [w - 0.1, w]]) kit.box(m, x, [-1.05, 0], [2.95, 6.95]);
    for (const z of [4.3, 5.4]) kit.box(M.glass, [-w + 0.1, w - 0.1], [-1.0, -0.06], [z, z + 0.03]);
    kit.box(m, [-w, w], [-1.1, 0], [6.85, 7.0]);
    for (const [d, a, b] of [[0.06, 7.0, 7.12], [0.16, 7.12, 7.28], [0.3, 7.28, 7.42]]) kit.box(m, [-w - d, w + d], [-1.12 - d, 0], [a, b], 0.02);
    kit.block([-w, w], [-1.6, 0]);
  });
}

function armoire(kit, s, M) {
  // Overall depth includes the 0.26 ft overhang of the crown.
  const m = s.wood, w = 1.8, d = (s.depth ?? 2.56) - 0.26;
  kit.at(0, d / 2 + 0.05, 0, 0, () => {
    kit.box(m, [-w, w], [-d, 0], [0.25, 6.3], 0.02);
    legs(kit, (x, y) => kit.ball(m, x, y - d / 2, 0.14, 0.2, 1, 1, 0.75), w - 0.15, d / 2 - 0.2);
    kit.box(m, [-w - 0.1, w + 0.1], [-d - 0.1, 0], [0.25, 0.55], 0.04);
    kit.box(m, [-w - 0.06, w + 0.06], [-d - 0.08, 0], [2.5, 2.66], 0.04);
    // The curved top.
    for (const [grow, z, h] of [[0, 6.2, 0.3], [0.12, 6.48, 0.12], [0.26, 6.58, 0.14]]) {
      const shape = [[-w - grow, z], [w + grow, z]];
      for (let i = 0; i <= 20; i++) { const f = i / 20; shape.push([(w + grow) * (1 - 2 * f), z + h + 0.55 * Math.sin(Math.PI * f) ** 2]); }
      kit.profile(m, shape, [-d - grow, 0], 0.02);
    }
    for (let i = -7; i <= 7; i++) kit.ball(m, i * 0.12, -d - 0.03, 6.62 + 0.06 * Math.cos(i * 0.25) - Math.abs(i) * 0.012, 0.085, 0.8, 0.4, 1.3 - Math.abs(i) * 0.06, 8);
    for (const e of [-1, 1]) {
      const a = e < 0 ? -w + 0.18 : 0.01, b = e < 0 ? -0.01 : w - 0.18;
      kit.box(m, [a, b], [-d - 0.07, -d], [2.74, 6.12], 0.02);
      const top = [];
      for (let i = 0; i <= 12; i++) { const f = i / 12; top.push([b - 0.22 - (b - a - 0.44) * f, 5.45 + 0.35 * Math.sin(Math.PI / 2 * (e < 0 ? 1 - f : f))]); }
      kit.panel(m, [[a + 0.22, 2.98], [b - 0.22, 2.98], ...top], -d - 0.07, -1, 0.04, 0.12);
      kit.box(m, [a, b], [-d - 0.07, -d], [0.62, 2.44], 0.02);
      kit.panel(m, rect(a + 0.22, b - 0.22, 0.84, 2.22), -d - 0.07, -1, 0.04, 0.12);
      for (const z of [[3.95, 4.75], [1.15, 1.95]]) kit.tube(M.blackMetal, [[e * 0.12, -d - 0.08, z[0]], [e * 0.12, -d - 0.16, z[0] + 0.15], [e * 0.12, -d - 0.16, z[1] - 0.15], [e * 0.12, -d - 0.08, z[1]]], 0.035, 8);
    }
    kit.block([-w, w], [-d - 0.1, 0]);
  });
}

function exerciseBike(kit, s, M) {
  kit.at(0, 0, 0, 0, () => {
    kit.box(M.black, [-0.12, 0.12], [-2.2, 2.4], [0.1, 0.3], 0.04);
    for (const y of [-2.1, 2.3]) {
      kit.bar(M.black, [-0.85, y, 0.12], [0.85, y, 0.12], 0.2, 0.2, 0.08);
      for (const x of [-0.72, 0.72]) kit.post(M.black, x, y, [0, 0.05], 0.08);
    }
    kit.with(spin('Y', 90, 0, -1.1, 1.15), () => { kit.post(M.black, 0, 0, [-0.28, 0.28], 0.95, 0.95, 36); kit.post(M.steel, 0, 0, [-0.3, 0.3], 0.4, 0.4, 28); });
    kit.bar(M.black, [0, -1.2, 1.7], [0, -0.75, 3.8], 0.24, 0.3, 0.08);
    kit.with(spin('X', -20, 0, -0.75, 4.1), () => { kit.box(M.black, [-0.45, 0.45], [-0.12, 0.12], [-0.45, 0.6], 0.08); kit.box(M.steel, [-0.32, 0.32], [0.12, 0.14], [-0.1, 0.45]); });
    for (const e of [-1, 1]) { kit.tube(M.black, [[0, -0.8, 3.4], [e * 0.6, -0.6, 3.4], [e * 0.7, -0.2, 3.5]], 0.06, 8); kit.bar(M.steel, [e * 0.32, -1.1, 1.15], [e * 0.45, -0.7 - e * 0.5, 0.95 + e * 0.3], 0.08); }
    kit.box(M.black, [-0.65, 0.65], [0.9, 2.0], [1.7, 1.95], 0.12);
    kit.with(spin('X', -14, 0, 2.05, 2.0), () => kit.box(M.black, [-0.6, 0.6], [-0.1, 0.1], [0.1, 1.45], 0.1));
    kit.bar(M.black, [0, 1.5, 0.2], [0, 1.6, 1.75], 0.2, 0.24, 0.05);
    for (const e of [-1, 1]) kit.tube(M.black, [[0, 1.8, 1.6], [e * 0.8, 1.7, 1.8], [e * 0.8, 1.1, 2.2]], 0.05, 8);
    kit.block([-0.6, 0.6], [-2.1, 2.3]);
  });
}

function cart(kit, s, M) {
  kit.at(0, 0, 0, 0, () => {
    kit.at(0, 0, 0, 0, () => {
      const w = 1.55, d = 0.65;
      legs(kit, (x, y) => { kit.post(M.chrome, x, y, [0.15, 2.7], 0.05); kit.ball(M.black, x, y, 0.1, 0.1); }, w, d);
      for (const z of [0.75, 2.5]) { kit.box(M.showerGlass, [-w, w], [-d, d], [z, z + 0.05]); for (const y of [-d, d]) kit.bar(M.chrome, [-w, y, z + 0.02], [w, y, z + 0.02], 0.05); }
      for (const e of [-1, 1]) { kit.tube(M.chrome, [[e * w, -d, 2.65], [e * (w + 0.3), -d, 3.0], [e * (w + 0.3), d, 3.0], [e * w, d, 2.65]], 0.045, 8, 24); kit.bar(M.black, [e * (w + 0.31), -d + 0.1, 3.02], [e * (w + 0.31), d - 0.1, 3.02], 0.12, 0.12, 0.05); }
      kit.at(1.0, 0.1, 2.55, 0, () => { kit.turned(M.crystal, 0, 0, 0, [[0.2, 0], [0.05, 0.1], [0.05, 1.1]], 14); kit.turned(M.shade, 0, 0, 1.05, [[0.68, 0], [0.42, 0.75]], 26); });
      kit.at(-0.5, 0, 2.55, 0, () => { kit.turned(M.porcelain, 0, 0, 0, [[0.2, 0], [0.08, 0.1], [0.08, 0.2], [0.5, 0.25]], 24); for (const [r, z] of [[0.36, 0.5], [0.26, 0.85], [0.16, 1.2]]) kit.post(M.porcelain, 0.55, 0.2, [z, z + 0.03], r); kit.post(M.chrome, 0.55, 0.2, [0, 1.45], 0.02); });
      kit.turned(M.steel, 0, 0, 0.8, [[0.2, 0], [0.45, 0.3], [0.5, 0.5]], 24);
      kit.block([-w, w], [-d, d]);
    });
  });
}

function bed(kit, M, w, long, { quilt, sheet = quilt, head, pillows, drop = 0.75, top = 2.2, side = 0.05 }) {
  // The head is at y = long and the foot is at y = 0.
  kit.box(M.blue, [-w / 2 + 0.05, w / 2 - 0.05], [0.1, long], [0.75, 1.35], 0.08);
  for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) for (const y of [0.6, long - 0.5]) { kit.post(M.black, x, y, [0, 0.75], 0.04); kit.ball(M.white, x, y, 0.09, 0.09); }
  kit.box(sheet, [-w / 2, w / 2], [0.05, long - 0.05], [1.3, top], 0.22);
  // The quilt hangs down on three sides.
  hanging(kit, quilt, w + 0.12, [-0.08, long * 0.98], top + 0.06, drop);
  head();
  pillows(top);
  kit.block([-w / 2 - side, w / 2 + side], [-side, long + 0.2]);         // with the cloth that hangs down
}

// ---- Seating ----------------------------------------------------------------------

const CLOTHS = { Ivory: { cloth: 'creamCloth' }, Sage: { cloth: ['linen', { color: '#a3ad92' }] }, Navy: { cloth: ['velvet', { color: '#2c3d5c' }] }, Blush: { cloth: ['velvet', { color: '#c99a90' }] } };

define('dining-chair', { name: 'Dining chair', group: 'Seating', draw: diningChair, styles: { Cherry: { wood: 'cherry', cloth: 'damask' }, Walnut: { wood: 'walnut', cloth: 'linen' }, White: { wood: 'whiteWood', cloth: ['linen', { color: '#b9c2c4' }] }, Black: { wood: 'espresso', cloth: 'creamCloth' } } });
define('oval-chair', { name: 'Oval-back chair', group: 'Seating', draw: ovalChair, styles: { Cream: { wood: 'walnut', cloth: 'creamCloth' }, ...CLOTHS, Gilded: { wood: 'gilt', cloth: 'jacquard' } } });
define('floral-sofa', { name: 'Curved sofa', group: 'Seating', draw: floralSofa, styles: { Floral: { cloth: 'floral', wood: 'mahogany' }, ...CLOTHS, Leather: { cloth: 'leather' } } });
define('leather-sofa', { name: 'Two-seat sofa', group: 'Seating', draw: leatherSofa, styles: { 'Brown leather': { cloth: 'leather', wood: 'espresso' }, 'Black leather': { cloth: ['leather', { color: '#222120' }] }, 'Tan leather': { cloth: ['leather', { color: '#9a6a42' }] }, ...CLOTHS } });
define('plaid-chair', { name: 'Reading chair', group: 'Seating', draw: plaidChair, styles: { Plaid: { cloth: 'plaid', pillow: 'linen' }, ...CLOTHS, Leather: { cloth: 'leather' } } });
define('plaid-ottoman', { name: 'Footstool', group: 'Seating', styles: { Plaid: { cloth: 'plaid' }, ...CLOTHS, Leather: { cloth: 'leather' } }, draw(kit, s, M) {
  legs(kit, (x, y) => leg(kit, M.espresso, x, y, 0.09, 0.12, 0.1), 1.1, 0.75);
  kit.box(s.cloth, [-1.35, 1.35], [-1.0, 1.0], [0.08, 1.05], 0.06);
  cushion(kit, s.cloth, [-1.38, 1.38], [-1.03, 1.03], [0.98, 1.5], 0.18, { piping: s.cloth });
  kit.block([-1.35, 1.35], [-1.0, 1.0]);
} });
define('open-armchair', { name: 'Wood armchair', group: 'Seating', draw: openArmchair, styles: { Swirl: { cloth: 'swirl', wood: 'espresso' }, ...CLOTHS, Oak: { wood: 'paleWood', cloth: 'linen' } } });
define('window-chair', { name: 'Slim chair', group: 'Seating', draw: windowChair, styles: { Floral: { cloth: 'floral', wood: 'mahogany' }, ...CLOTHS } });
define('slipper-chair', { name: 'Slipper chair', group: 'Seating', draw: slipperChair, styles: { Stripe: { cloth: 'stripe' }, ...CLOTHS } });
define('bar-stool', { name: 'Bar stool', group: 'Seating', draw: barStool, styles: { Black: { wood: 'espresso', cloth: 'damask' }, Oak: { wood: 'paleWood', cloth: 'linen' }, White: { wood: 'whiteWood', cloth: 'linen' } } });
define('needlework-chair', { name: 'Needlework chair', group: 'Seating', styles: { Needlework: { cloth: 'needlepoint', wood: 'walnut' }, ...CLOTHS },
  draw(kit, s) {
    const m = s.wood;
    for (const x of [-0.7, 0.7]) { kit.tube(m, [[x, -0.72, 0], [x * 0.92, -0.66, 0.5], [x, -0.74, 1.2]], 0.065, 8); kit.bar(m, [x * 0.8, 0.85, 0], [x * 0.8, 0.65, 1.3], 0.1); }
    kit.box(m, [-0.85, 0.85], [-0.8, 0.7], [1.12, 1.3], 0.05);
    cushion(kit, s.cloth, [-0.78, 0.78], [-0.78, 0.6], [1.26, 1.58], 0.14);
    kit.with(spin('X', -10, 0, 0.65, 1.55), () => { kit.box(m, [-0.66, 0.66], [-0.05, 0.08], [0.1, 1.95], 0.05); cushion(kit, s.cloth, [-0.54, 0.54], [-0.12, 0], [0.22, 1.72], 0.06); });
    for (const e of [-1, 1]) kit.tube(m, [[e * 0.62, 0.7, 2.25], [e * 0.86, 0.2, 2.2], [e * 0.88, -0.4, 2.05], [e * 0.8, -0.35, 1.3]], 0.05, 8);
    kit.block([-0.7, 0.7], [-0.75, 0.75]);
  } });

// ---- Tables ------------------------------------------------------------------------

const WOODS = { Mahogany: { wood: 'mahogany' }, Cherry: { wood: 'cherry' }, Walnut: { wood: 'walnut' }, Oak: { wood: 'paleWood' }, White: { wood: 'whiteWood' }, Black: { wood: 'espresso' } };
const woods = first => ({ [first]: WOODS[first], ...WOODS });

define('hall-table', { name: 'Half-round table', group: 'Tables', styles: woods('Mahogany'), draw(kit, s, M) {
  kit.at(0, 0.65, 0, 0, () => {
    const shape = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; shape.push([1.95 * Math.cos(a), -1.35 * Math.sin(a) ** 0.75]); }
    const at = k => shape.map(([x, y]) => [x * k, y * k]);
    kit.solid(s.wood, at(1), [2.55, 2.65]);
    kit.solid(s.wood, at(0.94), [2.05, 2.55]);
    for (const [x, y] of [[-1.75, -0.12], [1.75, -0.12], [-1.05, -1.08], [1.05, -1.08]]) kit.bar(s.wood, [x * 1.02, y * 1.02, 0], [x, y, 2.1], 0.11, 0.11, 0.02);
    for (const x of [-0.5, 0.5]) kit.put(M.brass, new THREE.TorusGeometry(0.13, 0.022, 8, 20).rotateX(Math.PI / 2).translate(x, -1.3, 2.25));
    kit.block([-1.7, 1.7], [-1.1, 0]);
  });
} });
define('corner-table', { name: 'Small half-round table', group: 'Tables', styles: woods('Mahogany'), draw(kit, s) {
  const half = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; half.push([1.15 * Math.cos(a), 0.7 - 1.25 * Math.sin(a)]); }
  kit.solid(s.wood, half, [2.4, 2.48]);
  kit.solid(s.wood, half.map(([x, y]) => [x * 0.9, 0.7 + (y - 0.7) * 0.9]), [2.05, 2.4]);
  for (const [x, y] of [[-0.95, 0.6], [0.95, 0.6], [-0.5, -0.32], [0.5, -0.32]]) leg(kit, s.wood, x, y, 2.1, 0.06, 0.035);
  kit.block([-1.1, 1.1], [-0.5, 0.7]);
} });
define('side-table', { name: 'Side table with a drawer', group: 'Tables', styles: woods('Mahogany'), draw(kit, s, M) {
  legs(kit, (x, y) => kit.tube(s.wood, [[x * 1.05, y * 1.05, 0], [x * 0.92, y * 0.92, 0.5], [x * 1.04, y * 1.04, 1.6], [x, y, 1.75]], 0.06, 8), 0.68, 0.72);
  kit.box(s.wood, [-0.72, 0.72], [-0.78, 0.78], [1.7, 2.15], 0.02);
  kit.box(s.wood, [-0.86, 0.86], [-0.92, 0.85], [2.15, 2.24], 0.02);
  kit.box(s.wood, [-0.66, 0.66], [-0.7, 0.7], [0.55, 0.62]);
  kit.box(M.paper, [-0.4, 0.4], [-0.5, 0.3], [0.62, 0.74]);
  kit.ball(M.brass, 0, -0.82, 1.92, 0.05);
  kit.block([-0.8, 0.8], [-0.9, 0.85]);
} });
define('round-table', { name: 'Round dining table', group: 'Tables', styles: woods('Cherry'), draw(kit, s) {
  kit.with(new THREE.Matrix4().makeScale(1, 1.08, 1), () => kit.turned(s.wood, 0, 0, 2.36, [[0, 0], [2.24, 0], [2.3, 0.03], [2.32, 0.07], [2.3, 0.105], [2.26, 0.12], [0, 0.12]], 64));
  kit.post(s.wood, 0, 0, [2.16, 2.36], 1.9, 1.95, 48);
  kit.turned(s.wood, 0, 0, 0.35, [[0.32, 0], [0.38, 0.12], [0.2, 0.35], [0.28, 0.85], [0.2, 1.2], [0.34, 1.8]], 24);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2, c = Math.cos(a), e = Math.sin(a); kit.tube(s.wood, [[c * 0.2, e * 0.2, 0.75], [c * 0.8, e * 0.8, 0.5], [c * 1.35, e * 1.35, 0.1]], 0.1, 8); }
  kit.block([-1.7, 1.7], [-1.7, 1.7]);
} });
define('small-round-table', { name: 'Small round table', group: 'Tables', styles: woods('Mahogany'), draw(kit, s) {
  kit.post(s.wood, 0, 0, [1.85, 1.93], 0.62, 0.62, 32); kit.post(s.wood, 0, 0, [1.6, 1.85], 0.52, 0.52, 28);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * 1.571; kit.tube(s.wood, [[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.7], [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.8], [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0]], 0.045, 7); }
  kit.block([-0.5, 0.5], [-0.5, 0.5]);
} });
define('pedestal-table', { name: 'Pedestal table', group: 'Tables', styles: { Ivory: { wood: 'ivory' }, ...WOODS }, draw(kit, s) {
  const r = s.radius ?? 0.86, scale = r / 0.86, base = 0.7 * scale;
  kit.post(s.wood, 0, 0, [2.1, 2.2], r, r, 36);
  kit.turned(s.wood, 0, 0, 0.35, [[0.1, 0], [0.16, 0.4], [0.08, 0.7], [0.14, 1.3], [0.3, 1.75]], 16);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094, x = Math.cos(a) * scale, y = Math.sin(a) * scale;
    kit.tube(s.wood, [[0, 0, 0.7], [x * 0.35, y * 0.35, 0.5], [x * 0.65, y * 0.65, 0.03]], 0.07, 8);
  }
  kit.block([-base, base], [-base, base]);
} });
define('glass-side-table', { name: 'Glass side table', group: 'Tables', styles: { Chrome: { metal: 'chrome' }, Brass: { metal: 'brass' }, Black: { metal: 'blackMetal' } }, draw(kit, s, M) {
  legs(kit, (x, y) => kit.box(s.metal, [x - 0.04, x + 0.04], [y - 0.04, y + 0.04], [0, 1.8]), 0.7, 0.7);
  for (const z of [0.6, 1.8]) kit.box(M.showerGlass, [-0.75, 0.75], [-0.75, 0.75], [z, z + 0.04]);
  kit.block([-0.7, 0.7], [-0.7, 0.7]);
} });
define('metal-table', { name: 'Glass console', group: 'Tables', styles: { Steel: { metal: 'steel' }, Brass: { metal: 'brass' } }, draw(kit, s, M) {
  for (const x of [-2.0, 2.0]) { for (const y of [-0.5, 0.5]) kit.box(s.metal, [x - 0.07, x + 0.07], [y - 0.07, y + 0.07], [0, 2.4]); kit.box(s.metal, [x - 0.07, x + 0.07], [-0.5, 0.5], [0, 0.12]); }
  for (const y of [-0.5, 0.5]) kit.box(s.metal, [-2.07, 2.07], [y - 0.07, y + 0.07], [2.3, 2.44]);
  kit.box(M.showerGlass, [-2.0, 2.0], [-0.5, 0.5], [2.42, 2.46]);
  kit.block([-2, 2], [-0.5, 0.5]);
} });
define('glass-cart', { name: 'Glass cart', group: 'Tables', draw: cart });
define('secretary', { name: 'Writing desk', group: 'Office', styles: woods('Mahogany'), draw(kit, s, M) {
  const m = s.wood, w = 1.75;
  kit.at(0, 0.9, 0, 0, () => {
    for (const x of [-w + 0.12, w - 0.12]) for (const y of [-1.6, -0.15]) turnedLeg(kit, m, x, y, 2.05, 0.11);
    kit.box(m, [-w, w], [-1.7, 0], [1.95, 2.4], 0.02);
    kit.box(m, [-w - 0.05, w + 0.05], [-1.78, 0], [2.4, 2.48], 0.02);
    for (const x of [-0.75, 0.75]) kit.tube(M.brass, [[x - 0.18, -1.71, 2.2], [x, -1.78, 2.12], [x + 0.18, -1.71, 2.2]], 0.02, 6);
    kit.box(m, [-w, w], [-0.06, 0], [2.48, 3.45]);
    kit.box(m, [-w - 0.04, w + 0.04], [-0.95, 0], [3.42, 3.52], 0.02);
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const a = e < 0 ? [-w, -w + 0.85] : [w - 0.85, w]; kit.box(m, [a[0] + 0.02, a[1] - 0.02], [-0.92, 0], [2.5 + i * 0.31, 2.79 + i * 0.31], 0.01); kit.ball(M.brass, (a[0] + a[1]) / 2, -0.96, 2.65 + i * 0.31, 0.035); }
    for (let i = 0; i < 6; i++) kit.box(m, [-0.9 + i * 0.36 - 0.015, -0.9 + i * 0.36 + 0.015], [-0.85, 0], [2.48, 3.4]);
    kit.block([-w, w], [-1.7, 0]);
  });
} });

// ---- Beds -------------------------------------------------------------------------------

define('queen-bed', { name: 'Queen bed', group: 'Beds', styles: { 'Blue and white': { quilt: 'sprig', throw: 'blue', pillow: 'paleBlue', front: 'blue', small: 'tan', wood: 'mahogany' }, White: { quilt: 'quilt', throw: ['linen', { color: '#c9beab', both: true }], pillow: 'linen', front: 'linen', small: ['velvet', { color: '#8c9a83' }], wood: 'walnut' }, Rose: { quilt: 'quilt', throw: ['velvet', { color: '#b98a86', both: true }], pillow: 'linen', front: ['linen', { color: '#d8b9b2' }], small: 'creamCloth', wood: 'whiteWood' } },
  draw(kit, s, M) {
    kit.at(0, -3.42, 0, 0, () => bed(kit, M, 5.0, 6.65, {
      quilt: s.quilt, drop: 0.95, top: 2.3, side: 0.52,
      head: () => { kit.box(s.wood, [-2.55, 2.55], [6.65, 6.85], [0.6, 3.5], 0.05); for (const x of [-2.5, 2.5]) kit.turned(s.wood, x, 6.75, 0, [[0.09, 0], [0.12, 3.3], [0.08, 3.5], [0.13, 3.65], [0, 3.8]], 12); },
      pillows: top => {
        for (const x of [-1.2, 1.2]) { pillow(kit, s.pillow, x, 6.15, top + 0.62, 2.3, 1.5, 68); pillow(kit, s.front, x, 5.75, top + 0.55, 2.0, 1.45, 60); }
        pillow(kit, s.small, 0, 5.3, top + 0.42, 1.9, 1.05, 58);
        hanging(kit, s.throw, 5.44, [-0.24, 2.6], top + 0.15, 1.75);
      },
    }));
  } });
define('twin-bed', { name: 'Twin bed', group: 'Beds', styles: { Paisley: { quilt: 'paisley', wood: 'ivory', pillow: 'linen' }, White: { quilt: 'quilt', wood: 'whiteWood', pillow: 'linen' }, Blue: { quilt: 'blue', wood: 'walnut', pillow: 'linen' } },
  draw(kit, s, M) {
    kit.at(0, -3.4, 0, 0, () => bed(kit, M, 3.35, 6.65, {
      quilt: s.quilt, drop: 1.45, top: 2.25,
      head: () => {
        const shape = [[-1.85, 0.4], [1.85, 0.4], [1.85, 3.25]];
        for (let i = 0; i <= 14; i++) { const f = i / 14; shape.push([1.5 - 3 * f, 3.35 + 0.55 * Math.sin(Math.PI * f)]); }
        shape.push([-1.85, 3.25]);
        kit.profile(s.wood, shape, [6.6, 6.78], 0.03);
        for (let i = -3; i <= 3; i++) kit.ball(s.wood, i * 0.13, 6.57, 3.55 - Math.abs(i) * 0.03, 0.08, 1, 0.4, 1.3, 8);
      },
      pillows: top => { const e = s.other ? -1 : 1; pillow(kit, s.pillow, -0.33 * e, 6.05, top + 0.6, 2.3, 1.45, 66); pillow(kit, s.quilt, 0.35 * e, 5.6, top + 0.55, 2.2, 1.45, 60); },
    }));
  } });

// ---- Storage --------------------------------------------------------------------------------

define('hutch', { name: 'China cabinet', group: 'Storage', draw: hutch, styles: woods('Cherry') });
define('armoire', { name: 'Armoire', group: 'Storage', draw: armoire, styles: { Pine: { wood: 'pine' }, ...WOODS } });
const DRAWERS = { Fruitwood: { wood: 'fruitwood', handle: 'brass' }, Walnut: { wood: 'walnut', handle: 'brass' }, White: { wood: 'whiteWood', handle: 'chrome' }, Black: { wood: 'espresso', handle: 'brass' } };
const block = (kit, w, d, h) => kit.block([-w / 2, w / 2], [-d / 2, d / 2], [0, h]);
define('nightstand', { name: 'Night table', group: 'Storage', styles: DRAWERS, draw(kit, s, M) { chest(kit, s.wood, M, 2.0, 1.6, 2.15, [[0.5, [1]], [1.2, [1, 1]]], { handle: s.handle }); block(kit, 2, 1.6, 2.1); } });
define('tall-chest', { name: 'Tall chest of drawers', group: 'Storage', styles: DRAWERS, draw(kit, s, M) { chest(kit, s.wood, M, 3.3, 1.65, 4.15, [[0.55, [1, 1]], [0.55, [1, 1]], [0.55, [1, 1]], [0.8, [1]], [0.8, [1]], [0.8, [1]]], { handle: s.handle }); block(kit, 3.3, 1.65, 4); } });
define('dresser', { name: 'Long dresser with a mirror', group: 'Storage', mirror: { at: [0.025, 0.75, 4.17], size: [1.89, 2.65] }, styles: DRAWERS, draw(kit, s, M) {
  chest(kit, s.wood, M, 6.0, 1.75, 2.62, [[0.6, [1.3, 0.8, 1.3]], [0.85, [1.3, 0.8, 1.3]], [0.95, [1.3, 0.8, 1.3]]], { handle: s.handle });
  kit.box(s.wood, [-1.15, 1.2], [0.78, 0.86], [2.62, 6.35], 0.03);
  kit.box(M.mirror, [-0.92, 0.97], [0.76, 0.785], [2.85, 5.5]);
  kit.box(M.gilt, [-0.9, 0.95], [0.74, 0.78], [5.7, 6.05], 0.02);
  block(kit, 6, 1.75, 2.6);
} });
define('tv-stand', { name: 'TV cabinet', group: 'Storage', styles: woods('Mahogany'), draw(kit, s, M) {
  const m = s.wood, w = 2.85;
  kit.at(0, 0.9, 0, 0, () => {
    kit.box(m, [-w + 0.1, w - 0.1], [-1.55, -0.1], [0, 0.14]);
    kit.box(m, [-w, w], [-1.7, -0.1], [0.12, 1.75], 0.03);
    kit.box(m, [-w - 0.08, w + 0.08], [-1.78, -0.05], [1.72, 1.85], 0.02);
    for (const e of [-1, 1]) { const a = e < 0 ? -w + 0.1 : w - 1.7; kit.box(m, [a, a + 1.6], [-1.76, -1.7], [0.25, 1.65], 0.02); kit.box(M.blackGlass, [a + 0.2, a + 1.4], [-1.775, -1.76], [0.45, 1.45]); }
    for (const z of [[0.25, 0.9], [0.98, 1.65]]) { kit.box(m, [-1.05, 1.05], [-1.76, -1.7], z, 0.02); kit.bar(M.steel, [-0.35, -1.84, (z[0] + z[1]) / 2], [0.35, -1.84, (z[0] + z[1]) / 2], 0.04, 0.08); }
    kit.block([-w, w], [-1.75, 0]);
  });
} });
define('wall-shelf', { name: 'Wall shelf', group: 'Wall', on: 'wall', styles: { Black: { wood: 'black', long: 3.5 }, Oak: { wood: 'paleWood' }, White: { wood: 'white' } }, draw(kit, s) { kit.box(s.wood, [-s.long / 2, s.long / 2], [-0.75, 0], [-0.16, 0], 0.01); } });

// ---- Lamps ---------------------------------------------------------------------------------------

define('table-lamp', { name: 'Table lamp', group: 'Lamps', on: 'table', styles: { Crystal: { base: 'crystal', h: 1.45, r: 0.72, shade: 0.95 }, Cream: { base: 'cream' }, Brass: { base: 'brass' }, Blue: { base: 'navy' }, Black: { base: 'black' } }, draw(kit, s, M) { lamp(kit, M, { base: s.base, h: s.h, r: s.r, shade: s.shade }); } });
define('candle-lamp', { name: 'Slim lamp', group: 'Lamps', on: 'table', styles: { Brass: { metal: 'brass' }, Chrome: { metal: 'chrome' }, Black: { metal: 'blackMetal' } }, draw(kit, s, M) { kit.turned(s.metal, 0, 0, 0, [[0.22, 0], [0.08, 0.1], [0.05, 0.5], [0.1, 0.8], [0.03, 1.8]], 14); kit.turned(M.shade, 0, 0, 1.7, [[0.45, 0], [0.18, 0.72]], 22); kit.lamp([0, 0, 2], warm(1.3), { r: 0.25 }); } });
define('ball-lamp', { name: 'Small ball lamp', group: 'Lamps', on: 'table', styles: { Pink: { base: 'pink', cloth: 'beige' }, Blue: { base: 'paleBlue', cloth: 'linen' } }, draw(kit, s) { kit.ball(s.base, 0, 0, 0.18, 0.18); kit.turned(s.cloth, 0, 0, 0.35, [[0.26, 0], [0.24, 0.5]], 20); } });

// ---- Walls: pictures, clocks and curtains --------------------------------------------------------------

define('picture', { name: 'Framed picture', group: 'Wall', on: 'wall', styles: Object.fromEntries([['Sea', 'wave', 2.95, 2.5], ['Ship', 'ship', 2.5, 2.9], ['Sailboat', 'sailboat', 2.4, 1.8], ['Cabin', 'cabin', 2.55, 1.85], ['Blossoms', 'blossoms', 2.95, 2.95], ['Park', 'park', 1.75, 1.35], ['Barn', 'barn', 2.3, 1.7], ['Cottage', 'cottage', 1.65, 1.8], ['Iris', 'iris', 1.6, 2.2], ['Garden', 'garden', 1.95, 1.85], ['Roses', 'roses', 1, 1.15], ['Tea', 'tea', 1.6, 1.4], ['Heron', 'heron', 0.95, 1.2], ['Snow', 'snow', 1.3, 1.5], ['Bird', 'bird1', 1.3, 1.2], ['Two birds', 'bird2', 1.1, 1.15], ['Poster', 'poster', 1.7, 2.2]].map(([name, art, w, h]) => [name, { art, w, h, wood: 'gilt', border: 0.14, mat: 0 }])),
  draw(kit, s, M) { frame(kit, M, s.art && M.art[s.art], 0, 0, s.w, s.h, { wood: s.wood, border: s.border, mat: s.mat }); } });
define('picture-sheet', { name: 'Three small pictures', group: 'Wall', on: 'wall', draw(kit, s, M) { frame(kit, M, null, 0, 0, 0.95, 1.7, { wood: M.silver, border: 0.07 }); for (const [i, art] of [M.art.garden, M.art.sailboat, M.art.park].entries()) kit.picture(art, [-0.22, 0.22], -0.05, [-0.65 + i * 0.44, -0.29 + i * 0.44]); } });
define('wall-plate', { name: 'Wall plate', group: 'Wall', on: 'wall', draw(kit, s, M) { kit.with(spin('X', 90, 0, -0.02, 0), () => { kit.post(M.porcelain, 0, 0, [0, 0.05], 0.3, 0.36, 28); kit.put(M.rose, new THREE.RingGeometry(0.25, 0.28, 28).translate(0, 0, 0.052)); kit.post(M.petal, 0, 0, [0.05, 0.055], 0.14); }); } });
define('curtain', { name: 'Tied curtain', group: 'Curtains', on: 'wall', styles: { Gold: { cloth: 'gold', w: 2.4, h: 8.7, tie: 3.35, to: 0 }, Linen: { cloth: 'curtain' }, Gray: { cloth: 'drape' }, Blush: { cloth: ['curtain', { color: '#d9b7ae' }] } },
  // z is the height of the lower edge.
  draw(kit, s) { const x = [-s.w / 2, s.w / 2]; curtain(kit, s.cloth, x, [0, s.h], { tie: s.tie || null, to: s.to, depth: s.depth ?? 0.16 }); if (s.tie) kit.box(s.cloth, s.to ? [x[1] - Math.min(1.1, s.w * 0.45), x[1] + 0.05] : [x[0] - 0.05, x[0] + Math.min(1.1, s.w * 0.45)], [-0.34, -0.08], [s.tie - 0.15, s.tie + 0.2], 0.08); } });
define('vertical-blinds', { name: 'Vertical blinds', group: 'Curtains', on: 'wall', styles: { White: { cloth: 'blind', w: 10.9, h: 7.2, left: 1.7, right: 1.1 } }, draw(kit, s, M) { const e = s.w / 2; if (s.left) curtain(kit, s.cloth, [-e + 0.1, -e + 0.1 + s.left], [0, s.h], { depth: 0.12 }); if (s.right) curtain(kit, s.cloth, [e - 0.1 - s.right, e - 0.1], [0, s.h], { depth: 0.12, folds: s.folds ?? 0 }); kit.box(M.white, [-e, e], [-0.35, 0], [s.h, s.h + 0.12]); } });
define('rod-curtains', { name: 'Curtains on a rod', group: 'Curtains', on: 'wall', styles: { Gray: { cloth: 'drape', w: 5.3, h: 7 }, Linen: { cloth: 'curtain' }, Blush: { cloth: ['curtain', { color: '#e3c3ba' }] } }, draw(kit, s, M) { const e = s.w / 2; kit.bar(M.blackMetal, [-e, -0.28, s.h], [e, -0.28, s.h], 0.07, 0.07, 0.03); for (const x of [-e, e]) kit.ball(M.blackMetal, x, -0.28, s.h, 0.11); curtain(kit, s.cloth, [-e + 0.05, -e + 1.05], [0, s.h], { depth: 0.24, folds: 4 }); curtain(kit, s.cloth, [e - 1.15, e - 0.2], [0, s.h], { depth: 0.24, folds: 4 }); kit.box(M.sheer, [-e + 0.8, e - 1.1], [0, 0.02], [s.h * 0.61, s.h - 0.2]); } });

// ---- Rugs ---------------------------------------------------------------------------------------------------

define('rug', { name: 'Oriental rug', group: 'Rugs', free: true, styles: { Living: { art: 'living', w: 12, h: 8.6, fringe: 'x' }, Dining: { art: 'dining', w: 6, h: 7.8, fringe: 'y' }, Runner: { art: 'patio', w: 2.1, h: 4.6, fringe: 'y' }, Entry: { art: 'foyer', w: 4, h: 2.55, fringe: null } },
  draw(kit, s, M) {
    const x = [-s.w / 2, s.w / 2], y = [-s.h / 2, s.h / 2];
    kit.mat(M.rug[s.art], x, y, 0.035);
    const ends = s.fringe === 'x' ? x : y, across = s.fringe === 'x' ? y : x;
    if (s.fringe) for (const [i, e] of ends.entries()) for (let a = across[0] + 0.03; a < across[1]; a += 0.075) { const out = i ? [e, e + 0.22] : [e - 0.22, e], along = [a, a + 0.045]; kit.box(M.creamCloth, s.fringe === 'x' ? out : along, s.fringe === 'x' ? along : out, [0.012, 0.028]); }
  } });
define('mat', { name: 'Soft mat', group: 'Rugs', free: true, styles: { Gray: { cloth: 'shag', w: 2.5, h: 1.45 }, Scroll: { cloth: 'scroll', h: 3.3 }, White: { cloth: 'whiteTowel' }, Cream: { cloth: 'teddy' } }, draw(kit, s) { kit.box(s.cloth, [-s.w / 2, s.w / 2], [-s.h / 2, s.h / 2], [0, 0.06], 0.03); } });

// ---- Plants and small things -------------------------------------------------------------------------------------

define('pot-plant', { name: 'Leafy plant', group: 'Plants', on: 'table', styles: { Teal: { pot: 'teal', r: 0.5 }, Navy: { pot: 'navy' }, White: { pot: 'porcelain' } }, draw(kit, s, M) { kit.turned(s.pot, 0, 0, 0, [[0.18, 0], [0.28, 0.18], [0.24, 0.32]], 20); kit.at(0, 0, 0.36, 0, () => bush(kit, M, s.r, { count: 90, seed: 12 })); } });
define('flower-bowl', { name: 'Bowl of flowers', group: 'Plants', on: 'table', styles: { White: { flower: 'petal' }, Pink: { flower: 'pink' } }, draw(kit, s, M) { kit.turned(M.porcelain, 0, 0, 0, [[0.22, 0], [0.24, 0.05], [0.42, 0.25], [0.55, 0.38], [0.52, 0.38], [0.36, 0.2]], 28); kit.at(0, 0, 0.36, 0, () => bush(kit, M, 0.5, { leaf: s.flower, count: 50, flower: s.flower, flat: 0.55, seed: 8 })); } });
define('flower-vase', { name: 'Large bouquet', group: 'Plants', on: 'table', styles: { Pink: { flower: 'pink' }, White: { flower: 'petal' }, Red: { flower: 'red' } }, draw(kit, s, M) { kit.turned(M.porcelain, 0, 0, 0, [[0.25, 0], [0.12, 0.12], [0.36, 0.35], [0.42, 0.45]], 20); kit.at(0, 0, 0.6, 0, () => bush(kit, M, 0.75, { flower: s.flower, count: 110, seed: 3 })); } });
define('small-vase', { name: 'Small vase with flowers', group: 'Plants', on: 'table', styles: { White: { flower: 'petal', r: 0.28 }, Pink: { flower: 'pink' } }, draw(kit, s, M) { kit.turned(M.porcelain, 0, 0, 0, [[0.11, 0], [0.15, 0.2], [0.1, 0.42], [0.15, 0.5]], 16); kit.at(0, 0, 0.58, 0, () => bush(kit, M, s.r, { flower: s.flower, count: 24, seed: 5 })); } });
define('ginger-jar', { name: 'Ginger jar', group: 'Decor', on: 'table', styles: { White: { glaze: 'porcelain' }, Blue: { glaze: 'navy' }, Teal: { glaze: 'teal' } }, draw(kit, s) { kit.turned(s.glaze, 0, 0, 0, [[0.2, 0], [0.32, 0.25], [0.3, 0.55], [0.16, 0.7], [0.18, 0.76], [0.06, 0.88], [0, 0.95]], 24); } });
define('round-vase', { name: 'Round vase', group: 'Decor', on: 'table', styles: { Teal: { glaze: 'teal' }, White: { glaze: 'porcelain' }, Navy: { glaze: 'navy' } }, draw(kit, s) { kit.turned(s.glaze, 0, 0, 0, [[0.18, 0], [0.45, 0.25], [0.46, 0.45], [0.26, 0.68], [0.24, 0.72]], 28); } });
define('table-picture', { name: 'Small standing picture', group: 'Decor', on: 'table', styles: { Sailboat: { art: 'sailboat', w: 0.95, h: 1.1, wood: 'black', border: 0.09, mat: 0.12 }, Barn: { art: 'barn', w: 0.65, h: 0.5, wood: 'white', border: 0.05, mat: 0 }, Cabin: { art: 'cabin', w: 0.65, h: 0.5, wood: 'white', border: 0.05, mat: 0 }, Garden: { art: 'garden', w: 0.65, h: 0.5, wood: 'white', border: 0.05, mat: 0 }, Sea: { art: 'wave', w: 0.85, h: 0.66, wood: 'silver', border: 0.08, mat: 0 } }, draw(kit, s, M) { kit.with(spin('X', -8, 0, 0, 0), () => frame(kit, M, M.art[s.art], 0, s.h / 2 + 0.01, s.w, s.h, { wood: s.wood, border: s.border, mat: s.mat })); } });
define('book', { name: 'Book', group: 'Decor', on: 'table', styles: { Gold: { cover: 'gold' }, Red: { cover: 'red' }, Blue: { cover: 'navy' }, Tan: { cover: 'tan' } }, draw(kit, s, M) { kit.box(s.cover, [-0.22, 0.22], [-0.3, 0.3], [0, 0.02], 0.008); kit.box(s.cover, [-0.22, 0.22], [-0.3, 0.3], [0.09, 0.11], 0.008); kit.box(M.paper, [-0.2, 0.2], [-0.28, 0.28], [0.02, 0.09]); kit.box(s.cover, [-0.225, -0.2], [-0.3, 0.3], [0, 0.11], 0.008); } });
define('mantel-tree', { name: 'Small holiday tree', group: 'Decor', on: 'table', draw(kit, s, M) {
  kit.post(M.red, 0, 0, [0, 0.22], 0.14, 0.18);
  for (const [r, a, b] of [[0.38, 0.2, 0.75], [0.3, 0.55, 1.05], [0.2, 0.85, 1.35]]) kit.post(M.pineTree, 0, 0, [a, b], r, 0.02, 12);
  for (let i = 0; i < 9; i++) kit.ball(i % 2 ? M.red : M.brass, Math.cos(i * 2.4) * (0.33 - i * 0.025), Math.sin(i * 2.4) * (0.33 - i * 0.025), 0.35 + i * 0.09, 0.035, 1, 1, 1, 8);
} });
define('small-sign', { name: 'White block', group: 'Decor', on: 'table', draw(kit, s, M) { kit.box(M.white, [-0.55, 0.55], [-0.05, 0.05], [0, 0.28], 0.03); } });
define('fire-tools', { name: 'Fireplace tools', group: 'Decor', draw(kit, s, M) {
  kit.post(M.blackMetal, 0, 0, [0, 0.06], 0.3); kit.post(M.blackMetal, 0, 0, [0, 2.4], 0.025);
  for (const [x, y] of [[-0.16, 0], [0.16, 0], [0, -0.16]]) { kit.post(M.blackMetal, x, y, [0.2, 2.1], 0.015); kit.ball(M.brass, x, y, 2.15, 0.045); }
  kit.box(M.blackMetal, [-0.28, -0.06], [-0.05, 0.05], [0.08, 0.45]);
  kit.block([-0.2, 0.2], [-0.2, 0.2]);
} });
define('plant-stand', { name: 'Dark stand with a wire basket', group: 'Decor', styles: woods('Black'), draw(kit, s, M) {
  for (const [r, a, b] of [[0.5, 0, 0.3], [0.42, 0.3, 0.42], [0.5, 2.7, 2.84], [0.58, 2.84, 2.95]]) kit.box(s.wood, [-r, r], [-r, r], [a, b], 0.02);
  kit.put(s.wood, new THREE.CylinderGeometry(0.62, 0.36, 2.3, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).translate(0, 0, 1.56));
  for (let i = 0; i < 5; i++) kit.put(M.blackMetal, new THREE.TorusGeometry(0.34, 0.012, 6, 24).rotateX(1.2).rotateZ(i * 0.63).translate(0, 0, 3.12));
  for (const x of [-0.42, 0.42]) kit.tube(M.brass, [[0, 0, 3.0], [x * 0.7, 0, 3.0], [x, 0, 3.15]], 0.02, 6);
  kit.block([-0.5, 0.5], [-0.5, 0.5]);
} });
define('tall-clock', { name: 'Grandfather clock', group: 'Decor', styles: woods('Mahogany'), draw(kit, s, M) {
  const m = s.wood;
  for (const [w, d, a, b] of [[0.72, 0.5, 0, 0.35], [0.62, 0.42, 0.35, 1.6], [0.45, 0.34, 1.6, 4.4], [0.62, 0.44, 4.4, 5.55], [0.7, 0.5, 5.55, 5.72]]) kit.box(m, [-w, w], [-d, d], [a, b], 0.03);
  const arch = [[-0.6, 5.7], [0.6, 5.7]];
  for (let i = 0; i <= 12; i++) { const f = i / 12; arch.push([0.6 - 1.2 * f, 5.75 + 0.45 * Math.sin(Math.PI * f)]); }
  kit.profile(m, arch, [-0.45, 0.45]);
  for (const x of [-0.55, 0, 0.55]) kit.turned(M.brass, x, -0.3, x ? 5.75 : 6.18, [[0.06, 0], [0.07, 0.1], [0.02, 0.2], [0, 0.3]], 10);
  kit.with(spin('X', 90, 0, -0.44, 5.0), () => { kit.post(M.brass, 0, 0, [0, 0.04], 0.43, 0.43, 32); kit.post(M.cream, 0, 0, [0.04, 0.05], 0.35, 0.35, 32); });
  for (const [x, z] of [[0.12, 5.12], [-0.05, 5.22]]) kit.bar(M.black, [0, -0.5, 5.0], [x, -0.5, z], 0.02, 0.02);
  kit.box(M.walnut, [-0.3, 0.3], [-0.36, -0.33], [1.9, 4.2], 0.01);
  kit.block([-0.7, 0.7], [-0.5, 0.5]);
} });
define('standing-mirror', { name: 'Standing mirror', group: 'Decor', styles: { Silver: { metal: 'silver' }, Gold: { metal: 'gilt' }, Black: { metal: 'blackMetal' } }, draw(kit, s, M) {
  const arch = (w, z) => { const p = [[-w, z], [w, z]]; for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; p.push([w * Math.cos(a), 5.1 + w * 0.55 * Math.sin(a)]); } return p; };
  kit.with(spin('X', -5, 0, 0, 0), () => { kit.profile(s.metal, arch(0.72, 0.7), [-0.06, 0.12]); kit.profile(M.mirror, arch(0.58, 0.85), [-0.075, -0.05]); });
  for (const x of [-0.82, 0.82]) { kit.bar(s.metal, [x, 0.05, 0.3], [x, 0.05, 3.5], 0.1, 0.1, 0.02); kit.tube(s.metal, [[x, -0.75, 0.05], [x, -0.3, 0.3], [x, 0.05, 0.42], [x, 0.4, 0.3], [x, 0.85, 0.05]], 0.07, 8); }
  kit.bar(s.metal, [-0.8, 0.05, 0.45], [0.8, 0.05, 0.45], 0.08);
  kit.block([-0.8, 0.8], [-0.5, 0.5]);
} });

// ---- Kitchen and bath ---------------------------------------------------------------------------------------------------

define('coffee-machine', { name: 'Coffee machine', group: 'Kitchen', on: 'table', draw(kit, s, M) { kit.box(M.black, [-0.32, 0.32], [-0.35, 0.35], [0, 0.1], 0.03); kit.box(M.black, [-0.32, 0.32], [0.08, 0.35], [0.1, 1.05], 0.05); kit.box(M.black, [-0.32, 0.32], [-0.32, 0.35], [0.82, 1.08], 0.06); kit.turned(M.blackGlass, 0, -0.1, 0.1, [[0.22, 0], [0.26, 0.2], [0.2, 0.5]], 18); } });
define('mixer', { name: 'Stand mixer', group: 'Kitchen', on: 'table', styles: { Green: { paint: 'green' }, Red: { paint: ['green', { color: '#a8261f' }] }, Cream: { paint: ['green', { color: '#e8dfc9' }] }, Blue: { paint: ['green', { color: '#7fa6bf' }] } }, draw(kit, s, M) { const g = s.paint; kit.box(g, [-0.3, 0.3], [-0.55, 0.45], [0, 0.12], 0.06); kit.box(g, [-0.16, 0.16], [0.1, 0.42], [0.1, 0.9], 0.08); kit.box(g, [-0.19, 0.19], [-0.6, 0.5], [0.85, 1.2], 0.15); kit.turned(M.steel, 0, -0.25, 0.14, [[0.14, 0], [0.32, 0.25], [0.34, 0.52]], 22); kit.bar(M.steel, [0, -0.3, 0.9], [0, -0.3, 0.6], 0.1); } });
define('kettle', { name: 'Pitcher', group: 'Kitchen', on: 'table', draw(kit, s, M) { kit.turned(M.cream, 0, 0, 0, [[0.27, 0], [0.3, 0.1], [0.24, 0.62], [0.14, 0.72], [0, 0.74]], 22); kit.tube(M.cream, [[0.2, 0, 0.62], [0.45, 0, 0.6], [0.45, 0, 0.25], [0.28, 0, 0.12]], 0.035, 8); } });
define('trash-can', { name: 'Trash can', group: 'Kitchen', styles: { Black: { paint: 'black' }, Steel: { paint: 'steel' }, White: { paint: 'white' } }, draw(kit, s) { kit.turned(s.paint, 0, 0, 0, [[0.34, 0], [0.38, 0.1], [0.42, 1.7], [0.42, 1.8], [0.26, 2.0], [0, 2.05]], 28); kit.block([-0.4, 0.4], [-0.4, 0.4], [0, 2]); } });
define('hand-towel', { name: 'Towel', group: 'Bath', on: 'wall', styles: { Beige: { cloth: 'beige', w: 0.55, long: 1.5 }, White: { cloth: 'linen' }, Paisley: { cloth: 'towel' }, Gray: { cloth: 'grayTowel' }, Blue: { cloth: 'blueTowel' } }, draw(kit, s) { kit.at(0, -(s.out ?? 0), 0, 0, () => towel(kit, s.cloth, [-s.w / 2, s.w / 2], 0, s.long)); } });
define('tissue-box', { name: 'Tissue box and tray', group: 'Bath', on: 'table', draw(kit, s, M) { kit.box(M.white, [-0.55, 0.55], [-0.25, 0.25], [0, 0.06], 0.02); kit.box(M.white, [-0.25, 0.3], [-0.15, 0.15], [0.06, 0.34], 0.02); } });

// ---- Leisure and outdoor ---------------------------------------------------------------------------------------------------------

define('piano', { name: 'Upright piano', group: 'Leisure', styles: woods('Walnut'), draw(kit, s, M) {
  const m = s.wood, w = 2.4;
  kit.box(m, [-w, w], [-0.2, 0.85], [0.15, 3.25], 0.02); kit.box(m, [-w - 0.06, w + 0.06], [-0.28, 0.9], [3.25, 3.36], 0.02);
  kit.box(m, [-w, w], [-1.15, -0.2], [1.85, 2.15], 0.02); kit.box(m, [-w, w], [-0.75, -0.2], [2.15, 2.42], 0.05); kit.box(m, [-w, w], [-0.4, 0], [0.0, 0.3]);
  for (const x of [-w + 0.12, w - 0.12]) turnedLeg(kit, m, x, -1.0, 1.88, 0.13);
  for (let i = 0; i < 14; i++) for (const e of [-1, 1]) kit.bar(M.mahogany, [-1.0 + i * 0.15, -0.235, 2.72], [-1.0 + i * 0.15 + e * 0.24, -0.235, 3.12], 0.025, 0.02);
  kit.box(m, [-1.05, 1.05], [-0.25, -0.2], [2.64, 2.7]); kit.box(m, [-1.05, 1.05], [-0.25, -0.2], [3.12, 3.18]);
  for (const x of [-0.18, 0, 0.18]) kit.bar(M.brass, [x, -0.45, 0.16], [x, -0.75, 0.13], 0.07, 0.03);
  kit.block([-w, w], [-1.15, 0.9]);
} });
define('tv', { name: 'TV on a foot', group: 'Leisure', on: 'table', draw(kit, s, M) { kit.box(M.black, [-1.95, 1.95], [-0.1, 0.1], [0.25, 2.6], 0.03); kit.picture(M.mountain, [-1.82, 1.82], -0.105, [0.39, 2.48]); kit.box(M.black, [-0.6, 0.6], [-0.35, 0.35], [0, 0.07], 0.02); kit.box(M.black, [-0.2, 0.2], [-0.05, 0.1], [0.05, 0.35]); kit.lamp([0, -0.3, 1.4], [0.25, 0.32, 0.4], { r: 0.6 }); } });
define('cable-box', { name: 'Cable box', group: 'Leisure', on: 'table', draw(kit, s, M) { kit.box(M.black, [-0.375, 0.375], [-0.4, 0.4], [0, 0.2], 0.02); } });
define('exercise-bike', { name: 'Exercise bike', group: 'Leisure', draw: exerciseBike });
define('patio-table', { name: 'Round patio table', group: 'Outdoor', styles: { Steel: { metal: 'steel' }, Black: { metal: 'blackMetal' }, Wood: { metal: 'cedar' } }, draw(kit, s) { kit.post(s.metal, 0, 0, [2.2, 2.3], 1.5, 1.5, 36); kit.post(s.metal, 0, 0, [0.05, 2.2], 0.1); for (let i = 0; i < 3; i++) { const a = i * 2.094; kit.bar(s.metal, [0, 0, 0.5], [Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.03], 0.09); } kit.block([-1.2, 1.2], [-1.2, 1.2]); } });
define('grill', { name: 'Kettle grill', group: 'Outdoor', styles: { Red: { paint: ['green', { color: '#8e2b2a' }] }, Black: { paint: 'black' } }, draw(kit, s, M) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; kit.bar(M.steel, [Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0], [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 2.15], 0.06); } kit.turned(s.paint, 0, 0, 2.0, [[0.2, 0], [0.55, 0.12], [0.78, 0.4], [0.82, 0.6]], 30); kit.turned(s.paint, 0, 0, 2.62, [[0.83, 0], [0.8, 0.15], [0.6, 0.45], [0.25, 0.62], [0, 0.65]], 30); kit.put(M.steel, new THREE.TorusGeometry(0.825, 0.018, 8, 36).translate(0, 0, 2.61)); kit.tube(M.black, [[-0.14, 0, 3.26], [-0.12, 0, 3.42], [0.12, 0, 3.42], [0.14, 0, 3.26]], 0.03, 8); kit.block([-0.7, 0.7], [-0.6, 0.6]); } });
