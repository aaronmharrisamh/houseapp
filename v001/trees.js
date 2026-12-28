// The tree engine. A short recipe gives the species, the size, the season and a seed. The
// engine grows the trunk, the branches and the leaves from it. A larger tree gets more of them.
// Sizes are in feet, with z up. The base of the trunk is at 0,0,0. This file does not use
// three.js, so a worker or a Node tool can also grow a tree.

// To add a species, add one block of settings here.
//   size      The usual spread and height in feet.
//   form      'round' for a broad crown, 'layers' for boughs around a straight trunk.
//   trunk     The trunk diameter as a part of the height.
//   clear     The height of the lowest branch as a part of the height. The crown of a large
//             round tree starts higher, so a person can walk below it.
//   leader    Where the trunk ends as a part of the height.
//   limbs     The number of main branches of a tree of 25 feet. In layers, the branches in one layer.
//   rise      How much a branch climbs on its way out. 0 is level.
//   crown     The outline: [part of the crown height, part of the half spread], from low to high.
//   lump      The size of a group of leaves as a part of the half spread.
//   apart     How far the two leaves of a pair point apart.
//   leaf      [length, width] of a leaf. 1 is normal for the height of the tree.
//   cover     How many layers of leaves close the crown.
//   seasons   The leaf colors. A season with no colors has no leaves.
export const species = {
  maple: {
    name: 'Maple', size: [20, 28], form: 'round', trunk: .034, clear: .2, leader: .84, limbs: 11, rise: .8,
    crown: [[0, .34], [.12, .74], [.34, 1], [.56, .95], [.78, .7], [.93, .36], [1, .06]],
    lump: .36, apart: .75, leaf: [1, .62], cover: 1.95, bark: '#8a7c6e',
    seasons: { spring: ['#98b558', '#abc06a', '#86a64c'], summer: ['#5f8a42', '#74994c', '#4f7a3a'],
      autumn: ['#c9591f', '#dd8a2a', '#b43a1e', '#d9a035'], winter: [] },
  },
  oak: {
    name: 'Oak', size: [30, 32], form: 'round', trunk: .05, clear: .17, leader: .66, limbs: 9, rise: .42,
    crown: [[0, .46], [.14, .86], [.36, 1], [.6, .96], [.8, .78], [.94, .46], [1, .12]],
    lump: .33, apart: .6, leaf: [.9, .5], cover: 1.8, bark: '#776858',
    seasons: { spring: ['#8fa857', '#a0b463', '#7d984a'], summer: ['#53773d', '#648747', '#466935'],
      autumn: ['#9c5a2a', '#b3752f', '#7e4425', '#a98a3c'], winter: [] },
  },
  pine: {
    name: 'Pine', size: [15, 34], form: 'layers', trunk: .026, clear: .09, leader: .97, limbs: 7, rise: .3,
    crown: [[0, .84], [.08, 1], [.3, .86], [.55, .62], [.8, .33], [1, .05]],
    lump: .3, apart: .38, leaf: [1.15, .2], cover: 2.6, bark: '#84684f',
    seasons: { spring: ['#5f8558', '#729663', '#4f7450'], summer: ['#4a6f4c', '#5a8058', '#3e6143'],
      autumn: ['#4e6f49', '#61804f', '#415f42'], winter: ['#45664c', '#527357', '#3a5843'] },
  },
};
export const seasons = ['spring', 'summer', 'autumn', 'winter'];
export const limits = { height: [3, 120], spread: [1, 100], trunk: [.05, 12], leaves: [0, 2], seed: [1, 9999] };

// The detail from near to far. sides is for the trunk, the main branches, the smaller branches
// and the twigs. A 0 leaves that part out. triangles is the limit for the whole tree.
export const levels = [
  { triangles: 14000, leaves: 1, wood: .22, sides: [10, 6, 4, 3], bare: [10, 6, 4, 3], rows: 3 },
  { triangles: 4000, leaves: .28, wood: .2, sides: [7, 4, 3, 0], bare: [7, 4, 3, 3], rows: 2 },
  { triangles: 900, leaves: .065, wood: .16, sides: [5, 3, 0, 0], bare: [4, 3, 3, 0], rows: 1 },
];

