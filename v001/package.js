// One offline format for the browser and the authoring tools. A file contains no executable code.
import {checkProperty} from './property.js';
import {treeRecipe} from './trees.js';
export const FORMAT = 'HarrisXR.House', VERSION = 'V001';
const MiB = 1024 * 1024;
export const MAX_FILE = 48 * MiB, MAX_DATA = 96 * MiB;
const check = (condition, what) => { if (!condition) throw new Error('Invalid house file. Check ' + what + '.'); };
const number = x => Number.isFinite(x) && Math.abs(x) <= 10000;
const list = (a, max, min = 0) => Array.isArray(a) && a.length >= min && a.length <= max;
const vector = (a, n) => list(a, n, n) && a.every(number);
const poly = (a, n = 3) => list(a, 256, n) && a.every(p => vector(p, 2));
const text = t => typeof t === 'string' && t.trim().length && t.length <= 2048;
const id = t => typeof t === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(t);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const directions = ['+x', '-x', '+y', '-y'];
const ops = {
  box: '222n', post: 'nn2nns', ball: 'nnnnnnns', turned: 'nnnps', bar: '33nnn', tube: 'tnss',
  solid: 'p2', profile: 'p2n', panel: 'pnnnn', flat: 'pnbh', mat: '22n', picture: '2n2', strip: '33nnn',
};
const required = { box: 3, post: 4, ball: 4, turned: 4, bar: 3, tube: 2, solid: 2, profile: 2, panel: 3, flat: 2, mat: 3, picture: 3, strip: 4 };

function partCost([op, material, args, matrix]) {
  check(text(material) && /^[a-zA-Z][\w.-]{0,63}$/.test(material) && (matrix === null || vector(matrix, 16)), 'a material or transform');
  if (op === 'mesh') {
    check(list(args, 4, 4), 'mesh arguments');
    const [positions, normals, uv, mapped] = args;
    check(list(positions, 900000, 9) && positions.length % 9 === 0 && positions.every(number)
      && vector(normals, positions.length) && vector(uv, positions.length / 3 * 2) && typeof mapped === 'boolean', 'a mesh');
    return positions.length / 9;
  }
  check(typeof op === 'string' && Object.hasOwn(ops, op) && list(args, ops[op].length, required[op]), 'a shape type');
  args.forEach((v, i) => {
    const k = ops[op][i];
    check(k === 'p' ? poly(v, op === 'turned' ? 2 : 3) : k === 't' ? list(v, 256, 2) && v.every(p => vector(p, 3))
      : k === 'b' ? typeof v === 'boolean' : k === 'h' ? list(v, 20) && v.every(p => poly(p))
      : k === 's' ? Number.isInteger(v) && v > 0 && v <= 256 : k === 'n' ? number(v) : vector(v, +k), op + ' arguments');
  });
  if (op === 'ball') return (args[7] ?? 18) ** 2;
  if (op === 'turned') return 2 * args[3].length * (args[4] ?? 20);
  if (op === 'tube') return 2 * (args[2] ?? 10) * (args[3] ?? args[0].length * 8);
  if (op === 'post') return 4 * (args[5] ?? 20);
  if (op === 'box' || op === 'bar') return args[op === 'box' ? 3 : 4] ? 588 : 12;
  return (args[0].length ?? 1) * 16;
}

