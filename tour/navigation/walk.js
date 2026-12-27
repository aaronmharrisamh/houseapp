// The person who walks: what is under the feet, what stops the body, and a route to a place.
import { inside } from '../shared/house.js';
import { flightHeight, flightLength } from '../shared/structure.js';

const RADIUS = 0.56, BODY = 5.6, STEP = 1.05;
const SQUARE = 2, NONE = [];                                // the squares of the map of walls and furniture, in feet
export const EYE = 5.35;

export class Walker {
  routeRevision = 0;
  through = true;
  lift = 0;
  duck = 0;
  get ghost() { return this.through; }
  set ghost(on) {
    this.through = on;
    if (!on && this.touch(this.x, this.y, this.z)) {
      const room = this.house.roomAt(this.house.levelAt(this.z), this.x, this.y);
      const clear = this.freeNear(this.x, this.y, this.z, 10, room);
      if (clear) this.place(...clear);
    }
  }

  constructor(house, colliders) {
    this.house = house;
    this.colliders = colliders;
    this.floors = [...house.rooms.filter(r => !r.closed || r.closet).map(r => ({
      poly: r.poly, z: r.level.z, holes: r.floorHoles,
    })), ...house.outside];
    this.floors.push(...(house.extraFloors ?? []));
    this.stairTolerance = 1e-6;
    this.flights = house.stairs.flatMap(stair => stair.parts.map(part => ({ part, rise: stair.rise })));
    [this.x, this.y, this.z] = house.start;
  }

  // The height of the floor or step at a place, for feet at a given height. null means no floor.
  ground(x, y, feet) {
    let best = null;
    const offer = z => { if (z <= feet + STEP && z >= feet - 1.6 && (best === null || z > best)) best = z; };
    for (const f of this.floors) if (inside(f.poly, x, y) && !f.holes?.some(hole => inside(hole, x, y))) offer(f.z);
    for (const { part, rise } of this.flights) {
      if (part.landing) { if (x >= part.x[0] && x <= part.x[1] && y >= part.y[0] && y <= part.y[1]) offer(part.z); continue; }
      const alongX = part.dir[1] === 'x', across = part.x ?? part.y, sign = part.dir[0] === '+' ? 1 : -1;
      const c = alongX ? y : x, s = ((alongX ? x : y) - part.from) * sign;
      if (c < across[0] || c > across[1] || s < -this.stairTolerance || s > flightLength(part) + this.stairTolerance) continue;
      offer(flightHeight(part, rise, s));
    }
    return best;
  }

