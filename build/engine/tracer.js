// The light tracer. It finds the light of the house on the graphics card and makes two results:
//   lightMap   the irradiance of the large fixed surfaces (walls, floors, ceilings), one point for each inch or so
//   probes     the irradiance in 6 directions at points in the air, 1.5 feet apart, for everything else
// The furniture is separate from the house, so it can move and the light follows. The work goes on in small
// steps between the pictures, and it stops when the result is stable.
import * as THREE from 'three';
import { buildTree, treesInBackground, trianglesOf } from './bvh.js';
import { FOOT, toWorld } from './kit.js';
import { halves, mark, packLight, unpackLight } from './lightfile.js';
import * as WGSL from './tracer.wgsl.js';

const NONE = 0xffffffff, PAD = 3, WIDE = 2048;
// 128 bytes of tracing parameters, 32 bytes of grid bounds, 16 vec4f layer cuts.
const PARAM_BYTES = 128 + 32 + 16 * 16;
const SETTLE = 7, ENOUGH = 160;

// ---- The surfaces ------------------------------------------------------------------

const solid = m => m && m.visible !== false && !(m.transparent && m.opacity < 0.95) && !m.userData.noShadow && m.name !== 'reflection';

// The triangles of a mesh in the space of root.
function pointsOf(mesh, root = null) {
  const g = mesh.userData.pick ?? mesh.geometry, p = g.attributes.position, index = g.index, n = index ? index.count : p.count, out = new Float32Array(n * 3), v = new THREE.Vector3();
  const m = root ? new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld) : mesh.matrixWorld;
  for (let i = 0; i < n; i++) v.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(m).toArray(out, i * 3);
  return out;
}

export class Surfaces {
  list = []; ids = new Map();
  of(material) {
    if (!this.ids.has(material)) { this.ids.set(material, this.list.length); this.list.push(material); }
    return this.ids.get(material);
  }
  table() {
    return this.list.flatMap(m => [...(m.userData.light?.albedo ?? m.color.toArray().map(v => Math.min(0.85, v * 0.6))), m.side === THREE.DoubleSide ? 1 : 0]);
  }
}

// ---- Places on the light map ------------------------------------------------------------