export function validateHouse(p) {
  check(p?.format === FORMAT, 'the HarrisXR.House identifier');
  if (p.schemaVersion !== VERSION) throw new Error('Unsupported house version. This app reads ' + VERSION + '.');
  check(id(p.id) && text(p.name) && p.name.length <= 120 && Number.isSafeInteger(p.revision) && p.revision > 0, 'the house name, ID or revision');
  check(p.settings === undefined || (object(p.settings) && typeof p.settings.furnished === 'boolean'), 'furniture settings');
  const m = p.model;
  check(m?.units === 'feet' && m.wallThickness > 0 && number(m.wallThickness) && list(m.levels, 32, 1) && vector(m.start, 4), 'units, levels and start');
  if (m.name !== undefined) check(text(m.name), 'the location');
  if (m.disclaimer !== undefined) check(text(m.disclaimer), 'the disclaimer');
  if (m.palette !== undefined) check(object(m.palette) && Object.keys(m.palette).length <= 512, 'the palette');
  if (m.sunCenter !== undefined) check(vector(m.sunCenter, 3), 'sun position');
  if (m.shadowRadius != null) check(number(m.shadowRadius) && m.shadowRadius > 0, 'shadow area');
  if (m.visibility !== undefined) {
    check(object(m.visibility), 'visibility');
    const { areas, sees } = m.visibility;
    const names = v => list(v, 512) && v.every(text);
    check(object(areas) && object(sees) && Object.values(areas).every(names) && Object.values(sees).every(v => names(v) && v.every(key => Object.hasOwn(areas, key))), 'visibility');
  }
  for (const [k, color] of Object.entries(m.palette ?? {})) {
    check(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(k) && !['art','rug','constructor','prototype'].includes(k)
      && Number.isInteger(color) && color >= 0 && color <= 0xffffff, 'the material palette');
  }
  const levels = new Set(), rooms = new Set(), walls = new Set(), doors = new Set();
  let openings = 0, length = 0;
  for (const l of m.levels) {
    check(id(l.id) && !levels.has(l.id) && text(l.name) && number(l.z) && number(l.top) && l.top > l.z && number(l.ceiling) && l.ceiling > 0, 'a floor');
    levels.add(l.id);
    check(list(l.rooms, 256, 1) && list(l.walls, 600), 'rooms and walls');
    for (const r of l.rooms) {
      check(id(r.id) && !rooms.has(r.id) && text(r.name) && text(r.floor) && poly(r.poly) && (!r.ceilPoly || poly(r.ceilPoly)), 'room ' + r.id);
      for (const holes of [r.ceilingHoles, r.floorHoles]) if (holes) check(list(holes, 24) && holes.every(h => poly(h)), 'stair openings');
      if (r.ceilingHeight !== undefined) check(number(r.ceilingHeight) && r.ceilingHeight > 0, 'ceiling height');
      if (r.listedSize !== undefined) check(vector(r.listedSize, 2) && r.listedSize.every(n => n > 0), 'listing dimensions');
      if (r.printed) check(list(r.printed, 2, 2) && r.printed.every(s => typeof s === 'string'), 'room dimensions');
      if (r.ceilSlope) check(['x','y','z'].every(k => vector(r.ceilSlope[k], 2)), 'a ceiling slope');
      check(list(r.ceilMore ?? [], 32), 'ceiling sections');
      for (const c of r.ceilMore ?? []) check(poly(c.poly) && number(c.height), 'a ceiling section');
      rooms.add(r.id);
    }
    for (const w of l.walls) {
      check(id(w.id) && !walls.has(w.id) && vector(w.a, 2) && vector(w.b, 2) && (!w.z || vector(w.z, 2) || vector(w.z, 3)), 'wall ' + w.id);
      const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], span = Math.hypot(dx, dy);
      const start = dy === 0 ? w.a[0] : dx === 0 ? w.a[1] : 0;
      check(span > 0.01 && (length += span) < 30000 && list(w.open ?? [], 40), 'wall length or openings');
      walls.add(w.id);
      const used = [];
      for (const o of w.open ?? []) {
        const sill = o.sill ?? 0;
        if (o.leaves !== undefined) check([1,2].includes(o.leaves), 'door leaves');
        if (o.scarePoints !== undefined) check(o.k === 'door' && list(o.scarePoints, 8) &&
          o.scarePoints.every(point => vector(point, 2)), 'scarePoints in ' + w.id + '. Use up to 8 [x,y] points in feet on a door');
        check(++openings <= 1500 && ['door','window','opening'].includes(o.k) && vector(o.at, 2) && o.at[0] >= start - .001
          && o.at[1] > o.at[0] && o.at[1] <= start + span + .001 && number(sill) && number(o.head) && o.head > sill
          && o.head <= l.top - l.z + .5 && (!o.style || text(o.style)) && (o.k !== 'door' || text(o.style)), 'an opening in ' + w.id);
        check(!used.some(q => q.at[0] < o.at[1] && q.at[1] > o.at[0] && (q.sill ?? 0) < o.head && q.head > sill), 'overlapping openings in ' + w.id);
        used.push(o);
        if (o.auto) doors.add(w.id);
      }
    }
  }
  if (p.property !== undefined) checkProperty(p.property, levels, rooms);
  if (m.walkOrder) check(list(m.walkOrder, 1000, 1) && m.walkOrder.every(k => rooms.has(k)), 'walking order');
  check(rooms.has(m.entry) && list(m.links, 2000) && m.links.every(pair => list(pair, 2, 2) && pair.every(k => rooms.has(k))), 'room connections');
  check(list(m.outside, 256) && list(m.extraFloors ?? [], 256) && list(m.stairs, 64), 'exterior or stairs');
  for (const f of [...m.outside, ...m.extraFloors ?? []]) check(poly(f.poly) && number(f.z), 'a floor patch');
  for (const s of m.stairs) {
    check(id(s.id) && number(s.rise) && s.rise !== 0 && list(s.parts, 32, 1), 'stair rise');
    let z = s.parts[0].z;
    for (const a of s.parts) {
      check(number(a.z) && Math.abs(a.z - z) < .01, 'stair continuity');
      if (a.landing) check(vector(a.x, 2) && vector(a.y, 2), 'a landing');
      else {
        check(directions.includes(a.dir) && vector(a.dir[1] === 'x' ? a.y : a.x, 2) && number(a.from)
          && number(a.tread) && a.tread > 0 && Number.isInteger(a.risers) && a.risers > 0 && a.risers < 80, 'a flight of stairs');
        z += a.risers * s.rise;
      }
    }
    check(m.levels.some(l => Math.abs(l.z - z) < .01), 'the last step');
  }
  check(m.mirrors === undefined || list(m.mirrors, 40), 'mirrors');
  for (const a of m.mirrors ?? []) check(vector(a.at, 3) && vector(a.size, 2) && directions.includes(a.looks), 'a mirror');
  check(list(p.tour, 500, 1) && p.tour.every(s => vector(s.at, 3) && number(s.yaw) && text(s.title) && text(s.text)), 'the tour');
  check(p.assets && typeof p.assets === 'object' && !Array.isArray(p.assets) && Object.keys(p.assets).length <= 512, 'the asset table');
  for (const [key, data] of Object.entries(p.assets)) {
    check(/^(photos|art)\/[\w-]{1,80}\.jpg$/.test(key) && typeof data === 'string' && data.startsWith('/9j/') && data.length <= 16 * MiB
      && data.length % 4 === 0 && !/[^A-Za-z0-9+/=]/.test(data) && !data.slice(0, -2).includes('='), 'JPEG ' + key);
  }
  check(p.preview === undefined || typeof p.preview === 'string' && Object.hasOwn(p.assets, p.preview), 'the preview');
  check(list(p.views, 512), 'the photo views');
  for (const v of p.views) check(levels.has(v.level) && text(v.room) && text(v.photo) && Object.hasOwn(p.assets, 'photos/' + v.photo + '.jpg')
    && vector([v.x,v.y,v.yaw,v.eye,v.lens,v.width,v.height], 7) && v.lens > 0 && Number.isInteger(v.width) && Number.isInteger(v.height) && v.width > 0 && v.height > 0 && vector(v.center, 2), 'photo ' + v.photo);
  for (const v of p.views) {
    if (v.openDoors !== undefined) check(list(v.openDoors, 64) && v.openDoors.every(id => doors.has(id)), 'doors in a photo');
    if (v.pitch !== undefined) check(number(v.pitch) && Math.abs(v.pitch) <= 90, 'photo pitch');
  }
  check(list(p.groups, 512), 'part groups');
  let cost = 0, count = 0;
  const names = new Set();
  for (const g of p.groups) {
    check(text(g.name) && !names.has(g.name) && ['fixed','outside','furniture','decoration'].includes(g.kind)
      && (g.kind !== 'decoration' || doors.has(g.door)) && list(g.parts, 60000) && list(g.blocks, 4000), 'a part group');
    names.add(g.name);
    if (g.tree !== undefined) {
      check(['outside','fixed'].includes(g.kind) && vector(g.at, 3) && number(g.turn), 'the position of the tree ' + g.name);
      try { treeRecipe(g.tree); } catch (e) { throw new Error('Invalid house file. ' + g.name + ': ' + e.message); }
      cost += 2000;
    }
    for (const b of g.blocks) check(vector(b.a, 2) && vector(b.b, 2) && number(b.r) && b.r >= 0 && number(b.z0) && number(b.z1), 'an obstacle');
    for (const part of g.parts) {
      check(list(part, 4, 4) && ++count <= 80000, 'the part count');
      cost += partCost(part);
      check(cost < 6000000, 'the geometry budget');
    }
  }
  return p;
}

