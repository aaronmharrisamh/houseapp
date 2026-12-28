import {doorLine, entranceDoor, hasApproach} from '../../layout/door-sites.js';

// Draw once from the inclusive range of whole checks. A one-door house
// has no intermediate check, so its single opening is the only target.
export function discoveryTarget(total, random = Math.random, mode = 'first') {
  if (!total) return Infinity;
  const first = mode === 'first' ? Math.ceil(total / 5) : Math.ceil(total / 2);
  const last = mode === 'first' ? Math.max(first, Math.floor(total * 4 / 5)) : total;
  return Math.min(last, first + Math.floor(random() * (last - first + 1)));
}

// Search geometry is fixed for a given tour. Do the expensive walk checks
// only once, even if the visitor restarts or switches modes.
const approaches = new WeakMap();
function accessibleDoors(walker, doors, house) {
  if (approaches.has(walker)) return approaches.get(walker);
  const linked = new Set([house.entry]);
  for (const id of linked) for (const [a,b] of house.links ?? []) {
    if (a === id) linked.add(b);
    if (b === id) linked.add(a);
  }
  const connected = house.start && walker.route ? linked : null;
  const available = new Set(doors.filter(d => !d.locked && hasApproach(walker, d, connected)));
  approaches.set(walker, available);
  return available;
}

// A double door counts once. A door already open on arrival only counts
// when the visitor walks through it. Ignore teleports and changing levels.
export class DoorDiscovery {
  constructor(doors, random = Math.random, house = {}, mode = 'first', walker) {
    this.entrance = entranceDoor(doors, house);
    const available = walker && accessibleDoors(walker,doors,house);
    this.eligible = new Map();
    for (const door of doors) {
      if (door.locked || door === this.entrance || (available && !available.has(door))) continue;
      const {u:[u,v],half} = doorLine(door);
      this.eligible.set(door, {u,v,half});
    }
    this.unvisited = new Set(this.eligible.keys());
    this.total = this.eligible.size;
    this.empty = this.total > 0 && mode === 'random' && random() < 0.1;
    this.target = this.empty ? Infinity : discoveryTarget(this.total, random, mode);
    this.revealed = false;
    this.unavailable = false;
    this.misses = new Map();
    this.blockedFrames = new Map();
  }
  get checked() { return this.total - this.unvisited.size; }
  get fraction() { return this.total ? this.checked / this.total : 0; }
  get clear() { return this.empty && this.checked === this.total; }
  get remaining() { return Math.max(0, this.target - this.checked); }
  get finished() { return this.revealed || this.clear || this.unavailable; }
  get pending() { return !this.finished && this.checked >= this.target; }
  get retry() { return this.pending && (!this.unvisited.size || this.misses.size > 0); }

  // Remember the failed direction, not the entire doorway. The opposite
  // approach can still work. A user open always checks the live geometry.
  miss(door, side, frame = false) {
    if (!this.pending || !this.eligible.has(door)) return;
    const failed = frame ? this.blockedFrames : this.misses;
    if (!failed.has(door)) failed.set(door, new Set());
    failed.get(door).add(side);
  }

  // A check advances the counter. Only a visible encounter spends the scare.
  // During recovery a repeat can retry placement without changing the count.
  open(door, side = 0) {
    if (this.finished || !door.want || door.locked || !this.eligible.has(door)) return;
    if (!this.unvisited.delete(door) && !this.retry) return;
    return { door, side, villain: this.pending };
  }

  track({x, y, z}, active) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    this.x = x; this.y = y; this.z = z;
    if (this.finished || !active || !Number.isFinite(dx + dy) || !(dx || dy) || Math.abs(dz) > 1 || dx * dx + dy * dy > 9) return;
    for (const door of this.retry ? this.eligible.keys() : this.unvisited) {
      if (!door.want || door.part < 0.35 || Math.abs(z - door.z) > 2) continue;
      const {u, v, half} = this.eligible.get(door);
      const a = x - door.middle[0], b = y - door.middle[1];
      const delta = dy * u - dx * v;
      if (!delta) continue;
      const t = (b * u - a * v) / delta;
      if (t >= 0 && t < 1 && Math.abs((a - t * dx) * u + (b - t * dy) * v) <= half) {
        return this.open(door, Math.sign(delta));
      }
    }
  }
}