// Joins the triangles of each flat surface and gives each surface a place in the light map.
export function makeCharts(meshes, house) {
  const planes = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const zoneBy = (p, away) => house.zoneAt((p.x + away.x * 0.09) / FOOT, -(p.z + away.z * 0.09) / FOOT, (p.y + away.y * 0.09) / FOOT);
  const all = meshes.map(mesh => ({ mesh, points: pointsOf(mesh), charts: null }));
  for (const part of all) {
    part.charts = new Uint32Array(part.points.length / 9).fill(NONE);
    if (/^(siding|shingles|deck|stucco)/.test(part.mesh.material.name)) continue;       // the outside gets the light of the sky and the sun
    for (let t = 0; t < part.charts.length; t++) {
      a.fromArray(part.points, t * 9); b.fromArray(part.points, t * 9 + 3); c.fromArray(part.points, t * 9 + 6);
      n.crossVectors(b.clone().sub(a), c.clone().sub(a));
      const size = n.length() / 2;
      if (size < 0.0015) continue;
      n.normalize();
      const middle = a.clone().add(b).add(c).divideScalar(3);
      const zone = zoneBy(middle, n) || [a, b, c].reduce((z, p) => z || zoneBy(q.copy(p).lerp(middle, 0.15), n), 0);
      if (!zone) continue;
      const far = a.dot(n), key = `${zone} ${[n.x, n.y, n.z].map(v => Math.round(v * 60)).join()} ${Math.round(far * 250)}`;
      if (!planes.has(key)) {
        const flat = Math.abs(n.y) > 0.9, u = flat ? new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize() : new THREE.Vector3().crossVectors(up, n).normalize();
        planes.set(key, { n: n.clone(), u, v: new THREE.Vector3().crossVectors(n, u), far, zone, items: [] });
      }
      const plane = planes.get(key), s = [a, b, c].map(p => p.dot(plane.u)), r = [a, b, c].map(p => p.dot(plane.v));
      plane.items.push({ part, t, s, r, box: [Math.min(...s), Math.min(...r), Math.max(...s), Math.max(...r)] });
    }
  }
  // Shapes on one plane that touch are one surface.
  let charts = [];
  for (const plane of planes.values()) {
    const items = plane.items, root = items.map((_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    items.sort((p, k) => p.box[0] - k.box[0]);
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length && items[j].box[0] <= items[i].box[2] + 0.01; j++) {
      const p = items[i].box, k = items[j].box;
      if (k[1] <= p[3] + 0.01 && k[3] >= p[1] - 0.01) root[find(j)] = find(i);
    }
    const groups = new Map();
    items.forEach((item, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(item); });
    for (const group of groups.values()) {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const { box: k } of group) { box[0] = Math.min(box[0], k[0]); box[1] = Math.min(box[1], k[1]); box[2] = Math.max(box[2], k[2]); box[3] = Math.max(box[3], k[3]); }
      const w = box[2] - box[0], h = box[3] - box[1];
      if (Math.min(w, h) > 0.11 && w * h > 0.03) charts.push({ ...plane, items: group, box, w, h });
    }
  }
  // The smallest points that fit. The rows of the map go from the highest surface to the lowest.
  // Each padded chart occupies at least 8 x 8 pixels. When there are more
  // than will fit, keep large surfaces and light the rest from the probes.
  const capacity = Math.floor(WIDE / (2 + 2 * PAD)) * Math.floor(1536 / (2 + 2 * PAD));
  if (charts.length > capacity) charts = charts.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, capacity);
  let texel = 0.046, deep;
  for (;; texel *= 1.06) {
    for (const k of charts) { const size = k.n.y < -0.9 ? texel * 2 : texel; k.tw = Math.max(2, Math.ceil(k.w / size)); k.th = Math.max(2, Math.ceil(k.h / size)); }       // the light on a ceiling is smooth
    charts.sort((p, k) => k.th - p.th || k.tw - p.tw);
    let x = 0, y = 0, high = 0;
    for (const k of charts) {
      const w = k.tw + PAD * 2, h = k.th + PAD * 2;
      if (x + w > WIDE) { x = 0; y += high; high = 0; }
      k.x = x + PAD; k.y = y + PAD;
      x += w; high = Math.max(high, h);
    }
    deep = Math.max(64, Math.ceil((y + high) / 64) * 64);
    if (deep <= 1536 && charts.every(k => k.tw + 2 * PAD <= WIDE)) break;
    if (!Number.isFinite(texel)) throw Error('Invalid dimensions for the light map.');
  }
  // The rays start only at places where the surface is, and one point more around them.
  const owner = new Uint32Array(WIDE * deep), items = [], table = [];
  charts.sort((p, k) => p.zone - k.zone);
  const zones = new Map();
  charts.forEach((k, id) => {
    const du = k.w / k.tw, dv = k.h / k.th, start = k.u.clone().multiplyScalar(k.box[0]).addScaledVector(k.v, k.box[1]).addScaledVector(k.n, k.far);
    table.push(...start, k.x, ...k.u.clone().multiplyScalar(du), k.y, ...k.v.clone().multiplyScalar(dv), k.tw, ...k.n, k.th);
    for (let y = k.y - PAD; y < k.y + k.th + PAD; y++) for (let x = k.x - PAD; x < k.x + k.tw + PAD; x++) owner[y * WIDE + x] = id + 1;
    const mark = new Uint8Array(k.tw * k.th), first = items.length / 2;
    for (const { part, t, s, r, box } of k.items) {
      part.charts[t] = id;
      const x0 = Math.max(0, Math.floor((box[0] - k.box[0]) / du) - 1), x1 = Math.min(k.tw - 1, Math.ceil((box[2] - k.box[0]) / du)), y0 = Math.max(0, Math.floor((box[1] - k.box[1]) / dv) - 1), y1 = Math.min(k.th - 1, Math.ceil((box[3] - k.box[1]) / dv));
      const turn = Math.sign((s[1] - s[0]) * (r[2] - r[0]) - (r[1] - r[0]) * (s[2] - s[0])) || 1, slack = Math.max(du, dv) * 1.1;
      const edges = [0, 1, 2].map(i => { const j = (i + 1) % 3, ex = s[j] - s[i], ey = r[j] - r[i], l = Math.hypot(ex, ey) || 1; return [-ey / l * turn, ex / l * turn, s[i], r[i]]; });
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (mark[y * k.tw + x]) continue;
        const px = k.box[0] + (x + 0.5) * du, py = k.box[1] + (y + 0.5) * dv;
        if (edges.every(([nx, ny, ex, ey]) => (px - ex) * nx + (py - ey) * ny > -slack)) mark[y * k.tw + x] = 1;
      }
    }
    for (let y = 0; y < k.th; y++) for (let x = 0; x < k.tw; x++) if (mark[y * k.tw + x]) items.push((k.x + x) | (k.y + y) << 16, id);
    const range = zones.get(k.zone) ?? [first, first];
    zones.set(k.zone, [range[0], items.length / 2]);
  });
  // The raised panels of a cabinet are too small for a place of their own. Their flat parts use the light of the cabinet behind them.
  for (const part of all) if (/^(door|cabinet)/.test(part.mesh.material.name)) {
    const own = [...new Set(part.charts)].filter(id => id !== NONE).map(id => [id, charts[id]]);
    for (let t = 0; t < part.charts.length; t++) {
      if (part.charts[t] !== NONE) continue;
      a.fromArray(part.points, t * 9); b.fromArray(part.points, t * 9 + 3); c.fromArray(part.points, t * 9 + 6);
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      const at = a.clone().add(b).add(c).divideScalar(3), near = own.find(([, k]) => n.dot(k.n) > 0.99 && Math.abs(at.dot(k.n) - k.far) < 0.03 && at.dot(k.u) > k.box[0] && at.dot(k.u) < k.box[2] && at.dot(k.v) > k.box[1] && at.dot(k.v) < k.box[3]);
      if (near) part.charts[t] = near[0];
    }
  }
  // The place on the map of each corner. -1 means that the corner uses the probes.
  for (const { mesh, points, charts: of } of all) {
    const uv1 = new Float32Array(of.length * 6).fill(-1);
    of.forEach((id, t) => {
      if (id === NONE) return;
      const k = charts[id], du = k.w / k.tw, dv = k.h / k.th;
      for (let i = 0; i < 3; i++) { a.fromArray(points, t * 9 + i * 3); uv1[t * 6 + i * 2] = (k.x + (a.dot(k.u) - k.box[0]) / du) / WIDE; uv1[t * 6 + i * 2 + 1] = (k.y + (a.dot(k.v) - k.box[1]) / dv) / deep; }
    });
    if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();
    mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  }
  return { parts: all, table, owner, list: new Uint32Array(items), wide: WIDE, deep, texel, zones, count: charts.length };
}

