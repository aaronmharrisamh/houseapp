// The fixed structure from the selected house: walls, openings, floors, ceilings, doors, windows and stairs.
import { Matrix4 } from 'three';
import { Kit, rect, toWorld } from './kit.js';
import { wallLine } from './house.js';

const CASING = 0.24;            // the width of the trim around an opening

export function buildStructure(house, M) {
  const t = house.wallThickness, doors = [];
  const groups = house.levels.map(level => {
    const kit = new Kit();
    for (const wall of level.walls) if (!wall.kind) buildWall(kit, house, level, wall, t, M, doors);
    for (const room of level.rooms) {
      kit.flat(M[room.floor], room.poly, level.z + 0.01, true, room.floorHoles);
      if (room.noCeiling) continue;
      const ceiling = M[room.ceilingMaterial ?? 'ceiling'];
      const height = room.ceilingHeight ?? level.ceiling;
      kit.flat(ceiling, room.ceilPoly ?? room.poly, level.z + height, false, room.ceilingHoles);
      if (room.ceilSlope) {
        const { x, y, z } = room.ceilSlope;
        kit.at(0, 0, 0, 90, () => kit.profile(ceiling, [[y[0], z[0]], [y[1], z[1]], [y[1], z[1] + 0.1], [y[0], z[0] + 0.1]], [-x[1], -x[0]]));
      }
      for (const part of room.ceilMore ?? []) kit.flat(ceiling, part.poly, level.z + part.height, false);
    }
    return kit.build(level.id);
  });
  const stairs = new Kit();
  buildStairs(stairs, house, M);
  return { groups: [...groups, stairs.build('stairs'), ...doors.map(d => d.group)], doors, colliders: findColliders(house) };
}

// ---- Walls -------------------------------------------------------------

function buildWall(kit, house, level, wall, t, M, doors) {
  const line = wallLine(wall), { length, openings, normal } = line;
  const [bottom, topA, topB = topA] = wall.z ?? [level.z, level.top];
  // Straight walls go half a thickness past each end, so that corners are full.
  const past = line.straight ? t / 2 : 0.04;
  const holes = openings.map(o => ({ ...o, z0: level.z + o.sill, z1: level.z + o.head }));
  // The room at each side of the wall: 1 is the left side, -1 is the right side.
  const roomBeside = (s, side) => {
    const [x, y] = line.at(s);
    return house.roomAt(level, x + normal[0] * side * 0.6, y + normal[1] * side * 0.6);
  };

  const skin = wall.ext && !wall.party;
  const outer = wall.outer ?? (roomBeside(length / 2, 1) ? -1 : 1);
  const face = (side, depth) => side > 0 ? [t / 2, t / 2 + depth] : [-t / 2 - depth, -t / 2];
  const painted = level.rooms.some(room => room.wallMaterial);

  // Build one solid section between openings. Each room can finish its own face of a shared wall.
  function section(from, to, base, top, slope = 0) {
    const slab = (material, a, b, depth) => {
      if (slope) kit.profile(material, [[a, base], [b, base], [b, top + slope * b], [a, top + slope * a]], depth);
      else kit.box(material, [a, b], depth, [base, top]);
    };
    slab(M.wall, from, to, [-t / 2, t / 2]);
    if (skin && (!slope || wall.skin)) slab(M[wall.skin ?? 'siding'], from, to, face(outer, 0.12));
    if (!painted) return;
    for (const [a, b] of splitByRoom(from, to)) for (const side of [1, -1]) {
      if (skin && side === outer) continue;
      const material = roomBeside((a + b) / 2, side)?.wallMaterial;
      if (material) slab(M[material], a, b, face(side, 0.005));
    }
  }

  kit.at(...wall.a, 0, line.angle, () => {
    const cuts = [-past, ...holes.flatMap(o => [o.from, o.to]), length + past].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const s0 = cuts[i], s1 = cuts[i + 1], middle = (s0 + s1) / 2;
      if (s1 - s0 < 1e-4) continue;
      const here = holes.filter(o => middle > o.from && middle < o.to).sort((a, b) => a.z0 - b.z0);
      let z = bottom;
      for (const hole of here) {
        if (hole.z0 > z + 1e-4) section(s0, s1, z, hole.z0);
        z = Math.max(z, hole.z1);
      }
      if (topA > z || topB > z) section(s0, s1, z, topA, (topB - topA) / length);
    }

    for (const side of [1, -1]) {
      const y = depth => face(side, depth);
      // Baseboards and crown molding, only where there is a room to see them.
      const gaps = holes.filter(o => o.sill === 0).map(o => [o.from - CASING, o.to + CASING]).sort((a, b) => a[0] - b[0]);
      let s = -t / 2;
      for (const [from, to] of [...gaps, [length + t / 2, 0]]) {
        for (const [a, b] of splitByRoom(s, from)) {
          const room = roomBeside((a + b) / 2, side);
          if (!room || room.closed) continue;
          kit.box(M.trim, [a, b], y(0.05), [level.z, level.z + 0.3]);
          kit.box(M.trim, [a, b], y(0.03), [level.z + 0.3, level.z + 0.36]);
        }
        s = to;
      }
      for (const [a, b] of splitByRoom(-t / 2, length + t / 2)) {
        const room = roomBeside((a + b) / 2, side);
        if (!room?.crown) continue;
        const top = level.z + (room.ceilingHeight ?? level.ceiling);
        const steps = [[0.05, 0.42, 0.32], [0.12, 0.32, 0.2], [0.22, 0.2, 0.1], [0.3, 0.1, 0]];
        for (const [depth, low, high] of steps) kit.box(M.trim, [a, b], y(depth), [top - low, top - high]);
      }

      for (const o of holes) {
        const room = roomBeside((o.from + o.to) / 2, side);
        if (room) casing(kit, M, o, y, o.k === 'window');
        else if (skin) casing(kit, M, o, () => y(0.2), false);
      }
    }
    for (const o of holes) {
      const into = o.into === '+y' || o.into === '-x' ? 1 : -1;
      if (o.auto) doors.push(autoDoor(M, o, into, t, line, wall.id));
      else if (o.k === 'door') door(kit, M, o, into, t);
      else if (o.k === 'window') windowUnit(kit, M, o);
    }
  });

  // Cuts a length where the room beside the wall can change.
  function* splitByRoom(from, to) {
    const n = Math.max(1, Math.round((to - from) / 0.5));
    let start = from, old = null;
    for (let i = 0; i < n; i++) {
      const s = from + (to - from) * (i + 0.5) / n;
      const key = [1, -1].map(side => roomBeside(s, side)?.id).join();
      if (old !== null && key !== old) { const cut = from + (to - from) * i / n; yield [start, cut]; start = cut; }
      old = key;
    }
    if (to > start) yield [start, to];
  }
}