// Add consecutive data migrations here when the next schema ships. Never alter the source Blob.
export async function readPackage(blob, { resolveStock } = {}) {
  let data = await readGzipJSON(blob);
  if (resolveStock && data?.stockVersion) data = await resolveStock(data);
  return validateHouse(data);
}

export async function readGzipJSON(blob) {
  check(blob instanceof Blob && blob.size > 0 && blob.size <= MAX_FILE, 'compressed size (48 MiB maximum)');
  const chunks = [];
  let size = 0;
  const reader = blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > MAX_DATA) {
        await reader.cancel();
        throw new Error('The house expands past 96 MiB.');
      }
      chunks.push(value);
    }
  } catch (e) {
    if (size > MAX_DATA) throw e;
    throw new Error('Cannot open the gzip file. Select a complete .house.gz file.');
  }
  let data;
  try { data = JSON.parse(await new Blob(chunks).text()); }
  catch { throw new Error('The house does not contain valid JSON.'); }
  return data;
}

export async function writePackage(data) {
  const json = new Blob([JSON.stringify(validateHouse(data))]);
  check(json.size <= MAX_DATA, 'uncompressed size');
  const file = await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  check(file.size <= MAX_FILE, 'compressed size');
  return new Blob([file], { type: 'application/gzip' });
}
