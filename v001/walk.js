// The person who walks: what is under the feet, what stops the body, and a route to a place.
import { inside } from './house.js';
import { flightHeight, flightLength } from './structure.js';

export const RADIUS = 0.56;
const BODY = 5.6, STEP = 1.05;
export const EYE = 5.35;

export class Walker {
  constructor(house, colliders) {
    this.house = house;
    this.colliders = colliders;
    this.floors = house.rooms.filter(r => !r.closed).map(r => ({ poly: r.poly, holes: r.floorHoles, z: r.level.z }));
    this.floors.push(...house.outside, ...(house.extraFloors ?? []));
    this.flights = house.stairs.flatMap(stair => stair.parts.map(part => ({ part, rise: stair.rise })));
    [this.x, this.y, this.z] = house.start;
  }

  // The height of the floor or step at a place, for feet at a given height. null means no floor.
  ground(x, y, feet) {
    let best = null;
    const offer = z => { if (z <= feet + STEP && z >= feet - 1.6 && (best === null || z > best)) best = z; };
    for (const f of this.floors) {
      if (inside(f.poly, x, y) && !f.holes?.some(hole => inside(hole, x, y))) offer(f.z);
    }
    for (const { part, rise } of this.flights) {
      if (part.landing) { if (x >= part.x[0] && x <= part.x[1] && y >= part.y[0] && y <= part.y[1]) offer(part.z); continue; }
      const alongX = part.dir[1] === 'x', across = part.x ?? part.y, sign = part.dir[0] === '+' ? 1 : -1;
      const c = alongX ? y : x, s = ((alongX ? x : y) - part.from) * sign;
      if (c < across[0] || c > across[1] || s < -1e-6 || s > flightLength(part) + 1e-6) continue;
      offer(flightHeight(part, rise, s));
    }
    return best;
  }

  // The nearest thing that touches the body, or null.
  touch(x, y, feet, colliders = this.colliders) {
    let worst = null;
    for (const c of colliders) {
      if (c.off || c.z1 <= feet + STEP * 0.8 || c.z0 >= feet + BODY) continue;
      const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.min(1, Math.max(0, ((x - c.a[0]) * dx + (y - c.a[1]) * dy) / l2)) : 0;
      const nx = x - c.a[0] - dx * t, ny = y - c.a[1] - dy * t, d = Math.hypot(nx, ny), deep = c.r + RADIUS - d;
      if (deep > 1e-6 && (!worst || deep > worst.deep)) worst = { deep, nx: d ? nx / d : 1, ny: d ? ny / d : 0 };
    }
    return worst;
  }

  // Moves up to dx, dy and slides along walls. Returns the distance that it moved.
  move(dx, dy) {
    const x0 = this.x, y0 = this.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.25));
    for (let i = 0; i < n; i++) {
      let x = this.x + dx / n, y = this.y + dy / n;
      for (let tries = 0; tries < 6; tries++) {
        const hit = this.touch(x, y, this.z);
        if (!hit) break;
        x += hit.nx * (hit.deep + 1e-4);
        y += hit.ny * (hit.deep + 1e-4);
      }
      if (this.touch(x, y, this.z)) break;
      const z = this.ground(x, y, this.z);
      if (z === null) break;
      this.x = x; this.y = y; this.z = z;
    }
    return Math.hypot(this.x - x0, this.y - y0);
  }

  place(x, y, z) { this.x = x; this.y = y; this.z = z; }

  free(x, y, z) { return this.ground(x, y, z) !== null && !this.touch(x, y, z); }

  // The free place nearest to a point on one level, and in one room if you give it.
  freeNear(x, y, z, far = 6, room = null) {
    for (let r = 0; r <= far; r += 0.25)
      for (let i = 0, n = Math.max(1, Math.round(r * 16)); i < n; i++) {
        const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        const g = this.ground(px, py, z);
        if (g !== null && Math.abs(g - z) < 0.05 && !this.touch(px, py, z) && (!room || inside(room.poly, px, py))) return [px, py, z];
      }
    return null;
  }

  // A route on a half-foot grid (A*). It goes through doors and up and down the stairs.
  route(from, to) {
    const G = 0.5, start = from.map(Number), key = (i, j, z) => `${i},${j},${Math.round(z / 1.5)}`;
    const nodes = new Map(), open = new Heap();
    const guess = (x, y, z) => Math.hypot(x - to[0], y - to[1]) + Math.abs(z - to[2]) * 1.2;
    const first = { i: Math.round(start[0] / G), j: Math.round(start[1] / G), x: start[0], y: start[1], z: start[2], cost: 0, back: null };
    nodes.set(key(first.i, first.j, first.z), first);
    open.push(guess(first.x, first.y, first.z), first);
    for (let count = 0; open.size && count < 60000; count++) {
      const n = open.pop();
      if (n.done) continue;
      n.done = true;
      if (Math.hypot(n.x - to[0], n.y - to[1]) < G && Math.abs(n.z - to[2]) < 0.5) {
        const path = [[...to]];
        for (let p = n; p; p = p.back) path.push([p.x, p.y, p.z]);
        return this.shorten(path.reverse());
      }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = n.i + di, j = n.j + dj, x = i * G, y = j * G, z = this.ground(x, y, n.z);
        if (z === null || Math.abs(z - n.z) > STEP || this.touch(x, y, z)) continue;
        // Not across a corner, and a little more cost beside a wall.
        if (di && dj && (this.touch(n.x + di * G, n.y, n.z) || this.touch(n.x, n.y + dj * G, n.z))) continue;
        const k = key(i, j, z), near = this.touch(x + di * 0.25, y + dj * 0.25, z) ? 0.4 : 0;
        const cost = n.cost + Math.hypot(di, dj) * G + Math.abs(z - n.z) + near, old = nodes.get(k);
        if (old && old.cost <= cost) continue;
        const next = { i, j, x, y, z, cost, back: n };
        nodes.set(k, next);
        open.push(cost + guess(x, y, z), next);
      }
    }
    return null;
  }

  // Removes points that a straight walk does not need.
  shorten(path) {
    const out = [path[0]];
    for (let i = 0; i < path.length - 1;) {
      let j = Math.min(path.length - 1, i + 24);
      while (j > i + 1 && !this.straight(path[i], path[j])) j--;
      out.push(path[j]);
      i = j;
    }
    return out;
  }

  straight(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
    let z = a[2];
    for (let i = 1; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      const g = this.ground(x, y, z);
      if (g === null || this.touch(x, y, g)) return false;
      z = g;
    }
    return Math.abs(z - b[2]) < 0.5;
  }
}

class Heap {
  items = [];
  get size() { return this.items.length; }
  push(value, item) {
    const a = this.items;
    let i = a.push([value, item]) - 1;
    for (; i && a[(i - 1) >> 1][0] > a[i][0]; i = (i - 1) >> 1) [a[i], a[(i - 1) >> 1]] = [a[(i - 1) >> 1], a[i]];
  }
  pop() {
    const a = this.items, top = a[0][1], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let s = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && a[c][0] < a[s][0]) s = c;
        if (s === i) break;
        [a[i], a[s]] = [a[s], a[i]];
        i = s;
      }
    }
    return top;
  }
}
