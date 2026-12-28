// Input polygons give wall center lines in feet. Each shared segment has two room faces.
import { wallLine } from '../v001/house.js';

export const EPS = 0.001;
const compare = (a, b) => a[0] - b[0] || a[1] - b[1];
const fail = (where, message) => { throw new Error(`${where}: ${message}`); };

// Retain the source row for plan edits, including unnamed openings. Keep it out of V001.
const rows = new WeakMap();
export const openingRow = opening => rows.get(opening);

// Snap coordinates in sorted order so the room order cannot move a junction.
function axis(points, i) {
  const values = new Map();
  let last = -Infinity;
  for (const n of points.map(p => p[i]).sort((a, b) => a - b)) {
    if (n - last > EPS + 1e-10) last = n;
    values.set(n, last);
  }
  return values;
}

function segments(rooms) {
  const raw = rooms.flatMap(r => r.poly), x = axis(raw, 0), y = axis(raw, 1);
  const points = new Map(), edges = new Map();
  const paths = rooms.map(({ id, poly }) => {
    const path = poly.map(([u, v]) => {
      const p = [x.get(u), y.get(v)];
      points.set(String(p), p);
      return p;
    });
    const area = path.reduce((sum, [u,v], i) => {
      const next = path[(i + 1) % path.length];
      return sum + u * next[1] - v * next[0];
    }, 0);
    if (!area) fail(id, 'room has zero area');
    return { id, path, winding: Math.sign(area) };
  });

  for (const { id, path, winding } of paths) for (let i = 0; i < path.length; ++i) {
    let a = path[i], b = path[(i + 1) % path.length], inside = winding;
    if (compare(a, b) > 0) { [a, b] = [b, a]; inside *= -1; }
    if (!compare(a, b)) fail(id, 'room has a zero length edge');
    const dx = b[0] - a[0], dy = b[1] - a[1], tolerance = EPS * Math.hypot(dx, dy);
    // Split at all vertices on the line, including T junctions and partial shared edges.
    const cuts = [];
    for (const p of points.values()) {
      if (p[0] < a[0] || p[0] > b[0] || p[1] < Math.min(a[1], b[1]) || p[1] > Math.max(a[1], b[1])) continue;
      if (Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) <= tolerance) cuts.push(p);
    }
    cuts.sort(compare);
    for (let j = 1; j < cuts.length; ++j) {
      const p = cuts[j-1], q = cuts[j], key = p + '/' + q;
      if (!edges.has(key)) edges.set(key, { a:p, b:q, faces:new Map() });
      const { faces } = edges.get(key);
      if (faces.has(id) || [...faces.values()].includes(inside)) fail(id, 'overlapping edge with ' + [...faces.keys()].join(', '));
      faces.set(id, inside); // +1 means the room is left of a -> b.
    }
  }
  return [...edges.values()].sort((u,v) => compare(u.a,v.a) || compare(u.b,v.b));
}

function side(edge, room) {
  const { normal:[x,y] } = wallLine(edge), inside = edge.faces.get(room);
  return Math.abs(y) >= Math.abs(x) ? (y * inside > 0 ? 'front' : 'back') : (x * inside > 0 ? 'left' : 'right');
}

