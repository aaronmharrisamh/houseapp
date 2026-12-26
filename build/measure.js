import { bounds } from '../layout/shell.js';
import { EPS } from '../layout/walls.js';
import { wallLine } from '../v001/house.js';

// The footprint follows the wall center lines. Subtract floor holes irrespective of winding.
function footprint(room) {
  let area = 0, mx = 0, my = 0;
  for (const poly of [room.poly, ...room.floorHoles ?? []]) {
    let twice = 0, sx = 0, sy = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x,y] = poly[i], [u,v] = poly[(i + 1) % poly.length];
      const cross = x*v - y*u;
      twice += cross;
      sx += (x+u)*cross;
      sy += (y+v)*cross;
    }
    const sign = Math.sign(twice) * (poly === room.poly ? 1 : -1);
    area += sign * twice / 2;
    mx += sign * sx / 6;
    my += sign * sy / 6;
  }
  if (!(area > 0)) throw Error(room.id + ' has no usable floor area.');
  return { area, center:[mx/area, my/area] };
}

// A V001 wall may extend past the room or follow several adjoining edges.
function runs(room, wall) {
  const { length, normal:[nx,ny], openings } = wallLine(wall);
  const points = room.poly.map(([x,y]) => {
    x -= wall.a[0];
    y -= wall.a[1];
    return Math.abs(x*nx + y*ny) <= EPS ? x*ny - y*nx : null;
  });
  const spans = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i+1) % points.length];
    if (a === null || b === null) continue;
    const lo = Math.max(0, Math.min(a,b)), hi = Math.min(length, Math.max(a,b));
    if (hi > lo + EPS) spans.push([lo,hi]);
  }
  if (!spans.length) return;
  const merged = [];
  for (const span of spans.sort((a,b) => a[0] - b[0])) {
    const prev = merged.at(-1);
    if (prev && span[0] <= prev[1] + EPS) prev[1] = Math.max(prev[1], span[1]);
    else merged.push(span);
  }
  const result = { id:wall.id, length:0, free:[] };
  openings.sort((a,b) => a.from - b.from);
  for (const [lo,hi] of merged) {
    result.length += hi - lo;
    let cursor = lo;
    for (const { from,to } of openings) {
      if (from >= hi) break;
      if (from > cursor + EPS) result.free.push(from - cursor);
      cursor = Math.max(cursor, to); // Count a transom over a door only once.
    }
    if (hi > cursor + EPS) result.free.push(hi - cursor);
  }
  return result;
}

function center(data, id) {
  for (const level of data.model.levels) {
    const room = level.rooms.find(r => r.id === id);
    if (room) return [...footprint(room).center, level.z];
  }
  const group = data.groups.find(g => g.name === id);
  if (!group) throw Error('Unknown room or component ' + id);
  if (group.at) {
    const [x,y,z=0] = group.at;
    if ([x,y,z].every(Number.isFinite)) return [x,y,z];
  }
  if (!group.blocks.length) throw Error(id + ' needs a position or a collision block.');
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const { a,b,r,z0,z1 } of group.blocks) {
    for (let i = 0; i < 2; i++) {
      low[i] = Math.min(low[i], a[i]-r, b[i]-r);
      high[i] = Math.max(high[i], a[i]+r, b[i]+r);
    }
    low[2] = Math.min(low[2], z0);
    high[2] = Math.max(high[2], z1);
  }
  return low.map((x,i) => (x+high[i])/2);
}

// All lengths in feet. With two IDs return straight-line distance between centers.
export function measure(data, id, otherId) {
  if (otherId !== undefined) {
    const a = center(data, id), b = center(data, otherId);
    return Math.hypot(...a.map((x,i) => x-b[i]));
  }
  const { levels, wallThickness } = data.model, rooms = [];
  for (const level of levels) for (const room of level.rooms) {
    if (id !== undefined && id !== room.id) continue;
    const [x,y,u,v] = bounds(room.poly);
    const width = Math.max(0, u-x-wallThickness), depth = Math.max(0, v-y-wallThickness);
    const { area } = footprint(room);
    const volume = area * (room.ceilingHeight ?? level.ceiling);
    const walls = level.walls.map(w => runs(room,w)).filter(Boolean);
    const result = { id:room.id, width, depth, area, volume, walls };
    if (id !== undefined) return result;
    rooms.push(result);
  }
  if (id !== undefined) throw Error('Unknown room ' + id);
  return rooms;
}
