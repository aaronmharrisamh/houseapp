// The parts that many pieces of furniture use: legs, frames, lamps, cushions, chests, curtains and hanging cloth.
// All sizes are in feet. A piece looks to -y, and its place on the floor is at 0,0.
import * as THREE from 'three';
import { rect } from '../shared/kit.js';
import { random } from '../shared/textures.js';

// The light of a lamp with a warm color and with a neutral color.
export const warm = k => [k, k * 0.85, k * 0.67], neutral = k => [k, k * 0.96, k * 0.9];

export const spin = (axis, degrees, x, y, z) => new THREE.Matrix4()[`makeRotation${axis}`](degrees * Math.PI / 180).setPosition(x, y, z);

// A leg from the floor to z. It is thin at the foot.
export const leg = (kit, m, x, y, z, top = 0.09, foot = 0.055) => kit.post(m, x, y, [0, z], foot, top, 10);

export const turnedLeg = (kit, m, x, y, z, r = 0.09) => kit.turned(m, x, y, 0, [[r * 0.5, 0], [r * 0.7, 0.08], [r * 0.45, 0.14], [r * 0.7, z * 0.35], [r, z * 0.55], [r * 0.6, z * 0.62], [r * 1.05, z * 0.7], [r * 1.05, z]], 12);

export const legs = (kit, draw, w, d) => { for (const x of [-w, w]) for (const y of [-d, d]) draw(x, y); };

// A picture in a frame on a wall that looks to -y. The center is at x, z.
export function frame(kit, M, art, x, z, w, h, { wood = M.gilt, border = 0.16, mat = 0, deep = 0.09 } = {}) {
  const X = w / 2, Z = h / 2;
  for (const [a, b] of [[[x - X, x + X], [z - Z, z - Z + border]], [[x - X, x + X], [z + Z - border, z + Z]], [[x - X, x - X + border], [z - Z, z + Z]], [[x + X - border, x + X], [z - Z, z + Z]]]) kit.box(wood, a, [-deep, 0], b, 0.02);
  kit.box(M.paper, [x - X + border, x + X - border], [-deep * 0.4, 0], [z - Z + border, z + Z - border]);
  const e = border + mat;
  if (art) kit.picture(art, [x - X + e, x + X - e], -deep * 0.45, [z - Z + e, z + Z - e]);
}

export function lamp(kit, M, { base = 'crystal', h = 1.3, r = 0.55, shade = 0.75 } = {}) {
  const m = typeof base === 'string' ? M[base] : base;
  kit.turned(m, 0, 0, 0, [[0.26, 0], [0.26, 0.05], [0.1, 0.1], [0.12, h * 0.25], [0.24, h * 0.5], [0.2, h * 0.65], [0.06, h * 0.75], [0.03, h]], 18);
  kit.turned(M.shade, 0, 0, h - 0.05, [[r, 0], [r * 0.82, shade * 0.4], [r * 0.45, shade]], 24);
  kit.ball(M.brass, 0, 0, h + shade + 0.02, 0.05);
  kit.lamp([0, 0, h + shade * 0.45], warm(1.6), { r: r * 0.6 });
}

// Leaves and flowers in a small bush.
export function bush(kit, M, r, { flower = null, count = 40, leaf = M.leaf, flat = 0.7, seed = 1 } = {}) {
  kit.foliage(leaf, [0, 0, r * 0.12], r, { count: count * 5, size: r * 0.2, seed, flat, inner: 0.35 });
  const q = random(seed + 50);
  if (flower) for (let i = 0; i < 16; i++) { const a = q() * 6.283, e = q() * 1.25, c = [Math.cos(a) * Math.sin(e) * r, Math.sin(a) * Math.sin(e) * r, Math.cos(e) * r * flat + r * 0.16]; kit.foliage(flower, c, r * 0.2, { count: 26, size: r * 0.12, seed: seed * 31 + i, inner: 0.15, long: 1.2, up: 1.4 }); }
}

// A curtain with folds, from x[0] to x[1]. tie pulls it to one side at that height.
export function curtain(kit, material, x, z, { depth = 0.16, tie = null, to = 0, folds = 0 } = {}) {
  const n = 64, rows = 18, w = x[1] - x[0], count = folds || Math.round(w * 3.2), points = [], uv = [], index = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const h = z[0] + (z[1] - z[0]) * j / rows, f = i / n;
    let px = x[0] + w * f, squeeze = 1;
    if (tie !== null) {
      // Above the tie the cloth narrows, and below the tie it hangs straight.
      const k = h < tie ? 1 : 1 - Math.min(1, (h - tie) / (z[1] - tie)) ** 0.8;
      squeeze = 1 - 0.62 * k * (h < tie ? 1 - 0.15 * (tie - h) / (tie - z[0]) : 1);
      const edge = to ? x[1] : x[0];
      px = edge + (px - edge) * squeeze;
    }
    points.push(px, -0.2 - depth * (0.5 + 0.5 * Math.sin(f * count * 6.283)) * (0.55 + 0.45 * squeeze), h);
    uv.push(px, h);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  kit.put(material, g, true);
}

