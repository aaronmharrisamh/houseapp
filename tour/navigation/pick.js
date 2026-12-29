// Finds what is below the pointer. It uses the trees of the light tracer on the processor, so it is fast enough for
// each movement of the mouse. It gives the item, the door, or the surface of the house.
import * as THREE from 'three';
import { FOOT } from '../shared/kit.js';

const FAR = 1e9;

// The nearest triangle of a tree. o and d are arrays.
export function walk({ nodes, tris }, o, d, far) {
  const ints = walk.ints.get(nodes) ?? (walk.ints.set(nodes, new Uint32Array(nodes.buffer, nodes.byteOffset, nodes.length)), walk.ints.get(nodes)), inv = d.map(v => 1 / (Math.abs(v) < 1e-12 ? 1e-12 : v)), stack = [0];
  let best = far, hit = -1;
  const enter = n => {
    let t0 = 0, t1 = best;
    for (let k = 0; k < 3; k++) { const a = (nodes[n + k] - o[k]) * inv[k], b = (nodes[n + 4 + k] - o[k]) * inv[k]; if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; } }
    return t0 <= t1 ? t0 : FAR;
  };
  while (stack.length) {
    const n = stack.pop() * 8;
    if (enter(n) >= best) continue;
    const first = ints[n + 3], count = ints[n + 7];
    if (!count) { const a = enter(first * 8), b = enter(first * 8 + 8); if (a <= b) stack.push(first + 1, first); else stack.push(first, first + 1); continue; }
    for (let i = first; i < first + count; i++) {
      const t = i * 12, ax = tris[t + 4], ay = tris[t + 5], az = tris[t + 6], bx = tris[t + 8], by = tris[t + 9], bz = tris[t + 10];
      const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz;
      if (Math.abs(det) < 1e-14) continue;
      const f = 1 / det, sx = o[0] - tris[t], sy = o[1] - tris[t + 1], sz = o[2] - tris[t + 2], u = f * (sx * px + sy * py + sz * pz);
      if (u < 0 || u > 1) continue;
      const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
      if (v < 0 || u + v > 1) continue;
      const w = f * (bx * qx + by * qy + bz * qz);
      if (w > 1e-5 && w < best) { best = w; hit = i; }
    }
  }
  return hit < 0 ? null : { t: best, tri: hit };
}
walk.ints = new WeakMap();

export class Picker {
  constructor(tracer, items, windows, doors) {
    Object.assign(this, { tracer, items, doors, ray: new THREE.Raycaster(), m: new THREE.Matrix4() });
    // The panes of the windows, as [middle, area, half width, 0, half height, 0, direction, 0].
    this.panes = Array.from({ length: windows.length / 16 }, (_, i) => windows.slice(i * 16, i * 16 + 16));
  }

  // The result has t (meters), point (world), and item, door or surface. skip is a set of items that do not count.
  cast(origin, direction, { skip = null, house = true, furniture = true, far = 100, glass = false } = {}) {
    if (!this.tracer.fixed) return null;
    const o = origin.toArray(), d = direction.toArray();
    let best = null;
    if (house) { const hit = walk(this.tracer.fixed, o, d, far); if (hit) best = { t: hit.t, tri: hit.tri, tree: this.tracer.fixed, item: null }; }
    if (glass) for (const p of this.panes) {
      const n = p.slice(12, 15), down = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], t = ((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2]) / down;
      if (!(t > 0 && t < (best?.t ?? far))) continue;
      const q = o.map((v, k) => v + d[k] * t - p[k]), along = (a, b) => Math.abs(q[0] * a[0] + q[1] * a[1] + q[2] * a[2]) <= a[0] ** 2 + a[1] ** 2 + a[2] ** 2 && b;
      if (along(p.slice(4, 7), true) && along(p.slice(8, 11), true)) best = { t, item: null, glass: true, normal: new THREE.Vector3(...n) };
    }
    if (house) best = this.doors.cast(origin, direction, best?.t ?? far) ?? best;
    if (furniture && !this.items.hidden && this.tracer.furniture) {
      for (const piece of this.tracer.furniture) {
        if (skip?.has(piece) || !piece.group.visible) continue;
        const tree = this.tracer.shapes.get(piece.shape.key);
        if (!tree) continue;
        const hit = walk(tree, o, d, best?.t ?? far);
        if (hit) best = { t: hit.t, tri: hit.tri, tree, item: null, piece };
      }
    }
    if (furniture && !this.items.hidden) for (const item of this.items.list) {
      if (skip?.has(item) || item.fade < 0.3 && !item.loose) continue;
      const tree = this.tracer.shapes.get(item.shape.key);
      if (!tree) continue;
      const e = this.m.copy(item.group.matrixWorld).invert().elements;
      const lo = [0, 1, 2].map(k => e[k] * o[0] + e[k + 4] * o[1] + e[k + 8] * o[2] + e[k + 12]), ld = [0, 1, 2].map(k => e[k] * d[0] + e[k + 4] * d[1] + e[k + 8] * d[2]);
      const hit = walk(tree, lo, ld, best?.t ?? far);
      if (hit) best = { t: hit.t, tri: hit.tri, tree, item };
    }
    if (!best) return null;
    best.point = origin.clone().addScaledVector(direction, best.t);
    best.feet = [best.point.x / FOOT, -best.point.z / FOOT, best.point.y / FOOT];
    if (best.tree) {
      const { tris } = best.tree, t = best.tri * 12, a = new THREE.Vector3(tris[t + 4], tris[t + 5], tris[t + 6]), n = a.cross(new THREE.Vector3(tris[t + 8], tris[t + 9], tris[t + 10])).normalize();
      if (best.item) n.transformDirection(best.item.group.matrixWorld);
      if (n.dot(direction) > 0) n.negate();
      best.normal = n;
      best.material = this.tracer.surfaces.list[new Uint32Array(tris.buffer, tris.byteOffset + (t + 3) * 4, 1)[0]];
    }
    return best;
  }

  // From a point of the screen: x and y go from -1 to 1.
  from(camera, x, y, options) { this.ray.setFromCamera(new THREE.Vector2(x, y), camera); return this.cast(this.ray.ray.origin, this.ray.ray.direction, options); }

  // The height of the first surface below a place, in feet. null when there is none.
  below(x, y, z, options) { const hit = this.cast(new THREE.Vector3(x * FOOT, z * FOOT, -y * FOOT), new THREE.Vector3(0, -1, 0), options); return hit && { ...hit, z: hit.feet[2] }; }
}
