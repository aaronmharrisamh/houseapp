// Joins the fixed parts and the furniture at rest after the first picture. One joined mesh replaces
// many small ones that have the same finish and the same rooms, so a picture needs fewer draws.
// The original meshes stay for the pointer and the edit tools. A piece that a person picks up leaves
// the joined mesh. A trial compares the time of real pictures and removes joins that do not help.
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { FOOT } from './shared/kit.js';
import { still } from './copies.js';

export const LIMITS = {
  points: 60000,          // in one joined mesh. The graphics chip gets it in one step.
  slice: 4,               // milliseconds of work before one picture
  bytes: 2.5e6,           // new data for one picture
  memory: 20e6,           // for each gigabyte of the device, up to 8
  heavy: 400e3,           // bytes for each draw that a join saves
  quads: 24               // groups of four pictures in the trial
};

const sizeOf = geometry => Object.values(geometry.attributes).reduce((n, a) => n + a.array.byteLength, geometry.index?.array.byteLength ?? 0);
const layoutOf = ({ attributes, index }) => [!!index, ...Object.keys(attributes).sort().map(name => name + attributes[name].itemSize + attributes[name].array.constructor.name + attributes[name].normalized)].join();
const plain = geometry => geometry.attributes.position && !Object.keys(geometry.morphAttributes).length && Object.values(geometry.attributes).every(a => !a.isInterleavedBufferAttribute);

// Writes the points of one mesh into the joined arrays, in the space of the house.
function writePoints(out, from, mesh) {
  const { array, count } = mesh.geometry.attributes.position, e = mesh.matrixWorld.elements;
  for (let i = 0, o = from * 3; i < count * 3; i += 3, o += 3) {
    const x = array[i], y = array[i + 1], z = array[i + 2];
    out[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
}
// A placement only moves and turns a mesh, so the same matrix is correct for a normal.
function writeNormals(out, from, mesh) {
  const { array, count } = mesh.geometry.attributes.normal, e = mesh.matrixWorld.elements;
  for (let i = 0, o = from * 3; i < count * 3; i += 3, o += 3) {
    const x = array[i], y = array[i + 1], z = array[i + 2];
    out[o] = e[0] * x + e[4] * y + e[8] * z;
    out[o + 1] = e[1] * x + e[5] * y + e[9] * z;
    out[o + 2] = e[2] * x + e[6] * y + e[10] * z;
  }
}
const rigid = ({ elements: e }) => [0, 4, 8].every(i => Math.abs(Math.hypot(e[i], e[i + 1], e[i + 2]) - 1) < 1e-4) &&
  e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]) > 0;

// Joins the meshes one after the other. The caller can stop between two of them.
export function* join(meshes) {
  const first = meshes[0].geometry, geometry = new BufferGeometry(), ranges = [];
  const points = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  for (const [name, a] of Object.entries(first.attributes)) geometry.setAttribute(name, new BufferAttribute(new a.array.constructor(points * a.itemSize), a.itemSize, a.normalized));
  if (first.index) geometry.setIndex(new BufferAttribute(new (points > 65535 ? Uint32Array : Uint16Array)(meshes.reduce((n, m) => n + m.geometry.index.count, 0)), 1));
  let from = 0, at = 0;
  for (const mesh of meshes) {
    const { attributes, index } = mesh.geometry, { count } = attributes.position;
    for (const [name, a] of Object.entries(attributes)) {
      const out = geometry.attributes[name].array;
      if (name === 'position') writePoints(out, from, mesh);
      else if (name === 'normal') writeNormals(out, from, mesh);
      else out.set(a.array.subarray(0, count * a.itemSize), from * a.itemSize);
    }
    if (index) for (let i = 0; i < index.count; i++) geometry.index.array[at++] = index.array[i] + from;
    ranges.push({ mesh, from, count, on: true });
    from += count;
    yield;
  }
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return { geometry, ranges };
}