// A cushion that is soft at the edges.
export const cushion = (kit, m, x, y, z, r = 0.14, more = {}) => kit.pad(m, x, y, z, { r, puff: Math.min(0.1, (z[1] - z[0]) * 0.22), seed: x[0] * 3 + y[0] + z[0], ...more });

export function pillow(kit, m, x, y, z, w, h, tilt = -65) {
  kit.with(spin('X', tilt, x, y, z), () => kit.with(new THREE.Matrix4().makeScale(w / 2, h / 2, 0.24), () => {
    // Pinch a ball to the shape of a pillow.
    const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i)], k = Math.max(Math.abs(v[0]), Math.abs(v[1])) || 1, l = Math.hypot(...v) || 1;
      p.setXYZ(i, v[0] * (0.25 + 0.75 * l / k), v[1] * (0.25 + 0.75 * l / k), p.getZ(i));
    }
    g.computeVertexNormals();
    kit.put(m, g);
  }));
}

// A chest of drawers. rows is a list of heights, and each row can have more than one drawer.
export function chest(kit, m, M, w, d, h, rows, { foot = 0.45, handle = M.brass, top = 0.1 } = {}) {
  legs(kit, (x, y) => leg(kit, m, x, y, foot, 0.13, 0.07), w / 2 - 0.18, d / 2 - 0.18);
  kit.box(m, [-w / 2, w / 2], [-d / 2, d / 2], [foot, h - top], 0.02);
  kit.box(m, [-w / 2 - 0.07, w / 2 + 0.07], [-d / 2 - 0.08, d / 2 + 0.02], [h - top, h], 0.03);
  const total = rows.reduce((s, r) => s + r[0], 0);
  let z = h - top - 0.06;
  for (const [size, parts] of rows) {
    const high = size / total * (h - top - foot - 0.14), sum = parts.reduce((a, b) => a + b, 0);
    let x = -w / 2 + 0.12;
    for (const part of parts) {
      const wide = part / sum * (w - 0.24);
      kit.box(m, [x + 0.03, x + wide - 0.03], [-d / 2 - 0.05, -d / 2], [z - high + 0.04, z - 0.02], 0.02);
      kit.panel(m, rect(x + 0.13, x + wide - 0.13, z - high + 0.13, z - 0.11), -d / 2 - 0.05, -1, 0.02, 0.05);
      const cx = x + wide / 2, cz = z - high / 2;
      if (wide > 1.5) kit.tube(handle, [[cx - 0.3, -d / 2 - 0.06, cz + 0.05], [cx - 0.2, -d / 2 - 0.13, cz - 0.03], [cx + 0.2, -d / 2 - 0.13, cz - 0.03], [cx + 0.3, -d / 2 - 0.06, cz + 0.05]], 0.025, 6);
      else kit.ball(handle, cx, -d / 2 - 0.1, cz, 0.06, 1, 1, 1, 10);
      x += wide;
    }
    z -= high;
  }
}

