// Candidate sites belong to the current layout. Run the searches only when
// an encounter is due. All distances except ray lengths are in feet.
import { Vector3 } from 'three';
import { FOOT, toWorld } from '../shared/kit.js';

function floor({ walker: w, house }, x, y) {
  const z = w.ground(x, y, w.z);
  if (z === null || Math.abs(z - w.z) > 0.1 || !w.free(x, y, z)) return null;
  const room = house.roomAt(house.levelAt(z), x, y);
  return room && !room.closed && !room.closet ? [x, y, z] : null;
}

// The player's view must be blocked by this piece itself. A wall in the way
// or a gap between the cushions does not qualify. Probe both shoulders too.
function concealed({ camera, picker }, [x, y, z], block, ux, uy) {
  for (const side of [0, -0.7, 0.7]) {
    const ray = toWorld(x - side * uy, y + side * ux, z + (side ? 1.45 : 2.2)).sub(camera.position);
    const far = ray.length();
    const hit = picker.cast(camera.position, ray.normalize(), { far });
    if (!hit || hit.door) return false;
    if (block.item) {
      if ((hit.item ?? hit.piece) !== block.item) return false;
    } else {
      // Fixed cabinets are part of the house mesh. Match the hit to their footprint.
      const { a, b, r } = block;
      if (hit.item || hit.feet[2] > z + 4 || a.some((v, i) => Math.abs(hit.feet[i] - (v + b[i]) / 2) > Math.abs(v - b[i]) / 2 + r + 0.55)) return false;
    }
  }
  return true;
}

export function findCover(tour) {
  const { walker: w, items } = tour, spots = [];
  const blocks = [...(tour.fixedBlocks ?? [])];
  for (const item of items.hidden ? [] : tour.packageFurniture ?? []) {
    for (const block of item.blocks) if (!block.off) blocks.push(block);
  }
  for (const item of items.list) {
    if (item.kind.group === 'Storage' || item.kind.group === 'Seating') blocks.push(...item.blocks);
  }
  for (const block of blocks) {
    const { a, b, r, item } = block;
    if (Math.abs(block.z0 - w.z) > 0.5 || block.z1 < w.z + 2.1) continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length + 2 * r < 2.5) continue;
    const u = length ? (b[0] - a[0]) / length : 1, v = length ? (b[1] - a[1]) / length : 0;
    const side = ((w.x - a[0]) * -v + (w.y - a[1]) * u > 0 ? -1 : 1) * (r + 0.82);
    for (const t of [0.5, 0.1, 0.9]) {
      const x = a[0] + length * t * u - v * side, y = a[1] + length * t * v + u * side;
      const dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy);
      if (d < 5 || d > 18) continue;
      const at = floor(tour, x, y);
      if (at) spots.push({ at, block, ux: dx / d, uy: dy / d, score: d + (item && !item.kind.id.includes('sofa') ? 4 : 0) + Math.random() * 2 });
    }
  }
  const goal = w.freeNear(w.x, w.y, w.z, 4);
  if (!goal) return null;
  let routes = 0;
  for (const spot of spots.sort((a, b) => a.score - b.score).slice(0, 12)) {
    if (!concealed(tour, spot.at, spot.block, spot.ux, spot.uy)) continue;
    if (w.route(spot.at, goal, 1200, false)) return spot.at;
    if (++routes === 2) break;
  }
  return null;
}

// Pick a real, flat ceiling over a reachable piece of floor. An overhead
// lamp, stair opening, or the upper story of a high foyer rejects the site.
export function findCeiling(tour) {
  const { controls, picker, walker: w, house } = tour;
  const up = new Vector3(0, 1, 0), level = house.levelAt(w.z);
  for (const offset of [0, -30, 30, -65, 65]) {
    const angle = (controls.yaw + offset) * Math.PI / 180;
    for (const d of [5.5, 3.8]) {
      const at = floor(tour, w.x + Math.sin(angle) * d, w.y + Math.cos(angle) * d);
      if (!at || !w.straight([w.x, w.y, w.z], at, false)) continue;
      const [x, y, z] = at;
      const clear = [[0, 0], [1.25, 0], [-1.25, 0], [0, 1.25], [0, -1.25]].every(([dx, dy]) => {
        const hit = picker.cast(toWorld(x + dx, y + dy, z + 4), up, { far: FOOT * level.ceiling });
        return hit && !hit.item && !hit.door && hit.normal.y < -0.98 && Math.abs(hit.feet[2] - z - level.ceiling) < 0.1;
      });
      if (clear) return { at, height: level.ceiling - 0.04 };
    }
  }
  return null;
}