// Hides or shows one mesh of a joined one. All its points go to one place, so its triangles have no area.
export function setRange(geometry, range, on) {
  if (range.on === on) return;
  const a = geometry.attributes.position;
  range.on = on;
  if (on) writePoints(a.array, range.from, range.mesh);
  else for (let i = range.from * 3, end = i + range.count * 3; i < end; i += 3) a.array.set([a.array[range.from * 3], a.array[range.from * 3 + 1], a.array[range.from * 3 + 2]], i);
  a.addUpdateRange(range.from * 3, range.count * 3);
  a.needsUpdate = true;
}

// objects has {group, piece, always}. An object with always draws in each room. A set has the same finish, shadows, rooms and layout. The caller can
// stop between two groups.
export function* plan(objects, scene, roomsOf, memory) {
  const alike = new Map();
  for (const { group, piece, always } of objects) {
    if (group.parent !== scene) continue;
    group.updateWorldMatrix(true, true);
    for (const mesh of group.children) {
      if (!mesh.visible || !still(mesh) || !plain(mesh.geometry) || !rigid(mesh.matrixWorld)) continue;
      const rooms = always ? null : roomsOf(mesh), key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, rooms?.join(), layoutOf(mesh.geometry)].join('|');
      if (!alike.has(key)) alike.set(key, []);
      alike.get(key).push({ mesh, piece, rooms });
    }
    yield 0;
  }
  const sets = [];
  for (const all of alike.values()) {
    let set = [], points = 0;
    const end = () => { if (set.length > 1) sets.push({ parts: set, rooms: set[0].rooms, bytes: set.reduce((n, p) => n + sizeOf(p.mesh.geometry), 0) }); set = []; points = 0; };
    // The small ones come first. A large one costs memory and saves only one draw.
    for (const part of all.sort((a, b) => sizeOf(a.mesh.geometry) - sizeOf(b.mesh.geometry))) {
      const { count } = part.mesh.geometry.attributes.position;
      if (sizeOf(part.mesh.geometry) > LIMITS.heavy) break;
      if (points + count > LIMITS.points) end();
      set.push(part);
      points += count;
    }
    end();
  }
  // Keep the sets that save the most draws for their memory.
  let left = memory;
  return sets.sort((a, b) => a.bytes / (a.parts.length - 1) - b.bytes / (b.parts.length - 1)).filter(set => (left -= set.bytes) >= 0);
}