// Cloth over a bed: flat on the top, round at the edges and with folds where it hangs down. The part at y[1] does not hang.
export function hanging(kit, material, w, y, top, drop, seed = 1) {
  const nx = 72, ny = 56, points = [], uv = [], index = [], half = w / 2, r = 0.16, long = y[1] - y[0], wide = half + drop, deep = long + drop;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = (i / nx * 2 - 1) * wide, v = y[1] - j / ny * deep, side = Math.max(0, Math.abs(u) - half), foot = Math.max(0, y[0] - v), out = Math.max(side, foot), s = Math.sign(u);
    const bend = d => (d <= 0 ? 0 : d < r * 1.57 ? r * Math.sin(d / r) : r + 0.02 * (d - r)), down = d => (d <= 0 ? 0 : d < r * 1.57 ? r * (1 - Math.cos(d / r)) : d - r * 0.57);
    let x = s * (Math.min(Math.abs(u), half - r * 0) + bend(side)), yy = Math.max(v, y[0]) - bend(foot), z = top - Math.max(down(side), down(foot));
    const loose = Math.min(1, out / drop), fold = Math.sin((side > foot ? v : u) * 5.2 + seed * 2 + Math.sin((side > foot ? v : u) * 1.7 + seed) * 1.4) * 0.075 * loose;
    if (side > 0) x += s * (fold + 0.05 * loose); if (foot > 0) yy -= fold + 0.05 * loose;
    if (side > 0 && foot > 0) { const k = Math.min(side, foot) / drop; x -= s * 0.1 * k; yy += 0.1 * k; }
    z += out ? 0 : 0.018 * Math.sin(u * 3.1 + seed) * Math.sin(v * 2.3 + seed * 3) + 0.02 * loose;
    points.push(x, yy, z); uv.push(u, v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  kit.put(material, g, true);
}

export const towel = (kit, material, x, z, long) => { kit.box(material, x, [-0.29, -0.23], [z - long, z + 0.03], 0.03); kit.box(material, x, [-0.17, -0.11], [z - long * 0.8, z + 0.03], 0.03); };

// Ivy along a line of points: a thin stem, leaves with five points, and strands that hang down. up is the direction
// away from the thing that it grows on.
const LEAF = [[0, 0], [-0.08, 0.26], [0.2, 0.5], [0.3, 0.27], [0.62, 0.36], [0.68, 0.14], [1, 0]];
export function ivy(kit, M, points, { leaves = 13, size = 0.2, spread = 0.13, hang = 0.9, every = 1.1, up = [0, 0, 1], seed = 1, stem = true } = {}) {
  const q = random(seed), curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal'), long = curve.getLength(), pos = [], nor = [], uv = [], away = new THREE.Vector3(...up).normalize();
  const leaf = (at, tip, face, s) => {
    const side = new THREE.Vector3().crossVectors(face, tip).normalize(), n = new THREE.Vector3().crossVectors(tip, side).normalize(), place = ([u, v], e) => at.clone().addScaledVector(tip, u * s).addScaledVector(side, v * s * e).addScaledVector(n, -0.22 * s * (Math.abs(v) + u * u * 0.6)), middle = at.clone().addScaledVector(tip, 0.34 * s).addScaledVector(n, 0.05 * s);
    for (const e of [1, -1]) for (let i = 0; i + 1 < LEAF.length; i++) {
      const [a, b] = [place(LEAF[i], e), place(LEAF[i + 1], e)];
      for (const v of e > 0 ? [middle, b, a] : [middle, a, b]) { pos.push(v.x, v.y, v.z); const m = n.clone().addScaledVector(side, (v.clone().sub(middle).dot(side) / s) * 0.8).normalize(); nor.push(m.x, m.y, m.z); uv.push(v.x, v.z); }
    }
  };
  const along = (c, length, count, wide, small) => {
    for (let i = 0; i < count; i++) {
      const t = (i + q()) / count, at = c.getPoint(t), dir = c.getTangent(t), a = q() * 6.283, off = new THREE.Vector3(Math.cos(a), Math.sin(a), q() - 0.5).multiplyScalar(wide * q() ** 0.5);
      at.add(off).addScaledVector(away, 0.03);
      const face = away.clone().multiplyScalar(1.1).add(off.multiplyScalar(4)).add(new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.2)).normalize();
      const tip = new THREE.Vector3(q() - 0.5, q() - 0.5, -0.55 * q()).addScaledVector(dir, (q() - 0.4) * 0.8);
      tip.addScaledVector(face, -tip.dot(face)).normalize();
      leaf(at, tip, face, size * (0.6 + q() * 0.6) * (1 - small * t));
    }
  };
  along(curve, long, Math.round(long * leaves), spread, 0);
  if (stem) kit.tube(M.bark, points, 0.016, 5, Math.max(4, Math.round(long * 3)));
  for (let d = every * q(); d < long && hang; d += every * (0.5 + q())) {
    const top = curve.getPoint(d / long), h = hang * (0.35 + q() * 0.9), sway = [(q() - 0.5) * 0.3, (q() - 0.5) * 0.3], line = [0, 0.4, 1].map(f => top.clone().add(new THREE.Vector3(sway[0] * f, sway[1] * f, -h * f)));
    along(new THREE.CatmullRomCurve3(line), h, Math.max(3, Math.round(h * leaves * 0.8)), spread * 0.45, 0.45);
    if (stem) kit.tube(M.bark, line.map(v => v.toArray()), 0.008, 4, 5);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  kit.put(M.ivy, g, true);
}

// ---- Curved shapes -------------------------------------------------------------------------------

const smooth = (points, index, uv = null) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g; };

