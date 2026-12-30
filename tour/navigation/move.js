// Slides furniture. A piece follows the pointer at the place where a person holds it. Walls and other furniture stop
// it, it goes flat against a wall that is near, and it lines up with the pieces beside it.
import * as THREE from 'three';
import { FOOT } from '../shared/kit.js';
import { outOf } from './items.js';
import { isObject, supports } from '../shared/placement.js';

const RAD = Math.PI / 180, GAP = 0.04, NEAR_WALL = 0.45, LINE_UP = 0.22;
const angle = (a, b) => { const d = ((a - b) % 360 + 540) % 360 - 180; return d; };

// ---- Rectangles on the floor plan ----------------------------------------------------

// A turned rectangle: its middle, the direction of its length, and its two half sizes.
export const strip = (a, b, r, wall) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, u: l > 1e-6 ? [dx / l, dy / l] : [1, 0], w: l / 2 + (wall ? 0 : r), d: r }; };
export const boxOf = (item, at, turn, box = item.shape.box) => { const [x, y] = outOf({ at, turn }, (box.x[0] + box.x[1]) / 2, (box.y[0] + box.y[1]) / 2); return { x, y, u: [Math.cos(turn * RAD), Math.sin(turn * RAD)], w: (box.x[1] - box.x[0]) / 2, d: (box.y[1] - box.y[0]) / 2 }; };
const reach = (r, n) => Math.abs(r.u[0] * n[0] + r.u[1] * n[1]) * r.w + Math.abs(-r.u[1] * n[0] + r.u[0] * n[1]) * r.d;

// The shortest way to move rectangle a out of rectangle b, or null when they do not touch.
export function apart(a, b) {
  let best = null, least = Infinity;
  for (const n of [a.u, [-a.u[1], a.u[0]], b.u, [-b.u[1], b.u[0]]]) {
    const far = (a.x - b.x) * n[0] + (a.y - b.y) * n[1], deep = reach(a, n) + reach(b, n) - Math.abs(far);
    if (deep <= 1e-4) return null;
    if (deep < least) { least = deep; const s = far < 0 ? -1 : 1; best = [n[0] * s * deep, n[1] * s * deep]; }
  }
  return best;
}

// Intersect the time intervals in which the two boxes overlap on
// each separating axis. This also catches a thin wall between two taps.
function travelLimit(box, wall, dx, dy) {
  let entry = -Infinity, exit = Infinity;
  for (const n of [box.u,[-box.u[1],box.u[0]],wall.u,[-wall.u[1],wall.u[0]]]) {
    const d = (box.x-wall.x)*n[0]+(box.y-wall.y)*n[1];
    const speed = dx*n[0]+dy*n[1];
    const edge = reach(box,n)+reach(wall,n);
    // Use the same contact tolerance as apart(). A turn can leave a
    // corner touching to within a rounding error. Sliding away is safe.
    if (Math.abs(d)>=edge-.0001 && speed*d>=-1e-8) return 1;
    if (Math.abs(speed)<1e-8) continue;
    const a = (-edge-d)/speed, b = (edge-d)/speed;
    entry = Math.max(entry,Math.min(a,b));
    exit = Math.min(exit,Math.max(a,b));
  }
  if (exit<=Math.max(entry,0) || entry>=1) return 1;
  if (entry<-.0001) {
    // An imported piece can already touch the wall. Let it slide out.
    const push = apart(box,wall);
    if (push && dx*push[0]+dy*push[1]>=-1e-7) return 1;
  }
  return Math.max(0,entry-.005/Math.hypot(dx,dy));
}

// A raised object moves over the surface under its foot. A fitted counter
// belongs to the house mesh and does not have a movable parent.
export function objectHeight(hold,picker,x,y,floor) {
  if(floor===null)return null;
  const {item,family,from}=hold;
  const height=Math.max(item.at[2],from.at[2])+item.shape.box.z[0];
  const hit=picker.below(x,y,Math.max(floor+4.25,height+.15),{skip:family});
  if (!hit || hit.z<floor-.08)return floor;
  const base=hit.item??hit.piece;
  if (hit.door || !(hit.normal?.y>.7) || (base && !supports(base.kind,item.kind)))return null;
  return hit.z+.002;
}