function opening(item, edge, feet, where, height) {
  const { k, at, from, gap, between:[first] } = item;
  function read(field, fallback) {
    const value = item[field] === undefined ? fallback : item[field];
    try { const n = feet(value); if (Number.isFinite(n)) return n; } catch { /* report the field below */ }
    fail(where, 'invalid ' + field);
  }
  const width = read('wide', k === 'door' ? 3 : 4), sill = read('sill', k === 'window' ? 2 : 0);
  const head = read('head', k === 'window' ? 7 : k === 'door' ? 6 + 8/12 : 8);
  const { length, straight } = wallLine(edge);
  if (width <= 0 || width > length + EPS) fail(where, 'width does not fit the wall, wall length '+length.toFixed(3)+' ft');
  if (sill < 0 || head <= sill || head > height + 0.5) fail(where, 'invalid sill or head height');
  let center = length / 2;
  if (from !== undefined || gap !== undefined) {
    if (!['left','right'].includes(from) || at !== undefined) fail(where, "use from 'left' or 'right' with gap, or use at");
    const offset = read('gap', 0);
    if (offset < 0) fail(where, 'gap must be nonnegative');
    // Stand inside the first room looking at the wall. Left is the high end for a left face.
    const high = (from === 'left') === (edge.faces.get(first) > 0);
    center = high ? length - offset - width / 2 : offset + width / 2;
  } else if (at !== undefined && at !== 'center') center = read('at');
  if (center - width / 2 < -EPS || center + width / 2 > length + EPS) fail(where, 'opening extends beyond the wall, wall length '+length.toFixed(3)+' ft');
  // V001 uses absolute coordinates on axis-aligned walls and local distances elsewhere.
  const base = straight ? (edge.a[0] === edge.b[0] ? edge.a[1] : edge.a[0]) : 0;
  const lo = base + Math.max(0, center - width / 2), hi = base + Math.min(length, center + width / 2);
  const result = { k, at:[lo,hi], sill, head };
  if (item.scarePoints !== undefined) result.scarePoints = structuredClone(item.scarePoints);
  if (item.id !== undefined) result.id = item.id;
  if (k === 'opening' && item.style !== undefined) fail(where, 'remove style for an unglazed opening');
  if (k === 'window') result.style = item.style ?? 'double';
  if (k === 'door') {
    if (width < 1.99 || width > 3.6) fail(where, 'single door width must be 1.99 to 3.6 feet');
    // Interior doors swing into the second room. Entry doors swing into the house.
    const inward = edge.faces.get(first) * (edge.faces.size === 1 ? 1 : -1);
    const swing = edge.a[0] === edge.b[0] ? (inward > 0 ? '-x' : '+x') : (inward > 0 ? '+y' : '-y');
    const { style = 'six', hinge = 'lo', into = swing, auto = item.open === undefined ? 92 : 0, open = 0 } = item;
    if (!['lo','hi'].includes(hinge) || !['+x','-x','+y','-y'].includes(into)) fail(where, 'invalid hinge or into');
    if (![auto,open].every(n => Number.isFinite(n) && n >= 0 && n <= 180) || (auto && open)) fail(where, 'use either auto or open in degrees');
    Object.assign(result, { style, hinge, into, auto, open });
  }
  if (result.style !== undefined && (typeof result.style !== 'string' || !result.style.trim())) fail(where, 'invalid style');
  return result;
}