// The windows. Light from the sky comes in through them.
export function findWindows(house, wallLine) {
  const table = [];
  for (const level of house.levels) for (const wall of level.walls) {
    const line = wallLine(wall);
    for (const o of line.openings) {
      const door = o.k === 'door' && o.style?.startsWith('patio');
      if (o.k !== 'window' && !door) continue;
      const s = [o.from + (door ? 0.45 : 0.14), o.to - (door ? 0.45 : 0.14)], z = [level.z + o.sill + (door ? 0.8 : 0.14), level.z + o.head - (door ? 0.5 : 0.14)], [x, y] = line.at((s[0] + s[1]) / 2);
      const [nx, ny] = line.normal, side = house.zoneAt(x + nx * 0.7, y + ny * 0.7, (z[0] + z[1]) / 2) ? 1 : -1, half = (s[1] - s[0]) / 2 * FOOT, high = (z[1] - z[0]) / 2 * FOOT;
      if (!(half > 0 && high > 0)) continue;
      const along = line.at(1).map((v, i) => v - line.at(0)[i]), u = new THREE.Vector3(along[0], 0, -along[1]).multiplyScalar(half);
      table.push(...toWorld(x, y, (z[0] + z[1]) / 2), half * high * 4, ...u, 0, 0, high, 0, 0, nx * side, 0, -ny * side, 0);
    }
  }
  return table;
}

// ---- The tracer ---------------------------------------------------------------------

const storageTexture = (w, h, name) => {
  const t = new THREE.StorageTexture(w, h);
  Object.assign(t, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, name });
  return t;
};

// The programs do not depend on the home, so a new home uses the same ones.
const compiled = new WeakMap();