// All coordinates here are feet. Rotate about the footprint center even
// when a package puts the local origin on the back or corner of the item.
export function furnitureStep(hold, walker, x, y, half = false, picker) {
  const {item,family} = hold, {turn,at,shape} = item;
  const start = boxOf(item,at,turn), fraction = half ? .5 : 1;
  const angle = (x || y ? 0 : 45)*fraction;
  const dx = 2*fraction*(x*start.w*start.u[0]-y*start.d*start.u[1]);
  const dy = 2*fraction*(x*start.w*start.u[1]+y*start.d*start.u[0]);
  const base = walker.house.levelAt(hold.from.at[2]+shape.box.z[0]).z;
  const floor = (u,v) => walker.ground(u,v,base+.05);
  const object=isObject(item.kind);
  const bottom=at[2]+shape.box.z[0];
  const parts = [...family].map(one => {
    const box = boxOf(one,one.at,one.turn);
    const low = (object ? bottom : base)+one.at[2]-at[2]-shape.box.z[0];
    const walls = walker.colliders.filter(c=>!c.off && !c.item &&
      !(object && c.furniture===false && c.z1<=bottom+.35) &&
      c.z1 > low+one.shape.box.z[0]+.001 && c.z0 < low+one.shape.box.z[1]-.001)
      .map(c=>strip(c.a,c.b,c.r,c.wall));
    return {box,walls};
  });
  let limit = 1;
  if (!angle) {
    for (const {box,walls} of parts) for (const wall of walls)
      limit = Math.min(limit,travelLimit(box,wall,dx,dy));
    // Avoid stepping across a stairwell or beyond the model.
    const samples = Math.min(160,Math.ceil(Math.hypot(dx,dy)*limit*5));
    for (let i=1; i<=samples; i++) {
      const t = limit*i/samples;
      if (floor(start.x+dx*t,start.y+dy*t) === null) { limit *= (i-1)/samples; break; }
    }
    if (limit < 1e-5) return null;
  }
  const position = t => {
    const a = t*angle*RAD, c = Math.cos(a), s = Math.sin(a);
    let u = start.x+dx*t*limit, v = start.y+dy*t*limit;
    const rotate = (px,py) => [u+(px-start.x)*c-(py-start.y)*s, v+(px-start.x)*s+(py-start.y)*c];
    if (angle) {
      // Shift the whole family as a unit if a rotating corner reaches a wall.
      for (let pass=0;pass<8;pass++) {
        let adjusted = false;
        for (const {box,walls} of parts) {
          const [bx,by] = rotate(box.x,box.y);
          const pose = {...box,x:bx,y:by,u:[box.u[0]*c-box.u[1]*s,box.u[0]*s+box.u[1]*c]};
          for (const wall of walls) {
            const m = apart(pose,wall);
            if (!m) continue;
            u += m[0]; v += m[1]; pose.x += m[0]; pose.y += m[1];
            adjusted = true;
          }
        }
        if (!adjusted) break;
        if (pass===7) return null;
      }
    }
    const ground=floor(u,v);
    const z=object ? (picker ? objectHeight(hold,picker,u,v,ground) : bottom) : ground;
    if (z===null || ground===null) return null;
    return {at:[...rotate(at[0],at[1]),at[2]+(z-bottom)*t],turn:turn+angle*t};
  };
  const target = position(1);
  return target && {position,target,limited:limit<1};
}

// ---- One movement ------------------------------------------------------------------------

export class Mover {
  constructor(items, picker, walker, controls) { Object.assign(this, { items, picker, walker, controls, hold: null }); }