// A round bar through points, with its own radius at each point.
export function taper(kit, m, points, radii, sides = 10, segments = points.length * 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(curve, segments, 1, sides), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const f = i / segments * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(f)), r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    curve.getPointAt(i / segments, c);
    for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(r).add(c); p.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  kit.put(m, g);
}

// A curved French leg from the floor to z. It bends out in the direction dx, dy. shoe is the metal at its foot.
export function cabriole(kit, m, x, y, z, dx, dy, { r = 0.085, shoe = null } = {}) {
  const l = Math.hypot(dx, dy) || 1, at = (o, h) => [x + dx / l * o * z * 0.5, y + dy / l * o * z * 0.5, h * z];
  taper(kit, m, [at(0.2, 0.02), at(0.06, 0.12), at(-0.02, 0.34), at(0.12, 0.72), at(0.1, 0.9), at(0, 1)], [r * 0.62, r * 0.42, r * 0.5, r * 0.95, r * 1.25, r * 1.1], 10, 20);
  if (shoe) { kit.ball(shoe, ...at(0.22, 0.045), r * 0.62, 1, 1, 0.7, 10); taper(kit, shoe, [at(0.2, 0.03), at(0.1, 0.09), at(0.05, 0.16)], [r * 0.66, r * 0.5, r * 0.38], 8, 8); }
}

// Rings from below to above: { z, x, y (the half sizes), at: [x, y] (the middle), p (2 is round, 5 is nearly a box), lift }.
// lift raises the two ends in x. This makes tubs, toilets, basins and soft shapes.
export function loft(kit, m, rings, { sides = 40, cap = [true, true] } = {}) {
  const points = [], index = [], uv = [];
  rings.forEach(({ z, x, y, at = [0, 0], p = 2, lift = 0 }, j) => {
    for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** p + Math.abs(s) ** p) ** (-1 / p); points.push(at[0] + x * c * k, at[1] + y * s * k, z + lift * Math.abs(c) ** 3); uv.push(i / sides * 4, z); }
    if (j) for (let i = 0; i < sides; i++) { const a = (j - 1) * sides + i, b = (j - 1) * sides + (i + 1) % sides, c = a + sides, d = b + sides; index.push(a, b, d, a, d, c); }
  });
  for (const [on, j, turn] of [[cap[0], 0, 1], [cap[1], rings.length - 1, 0]]) if (on) { const { z, at = [0, 0], lift = 0 } = rings[j], n = points.length / 3; points.push(...at, z + lift * 0.2); uv.push(0, 0); for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; index.push(...(turn ? [n, b, a] : [n, a, b])); } }
  kit.put(m, smooth(points, index));
}

// Cloth with buttons in diamonds, on a face that looks to -y. top(x) is the height of its upper edge.
export function tufted(kit, m, button, x, z, y, { cell = 0.3, deep = 0.15, top = () => z[1], edge = 0.14 } = {}) {
  const w = x[1] - x[0], cx = (x[0] + x[1]) / 2, nx = Math.max(12, Math.round(w / cell * 5)), h = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(f => top(x[0] + w * f))) - z[0], nz = Math.max(10, Math.round(h / cell * 5)), points = [], uv = [], index = [], off = z[0] + cell * 0.7;
  const height = (px, pz, t) => {
    const u = (px - cx) / cell, v = (pz - off) / cell, s = Math.abs(Math.sin(Math.PI * (u + v) / 2) * Math.sin(Math.PI * (u - v) / 2)), d = Math.min(px - x[0], x[1] - px, pz - z[0], t - pz), e = Math.min(1, Math.max(0, d / edge));
    return deep * Math.sqrt(1 - (1 - e) ** 2) * (0.42 + 0.58 * s ** 0.42);
  };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const px = x[0] + w * i / nx, t = top(px), pz = z[0] + (t - z[0]) * j / nz; points.push(px, y - height(px, pz, t), pz); uv.push(px, pz); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  kit.put(m, smooth(points, index));
  for (let j = 0; off + j * cell < z[0] + h - edge; j++) for (let i = -Math.ceil(w / cell); i <= w / cell; i++) { const px = cx + i * cell, pz = off + j * cell; if ((i + j) % 2 || px < x[0] + edge || px > x[1] - edge || pz > top(px) - edge) continue; kit.ball(button, px, y - deep * 0.42, pz, 0.035, 1, 0.6, 1, 6); }
}