export function makeWelds({ scene, objects, roomsOf, walker, visibility, memory = LIMITS.memory * Math.min(8, globalThis.navigator?.deviceMemory ?? 4) }) {
  const root = new Group(), welds = [], times = [], hooks = [];
  root.name = 'welds';
  let work = null, state = 'waiting', done, changed = new Set(), count = 0;
  const api = { root, welds, version: 0, step, begin, end, stats, keep, undo, get state() { return state; }, ready: new Promise(resolve => { done = resolve; }) };
  scene.add(root);
  visibility.ready.then(() => { state = 'ready'; });
  return api;

  function* build() {
    const sets = yield* plan(objects, scene, roomsOf, memory), p = walker;
    yield 0;
    for (const set of sets) {
      const { geometry } = set.parts[0].mesh;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const { x, y, z } = geometry.boundingBox.min.clone().applyMatrix4(set.parts[0].mesh.matrixWorld).divideScalar(FOOT);
      set.away = Math.hypot(x - p.x, -z - p.y) + Math.abs(y - p.z) * 4;
    }
    sets.sort((a, b) => a.away - b.away);
    for (const set of sets) {
      const steps = join(set.parts.map(part => part.mesh));
      let got;
      while (!(got = steps.next()).done) yield 0;
      const { geometry, ranges } = got.value, { mesh: first } = set.parts[0], mesh = new Mesh(geometry, first.material);
      Object.assign(mesh, { name: 'weld ' + first.name, castShadow: first.castShadow, receiveShadow: first.receiveShadow, renderOrder: first.renderOrder, matrixAutoUpdate: false });
      const weld = { mesh, ranges, bytes: set.bytes, used: true };
      for (const [i, { piece }] of set.parts.entries()) if (piece) {
        const hook = () => changed.add(weld);
        ranges[i].piece = piece;
        (piece.drawn ??= new Set()).add(hook);
        hooks.push([piece, hook]);
      }
      root.add(mesh);
      visibility.join(mesh, set.rooms);
      welds.push(weld);
      changed.add(weld);
      show(weld, true);
      yield set.bytes;
    }
  }

  // Exchanges the joined mesh and the original ones between two pictures.
  function show(weld, on) {
    weld.used = on;
    weld.mesh.visible = on && weld.ranges.some(r => r.on);
    for (const r of weld.ranges) r.mesh.visible = !on;
  }

  // Works for a short time before a picture. Returns true if the picture must be drawn again.
  function step() {
    if (state !== 'ready' && state !== 'working') return false;
    try { return advance(); } catch (error) {
      console.warn('Joined meshes unavailable. Drawing the original ones.', error);
      undo();
      return true;
    }
  }
  function advance() {
    state = 'working';
    work ??= build();
    const start = performance.now();
    let bytes = 0;
    while (bytes < LIMITS.bytes && performance.now() - start < LIMITS.slice) {
      const { value, done: last } = work.next();
      if (last) { state = welds.length ? 'trial' : 'finished'; if (!welds.length) done(state); break; }
      bytes += value;
    }
    api.longest = Math.max(api.longest ?? 0, performance.now() - start);
    if (bytes) api.version++;
    return bytes > 0;
  }

  // Before each picture: the pieces that a person moved, and the method for the trial.
  function begin() {
    for (const weld of changed) {
      const any = weld.ranges.some(r => !r.piece || r.piece.group.visible);
      // A mesh that has nothing to show needs no new points.
      if (any) for (const r of weld.ranges) setRange(weld.mesh.geometry, r, !r.piece || r.piece.group.visible);
      if (weld.used) weld.mesh.visible = any;
    }
    changed.clear();
    if (state !== 'trial') return;
    const on = [true, false, false, true][count % 4];
    for (const weld of welds) if (weld.used !== on) { show(weld, on); changed.add(weld); }
    if (changed.size) { state = 'trial-set'; begin(); state = 'trial'; }
  }
  // After each picture. Each group of four has the order: joined, separate, separate, joined.
  // A group counts only if the joins change the number of draws.
  function end(ms, draws) {
    if (state !== 'trial') return;
    const k = count++ % 4, which = [0, 1, 1, 0][k];
    if (k === 0) times.push([0, 0, 0]);
    times.at(-1)[which] += ms / 2;
    times.at(-1)[2] += which ? draws : -draws;
    if (k < 3) return;
    if (count > 8 && !times.at(-1)[2]) times.pop();
    if (times.length < LIMITS.quads + 2) return;
    const pairs = times.slice(2), middle = k => pairs.map(k).sort((a, b) => a - b)[pairs.length >> 1];
    api.trial = { joined: middle(p => p[0]), separate: middle(p => p[1]), saved: middle(p => p[1] - p[0]) };
    if (api.trial.saved > 0) keep(); else undo();
  }

  // Frees the graphics memory of the original meshes. three.js sends them again if a tool needs them.
  function keep() {
    state = 'kept';
    for (const weld of welds) { show(weld, true); changed.add(weld); }
    done(state);
    const used = new Set();
    scene.traverse(o => { if (o.isMesh && o.visible) used.add(o.geometry); });
    for (const { ranges } of welds) for (const { mesh } of ranges) if (!used.has(mesh.geometry)) { used.add(mesh.geometry); mesh.geometry.dispose(); }
  }
  function undo() {
    state = 'undone';
    for (const weld of welds) { show(weld, false); weld.mesh.geometry.dispose(); }
    for (const [piece, hook] of hooks) piece.drawn.delete(hook);
    visibility.leave(new Set(welds.map(weld => weld.mesh)));
    root.removeFromParent();
    hooks.length = welds.length = 0;
    changed.clear();
    api.version++;
    done(state);
  }
  function stats() {
    return { state, joined: welds.length, meshes: welds.reduce((n, w) => n + w.ranges.length, 0), mb: Math.round(welds.reduce((n, w) => n + w.bytes, 0) / 1e5) / 10, longest: api.longest, trial: api.trial };
  }
}