  // Takes an item at a point of the screen. spot gives the point later, because the camera can also move.
  take(item, hit) {
    this.hold = { item, family: new Set(this.items.family(item)), from: { at: [...item.at], turn: item.turn }, off: [item.at[0] - hit.feet[0], item.at[1] - hit.feet[1], item.at[2] - hit.feet[2]], height: hit.feet[2], good: true, last: { at: [...item.at], turn: item.turn }, want: item.turn };
    for (const one of this.hold.family) one.held = true;
    this.items.busy = true;
    this.items.free(item);
    return this.hold;
  }

  // Follows the pointer. Returns true when the item moved.
  follow() {
    const { hold, controls } = this;
    if (!hold) return false;
    const ray = this.picker.ray;
    ray.setFromCamera(new THREE.Vector2(...controls.spot()), controls.camera);
    const place = this.find(hold, ray.ray.origin, ray.ray.direction);
    if (!place) { if (hold.preview || hold.direct) hold.good = false; return false; }
    const { at, turn, good } = place, { item } = hold;
    hold.good = good;
    if (good) hold.last = { at: [...at], turn };
    if (Math.hypot(at[0] - item.at[0], at[1] - item.at[1], at[2] - item.at[2]) < 1e-4 && Math.abs(angle(turn, item.turn)) < 0.01) return false;
    this.items.move(item, at, turn);
    return true;
  }

  // Where the item goes for a ray from the eye.
  find(hold, origin, direction) {
    const { item, off } = hold, on = item.kind.on, options = { skip: hold.family, far: 9 };
    if (on === 'wall' || on === 'ceiling') {
      const hit = this.picker.cast(origin, direction, { ...options, furniture: false });
      if (!hit || hit.door) return null;               // a picture does not hang on a door
      const n = hit.normal, flat = Math.abs(n.y) < 0.3;
      if (on === 'ceiling') { const up = this.picker.cast(hit.point.clone().addScaledVector(n, 0.05), new THREE.Vector3(0, 1, 0), { ...options, furniture: false }); const z = n.y < -0.7 ? hit.feet : up?.feet; return z && { at: [z[0], z[1], z[2]], turn: hold.want, good: true }; }
      if (!flat) return null;
      const turn = Math.atan2(n.x, n.z) / RAD, box = item.shape.box, floor = this.floorBelow(hit.feet[0] + n.x * 0.5, hit.feet[1] - n.z * 0.5, hit.feet[2]);
      // The place on the wall where it was held stays below the pointer.
      hold.grip ??= off[2];
      const along = hold.slide ??= (off[0] * Math.cos(item.turn * RAD) + off[1] * Math.sin(item.turn * RAD));
      const x = hit.feet[0] + Math.cos(turn * RAD) * along, y = hit.feet[1] + Math.sin(turn * RAD) * along;
      const low = floor === null ? -Infinity : floor - box.z[0], z = item.kind.group === 'Curtains' ? (floor ?? item.at[2]) + 0.05 : Math.max(low, hit.feet[2] + hold.grip);
      return { at: [x, y, z], turn: ((turn % 360) + 360) % 360, good: !this.onWall(item, x, y, z, turn, hold.family) };
    }
    let x, y, z;
    if (on === 'table') {
      const hit = this.picker.cast(origin, direction, options);
      if (!hit) return null;
      if (hit.door)return null;
      let base = hit.item ?? hit.piece;
      if (hit.normal.y > 0.7) { [x, y, z] = hit.feet; if (z > hold.from.at[2] + 0.02 || !hold.started) { hold.off = [0, 0, 0]; } }
      else { const b = this.picker.below(hit.feet[0] + hit.normal.x * 0.35, hit.feet[1] - hit.normal.z * 0.35, hit.feet[2] + 0.02, { skip: hold.family }); if (!b || b.door || !(b.normal?.y>.7))return null; base = b.item ?? b.piece; [x, y, z] = [hit.feet[0] + hit.normal.x * 0.35, hit.feet[1] - hit.normal.z * 0.35, b.z]; }
      return { at: [x, y, z + 0.002 - item.shape.box.z[0]], turn: hold.want, good: !base || supports(base.kind,item.kind) };
    }
    // A new piece follows the person to a different floor.
    if (hold.preview) { const z0 = this.walker.house.levelAt(this.walker.z).z; hold.height = z0; item.at[2] = z0; }
    // On the floor: the point where it is held stays at its height, so the piece stays below the pointer.
    const down = direction.y / FOOT, high = hold.height - origin.y / FOOT;
    let t = down * high > 0 ? high / down : Infinity;
    const flat = Math.hypot(direction.x, direction.z) / FOOT, limit = 22 / flat;
    t = Math.min(t, limit);
    x = origin.x / FOOT + direction.x / FOOT * t + off[0]; y = -origin.z / FOOT - direction.z / FOOT * t + off[1];
    const result = this.settle(item, x, y, hold.want, hold.family);
    if ((hold.preview || hold.direct) && result.good) {
      // The floor plane can continue behind a wall or under a staircase.
      // Reject hidden drops so the preview cannot disappear on release.
      const surface = this.picker.cast(origin, direction, { skip: hold.family, far: t });
      if (surface && surface.feet[2] > result.at[2] + .28) result.good = false;
      if (hold.direct && down*high<=0) result.good=false;
    }
    return result;
  }