export class Tracer {
  // sky: { texture (128 x 64 half floats), power, turn }, sun: { to, light }
  constructor(renderer, house, { charts, windows, surfaces, sky, sun }) {
    Object.assign(this, { renderer, house, charts, windows, surfaces, sky, sun, device: renderer.backend.device, objects: [], shapes: new Map() });
    const [x, y, z] = house.probeGrid.size, D = this.device;
    this.probeCount = x * y * z;
    this.lightMap = storageTexture(charts.wide, charts.deep, 'light map');
    this.probeMap = storageTexture(x * 6, y * z, 'light probes');
    for (const t of [this.lightMap, this.probeMap, sky.texture]) renderer.initTexture(t);
    const view = t => renderer.backend.get(t).texture.createView(), buffer = (size, usage, name) => D.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage, label: name });
    const S = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, fill = (data, name, more = 0) => { const b = buffer(data.byteLength, S | more, name); D.queue.writeBuffer(b, 0, data); return b; };
    this.fill = fill;

    const zones = new Uint8Array(Math.ceil(house.zoneMap.length / 4) * 4);
    zones.set(house.zoneMap);
    const probeZones = this.probeZones = zonesOfProbes(house);
    this.buffers = {
      list: fill(charts.list, 'texel list'), zones: fill(zones, 'zones'), owner: fill(charts.owner, 'chart of each texel'), probeZones: fill(probeZones, 'probe zones'),
      sum: buffer(charts.wide * charts.deep * 16, S, 'texel sums'), shown: buffer(charts.wide * charts.deep * 16, S | GPUBufferUsage.COPY_SRC, 'shown texels'),
      probeSum: buffer(this.probeCount * 96, S, 'probe sums'), probeShown: buffer(this.probeCount * 96, S | GPUBufferUsage.COPY_SRC, 'shown probes'),
      params: buffer(PARAM_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, 'parameters'), show: buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, 'show'), showProbes: buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, 'show probes'),
    };
    D.queue.writeBuffer(this.buffers.probeShown, 0, (() => { const f = new Float32Array(this.probeCount * 24); probeZones.forEach((k, i) => { for (let a = 0; a < 6; a++) f[i * 24 + a * 4 + 3] = k; }); return f; })());
    this.views = { light: view(this.lightMap), probes: view(this.probeMap), sky: view(sky.texture) };
    this.sampler = D.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat' });
    this.layout = layoutOf(charts, house);
    this.samples = 0; this.round = 0; this.at = 0; this.kind = 'probes'; this.chunk = { probes: 1024, texels: 32768 }; this.decay = 1; this.busy = false; this.version = 0; this.salt = 1;
  }

  // The programs compile at the same time, away from the page.
  async prepare() {
    const make = async (code, name) => {
      const module = this.device.createShaderModule({ code, label: name });
      for (const m of (await module.getCompilationInfo()).messages) if (m.type === 'error') throw new Error(`${name}, line ${m.lineNum}: ${m.message}\n${code.split('\n')[m.lineNum - 1]}`);
      return this.device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' }, label: name });
    };
    // The trees of the house and of each kind of furniture. A worker makes them.
    const trees = this.makeTrees();
    if (!compiled.has(this.device)) compiled.set(this.device, Promise.all([make(WGSL.TEXELS, 'trace texels'), make(WGSL.PROBES, 'trace probes'), make(WGSL.SHOW_TEXELS, 'show texels'), make(WGSL.SHOW_PROBES, 'show probes')]));
    const [texels, probes, showTexels, showProbes] = await compiled.get(this.device);
    await trees;
    this.grown = true;
    this.programs = { texels, probes, showTexels, showProbes };
    this.place();
    // Light from a file stays, but only if it is the light of this house with this furniture.
    if (this.loaded && this.loaded !== this.content()) this.restart();
    return this;
  }

  async makeTrees() {
    const lists = [this.charts.parts.concat(this.charts.extra).map(p => ({ position: p.points.slice(), surface: this.surfaces.of(p.mesh.material), charts: p.charts }))], keys = [];
    for (const o of this.objects) if (!this.shapes.has(o.key) && !keys.includes(o.key)) { keys.push(o.key); lists.push(partsOf(o.root, this.surfaces)); }
    if (!lists[0].some(p => p.position.length)) throw Error('Tracing needs solid house geometry.');
    const [fixed, ...shapes] = await treesInBackground(lists.map(l => (l.length ? l : null)));
    this.fixed = fixed;
    keys.forEach((key, i) => this.shapes.set(key, shapes[i]));
  }

  // One shape for the ray test: the solid meshes of a piece of furniture in its own space.
  shape(key, root) {
    if (!this.shapes.has(key)) {
      const parts = partsOf(root, this.surfaces);
      this.shapes.set(key, parts.length ? trianglesOf(parts) : null);
      this.grown = true;
    }
    return this.shapes.get(key);
  }

  // objects is a list of { key, root, lamps }. key names the shape, so equal pieces share it.
  setObjects(objects) { this.objects = objects; if (this.programs) { this.place(); this.restart(); } }

  // What the light depends on: the shapes, the places, the colors and the lamps.
  // The order in which a person changed things does not matter, only the result.
  content() {
    const color = m => m.userData.light?.albedo ?? m.color.toArray(), letters = text => [...text].map(c => c.charCodeAt(0));
    return mark([this.fixed.count, ...this.sun.light, this.sky.power], this.charts.parts.concat(this.charts.extra).flatMap(p => color(p.mesh.material)), this.charts.lamps.flatMap(lampRow), this.objects.flatMap(o => [...letters(o.key), this.shapes.get(o.key)?.count ?? 0, ...o.root.matrixWorld.elements, ...(o.lamps ?? []).flatMap(lampRow)]));
  }

  // Shows the light of a file. Returns false when the file is for a different house.
  async load(file) {
    const got = await unpackLight(file, this), D = this.device, B = this.buffers;
    if (!got) return false;
    const { wide, deep } = this.charts, [x, y, z] = this.house.probeGrid.size;
    for (let i = 0; i < got.light.length; i += 4) got.light[i + 3] = got.light[i] + got.light[i + 1] + got.light[i + 2] > 0 ? 1 : 0;
    for (let i = 0; i < got.probes.length; i += 4) got.probes[i + 3] = this.probeZones[i / 24 | 0];
    D.queue.writeBuffer(B.shown, 0, got.light); D.queue.writeBuffer(B.probeShown, 0, got.probes);
    const write = (t, data, w, h) => D.queue.writeTexture({ texture: this.renderer.backend.get(t).texture }, halves(data), { bytesPerRow: w * 8 }, [w, h]);
    write(this.lightMap, got.light, wide, deep); write(this.probeMap, got.probes, x * 6, y * z);
    this.loaded = got.content; this.round = SETTLE; this.samples = ENOUGH; this.done = this.blend = true; this.near = null; this.version++;
    if (this.programs && this.loaded !== this.content()) this.restart();
    return true;
  }

  // The present light as a file. In white rooms the light goes to and fro many times. So the work starts again two times
  // from its own result, or the last few percent are missing.
  async save() {
    await this.run(Infinity);
    for (let i = 0; i < 2; i++) { this.restart(); await this.run(Infinity); }
    return packLight({ layout: this.layout, content: this.content(), charts: this.charts, light: await this.read(this.buffers.shown), probes: await this.read(this.buffers.probeShown) });
  }

  async read(buffer) {
    const D = this.device, copy = D.createBuffer({ size: buffer.size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), encoder = D.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, copy, 0, buffer.size);
    D.queue.submit([encoder.finish()]);
    await copy.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(copy.getMappedRange().slice(0));
    copy.destroy();
    return out;
  }

  // Writes the trees, the tables and the places of the furniture.
  place() {
    const D = this.device, B = this.buffers, live = [];
    for (const o of this.objects) { const shape = this.shape(o.key, o.root); if (shape) live.push({ ...o, shape }); }
    const count = [...new Set(live.map(o => o.shape))];
    if (this.grown || !B.nodes || live.length > this.objectCapacity) {
      // The house is at the start, then each shape. The numbers in a tree change to its place in the buffer.
      const shapes = [...this.shapes.values()].filter(Boolean), nodes = this.fixed.nodes.length + shapes.reduce((s, k) => s + k.nodes.length, 0), tris = this.fixed.tris.length + shapes.reduce((s, k) => s + k.tris.length, 0);
      this.objectCapacity = Math.max(1024, live.length);
      const nodeWords = nodes + 16 * this.objectCapacity;
      if (Math.max(nodeWords, tris) * 4 > D.limits.maxStorageBufferBindingSize) throw Error('Tracing exceeds GPU memory per buffer. Reduce mesh detail.');
      const n = new Float32Array(nodeWords), t = new Float32Array(tris), ints = new Uint32Array(n.buffer);
      n.set(this.fixed.nodes); t.set(this.fixed.tris);
      let no = this.fixed.nodes.length, to = this.fixed.tris.length;
      for (const k of shapes) {
        n.set(k.nodes, no); t.set(k.tris, to);
        for (let i = no; i < no + k.nodes.length; i += 8) ints[i + 3] += ints[i + 7] ? to / 12 : no / 8;
        k.root = no / 8;
        no += k.nodes.length; to += k.tris.length;
      }
      this.objectRoot = no / 8;
      B.nodes?.destroy(); B.tris?.destroy();
      B.nodes = this.fill(n, 'tree nodes'); B.tris = this.fill(t, 'triangles');
      this.grown = false;
    }
    // The tree over the pieces of furniture.
    const boxes = new Float32Array(live.length * 6), box = new THREE.Box3();
    live.forEach((o, i) => { o.root.updateMatrixWorld(true); const f = o.shape.nodes; box.min.set(f[0], f[1], f[2]); box.max.set(f[4], f[5], f[6]); box.applyMatrix4(o.root.matrixWorld); boxes.set([...box.min, ...box.max], i * 6); });
    const top = live.length ? buildTree(boxes, 1) : { nodes: new Float32Array(8), order: [] };
    D.queue.writeBuffer(B.nodes, this.objectRoot * 32, top.nodes);
    const rows = [], word = new Float32Array(1), bits = new Uint32Array(word.buffer), m = new THREE.Matrix4(), v = new THREE.Vector3(), lamps = [...this.charts.lamps];
    for (const i of top.order) { const o = live[i]; m.copy(o.root.matrixWorld).invert(); const e = m.elements; bits[0] = o.shape.root; rows.push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], word[0], 0, 0, 0); }
    for (const o of this.objects) for (const l of o.lamps ?? []) lamps.push({ ...l, at: v.copy(l.at).applyMatrix4(o.root.matrixWorld).clone(), side: l.side?.clone().transformDirection(o.root.matrixWorld).multiplyScalar(l.side.length()), down: l.down?.clone().transformDirection(o.root.matrixWorld) });
    const surfaces = this.surfaces.table(), tables = [this.charts.table, surfaces, lamps.flatMap(lampRow), this.windows, rows], starts = [];
    let size = 0;
    for (const t of tables) { starts.push(size / 4); size += t.length; }
    if (!B.tab || B.tab.size < size * 4) { B.tab?.destroy(); B.tab = D.createBuffer({ size: size * 4 + 65536, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, label: 'tables' }); }
    this.lastTables = new Float32Array(tables.flat());
    D.queue.writeBuffer(B.tab, 0, this.lastTables);
    this.starts = { charts: starts[0], surfaces: starts[1], lamps: starts[2], lampCount: lamps.length, portals: starts[3], portalCount: this.windows.length / 16, objects: starts[4], objectCount: rows.length / 16 };
    this.stats = { triangles: this.fixed.count + count.reduce((s, k) => s + k.count, 0), objects: live.length, lamps: lamps.length, windows: this.windows.length / 16, charts: this.charts.count, texels: this.charts.list.length / 2, map: `${this.charts.wide} x ${this.charts.deep}`, inch: +(this.charts.texel / FOOT * 12).toFixed(2) };
    this.bind();
  }

  bind() {
    const D = this.device, B = this.buffers, b = (binding, resource) => ({ binding, resource: resource.usage !== undefined ? { buffer: resource } : resource });
    const trace = (program, sum) => D.createBindGroup({ layout: program.getBindGroupLayout(0), entries: [b(0, B.params), b(1, B.nodes), b(2, B.tris), b(3, B.tab), b(4, B.list), b(5, B.zones), b(6, sum), b(7, B.probeShown), b(8, this.views.light), b(9, this.sampler), b(10, this.views.sky)].filter(e => program !== this.programs.probes || e.binding !== 4) });
    const show = (program, params, sum, owner, shown, target) => D.createBindGroup({ layout: program.getBindGroupLayout(0), entries: [b(0, params), b(1, sum), b(2, owner), b(3, shown), b(4, target)] });
    this.groups = { texels: trace(this.programs.texels, B.sum), probes: trace(this.programs.probes, B.probeSum), showTexels: show(this.programs.showTexels, B.show, B.sum, B.owner, B.shown, this.views.light), showProbes: show(this.programs.showProbes, B.showProbes, B.probeSum, B.probeZones, B.probeShown, this.views.probes) };
  }

  // Starts the sums again. The old light stays until the new light is good. hard also starts the bounces again.
  restart(hard = false) {
    this.clear = true;
    this.samples = 0; this.at = 0; this.range = 0; this.kind = 'probes'; this.done = false;
    if (hard) this.round = 0;
    this.salt = (this.salt * 31 + 7) >>> 0;
  }

  // While an item moves, only its room and the rooms beside it get new light, and new light counts more than old light.
  // rooms is a list of zone numbers, or null when the movement ends.
  follow(rooms) {
    if (!rooms) { if (this.near) { this.near = null; this.range = 0; this.restart(); } return; }
    if (!this.near) { this.clear = true; this.samples = 0; this.at = 0; this.kind = 'probes'; }
    this.done = false;
    const near = [...new Set(rooms)].sort((a, b) => a - b).map(z => this.charts.zones.get(z)).filter(Boolean);
    // In a different room, the work starts at the first part of its list.
    if (String(near) !== String(this.near)) { this.range = 0; if (this.kind === 'texels') this.at = 0; }
    this.near = near;
    if (this.programs) this.place();
  }

  dispose() {
    this.done = true;
    this.programs = null;
    for (const b of Object.values(this.buffers)) b.destroy();
    this.lightMap.dispose(); this.probeMap.dispose();
  }

  // Runs one part of the work. Returns a promise that ends when the graphics card has done it.
  part(share = 1) {
    const D = this.device, B = this.buffers, { kind } = this, count = kind === 'probes' ? 8 : 1;
    // The parts of the list of points, one after the other.
    const parts = kind === 'probes' ? [[0, this.probeCount]] : this.near?.length ? this.near : [[0, this.charts.list.length / 2]], [low, total] = parts[this.range = Math.min(this.range ?? 0, parts.length - 1)];
    if (this.at < low || this.at >= total) this.at = low;
    const size = Math.max(256, Math.floor(this.chunk[kind] * share / 64) * 64), first = this.at, last = Math.min(total, first + size), encoder = D.createCommandEncoder();
    if (this.clear) { encoder.clearBuffer(B.sum); encoder.clearBuffer(B.probeSum); this.clear = false; }
    const data = new ArrayBuffer(PARAM_BYTES), u = new Uint32Array(data), f = new Float32Array(data), s = this.starts;
    const { zoneGrid: grid, probeGrid: PROBES } = this.house;
    u.set([first, last, this.samples * count, count, s.charts, s.surfaces, s.lamps, s.lampCount, s.portals, s.portalCount, s.objects, this.objectRoot, s.objectCount, this.salt]);
    f.set([this.charts.wide, this.charts.deep, ...this.sun.to, this.sky.power, ...this.sun.light, this.sky.turn, PROBES.low[0], PROBES.low[1], PROBES.low[2], PROBES.step], 14);
    u.set(PROBES.size, 28); f[31] = this.near ? 0.9 : 1;
    f.set([grid.x, grid.y, grid.step, grid.minZ], 32);
    u.set([grid.wide, grid.deep, grid.cuts.length], 36);
    f[39] = grid.maxZ; f.set(grid.cuts, 40);
    D.queue.writeBuffer(B.params, 0, data);
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.programs[kind]);
    pass.setBindGroup(0, this.groups[kind]);
    pass.dispatchWorkgroups(Math.ceil((last - first) / (kind === 'probes' ? 16 : 64)));
    pass.end();
    this.at = last;
    if (last === total) {
      this.at = 0;
      if (this.range + 1 < parts.length) this.range++;
      else if (kind === 'probes') { this.range = 0; this.kind = 'texels'; }
      else { this.range = 0; this.kind = 'probes'; this.samples++; this.show(encoder); }
    }
    D.queue.submit([encoder.finish()]);
    return D.queue.onSubmittedWorkDone();
  }

  // Makes the result visible to the materials.
  show(encoder) {
    const settling = this.round < SETTLE, D = this.device, B = this.buffers;
    if (!settling && this.samples > 24 && this.samples % 4) return;
    // While the light is new, the old light fades out over some rounds, so there is no flash.
    const part = settling ? 1 : this.near ? 0.25 : this.blend ? Math.min(1, this.samples / 20) ** 1.5 : 1;
    const w = new ArrayBuffer(16);
    new Uint32Array(w).set([this.charts.wide, this.charts.deep]);
    new Float32Array(w).set([part, this.near ? Math.min(this.samples, 9) : this.samples], 2);
    D.queue.writeBuffer(B.show, 0, w);
    const q = new ArrayBuffer(16);
    new Uint32Array(q).set(this.house.probeGrid.size);
    new Float32Array(q)[3] = part;
    D.queue.writeBuffer(B.showProbes, 0, q);
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.programs.showProbes); pass.setBindGroup(0, this.groups.showProbes); pass.dispatchWorkgroups(Math.ceil(this.probeCount / 16));
    pass.setPipeline(this.programs.showTexels); pass.setBindGroup(0, this.groups.showTexels); pass.dispatchWorkgroups(Math.ceil(this.charts.wide / 8), Math.ceil(this.charts.deep / 8));
    pass.end();
    this.version++;
    if (settling) { this.round++; this.samples = 0; this.clear = true; this.blend = false; }
    else { if (this.samples >= 20) this.blend = true; if (this.near) this.blend = true; else if (this.samples >= ENOUGH) this.done = true; }
  }

  // The mean light of each zone: red, green and blue. The exposure uses it.
  async meter() {
    return meanOfZones(await this.read(this.buffers.probeShown), this.house, this.probeZones);
  }

  // Works for about ms milliseconds of the graphics card, between two pictures. Returns true while there is work.
  step(ms) {
    if (this.done || !this.programs) return false;
    if (this.busy) return true;
    this.busy = true;
    const { kind } = this, start = performance.now(), size = this.chunk[kind];
    this.part().then(() => {
      const took = Math.max(0.3, performance.now() - start);
      this.chunk[kind] = Math.min(kind === 'probes' ? 4096 : 1 << 20, Math.max(kind === 'probes' ? 128 : 4096, size * Math.min(2, Math.max(0.4, ms / took))));
      this.busy = false;
    });
    return true;
  }

  // Works without pictures, for the start and for the checks.
  async run(samples) {
    while (this.busy) await new Promise(done => setTimeout(done, 2));
    this.busy = true;
    while (!this.done && (this.round < SETTLE || this.samples < samples)) {
      const { kind } = this, start = performance.now(), size = this.chunk[kind];
      await this.part();
      this.chunk[kind] = Math.min(1 << 20, Math.max(256, size * Math.min(2, Math.max(0.5, 60 / Math.max(1, performance.now() - start)))));
    }
    this.busy = false;
  }
}

