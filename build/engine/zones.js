// Lighting is prepared for one active house. Keep a snapshot on each house so
// an old lookup, readback or pending shader build never sees another plan.
import { FOOT } from './kit.js';

// In feet the grid axes are x, y, z. World metres are x, z, -y.
// Keep both texture dimensions within WebGPU's baseline 8192 pixels.
// Centre the samples inside the building instead of at the walls.
function probes(width, depth, height, x, y, z) {
  for (let spacing = 1.5; ; spacing *= 1.05) {
    const size = [width, depth, height].map(n => Math.max(1, Math.ceil(n / spacing)));
    const [nx, ny, nz] = size;
    if (nx * 6 > 8192 || ny * nz > 8192 || nx * ny * nz > 65536) continue;
    const [dx, dy, dz] = [width, depth, height].map((n, i) => (n - (size[i] - 1) * spacing) / 2);
    return { size, step: spacing * FOOT, low: [(x + dx) * FOOT, (z + dz) * FOOT, -(y + dy) * FOOT] };
  }
}

// Rasterize intervals at row centres. This is equivalent to inside() but avoids
// testing every polygon at every pixel, including for large multi-storey plans.
function paint(map, grid, poly, layer, zone) {
  const { wide, deep, x, y, step } = grid;
  const row = v => Math.max(0, Math.min(deep, Math.ceil((v - y) / step - .5)));
  const col = v => Math.max(0, Math.min(wide, Math.ceil((v - x) / step - .5)));
  const ys = poly.map(p => p[1]), end = row(Math.max(...ys));
  for (let j = row(Math.min(...ys)); j < end; j++) {
    const cy = y + (j + .5) * step, xs = [], start = (layer * deep + j) * wide;
    for (let a = poly.length - 1, b = 0; b < poly.length; a = b++) {
      const [ax, ay] = poly[a], [bx, by] = poly[b];
      if (ay > cy !== by > cy) xs.push(ax + (cy - ay) * (bx - ax) / (by - ay));
    }
    xs.sort((a,b) => a - b);
    for (let i = 1; i < xs.length; i += 2) map.fill(zone, start + col(xs[i - 1]), start + col(xs[i]));
  }
}

function plan(house) {
  let left = Infinity, front = Infinity, right = -Infinity, back = -Infinity;
  const rooms = house.zones.map((room, i) => {
    for (const [x, y] of room.poly) {
      left = Math.min(left, x); right = Math.max(right, x);
      front = Math.min(front, y); back = Math.max(back, y);
    }
    const { level } = room, base = level.z;
    const top = Math.max(base + (room.ceilingHeight ?? level.ceiling), ...(room.ceilSlope?.z ?? []), ...(room.ceilMore ?? []).map(c => base + c.height));
    return { room, zone: i + 1, base, top };
  }).sort((a, b) => a.base - b.base || b.zone - a.zone);
  const minZ = rooms[0].base - .05, maxZ = Math.max(...rooms.map(r => r.top)) + .05;
  const width = right - left, depth = back - front;
  if (![width, depth, maxZ - minZ].every(n => Number.isFinite(n) && n > 0)) throw Error('Lighting requires finite room bounds and positive height.');

  // A floor always starts a layer. Tall rooms continue into unoccupied areas
  // above them. Add ceiling cuts where available within the 64-layer budget.
  const heights = new Set(rooms.map(r => r.base - .05));
  for (const { top } of rooms) if (heights.size < 64 && top + .05 < maxZ) heights.add(top + .05);
  const layers = [...heights].sort((a, b) => a - b), count = layers.length;
  const step = Math.max(.2, (width + 2) / 8191, (depth + 2) / (Math.floor(8192 / count) - 1), Math.sqrt((width + 2) * (depth + 2) * count / 4e6));
  const wide = Math.ceil((width + 2) / step), deep = Math.ceil((depth + 2) / step);
  const grid = { x: left - 1, y: front - 1, minZ, maxZ, wide, deep, step, cuts: layers.slice(1) };
  const map = new Uint8Array(wide * deep * count);
  for (const [layer, z] of layers.entries()) {
    for (const { room, zone, base, top } of rooms) {
      if (base - .05 > z) break;
      if (z < top + .05) paint(map, grid, room.poly, layer, zone);
      // Carry a stair opening across the slab between levels. Above the
      // landing the upper room owns the air, including over the floor hole.
      else if (room.ceilingHoles) {
        const next = house.levels.find(l => l.z > base && l.z - .05 <= z);
        if (!next) for (const hole of room.ceilingHoles) paint(map, grid, hole, layer, zone);
      }
    }
  }
  return { map, grid, probes: probes(width, depth, maxZ - minZ, left, front, minZ) };
}

export function addZones(house) {
  const open = house.rooms.filter(r => !r.closed);
  house.zones = [...open, ...house.rooms.filter(r => r.closet && r.closed)];
  if (!house.zones.length || house.zones.length > 255) throw Error('Lighting requires 1 to 255 room and closet zones.');
  const { grid, map, probes } = plan(house);
  house.zoneGrid = grid;
  house.probeGrid = probes;
  house.zoneMap = map;
  const { x, y, step, wide, deep, minZ, maxZ, cuts } = grid;
  house.zoneAt = (px, py, pz) => {
    const i = Math.floor((px - x) / step), j = Math.floor((py - y) / step);
    if (i < 0 || j < 0 || i >= wide || j >= deep || pz < minZ || pz > maxZ) return 0;
    let layer = 0;
    while (layer < cuts.length && pz >= cuts[layer]) layer++;
    return map[(layer * deep + j) * wide + i];
  };
  return house;
}