  floorBelow(x, y, z) { return this.walker.ground(x, y, this.walker.house.levelAt(z - 0.5).z + 0.2); }

  // Two pieces on a wall must not cover each other.
  onWall(item, x, y, z, turn, skip) {
    const box = item.shape.box, me = { ...boxOf(item, [x, y, z], turn), d: 0.1 };
    return this.items.list.some(o => !skip.has(o) && o.kind.on === 'wall' && o.kind.group !== 'Curtains' && item.kind.group !== 'Curtains' && Math.abs(angle(o.turn, turn)) < 5 && z + box.z[0] < o.at[2] + o.shape.box.z[1] - 0.02 && z + box.z[1] > o.at[2] + o.shape.box.z[0] + 0.02 && apart(me, { ...boxOf(o, o.at, o.turn), d: 0.1 }));
  }

  // The nearest good place on the floor for a piece: out of the walls, flat against a wall, and in line with others.
  settle(item, x, y, turn, skip = new Set([item])) {
    const z = this.floorBelow(x, y, item.at[2] + 0.6), { box } = item.shape;
    if (z === null) return { at: [x, y, item.at[2]], turn, good: false };
    const free = !!item.kind.free, low = z + 0.35, high = z + Math.max(0.5, box.z[1]), fixed = [], others = [];
    for (const c of this.walker.colliders) {
      if (c.off || c.item && skip.has(c.item) || c.z1 <= low || c.z0 >= high) continue;
      if (Math.min(c.a[0], c.b[0]) - c.r > x + 9 || Math.max(c.a[0], c.b[0]) + c.r < x - 9 || Math.min(c.a[1], c.b[1]) - c.r > y + 9 || Math.max(c.a[1], c.b[1]) + c.r < y - 9) continue;
      (c.item ? others : fixed).push(strip(c.a, c.b, c.r, c.wall));
    }
    const at = [x, y, z];
    // The back of the piece turns to a wall that is near and nearly parallel.
    const back = [-Math.sin(turn * RAD), Math.cos(turn * RAD)], me = boxOf(item, at, turn);
    let near = NEAR_WALL + 0.5, wallTurn = null;
    for (const w of fixed) for (const s of [1, -1]) {
      const n = [-w.u[1] * s, w.u[0] * s], facing = -(n[0] * back[0] + n[1] * back[1]);       // the face of the wall that looks to n
      if (facing < 0.9) continue;
      const dist = (me.x - w.x) * n[0] + (me.y - w.y) * n[1] - w.d - reach(me, n), along = Math.abs((me.x - w.x) * w.u[0] + (me.y - w.y) * w.u[1]);
      if (along < w.w + 0.5 && dist > -2 && dist < near && w.w > 0.8) { near = dist; wallTurn = Math.atan2(n[0], -n[1]) / RAD; }
    }
    if (wallTurn !== null && Math.abs(angle(wallTurn, turn)) < 26 && !free) turn = wallTurn;
    if (free) { const ok = !fixed.some(w => { const m = apart(boxOf(item, at, turn), w); return m && Math.hypot(...m) > 0.35; }); return { at, turn, good: ok }; }

    const push = list => { let moved = false; for (let k = 0; k < 6; k++) { let deep = null; for (const b of list) { const m = apart(boxOf(item, at, turn), b); if (m && (!deep || Math.hypot(...m) > Math.hypot(...deep))) deep = m; } if (!deep) break; const l = Math.hypot(...deep); at[0] += deep[0] * (1 + GAP * 0.02 / l) ; at[1] += deep[1] * (1 + GAP * 0.02 / l); moved = true; } return moved; };
    push(fixed);
    // Flat against each wall that is near.
    for (const w of fixed) for (const s of [1, -1]) {
      const n = [-w.u[1] * s, w.u[0] * s], r = boxOf(item, at, turn), dist = (r.x - w.x) * n[0] + (r.y - w.y) * n[1] - w.d - reach(r, n), side = Math.abs(r.u[0] * n[0] + r.u[1] * n[1]);
      if ((side < 0.03 || side > 0.9995) && dist > GAP && dist < NEAR_WALL && Math.abs((r.x - w.x) * w.u[0] + (r.y - w.y) * w.u[1]) < w.w + reach(r, w.u) - 0.3) { at[0] -= n[0] * (dist - GAP); at[1] -= n[1] * (dist - GAP); }
    }
    push(others);
    push(fixed);
    this.lineUp(item, at, turn, skip);
    const r = boxOf(item, at, turn), hit = list => list.some(b => { const m = apart(r, b); return m && Math.hypot(...m) > 0.06; });
    return { at, turn: ((turn % 360) + 360) % 360, good: !hit(fixed) && !hit(others) };
  }