// A door that fades near the eye is as solid for the light as before.
const partsOf = (root, surfaces) => {
  const parts = [];
  root.updateMatrixWorld(true);
  root.traverse(o => { const material = o.userData.solid ?? o.material; if (o.isMesh && solid(material)) parts.push({ position: pointsOf(o, root), surface: surfaces.of(material) }); });
  return parts;
};
const layoutOf = (charts, house) => {
  const grid = house.zoneGrid, probes = house.probeGrid, dims = [charts.wide, charts.deep, charts.list.length];
  return mark(charts.table, dims, house.zoneMap, [grid.x, grid.y, grid.step, grid.wide, grid.deep, grid.minZ, grid.maxZ, ...grid.cuts, ...probes.low, probes.step, ...probes.size]);
};
const zonesOfProbes = house => {
  const PROBES = house.probeGrid;
  const [x, y, z] = PROBES.size;
  return Uint32Array.from({ length: x * y * z }, (_, i) => house.zoneAt((PROBES.low[0] + i % x * PROBES.step) / FOOT, (-PROBES.low[2] + (Math.floor(i / x) % y) * PROBES.step) / FOOT, (PROBES.low[1] + Math.floor(i / x / y) * PROBES.step) / FOOT));
};
function meanOfZones(f, house, zones) {
  const out = house.zones.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < zones.length; i++) {
    if (!zones[i]) continue;
    const room = out[zones[i] - 1];
    // Each probe stores six RGBA samples, one per face.
    for (let offset = i * 24; offset < (i + 1) * 24; offset += 4)
      for (let k = 0; k < 3; k++) room[k] += f[offset + k];
    room[3] += 6;
  }
  return out.map(o => o.slice(0, 3).map(v => v / (o[3] || 1)));
}

