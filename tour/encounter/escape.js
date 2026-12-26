import { inside } from '../shared/house.js';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class ExitGuide {
  exits = [];

  constructor({ walker, house, doors }) {
    this.walker = walker;
    // A missing room can also mean a stairwell. Require a real outdoor floor
    // one foot beyond the door, on the same level as the threshold.
    for (const door of doors.list) {
      if (door.locked || !door.outside) continue;
      const [x, y] = door.middle, angle = door.leaves[0].closed * Math.PI / 180;
      const half = door.leaves.reduce((sum, leaf) => sum + leaf.width, 0) / 2;
      for (const sign of [1, -1]) {
        const nx = -sign * Math.sin(angle), ny = sign * Math.cos(angle);
        const floor = house.outside.find(f => Math.abs(f.z - door.z) < 1 && inside(f.poly, x + nx, y + ny));
        if (!floor) continue;
        this.exits.push({ door, nx, ny, half, goal: [x + nx, y + ny, floor.z] });
        break;
      }
    }
    // V001 also permits an interior-only plan with no outside threshold.
    // Its starting point serves as a safe area. Standing there when the
    // chase starts does not end it before the person can move.
    if (house.imported && !this.exits.length) {
      const [x, y, z] = house.start;
      this.entrance = walker.freeNear(x, y, z, 3) ?? [x, y, z];
      this.leaveFirst = distance(this.entrance, [walker.x, walker.y, walker.z]) <= 1.25;
    }
  }

  // Test the segment between foot positions so a fast step cannot miss
  // the threshold. A closed, unlocked door allows exactly the same walk.
  crossed(from, to) {
    if (this.entrance) {
      if (distance(to, this.entrance) > 1.25) this.leaveFirst = false;
      else if (!this.leaveFirst && this.walker.straight(to, this.entrance)) return true;
      return null;
    }
    for (const { door, nx, ny, half } of this.exits) {
      if (Math.abs(from[2] - door.z) > 1 || Math.abs(to[2] - door.z) > 1) continue;
      const [x, y] = door.middle;
      const a = (from[0] - x) * nx + (from[1] - y) * ny;
      const b = (to[0] - x) * nx + (to[1] - y) * ny;
      if (a > 0 || b <= 0) continue;
      const t = a / (a - b);
      const dx = from[0] + (to[0] - from[0]) * t - x;
      const dy = from[1] + (to[1] - from[1]) * t - y;
      if (Math.abs(dx * ny - dy * nx) <= half) return door;
    }
    return null;
  }

  route(from) {
    const w = this.walker;
    // Try the closest exit first. Include the cost of changing floors,
    // and use the walker's checks for walls, stairs and furniture.
    const cost = p => distance(from, p) + Math.abs(from[2] - p[2]);
    const goals = this.entrance ? [this.entrance] : this.exits.map(e => e.goal).sort((a, b) => cost(a) - cost(b));
    for (const goal of goals) {
      if (w.straight(from, goal)) return [goal];
      const path = w.route(from, goal);
      if (path) return path.slice(1);
    }
    return [];
  }

  direction() {
    if (this.leaveFirst) return null;
    const w = this.walker, here = [w.x, w.y, w.z];
    // Retain the route between frames. Turn the arrow as soon as the next
    // leg is clear, and check the route again after a detour or a move.
    const changed = this.ghost !== w.ghost || this.blocks !== w.colliders;
    if (changed || !this.checked || distance(this.checked, here) > 0.5) {
      this.checked = here;
      this.ghost = w.ghost;
      this.blocks = w.colliders;
      if (changed || !this.path?.length || distance(this.anchor, here) > 12 || !w.straight(here, this.path[0])) {
        this.anchor = here;
        this.path = this.route(here);
      }
    }
    if (!this.path.length) return null;
    while (this.path.length > 1 && (distance(here, this.path[0]) < 0.4 || w.straight(here, this.path[1]))) this.path.shift();
    const [x, y] = this.path[0];
    return Math.atan2(x - w.x, y - w.y) * 180 / Math.PI;
  }
}