function casing(kit, M, o, y, sill) {
  const { from, to, z0, z1 } = o;
  kit.box(M.trim, [from - CASING, from], y(0.07), [z0, z1 + CASING]);
  kit.box(M.trim, [to, to + CASING], y(0.07), [z0, z1 + CASING]);
  kit.box(M.trim, [from, to], y(0.07), [z1, z1 + CASING]);
  if (!sill) return;
  kit.box(M.trim, [from - CASING - 0.05, to + CASING + 0.05], y(0.16), [z0 - 0.08, z0]);
  kit.box(M.trim, [from - CASING, to + CASING], y(0.05), [z0 - 0.28, z0 - 0.08]);
}

// ---- Doors -------------------------------------------------------------

function door(kit, M, o, into, t) {
  const y = into * (t / 2 - 0.07), turn = (o.open ?? 0) * into;
  const height = o.z1 - o.z0 - 0.04, leaves = o.leaves ?? 1, width = (o.to - o.from) / leaves - 0.02;
  if (leaves === 2 || o.hinge === 'lo') kit.at(o.from + 0.01, y, o.z0 + 0.02, turn, () => leaf(kit, M, o.style, width, height, 1));
  if (leaves === 2 || o.hinge === 'hi') kit.at(o.to - 0.01, y, o.z0 + 0.02, 180 - turn, () => leaf(kit, M, o.style, width, height, -1));
  // The stop around the opening.
  const back = -into * 0.06;
  for (const x of [[o.from, o.from + 0.04], [o.to - 0.04, o.to]]) kit.box(M.trim, x, [back - 0.1, back + 0.1], [o.z0, o.z1]);
}

// A door that opens when a person comes near. It has its own object, because it moves.
function autoDoor(M, o, into, t, line, id) {
  const kit = new Kit(), hi = o.hinge === 'hi', s = hi ? o.to - 0.01 : o.from + 0.01, y = into * (t / 2 - 0.07);
  leaf(kit, M, o.style, o.to - o.from - 0.02, o.z1 - o.z0 - 0.04, 1);
  const group = kit.build(`door ${id}`), [x0, y0] = line.at(s), [nx, ny] = line.normal;
  group.position.copy(toWorld(x0 + nx * y, y0 + ny * y, o.z0 + 0.02));
  const closed = line.angle + (hi ? 180 : 0), turn = o.auto * into * (hi ? -1 : 1), middle = line.at((o.from + o.to) / 2);
  const set = part => { group.rotation.y = (closed + turn * part) * Math.PI / 180; };
  set(0);
  return { id, group, middle, z: o.z0, part: 0, set };
}