  // The walls and the furniture that can touch a body at a place. A map of squares finds them, so a long route is fast.
  // The map is new when the list changes.
  around(x, y) {
    const { colliders } = this, square = v => Math.floor(v / SQUARE);
    if (this.mapped !== colliders || this.count !== colliders.length) {
      Object.assign(this, { mapped: colliders, count: colliders.length, map: new Map() });
      for (const c of colliders) {
        const r = c.r + RADIUS, [i0, j0] = [0, 1].map(k => square(Math.min(c.a[k], c.b[k]) - r)), [i1, j1] = [0, 1].map(k => square(Math.max(c.a[k], c.b[k]) + r));
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i * 4096 + j, list = this.map.get(key); if (list) list.push(c); else this.map.set(key, [c]); }
      }
    }
    return this.map.get(square(x) * 4096 + square(y)) ?? NONE;
  }

  // The nearest thing that touches the body, or null.
  touch(x, y, feet, ghost = false, lift = 0, duck = 0) {
    let worst = null;
    for (const c of this.around(x, y)) {
      if (c.off || (ghost && c.item)) continue;
      if (c.z1 <= feet + STEP * 0.8 + (c.item ? lift : 0) || c.z0 >= feet + BODY + lift - duck) continue;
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
        const hit = this.touch(x, y, this.z, this.ghost, this.lift, this.duck);
        if (!hit) break;
        x += hit.nx * (hit.deep + 1e-4);
        y += hit.ny * (hit.deep + 1e-4);
      }
      if (this.touch(x, y, this.z, this.ghost, this.lift, this.duck)) break;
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

  // A route on a half-foot grid (A*). It goes through doors and up and down the stairs. most limits the search, for a
  // place that is near: without a route, the search goes through the complete house.
  route(from, to, most = 60000, ghost = this.ghost) {
    if (this.touch(...to, ghost)) return null;
    const G = 0.5, start = from.map(Number), key = (i, j, z) => ((i + 1024) * 2048 + j + 1024) * 64 + Math.round(z / 1.5) + 16;
    const nodes = new Map(), open = new Heap();
    const guess = (x, y, z) => Math.hypot(x - to[0], y - to[1]) + Math.abs(z - to[2]) * 1.2;
    // The search asks for the same places again and again, so it keeps the answers. The start is not on the grid.
    const keep = work => { const kept = new Map(); return (x, y, z) => { const u = x * 4 + 1024, v = y * 4 + 1024; if (u % 1 || v % 1) return work(x, y, z); const at = (u * 4096 + v) * 8192 + Math.round((z + 12) * 200); let a = kept.get(at); if (a === undefined) kept.set(at, a = work(x, y, z)); return a; }; };
    const ground = keep((x, y, z) => this.ground(x, y, z)), touch = keep((x, y, z) => !!this.touch(x, y, z, ghost));
    const first = { i: Math.round(start[0] / G), j: Math.round(start[1] / G), x: start[0], y: start[1], z: start[2], cost: 0, back: null };
    nodes.set(key(first.i, first.j, first.z), first);
    open.push(guess(first.x, first.y, first.z), first);
    for (let count = 0; open.size && count < most; count++) {
      const n = open.pop();
      if (n.done) continue;
      n.done = true;
      if (Math.hypot(n.x - to[0], n.y - to[1]) < G && Math.abs(n.z - to[2]) < 0.5) {
        const path = [[...to]];
        for (let p = n; p; p = p.back) path.push([p.x, p.y, p.z]);
        return this.shorten(path.reverse(), ghost);
      }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = n.i + di, j = n.j + dj, x = i * G, y = j * G, z = ground(x, y, n.z);
        if (z === null || Math.abs(z - n.z) > STEP || touch(x, y, z)) continue;
        // Not across a corner, and a little more cost beside a wall.
        if (di && dj && (touch(n.x + di * G, n.y, n.z) || touch(n.x, n.y + dj * G, n.z))) continue;
        const k = key(i, j, z), near = touch(x + di * 0.25, y + dj * 0.25, z) ? 0.4 : 0;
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
  shorten(path, ghost) {
    const out = [path[0]];
    for (let i = 0; i < path.length - 1;) {
      let j = Math.min(path.length - 1, i + 24);
      while (j > i + 1 && !this.straight(path[i], path[j], ghost)) j--;
      out.push(path[j]);
      i = j;
    }
    return out;
  }

  straight(a, b, ghost = this.ghost) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
    let z = a[2];
    for (let i = 1; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      const g = this.ground(x, y, z);
      if (g === null || Math.abs(g - z) > STEP || this.touch(x, y, g, ghost)) return false;
      z = g;
    }
    return Math.abs(z - b[2]) < 0.5;
  }
}

// Only the collision data crosses the worker boundary. Scene objects, item
// actions and the house's query functions stay on the page.
function snapshot(w) {
  return {
    floors: w.floors.map(({poly,z,holes}) => ({poly,z,holes})),
    flights: w.flights, stairTolerance: w.stairTolerance, through: w.ghost,
    colliders: w.colliders.map(({a,b,r,z0,z1,item,off}) => ({a,b,r,z0,z1,item:!!item,off:!!off})),
  };
}

function routeWorker() {
  // Module workers do not share the page's three.js import map.
  const text = `'use strict';
    const RADIUS=${RADIUS}, BODY=${BODY}, STEP=${STEP}, SQUARE=${SQUARE}, NONE=[];
    const inside=${inside}, flightHeight=${flightHeight}, flightLength=${flightLength};
    ${Heap}
    ${Walker}
    onmessage = ({data:{map,from,to}}) => {
      const walk = Object.assign(Object.create(Walker.prototype), map);
      postMessage(walk.route(from,to));
    };`;
  const url = URL.createObjectURL(new Blob([text], {type:'text/javascript'}));
  try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
}

// One current destination per controller. Reuse a warm worker for completed
// walks. Terminate a superseded search so a new click never waits behind it.
export class RouteSearch {
  cancel() { this.abort?.(); }

  search(walker, from, to) {
    this.cancel();
    const start = performance.now();
    return new Promise(resolve => {
      let mainMs;
      const finish = result => {
        if (this.worker) this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null;
        this.abort = null;
        resolve(result);
      };
      const stop = () => { this.worker?.terminate(); this.worker = null; };
      this.abort = () => { stop(); finish(null); };
      const fallback = event => {
        event?.preventDefault?.();
        stop();
        this.disabled = true;
        const at = performance.now(), path = walker.route(from, to);
        finish({path, kind:'fallback', mainMs:(mainMs ?? at - start) + performance.now() - at});
      };
      if (this.disabled || typeof Worker === 'undefined') return fallback();
      try {
        this.worker ??= routeWorker();
        this.worker.onerror = this.worker.onmessageerror = fallback;
        this.worker.onmessage = ({data:path}) => finish({path, kind:'worker', mainMs});
        this.worker.postMessage({map:snapshot(walker), from, to});
        mainMs = performance.now() - start;
      } catch { fallback(); }
    });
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
