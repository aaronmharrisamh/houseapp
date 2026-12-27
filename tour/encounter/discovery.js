// Pick one first check, uniformly from halfway through the house to the last
// door inclusive. The conditional chance rises as safe doors are eliminated.
export function discoveryTarget(total, random = Math.random) {
  if (!total) return Infinity;
  const first = Math.ceil(total / 2);
  return Math.min(total, first + Math.floor(random() * (total - first + 1)));
}

// A package can have several exterior doors, or an interior-only escape
// point. Prefer a marked entrance, then the entry room and the start position.
export function entranceDoor(doors, house) {
  const [x, y, z] = house.start ?? [0, 0, 0];
  const rank = d => [
    /(?:^|[-_ ])(?:front-door|main-entry|entrance|entry-door)(?:$|[-_ ])/i.test(d.openingId || d.id) ? 0 : 1,
    d.rooms?.includes(house.entry) ? 0 : 1,
    Math.abs(z - d.z), Math.hypot(x - d.middle[0], y - d.middle[1])
  ];
  const options = doors.filter(d => !d.locked && (d.exterior ?? d.outside));
  return options.sort((a, b) => {
    const left = rank(a), right = rank(b);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return left[i] - right[i];
    return 0;
  })[0];
}

// A double door counts once. A door already open on arrival only counts
// when the visitor walks through it. Ignore teleports and changing levels.
export class DoorDiscovery {
  constructor(doors, random = Math.random, house = {}) {
    this.entrance = entranceDoor(doors, house);
    this.unvisited = new Map();
    for (const door of doors) {
      if (door.locked || door === this.entrance) continue;
      const angle = door.leaves[0].closed * Math.PI / 180;
      this.unvisited.set(door, {
        u: Math.cos(angle), v: Math.sin(angle),
        half: door.leaves.reduce((sum, leaf) => sum + leaf.width, 0) / 2,
      });
    }
    this.total = this.unvisited.size;
    this.empty = !this.total || random() < 0.2;
    this.target = this.empty ? Infinity : discoveryTarget(this.total, random);
  }
  get checked() { return this.total - this.unvisited.size; }
  get clear() { return this.empty && this.checked === this.total; }
  get remaining() { return Math.max(0, this.target - this.checked); }

  // The opening and crossing paths consume the very same entry. Closing,
  // reopening or walking back can never produce a second check or encounter.
  open(door, side = 0) {
    if (!door.want || door.locked || !this.unvisited.delete(door)) return;
    return { door, side, villain: this.checked === this.target };
  }

  track({x, y, z}, active) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    this.x = x; this.y = y; this.z = z;
    if (!active || !this.unvisited.size || !(dx || dy) || Math.abs(dz) > 1 || dx * dx + dy * dy > 9) return;
    for (const [door, {u, v, half}] of this.unvisited) {
      if (!door.want || door.part < 0.35 || Math.abs(z - door.z) > 2) continue;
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