// Opens and closes the doors that move. Returns true while a door moves.
export function moveDoors(doors, walker, seconds) {
  let moving = false;
  for (const door of doors) {
    const near = Math.abs(walker.z - door.z) < 5 && Math.hypot(walker.x - door.middle[0], walker.y - door.middle[1]) < 4.6;
    const part = Math.max(0, Math.min(1, door.part + (near ? 1 : -1) * seconds * 1.6));
    if (part === door.part) continue;
    door.part = part;
    door.set(part * part * (3 - 2 * part));
    moving = true;
  }
  return moving;
}

// A leaf from its hinge at 0,0 along +x.
function leaf(kit, M, style, w, h, hand) {
  const d = 0.06, edge = 0.38;
  if (style.startsWith('patio')) {
    kit.box(M.door, [0, 0.42], [-d, d], [0, h]);
    kit.box(M.door, [w - 0.42, w], [-d, d], [0, h]);
    kit.box(M.door, [0.42, w - 0.42], [-d, d], [0, 0.75]);
    kit.box(M.door, [0.42, w - 0.42], [-d, d], [h - 0.45, h]);
    const clear = style === 'patio-clear';
    grid(kit, M, [0.42, w - 0.42], [0.75, h - 0.45], clear ? 1 : 3, clear ? 1 : 5, M.door);
    // The thin curtain hangs on the door, so it moves with it.
    if (style === 'patio-curtain') kit.box(M.sheer, [0.36, w - 0.36], [0.12, 0.14], [0.55, h - 0.25]);
  } else {
    kit.box(M.door, [0, w], [-d, d], [0, h]);
    const middle = w / 2, cols = [[edge * 0.95, middle - 0.14], [middle + 0.14, w - edge * 0.95]];
    const k = h / 6.75;
    for (const [i, [a, b]] of cols.entries()) for (const side of [-1, 1]) {
      const rows = style === 'arch4' ? [[0.75, 2.75]] : style === 'entry' ? [[0.7, 2.6], [3.3, 6.1]] : [[0.65, 2.45], [2.95, 5.0], [5.35, 6.25]];
      for (const [z0, z1] of rows) kit.panel(M.door, rect(a, b, z0 * k, z1 * k), side * d, side);
      if (style !== 'arch4') continue;
      // The two upper panels are higher near the center of the door.
      const top = [], low = 5.75 * k, rise = 0.45 * k;
      for (let j = 0; j <= 10; j++) {
        const f = j / 10, f2 = i === 0 ? f : 1 - f;
        top.push([a + (b - a) * f, low + rise * (0.5 - 0.5 * Math.cos(Math.PI * f2))]);
      }
      kit.panel(M.door, [[a, 3.3 * k], [b, 3.3 * k], ...top.reverse()], side * d, side);
    }
  }
  // A lever handle on each side.
  for (const side of [-1, 1]) {
    kit.with(sideways(w - 0.22, side * d, 3.05), () => {
      kit.post(M.brass, 0, 0, [0, 0.04], 0.11);
      kit.post(M.brass, 0, 0, [0.04, 0.17], 0.035);
    });
    kit.bar(M.brass, [w - 0.2, side * (d + 0.17), 3.05], [w - 0.62, side * (d + 0.17), 3.05], 0.05, 0.06, 0.02);
  }
  if (hand && style === 'entry') for (const side of [-1, 1]) kit.with(sideways(w - 0.22, side * d, 3.55), () => kit.post(M.brass, 0, 0, [0, 0.06], 0.1));
}

// Turns "up" to look away from a door face.
function sideways(x, y, z) {
  const side = Math.sign(y) || 1;
  return new Matrix4().makeRotationX(-side * Math.PI / 2).setPosition(x, y, z);
}

// ---- Windows -----------------------------------------------------------