  // Sides or middles in one line with a piece beside it.
  lineUp(item, at, turn, skip) {
    const me = boxOf(item, at, turn);
    let best = null, least = LINE_UP;
    for (const o of this.items.list) {
      if (skip.has(o) || o.kind.on !== 'floor' || o.kind.free || Math.abs(o.at[2] - at[2]) > 0.5) continue;
      const a = Math.abs(angle(o.turn, turn)) % 90;
      if (Math.min(a, 90 - a) > 1.5) continue;
      const r = boxOf(o, o.at, o.turn), dx = me.x - r.x, dy = me.y - r.y;
      if (Math.hypot(dx, dy) > 9) continue;
      for (const n of [me.u, [-me.u[1], me.u[0]]]) {
        const far = dx * n[0] + dy * n[1], p = reach(me, n), q = reach(r, n);
        for (const want of [0, q - p, p - q]) { const off = Math.abs(far - want); if (off < least && off > 1e-3) { least = off; best = [n[0] * (want - far), n[1] * (want - far)]; } }
      }
    }
    if (best) { at[0] += best[0]; at[1] += best[1]; }
  }

  turn(by) { if (this.hold) { const step = Math.abs(by) >= 15 ? 15 : 1; this.hold.want = Math.round((this.hold.want + by) / step) * step; } }

  // Ends the movement. A place that is not free sends the item back to the last good place.
  drop(cancel = false) {
    const { hold } = this;
    if (!hold) return null;
    this.hold = null;
    const { item } = hold, end = cancel ? hold.from : hold.good ? { at: item.at, turn: item.turn } : hold.last;
    this.items.move(item, end.at, end.turn);
    for (const one of hold.family) one.held = false;
    if (item.kind.on === 'table') this.items.findParent(item);
    this.items.busy = false;
    this.items.changed();
    return { item, from: hold.from, to: { at: [...item.at], turn: item.turn } };
  }
}