// ---- The recipe -----------------------------------------------------------------------------

const within = (v, [a, b]) => Number.isFinite(v) && v >= a && v <= b;
const known = new Set(['species', 'height', 'spread', 'trunk', 'leaves', 'season', 'seed', 'finish']);

// Checks a recipe and adds the defaults. The result has only plain values, so it can go to a file.
export function treeRecipe(value) {
  const say = what => { throw Error('Check the tree. ' + what); };
  if (value === null || typeof value !== 'object' || Array.isArray(value)) say('Give an object.');
  for (const key of Object.keys(value)) if (!known.has(key)) say('Unknown field ' + key + '.');
  const { species: kind, height, spread, trunk, leaves = 1, season = 'summer', seed = 1, finish } = value;
  if (typeof kind !== 'string' || !Object.hasOwn(species, kind)) say('Use the species ' + Object.keys(species).join(', ') + '.');
  if (!within(height, limits.height)) say('Give a height from 3 to 120 feet.');
  const across = Array.isArray(spread) ? spread : [spread, spread];
  if (across.length !== 2 || !across.every(v => within(v, limits.spread))) say('Give a spread from 1 to 100 feet.');
  if (trunk !== undefined && !within(trunk, limits.trunk)) say('Give a trunk diameter from 0.05 to 12 feet.');
  if (!within(leaves, limits.leaves)) say('Give the leaves from 0 to 2.');
  if (!seasons.includes(season)) say('Use the season ' + seasons.join(', ') + '.');
  if (!Number.isInteger(seed) || !within(seed, limits.seed)) say('Give a whole seed from 1 to 9999.');
  if (finish !== undefined && (typeof finish !== 'string' || !/^[a-zA-Z][\w.-]{0,63}$/.test(finish))) say('Give the name of a finish.');
  return { species: kind, height, spread: across[0] === across[1] ? across[0] : [...across],
    ...(trunk === undefined ? {} : { trunk }), leaves, season, seed, ...(finish === undefined ? {} : { finish }) };
}

// Many trees share one shape. Each species has a few forms, and the seed also turns the tree, so
// copies that stand together do not look the same. A scale gives the exact size. The guard: a copy
// is not more than 20 percent larger or smaller than its shape, and a round copy is not more than
// 15 percent wider or narrower for its height. The usual size of a species needs no scale.
const FORMS = 2, step = (v, most) => { const size = 2 * Math.log(most); return Math.exp(Math.round(Math.log(v) / size) * size); };
export function treeShape(recipe) {
  const { species: kind, height, spread, trunk, leaves, season, seed, finish = '' } = treeRecipe(recipe);
  const [w, d] = Array.isArray(spread) ? spread : [spread, spread], [wide, tall] = species[kind].size;
  const high = tall * step(height / tall, 1.2), across = high * wide / tall * step(Math.sqrt(w * d) / height * tall / wide, 1.15);
  const thick = trunk === undefined ? 1 : step(trunk / (species[kind].trunk * height), 1.2);
  const base = { species: kind, height: high, spread: across, thick,
    leaves: leaves ? Math.max(.25, Math.round(leaves * 4) / 4) : 0, season, seed: 1 + seed % FORMS, finish };
  return { key: Object.values(base).map(v => typeof v === 'number' ? +v.toFixed(3) : v).join('|'), base, scale: [w / across, d / across, height / high],
    // A tree that is not round can only turn half around, or its size changes.
    turn: w === d ? Math.floor(seed / FORMS) * 137.5 % 360 : seed % (2 * FORMS) < FORMS ? 0 : 180 };
}

// What stops a person: the trunk. The low boughs of a layered tree also stop a person.
export function treeBlock(recipe, [x, y, z]) {
  const r = treeRecipe(recipe), s = species[r.species], wide = Math.min(...[r.spread].flat());
  const radius = Math.min(wide / 2, (r.trunk ?? s.trunk * r.height) / 2);
  const low = s.form === 'layers' && s.clear * r.height < 6.5, short = v => +v.toFixed(3);
  return { a: [x, y], b: [x, y], z0: z, z1: short(z + (low ? .6 : s.leader) * r.height), r: short(low ? Math.max(radius, wide * .3) : radius) };
}