// Without WebGPU there is no tracer. The light of the file stays as it is, also when the furniture moves.
export class StoredLight {
  constructor(renderer, house, { charts, surfaces }) {
    const [x, y, z] = house.probeGrid.size, table = (w, h) => { const t = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; return t; };
    Object.assign(this, { house, charts, probeCount: x * y * z, layout: layoutOf(charts, house), probeZones: zonesOfProbes(house), lightMap: table(charts.wide, charts.deep), probeMap: table(x * 6, y * z), version: 0, samples: ENOUGH, done: true, objects: [], surfaces, shapes: new Map() });
    this.fill(new Float32Array(charts.wide * charts.deep * 4), new Float32Array(this.probeCount * 24).fill(2.6));
  }
  fill(light, probes) {
    for (let i = 0; i < light.length; i += 4) light[i + 3] = light[i] + light[i + 1] + light[i + 2] > 0 ? 1 : 0;
    for (let i = 0; i < probes.length; i += 4) probes[i + 3] = this.probeZones[i / 24 | 0];
    this.values = probes;
    this.lightMap.image.data.set(halves(light)); this.probeMap.image.data.set(halves(probes));
    this.lightMap.needsUpdate = this.probeMap.needsUpdate = true;
    this.version++;
  }
  async load(file) { const got = await unpackLight(file, this); if (got) this.fill(got.light, got.probes); return !!got; }
  async meter() { return meanOfZones(this.values, this.house, this.probeZones); }
  async prepare() { await Tracer.prototype.makeTrees.call(this); return this; }
  async run() {}
  follow() {}
  // The trees are also for the pointer, so a new shape needs one here too.
  dispose() { this.lightMap.dispose(); this.probeMap.dispose(); }
  setObjects(objects) { this.objects = objects; if (this.fixed) for (const o of objects) Tracer.prototype.shape.call(this, o.key, o.root); }
  place() {} restart() {} step() { return false; }
}

// at: the middle. light: the strength in each color. r: the radius of a ball. side and wide: a flat lamp that shines down.
// cone: 1 shines to half a sphere, and more is a narrower light.
const lampRow = l => [...l.at, l.cone ?? 0, ...l.light, 0, ...(l.side ?? [0, 0, 0]), l.side ? 0 : l.r ?? 0.05, ...(l.down ?? [0, -1, 0]), l.wide ?? 0];
export { pointsOf, solid };