function windowUnit(kit, M, o) {
  const units = { triple: 3, daylight: 3, 'sash-pair': 2, 'sash-triple': 3 }[o.style] ?? 1, width = (o.to - o.from) / units;
  for (let i = 0; i < units; i++) {
    const a = o.from + width * i, b = a + width, f = 0.14;
    // The frame of each unit.
    for (const x of [[a, a + f], [b - f, b]]) kit.box(M.trim, x, [-0.12, 0.12], [o.z0, o.z1]);
    for (const z of [[o.z0, o.z0 + f], [o.z1 - f, o.z1]]) kit.box(M.trim, [a + f, b - f], [-0.12, 0.12], z);
    const x = [a + f, b - f], z = [o.z0 + f, o.z1 - f];
    if (o.style === 'clear') grid(kit, M, x, z, 1, 1);
    else if (o.style === 'slider') grid(kit, M, x, z, 2, 1);
    else if (o.style?.startsWith('sash')) {
      const middle = (z[0] + z[1]) / 2;
      kit.box(M.trim, x, [-.088,.088], [middle-.063,middle+.063]);
      grid(kit, M, x, z, 1, 1);
    } else if (o.style === 'double' || o.style === 'triple') {
      const middle = (z[0] + z[1]) / 2;
      kit.box(M.trim, x, [-0.09, 0.09], [middle - 0.07, middle + 0.07]);
      grid(kit, M, x, [z[0], middle - 0.07], 3, 2);
      grid(kit, M, x, [middle + 0.07, z[1]], 3, 2);
    } else if (o.style === 'daylight') grid(kit, M, x, z, 3, 3);
    else if (o.style === 'transom') grid(kit, M, x, z, 4, 3);
    else grid(kit, M, x, z, 1, 5);
  }
}

// Glass with thin bars.
function grid(kit, M, x, z, cols, rows, bar = M.trim) {
  kit.box(M.glass, x, [-0.01, 0.01], z);
  for (let i = 1; i < cols; i++) { const c = x[0] + (x[1] - x[0]) * i / cols; kit.box(bar, [c - 0.03, c + 0.03], [-0.03, 0.03], z); }
  for (let i = 1; i < rows; i++) { const c = z[0] + (z[1] - z[0]) * i / rows; kit.box(bar, x, [-0.028, 0.028], [c - 0.03, c + 0.03]); }
}

// ---- Stairs ------------------------------------------------------------

// The slope that the feet follow: it touches the front edge of each step. s is the distance along the
// flight, and the first riser is at s = 0.
export const flightHeight = (part, rise, s) => part.z + rise * (s / part.tread + (rise > 0 ? 1 : 0));
export const flightLength = part => (part.risers - 1) * part.tread;

function buildStairs(kit, house, M) {
  const turn = { '+x': 0, '+y': 90, '-x': 180, '-y': 270 };
  for (const stair of house.stairs) for (const part of stair.parts) {
    if (part.landing) {
      kit.box(M.stairCarpet, part.x, part.y, [part.z - 0.12, part.z + 0.01]);
      kit.box(M.wall, part.x, part.y, [part.z - 0.75, part.z - 0.12]);
      continue;
    }
    const outline = [[0, part.z]], length = flightLength(part), rise = stair.rise;
    for (let i = 0; i < part.risers; i++) {
      const z = part.z + rise * (i + 1), s = i * part.tread, nose = rise > 0 ? -0.08 : 0, over = rise > 0 ? 0 : 0.08;
      if (rise > 0) outline.push([s, z - 0.12], [s + nose, z - 0.12], [s + nose, z]);
      else outline.push([s, z]);
      if (i < part.risers - 1) outline.push([s + part.tread + over, z]);
      if (i < part.risers - 1 && rise < 0) outline.push([s + part.tread + over, z - 0.12], [s + part.tread, z - 0.12]);
    }
    const end = part.z + rise * part.risers;
    outline.push([length + 0.02, end], [length + 0.02, end - 0.75], [0, part.z + (rise > 0 ? -0.05 : rise - 0.75)]);
    const across = part.x ?? part.y, along = part.dir[1] === 'x' ? [part.from, 0] : [0, part.from];
    // After the turn, the width of the flight is along the local y axis.
    const width = { '+x': across, '-x': [-across[1], -across[0]], '+y': [-across[1], -across[0]], '-y': across }[part.dir];
    kit.at(...along, 0, turn[part.dir], () => kit.profile(M.stairCarpet, clean(outline), width));
  }
}

const clean = outline => outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });

// ---- What stops a person -------------------------------------------------

function findColliders(house) {
  const list = [], half = house.wallThickness / 2;
  for (const level of house.levels) for (const wall of level.walls) {
    if (wall.passable) continue;
    const line = wallLine(wall);
    const [bottom, topA, topB = topA] = wall.z ?? [level.z, wall.kind === 'rail' ? level.z + 3 : level.top];
    const add = (from, to, z0, z1) => { if (to - from > 0.01) list.push({ a: line.at(from), b: line.at(to), z0, z1, r: half }); };
    let s = 0;
    for (const o of line.openings.filter(o => o.k === 'opening' || o.k === 'door' && (o.open || o.auto)).sort((a, b) => a.from - b.from)) {
      add(s, o.from, bottom, Math.min(topA, topB));
      add(o.from, o.to, level.z + o.head, Math.min(topA, topB));
      s = o.to;
    }
    add(s, line.length, bottom, Math.min(topA, topB));
  }
  return list;
}