export function buildWalls(level, source, links, feet) {
  const edges = segments(level.rooms), ids = new Set(), labels = new Set();
  const rooms = new Set(level.rooms.map(r => r.id));
  const open = source.open ?? [], openings = source.openings ?? [];
  if (!Array.isArray(open) || !Array.isArray(openings)) fail(level.id, 'open and openings must be lists');
  function find(pair, where, outside) {
    if (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1] || !rooms.has(pair[0]) ||
      !(rooms.has(pair[1]) || (outside && pair[1] === 'out'))) fail(where, 'invalid room pair ' + pair);
    const [a,b] = pair;
    const found = edges.filter(e => e.faces.has(a) && (b === 'out' ? e.faces.size === 1 : e.faces.has(b)));
    if (!found.length) fail(where, 'no common wall for ' + pair);
    return found;
  }
  const connect = ([a,b]) => {
    if (b !== 'out' && !links.some(pair => pair.includes(a) && pair.includes(b))) links.push([a,b]);
  };
  open.forEach((pair, i) => {
    const where = `${level.id}.open[${i}]`;
    for (const e of find(pair, where, false)) {
      if (e.omit) fail(where, 'duplicate open edge');
      e.omit = true;
    }
    connect(pair);
  });
  const walls = [];
  for (const edge of edges) {
    if (edge.omit) continue;
    const room = [...edge.faces.keys()].sort()[0];
    const stem = 'w-' + room.slice(0,64) + '-' + side(edge, room);
    let id = stem;
    for (let i = 2; ids.has(id); i++) id = stem + '-' + i;
    ids.add(id);
    const wall = edge.wall = { id, a:edge.a, b:edge.b, open:[] };
    if (edge.faces.size === 1) {
      wall.ext = true;
      wall.outer = -edge.faces.get(room);
      if (source.skin !== undefined) wall.skin = source.skin;
    }
    walls.push(wall);
  }
  openings.forEach((item, i) => {
    const where = `${level.id}.openings[${i}]` + (item?.id ? ' ' + item.id : '');
    if (!['door','window','opening'].includes(item?.k)) fail(where, 'invalid opening kind');
    if (item.id !== undefined) {
      if (typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(item.id) || labels.has(item.id)) fail(where, 'invalid or duplicate opening ID');
      labels.add(item.id);
    }
    const pair = item.between;
    let candidates = find(pair, where, true);
    if (item.side !== undefined) candidates = candidates.filter(e => side(e, pair[0]) === item.side);
    if (!candidates.length) fail(where, 'no matching side for ' + pair);
    // Number the matching edges in coordinate order, independent of the winding of the polygon.
    if (item.segment !== undefined) {
      if (!Number.isInteger(item.segment) || item.segment < 1 || item.segment > candidates.length)
        fail(where,'invalid wall segment, choose 1 to '+candidates.length);
      candidates = [candidates[item.segment-1]];
    }
    if (candidates.length > 1) fail(where, 'ambiguous wall for ' + pair + ', specify a unique side or segment ' +
      candidates.map((e,j)=>(j+1)+' ['+e.a+'] to ['+e.b+']').join(', '));
    const edge = candidates[0];
    if (edge.omit) fail(where, 'wall was omitted by open');
    const o = opening(item, edge, feet, where, level.top - level.z);
    rows.set(o, i);
    const { open } = edge.wall;
    if (open.some(q => q.at[0] < o.at[1] && q.at[1] > o.at[0] && q.sill < o.head && q.head > o.sill)) fail(where, 'overlapping openings');
    open.push(o);
    // V001 Walker.touch ignores obstacles no higher than STEP * .8 at the feet.
    // A kitchen pass-through can share a wall with a separate, usable doorway.
    if ((o.k === 'opening' || o.auto || o.open) && o.sill <= 1.05 * .8 && o.head >= 5.6) connect(pair);
  });
  return walls;
}

// V001 draws the wall below a raised opening, but its default passage colliders
// only cover the head and sides. Add the missing span in both Studio walkers.
export function addSillColliders(house, blocks) {
  for (const level of house.levels) for (const wall of level.walls) {
    if (wall.passable || !wall.open?.some(o => o.sill > 0 && o.k !== 'window')) continue;
    const line = wallLine(wall);
    // Only the lowest passage at each point needs a sill. A transom must
    // leave the usable doorway beneath it clear, even when widths differ.
    const gaps = line.openings.filter(o => o.k === 'opening' || o.k === 'door' && (o.auto || o.open));
    const cuts = gaps.flatMap(o => [o.from, o.to]).sort((a,b) => a-b);
    for (let i=1; i<cuts.length; i++) {
      const from=cuts[i-1], to=cuts[i];
      if (from === to) continue;
      let sill = Infinity;
      for (const o of gaps) if (o.from < to && o.to > from) sill = Math.min(sill,o.sill);
      if (sill > 0 && Number.isFinite(sill))
        blocks.push({a:line.at(from), b:line.at(to), z0:level.z, z1:level.z+sill, r:house.wallThickness/2});
    }
  }
}