// A carved shell with two scrolls, as French furniture has it. It looks to -y.
export function crest(kit, m, x, y, z, size = 1) {
  kit.with(new THREE.Matrix4().makeScale(size, size, size).setPosition(x, y, z), () => {
    for (let i = -3; i <= 3; i++) { const a = i * 0.36; taper(kit, m, [[Math.sin(a) * 0.04, -0.03, Math.cos(a) * 0.04], [Math.sin(a) * 0.2, -0.09, Math.cos(a) * 0.2], [Math.sin(a) * 0.33, -0.03, Math.cos(a) * 0.33]], [0.025, 0.06, 0.02], 7, 8); }
    kit.ball(m, 0, -0.07, 0, 0.075, 1.2, 0.7, 1, 10);
    for (const e of [-1, 1]) { taper(kit, m, [[e * 0.06, -0.05, -0.02], [e * 0.32, -0.06, 0.1], [e * 0.6, -0.05, 0.03], [e * 0.78, -0.05, -0.1], [e * 0.7, -0.06, -0.2], [e * 0.6, -0.06, -0.12]], [0.05, 0.06, 0.05, 0.04, 0.04, 0.055], 8, 26); taper(kit, m, [[e * 0.35, -0.06, 0.08], [e * 0.45, -0.07, 0.2], [e * 0.56, -0.05, 0.2]], [0.04, 0.035, 0.012], 6, 8); }
  });
}

// ---- Wall panels --------------------------------------------------------------------------------------

// Draws along a wall from one point to a second point, with the room at the right side of the way. draw gets the length.
export function along(kit, from, to, z, draw) { kit.at(from[0], from[1], z, Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI, () => draw(Math.hypot(to[0] - from[0], to[1] - from[1]))); }
// The frame of a panel.
function panelFrame(kit, m, x, z) {
  for (const [e, w, d] of [[0, 0.11, 0.035], [0.03, 0.045, 0.06]]) {
    const X = [x[0] + e, x[1] - e], Z = [z[0] + e, z[1] - e];
    kit.box(m, X, [-d, 0], [Z[0], Z[0] + w]); kit.box(m, X, [-d, 0], [Z[1] - w, Z[1]]);
    kit.box(m, [X[0], X[0] + w], [-d, 0], [Z[0] + w, Z[1] - w]); kit.box(m, [X[1] - w, X[1]], [-d, 0], [Z[0] + w, Z[1] - w]);
  }
}
// Panels between x[0] and x[1]. shares are the widths of the panels, and rows are their heights.
export function panels(kit, m, x, shares, rows, gap = 0.32) {
  const free = x[1] - x[0] - gap * (shares.length + 1), all = shares.reduce((a, b) => a + b, 0);
  let at = x[0] + gap;
  for (const s of shares) { const w = free * s / all; for (const z of rows) panelFrame(kit, m, [at, at + w], z); at += w + gap; }
}
export const CROWN = top => [[0, top - 0.52], [0.05, top - 0.5], [0.07, top - 0.42], [0.1, top - 0.4], [0.13, top - 0.3], [0.22, top - 0.19], [0.32, top - 0.13], [0.33, top - 0.08], [0.38, top - 0.06], [0.38, top - 0.004]];
export const CHAIR = z => [[0, z - 0.09], [0.04, z - 0.07], [0.05, z - 0.02], [0.1, z + 0.02], [0.1, z + 0.06], [0.05, z + 0.09], [0, z + 0.1]];

// A row of standing books between x[0] and x[1]. Their backs look to -y.
const BOOKS = ['#7c3b36', '#2f3f5e', '#51634f', '#c2a36b', '#d9cfbd', '#3a3a3d', '#8d6a4a', '#7f95a3', '#a9604a', '#e8e2d5'];
export function bookRow(kit, M, x, y, z, { seed = 1, high = 0.82, deep = 0.55, colors = BOOKS } = {}) {
  const q = random(seed);
  for (let at = x[0]; at < x[1] - 0.05;) {
    const w = Math.min(0.06 + q() * 0.09, x[1] - at), h = high * (0.72 + q() * 0.28), d = deep * (0.8 + q() * 0.2), m = M.like('linen', { color: colors[q() * colors.length | 0] }), lean = q() < 0.06 && at > x[0] + 0.3 ? 9 : 0;
    kit.with(spin('Y', -lean, at, y, z), () => { kit.box(m, [0.003, w - 0.003], [-d, 0], [0, h], 0.012); kit.box(M.paper, [0.012, w - 0.012], [-d + 0.03, 0.004], [h - 0.004, h + 0.003]); if (q() < 0.6) kit.box(M.gilt, [0.006, w - 0.006], [-d - 0.003, -d], [h * 0.78, h * 0.82]); });
    at += w + (lean ? 0.1 : 0);
  }
}