// ---- Numbers --------------------------------------------------------------------------------

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const linear = hex => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });

// The same seed always gives the same numbers.
function random(seed) {
  let a = Math.imul(seed, 2654435761) >>> 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function outline(points, t) {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < t) i++;
  const [a, b] = [points[i - 1], points[i]], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return mix(a[1], b[1], u * u * (3 - 2 * u) * .5 + u * .5);
}

// ---- The form -------------------------------------------------------------------------------

// Makes the branches as lines with a radius at each point, and the places of the leaf groups.
// The form does not depend on the detail. So all levels show the same tree.
function form(s, base, q) {
  const H = base.height, R = base.spread / 2, foot = H * s.trunk * base.thick / 2, bare = !base.leaves || !s.seasons[base.season].length;
  const low = Math.max(s.clear * H, s.form === 'round' ? Math.min(9, .36 * H) : 0), edge = z => z < low ? 0 : R * outline(s.crown, (z - low) / (H - low));
  // A real crown is not a smooth ball. Its half spread changes with the direction and the height.
  const waves = [q() * 6.28, q() * 6.28, q() * 6.28], uneven = s.form === 'round' ? .13 : .05;
  const bulge = (x, y, z) => { const a = Math.atan2(y, x), t = z / H * 7; return 1 - uneven + uneven * (Math.sin(2 * a + waves[0] + t * .5) * .5 + Math.sin(3 * a - t + waves[1]) * .7 + Math.sin(5 * a + t * 1.4 + waves[2]) * .45); };
  const lines = [], tips = [], end = s.leader * H, bend = s.form === 'round' ? .02 * H : .004 * H;
  const phase = [q() * 6.28, q() * 6.28];
  const core = z => { const t = clamp(z / H, 0, 1), k = bend * t; return [Math.sin(phase[0] + t * 5) * k, Math.sin(phase[1] + t * 4) * k, z]; };
  const girth = z => foot * mix(1, s.form === 'round' ? .24 : .1, clamp(z / end, 0, 1) ** .9) * (1 + .5 * Math.max(0, 1 - z / (.05 * H)) ** 2);
  const rings = [0, .02, .05, .18, .34, .5, .68, .85, 1];
  lines.push({ order: 0, points: rings.map(t => core(t * end)), radii: rings.map(t => girth(t * end)) });
  // A point stays inside the crown.
  const inside = (p, part = 1) => { const z = clamp(p[2], low * .9, H * .985), far = Math.hypot(p[0], p[1]), most = Math.max(edge(Math.max(z, low)) * bulge(...p) * part, .01); return far > most ? [p[0] * most / far, p[1] * most / far, z] : [p[0], p[1], z]; };
  const line = (order, from, to, lift, r0, r1, parts) => {
    const points = [], radii = [], mid = add(add(from, add(to, from, -1), .5), [0, 0, 1], lift);
    for (let i = 0; i <= parts; i++) {
      const t = i / parts, u = 1 - t;
      points.push([0, 1, 2].map(k => u * u * from[k] + 2 * u * t * mid[k] + t * t * to[k]));
      radii.push(mix(r0, r1, t ** .8));
    }
    lines.push({ order, points, radii });
    return { at: t => { const u = 1 - t; return [0, 1, 2].map(k => u * u * from[k] + 2 * u * t * mid[k] + t * t * to[k]); }, r: t => mix(r0, r1, t ** .8) };
  };
  return s.form === 'round' ? round() : layers();

  function round() {
    const count = clamp(Math.round(s.limbs * Math.sqrt(H / 25 * R / 8.5) + .3), 4, 22), turn = q() * 6.28;
    const spare = bare ? 5 : 3, gap = .8 + .055 * H;
    for (let i = 0; i < count; i++) {
      const f = (i + .5) / count, z = mix(low * .92, end * .96, f ** .85), a = turn + i * 2.39996 + (q() - .5) * .7, from = core(z);
      const top = clamp(z + s.rise * R * mix(.55, 1.25, f) * (.8 + q() * .4), z + .04 * H, H * .95), far = edge(Math.max(top, low)) * (.7 + q() * .16);
      const to = inside([Math.cos(a) * far, Math.sin(a) * far, top], .8), long = Math.hypot(...add(to, from, -1));
      const start = girth(z) * mix(.62, .72, f), limb = line(1, from, to, -.1 * long * (s.rise > .6 ? 1 : .35), start, start * .3, 4);
      const more = clamp(Math.round(long / gap), 2, 8);
      for (let j = 0; j < more; j++) {
        const u = mix(.34, .97, (j + q() * .6) / more), at = limb.at(u), side = a + (j % 2 ? 1 : -1) * (.45 + q() * .75), reach = long * mix(.46, .24, u) * (.8 + q() * .5);
        const next = inside(add(at, [Math.cos(side) * reach, Math.sin(side) * reach, reach * (.25 + q() * .75) * (.4 + s.rise)]), .84);
        const twig = line(2, at, next, -.05 * reach, limb.r(u) * .62, limb.r(u) * .2, 2);
        tips.push(next);
        for (let k = 0; k < spare; k++) {
          const v = mix(.35, 1, (k + q()) / spare), b = side + (k % 2 ? 1 : -1) * (.4 + q() * .9), l = reach * (.32 + q() * .34), p = twig.at(v);
          const last = inside(add(p, [Math.cos(b) * l, Math.sin(b) * l, l * (.1 + q() * .9)]), .88);
          lines.push({ order: 3, points: [p, last], radii: [twig.r(v) * .7, twig.r(v) * .2] });
          if (k % 2 === 0) tips.push(last);
        }
      }
      tips.push(to);
    }
    // Close the crown where no branch ends.
    const fill = Math.round(tips.length * .4) + 8;
    for (let i = 0; i < fill; i++) {
      const z = mix(low, H, .06 + .9 * (i + .5) / fill), a = i * 2.39996 + turn;
      tips.push(inside([Math.cos(a) * edge(z), Math.sin(a) * edge(z), z], .8));
    }
    const lump = s.lump * R;
    // Leaves grow around a tip and stay in the crown.
    const leaf = () => {
      const tip = tips[Math.floor(q() * tips.length)], z = q() * 2 - 1, a = q() * 6.2832, k = Math.sqrt(1 - z * z), out = unit([tip[0], tip[1], (tip[2] - mix(low, H, .4)) * R / (H - low) * 2]);
      const n = unit(add([k * Math.cos(a), k * Math.sin(a), z * .85], out, .5)), d = lump * (.4 + .6 * q() ** .5) * (.75 + .5 * ((Math.abs(tip[0] * 3.1 + tip[2] * 1.7)) % 1));
      const p = add(tip, n, d);
      p[2] = Math.max(p[2], low * .82);
      const deep = Math.hypot(p[0], p[1]) / Math.max(.01, edge(clamp(p[2], low, H * .97)));
      // One group of leaves gets one soft round shade, and the crown gets a larger one.
      const soft = unit(add(add(n, out, .55), [0, 0, 1], .35)), way = unit(add([q() - .5, q() - .5, q() - .68], n, .3));
      return { p, way, soft, out, tone: tip, shade: mix(.62, 1, clamp(Math.max(deep, (p[2] - low) / (H - low) * 1.05 - .15), 0, 1) ** 1.5) * mix(.74, 1.12, clamp(.5 + n[2] * .6, 0, 1)) };
    };
    // The crown is an ellipsoid with a groove at the bottom.
    return { lines, leaf, area: 4.19 * (R * R + 2 * R * (H - low) / 2) };
  }

  function layers() {
    const count = clamp(Math.round(5 + (H - low) * .5), 6, 34), boughs = [], turn = q() * 6.28;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), z = mix(low, end * .97, f ** .94), each = Math.max(4, Math.round(s.limbs * mix(1.15, .75, f)));
      for (let j = 0; j < each; j++) {
        const a = turn + i * 1.9 + (j + (q() - .5) * .5) * 6.2832 / each, long = Math.max(edge(z) * (.66 + q() * .34), .03 * H), from = core(clamp(z + (q() - .5) * .05 * H, low * .9, end * .98));
        const climb = long * (mix(-.12, s.rise * 2.2, f ** 1.2) + (q() - .5) * .16), to = [Math.cos(a) * long, Math.sin(a) * long, Math.min(from[2] + climb, H * .985)];
        const bough = line(1, from, to, -.09 * long, Math.min(girth(z) * .42, foot * .3), foot * .035, 3);
        boughs.push({ bough, a, long, share: long * long + .15 * R * R * f });
        const twigs = bare ? 6 : 4;
        for (let k = 0; k < twigs; k++) {
          const u = mix(.3, .92, (k + .5) / twigs), side = a + (k % 2 ? 1 : -1) * .85, l = long * (1 - u) * .62 + .05 * long, p = bough.at(u);
          lines.push({ order: k < 2 ? 2 : 3, points: [p, add(p, [Math.cos(side) * l, Math.sin(side) * l, l * .08])], radii: [foot * .05, foot * .015] });
        }
      }
    }
    // A long bough gets more needles than a short one.
    let all = 0;
    const sums = boughs.map(b => all += b.share);
    const leaf = () => {
      const want = q() * all;
      let i = sums.findIndex(v => v >= want);
      if (i < 0) i = boughs.length - 1;
      const { bough, a, long } = boughs[i], u = 1 - .78 * q() ** 1.25, w = (q() - q()) * (1.03 - u) * .78 * long, p = bough.at(Math.min(u, 1));
      const lift = (q() - .36) * s.lump * (.35 * long + .05 * H) * (1.1 - u * .55), out = [Math.cos(a), Math.sin(a), 0];
      const at = add(p, [-Math.sin(a) * w, Math.cos(a) * w, lift - Math.abs(w) * .16]), b = a + Math.sign(w) * (.25 + q() * .6);
      const way = unit([Math.cos(b), Math.sin(b), q() * .75 - .2 + lift / long]), soft = unit([out[0] * .7 + way[0] * .2, out[1] * .7 + way[1] * .2, .5 + lift / long]);
      return { p: at[2] > H * .985 ? [at[0], at[1], H * .985] : at, way, soft, out, tone: p, shade: mix(.55, 1.06, u ** 1.3) * mix(.82, 1.1, clamp(.5 + lift / (.12 * long + .02 * H) * .4, 0, 1)) };
    };
    const slope = Math.hypot(R, H - low);
    return { lines, leaf, area: Math.PI * R * slope * .8 };
  }
}

// ---- The mesh -------------------------------------------------------------------------------

// Grows one level of a tree. base comes from treeShape. color replaces the leaf colors of the
// season with one linear RGB color. The result has three numbers for each point and one index list.
export function growTree(base, level = 0, color = null) {
  const s = species[base.species], detail = levels[level], q = random(base.seed * 7 + Object.keys(species).indexOf(base.species) + 1);
  const { lines, leaf, area } = form(s, base, q), H = base.height, R = base.spread / 2;
  const points = [], normals = [], colors = [], index = [];
  const colorsNow = s.seasons[base.season], bare = !base.leaves || !colorsNow.length, sides = bare ? detail.bare : detail.sides, bark = linear(s.bark);
  let branches = 0;
  const limit = detail.triangles;

  // Wood. The leaves need most of the triangles. If there are too many branches, leave some out evenly.
  const rows = (path, order) => path.map((_, i) => i).filter(i => i === 0 || i === path.length - 1 || order > 1 || i % (4 - detail.rows) === 0);
  const drawn = [];
  let spare = limit * (bare ? 1 : detail.wood);
  for (const [order, n] of sides.entries()) {
    const list = n ? lines.filter(line => line.order === order) : [];
    if (!list.length) continue;
    const cost = (rows(list[0].points, order).length - 1) * n * 2, most = Math.min(list.length, Math.floor(spare / cost));
    drawn.push(...list.filter((_, i) => Math.floor((i + 1) * most / list.length) > Math.floor(i * most / list.length)));
    spare -= most * cost;
  }
  for (const { order, points: path, radii } of drawn) {
    const n = sides[order], keep = rows(path, order);
    branches++;
    const first = points.length / 3, tone = .86 + .28 * ((branches * .618) % 1);
    let side = null;
    keep.forEach((i, row) => {
      const before = path[keep[Math.max(0, row - 1)]], after = path[keep[Math.min(keep.length - 1, row + 1)]], along = unit(add(after, before, -1));
      side = unit(add(side ?? (Math.abs(along[2]) > .9 ? [1, 0, 0] : [0, 0, 1]), along, -(side ? side[0] * along[0] + side[1] * along[1] + side[2] * along[2] : Math.abs(along[2]) > .9 ? along[0] : along[2])));
      const other = cross(along, side);
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.2832, out = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], other, Math.sin(a));
        // The lowest ring lies flat on the ground.
        const p = add(path[i], out, radii[i]);
        if (order === 0 && i === 0) p[2] = 0;
        points.push(...p);
        normals.push(...out);
        const dark = tone * (.92 + .16 * ((k * 7 + i * 3) % 5) / 4);
        colors.push(bark[0] * dark, bark[1] * dark, bark[2] * dark);
        if (row) {
          const a0 = first + (row - 1) * n + k, a1 = first + (row - 1) * n + (k + 1) % n;
          index.push(a0, a1, a0 + n, a1, a1 + n, a0 + n);
        }
      }
    });
  }

  // Leaves. The first leaves of the near tree are the leaves of the distant tree.
  let leaves = 0;
  const wood = points.length / 3;
  if (!bare) {
    const long = .175 * H ** .55 * s.leaf[0], wide = .175 * H ** .55 * s.leaf[1], cover = s.cover * base.leaves * ({ spring: .8, autumn: .9 }[base.season] ?? 1);
    const want = cover * area / (long * wide), room = Math.floor(levels[0].triangles * (1 - levels[0].wood) / 2), near = Math.max(24, Math.min(want, room));
    leaves = Math.round(Math.min(near * detail.leaves + (level ? 24 : 0), (limit - index.length / 3) / 2));
    // Fewer leaves are larger, so the crown stays closed.
    const grow = Math.sqrt(Math.max(want, 24) / leaves) * (want < 24 ? 1 : level === 2 ? .92 : 1), l0 = Math.min(long * grow, R * .8), w0 = Math.min(wide * grow, R * .7);
    const palette = color ? [color] : colorsNow.map(linear);
    for (let i = 0; i < leaves; i++) {
      const { p, way, soft, out, tone, shade } = leaf(), v = q(), size = .75 + v * .5, l = l0 * size, w = w0 * size;
      // One group of leaves has one main color, with a few of the next one.
      const pick = palette[(Math.floor(Math.abs(Math.sin(tone[0] * 12.99 + tone[1] * 78.2 + tone[2] * 37.7)) * 97) + (v > .74 ? 1 : 0)) % palette.length];
      let across = unit(cross(way, soft));
      if (!Number.isFinite(across[0]) || Math.hypot(...across) < .5) across = [1, 0, 0];
      // Two pointed leaves start at one place. They point apart and they fold a little.
      const start = add(add(p, out, -(l - long) * .35), way, -l * .45), first = points.length / 3, k = shade * (.88 + .24 * ((v * 7.7) % 1));
      for (const part of [-1, 1]) {
        const go = unit(add(way, across, part * s.apart)), flat = unit(cross(soft, go)), end = add(add(start, go, l), soft, l * .1 * part);
        for (const [corner, tone] of [[add(start, flat, -w / 2), .86], [add(add(start, flat, w / 2), go, l * .22), .96], [end, 1.1]]) {
          points.push(corner[0], corner[1], Math.max(corner[2], .02 * H));
          normals.push(...soft);
          colors.push(pick[0] * k * tone, pick[1] * k * tone, pick[2] * k * tone);
        }
      }
      // The front of a leaf looks out of the crown, so the light on it is correct.
      index.push(first, first + 2, first + 1, first + 3, first + 5, first + 4);
    }
  }

  // Fit the outline exactly, so each level has the same size.
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < points.length; i += 3) { x = Math.max(x, Math.abs(points[i])); y = Math.max(y, Math.abs(points[i + 1])); z = Math.max(z, points[i + 2]); }
  const fit = [R / x, R / y, H / z];
  const positions = new Float32Array(points.length);
  for (let i = 0; i < points.length; i++) positions[i] = points[i] * fit[i % 3];
  return { positions, normals: new Float32Array(normals), colors: new Float32Array(colors),
    index: new (points.length / 3 > 65535 ? Uint32Array : Uint16Array)(index), triangles: index.length / 3, wood, branches, leaves };
}
