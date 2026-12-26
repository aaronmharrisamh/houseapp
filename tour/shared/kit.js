// A small building kit. All sizes are in feet, with x to the right, y to the back and z up,
// the same as house.json. The kit joins everything of one material into one mesh.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { random } from './textures.js';

export const FOOT = 0.3048;
// Two faces in one plane flicker, because the graphics card cannot decide which one is in front. So where two parts meet,
// one of them ends a hair behind the face of the other one. This is 1.2 mm.
export const HAIR = 0.004;
export const toWorld = (x, y, z) => new THREE.Vector3(x * FOOT, z * FOOT, -y * FOOT);
const TO_WORLD = new THREE.Matrix4().set(FOOT, 0, 0, 0, 0, 0, FOOT, 0, 0, -FOOT, 0, 0, 0, 0, 0, 1);
const UP = new THREE.Matrix4().makeRotationX(Math.PI / 2);   // three.js cylinders stand on y

export class Kit {
  constructor() {
    this.parts = new Map();
    this.blocks = [];           // what stops a person
    this.lamps = [];            // what gives light, for the light tracer
    this.matrix = new THREE.Matrix4();
    this.faces = new Map();     // the faces of all boxes, by their plane
  }

  // Draws with a new origin. turn is in degrees, counterclockwise from above.
  at(x, y, z, turn, draw) {
    const old = this.matrix;
    this.matrix = old.clone().multiply(new THREE.Matrix4().makeRotationZ(turn * Math.PI / 180).setPosition(x, y, z));
    draw(this);
    this.matrix = old;
  }

  // The same, with any rotation.
  with(matrix, draw) {
    const old = this.matrix;
    this.matrix = old.clone().multiply(matrix);
    draw(this);
    this.matrix = old;
  }

  put(material, geometry, keepUv = false) {
    if (!material) throw new Error('A part has no material.');
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!keepUv) flatUv(g);
    g.applyMatrix4(this.matrix).applyMatrix4(TO_WORLD);
    // In a mirrored space, each triangle has its front at the back. So two of its corners change places.
    if (this.matrix.determinant() < 0) for (const { array, itemSize: n } of Object.values(g.attributes)) for (let i = 0; i < array.length; i += n * 3) for (let k = 0; k < n; k++) { const v = array[i + n + k]; array[i + n + k] = array[i + n * 2 + k]; array[i + n * 2 + k] = v; }
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }

  // Looks at the six faces of a new box. When one of them lies in the plane of a face that is already there, looks in the
  // same direction and covers a part of it, the new face goes back by a hair. Returns the new sizes.
  apart(box) {
    const e = this.matrix.elements, size = box.map(v => [...v]), axes = [0, 4, 8].map(i => { const l = Math.hypot(e[i], e[i + 1], e[i + 2]); return { l, n: [e[i] / l, e[i + 1] / l, e[i + 2] / l] }; });
    for (let k = 0; k < 3; k++) for (const s of [0, 1]) {
      const a = axes[k], [i, j] = [(k + 1) % 3, (k + 2) % 3], n = s ? a.n : a.n.map(v => -v), look = n.map(v => Math.round(v * 500)).join(), half = m => axes[m].n.map(v => v * axes[m].l * (size[m][1] - size[m][0]) / 2), u = half(i), v = half(j);
      for (let turn = 0; ; turn++) {
        const q = [0, 0, 0]; q[k] = size[k][s]; q[i] = (size[i][0] + size[i][1]) / 2; q[j] = (size[j][0] + size[j][1]) / 2;
        const p = [0, 1, 2].map(m => e[m] * q[0] + e[m + 4] * q[1] + e[m + 8] * q[2] + e[m + 12]), d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2], cell = Math.round(d * 500), face = { p, u, v, d };
        const there = turn < 5 && [cell - 1, cell, cell + 1].some(c => this.faces.get(`${look} ${c}`)?.some(f => Math.abs(f.d - d) < 2e-4 && covers(f, face)));
        if (there) { size[k][s] += (s ? -1 : 1) * Math.min(HAIR / a.l, (size[k][1] - size[k][0]) * 0.2); continue; }
        const key = `${look} ${cell}`, list = this.faces.get(key);
        if (list) list.push(face); else this.faces.set(key, [face]);
        break;
      }
    }
    return size;
  }

  // A box from [x0, x1], [y0, y1], [z0, z1]. round softens the edges. A small edge needs few points.
  box(material, ...sizes) {
    const round = sizes[3] ?? 0, [x, y, z] = this.apart(sizes.slice(0, 3)), w = x[1] - x[0], d = y[1] - y[0], h = z[1] - z[0];
    const r = Math.min(round, w / 2, d / 2, h / 2) * 0.999;
    const g = r > 0 ? new RoundedBoxGeometry(w, d, h, r < 0.031 ? 1 : r < 0.065 ? 2 : 3, r) : new THREE.BoxGeometry(w, d, h);
    this.put(material, g.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2));
  }

  // A standing cylinder or cone.
  post(material, x, y, z, r0, r1 = r0, sides = 20) {
    this.put(material, new THREE.CylinderGeometry(r1, r0, z[1] - z[0], sides).applyMatrix4(UP).translate(x, y, (z[0] + z[1]) / 2));
  }

  // A turned part. The profile is a list of [radius, height].
  // hollow is for a bowl that a person sees from above: the profile goes from the middle to the edge.
  turned(material, x, y, z, profile, sides = 20, hollow = false) {
    const g = new THREE.LatheGeometry((hollow ? [...profile].reverse() : profile).map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), sides);
    this.put(material, g.applyMatrix4(UP).translate(x, y, z));
  }

  ball(material, x, y, z, r, sx = 1, sy = 1, sz = 1, sides = 18) {
    this.put(material, new THREE.SphereGeometry(r, sides, Math.ceil(sides * 0.7)).scale(sx, sy, sz).translate(x, y, z));
  }

  // A bar from one point to a second point. Its height stays vertical.
  bar(material, from, to, width, height = width, round = 0) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), along = b.clone().sub(a), length = along.length();
    along.normalize();
    let side = new THREE.Vector3(0, 0, 1).cross(along);
    if (side.lengthSq() < 1e-6) side.set(0, 1, 0);
    side.normalize();
    const matrix = new THREE.Matrix4().makeBasis(along, side, along.clone().cross(side)).setPosition(a);
    this.with(matrix, () => this.box(material, [0, length], [-width / 2, width / 2], [-height / 2, height / 2], round));
  }

  // A round bar through a list of points.
  tube(material, points, r, sides = 10, segments = points.length * 8) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
    this.put(material, new THREE.TubeGeometry(curve, segments, r, sides));
  }

  // A flat shape on the floor plan. up is false for a ceiling.
  flat(material, poly, z, up = true, holes = []) {
    const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(...p)));
    shape.holes = holes.map(h => new THREE.Path(h.map(p => new THREE.Vector2(...p))));
    const g = new THREE.ShapeGeometry(shape).translate(0, 0, z);
    if (!up) {
      const flipped = g.toNonIndexed(), p = flipped.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const a = [p.getX(i), p.getY(i), p.getZ(i)];
        p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
        p.setXYZ(i + 1, ...a);
      }
      flipped.computeVertexNormals();
      this.put(material, flipped);
    } else this.put(material, g);
  }

  // A shape on the floor plan with a height.
  solid(material, poly, z) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(...p))), { depth: z[1] - z[0], bevelEnabled: false });
    this.put(material, g.translate(0, 0, z[0]));
  }

  // A shape seen from the side, as [across, up], that goes along y from y[0] to y[1]. bevel rounds the edges.
  profile(material, poly, y, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(...p))),
      { depth: y[1] - y[0] - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 8 });
    // The shape lies in x, y and goes up. Stand it up: its y becomes z, and it goes along -y.
    this.put(material, g.applyMatrix4(UP).translate(0, y[1] - bevel, 0));
  }

  // A raised panel on a face that looks to -y (side -1) or +y (side 1). The outline is convex.
  panel(material, outline, y, side, depth = 0.035, slope = 0.1) {
    outline = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
    const x = outline.map(p => p[0]), z = outline.map(p => p[1]), cx = (Math.min(...x) + Math.max(...x)) / 2, cz = (Math.min(...z) + Math.max(...z)) / 2;
    slope = Math.min(slope, (Math.max(...x) - cx) * 0.45, (Math.max(...z) - cz) * 0.45);
    // Each corner of the inner outline is at the same distance from its two edges.
    const n = outline.length, away = outline.map((p, i) => { const q = outline[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
    const inner = outline.map((p, i) => { const e = away[(i + n - 1) % n], f = away[i], k = slope / Math.max(0.35, 1 + e[0] * f[0] + e[1] * f[1]); return [p[0] + (e[0] + f[0]) * k, p[1] + (e[1] + f[1]) * k]; });
    // At the end of an arch the edges are shorter than the slope, and the inner outline would cross itself. So each of its
    // corners keeps the distance from all edges.
    for (let round = 0; round < 16; round++) for (const q of inner) outline.forEach((p, i) => {
      const r = outline[(i + 1) % n], [ex, ez] = [r[0] - p[0], r[1] - p[1]], t = ((q[0] - p[0]) * ex + (q[1] - p[1]) * ez) / (ex * ex + ez * ez), off = (q[0] - p[0]) * away[i][0] + (q[1] - p[1]) * away[i][1];
      if (t >= 0 && t <= 1 && Math.abs(off) < slope - 1e-6) { q[0] += away[i][0] * (slope - off); q[1] += away[i][1] * (slope - off); }
    });
    // Points that are now at one place become one point, or there are fine cracks between the triangles.
    for (let i = n - 1; i >= 0; i--) { const next = inner[(i + 1) % n]; if (Math.hypot(inner[i][0] - next[0], inner[i][1] - next[1]) < 5e-3) inner[i] = next; }
    const flat = inner.filter((p, i) => p !== inner[(i + 1) % n]);
    const points = [], top = y + side * depth;
    const tri = (a, b, c) => points.push(...(side < 0 ? [a, b, c] : [a, c, b]).flat());
    outline.forEach(([x, z], i) => {
      const n = (i + 1) % outline.length, a = [x, y, z], b = [outline[n][0], y, outline[n][1]];
      const c = [inner[n][0], top, inner[n][1]], d = [inner[i][0], top, inner[i][1]];
      tri(a, b, c);
      tri(a, c, d);
    });
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat.map(p => new THREE.Vector2(...p)), [])) { const [p, q, r] = [i, j, k].map(v => flat[v]), left = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0; tri(...(left ? [p, q, r] : [p, r, q]).map(v => [v[0], top, v[1]])); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
    g.computeVertexNormals();
    this.put(material, g);
  }

  // A molding on a wall, from x[0] to x[1]. The outline is a list of [depth, height], from the wall below to the wall
  // above. The wall is at y, and side is 1 when the room is at +y. Corners between steep and flat parts stay sharp.
  mold(material, outline, x, y, side, z = 0) {
    const points = [], normals = [], uv = [];
    let along = 0;
    for (let i = 0; i + 1 < outline.length; i++) {
      const [d0, h0] = outline[i], [d1, h1] = outline[i + 1], long = Math.hypot(d1 - d0, h1 - h0);
      if (long < 1e-6) continue;
      const n = [0, side * (h1 - h0) / long, -(d1 - d0) / long], a = [x[0], y + side * d0, z + h0], b = [x[1], y + side * d0, z + h0], c = [x[1], y + side * d1, z + h1], e = [x[0], y + side * d1, z + h1];
      for (const [p, u, v] of (side > 0 ? [[a, 0, 0], [c, 1, 1], [b, 1, 0], [a, 0, 0], [e, 0, 1], [c, 1, 1]] : [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [e, 0, 1]])) { points.push(...p); normals.push(...n); uv.push(x[u], along + v * long); }
      along += long;
    }
    // The two ends.
    for (const three of THREE.ShapeUtils.triangulateShape(outline.map(p => new THREE.Vector2(...p)), [])) for (const e of [0, 1]) {
      const [a, b, c] = three.map(i => outline[i]), left = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      for (const [d, h] of left === (side > 0) === !!e ? [a, b, c] : [a, c, b]) { points.push(x[e], y + side * d, z + h); normals.push(e ? 1 : -1, 0, 0); uv.push(y + side * d, z + h); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.put(material, g, true);
  }

  // A cushion: a box that is thick in the middle, with soft corners and small folds. piping is a cord along its edges.
  pad(material, x, y, z, { puff = 0.09, r = 0.13, folds = 1, piping = null, seed = 1 } = {}) {
    const w = x[1] - x[0], d = y[1] - y[0], h = z[1] - z[0], q = Math.min(r, h * 0.48, w * 0.3, d * 0.3), half = [w / 2, d / 2, h / 2], bend = 0.012 * folds;
    const wave = (a, b) => Math.sin(a * 2.7 + seed * 1.9 + Math.sin(b * 1.9 + seed)) * Math.sin(b * 3.1 + seed * 2.3), round = k => Math.max(0, 1 - Math.abs(k) ** 2.6);
    // A grid on each of the 6 faces. The lines are close together at the round edges.
    const line = size => { const out = [], flat = size - q; for (let i = 0; i <= 3; i++) out.push(-size + q * (1 - Math.cos(i / 3 * Math.PI / 2))); const n = Math.max(2, Math.min(10, Math.round(flat * 2 / 0.22))); for (let i = 1; i < n; i++) out.push(-flat + flat * 2 * i / n); return [...out, ...out.slice(0, 4).map(v => -v).reverse()]; };
    const lines = half.map(line), points = [], index = [];
    for (const [a, b, c, s] of [[0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1]]) {
      const first = points.length / 3, A = lines[a], B = lines[b];
      for (const v of B) for (const u of A) {
        const p = [0, 0, 0];
        p[a] = u; p[b] = v; p[c] = s * half[c];
        // The round edge: the nearest point of the inner box, and from there the radius.
        const inner = p.map((k, i) => Math.max(-half[i] + q, Math.min(half[i] - q, k))), off = p.map((k, i) => k - inner[i]), l = Math.hypot(...off) || 1;
        const o = inner.map((k, i) => k + off[i] / l * q), n = o.map((k, i) => k / half[i]);
        points.push(o[0] + Math.sign(o[0]) * puff * 0.35 * round(n[1]) * round(n[2]) * Math.abs(n[0]) ** 6 + bend * wave(o[1] * 2, o[2] * 3), o[1] + Math.sign(o[1]) * puff * 0.35 * round(n[0]) * round(n[2]) * Math.abs(n[1]) ** 6 + bend * wave(o[2] * 3, o[0] * 2), o[2] + n[2] * puff * round(n[0]) * round(n[1]) + bend * wave(o[0] * 1.6, o[1] * 1.6) * Math.abs(n[2]));
      }
      for (let j = 0; j + 1 < B.length; j++) for (let i = 0; i + 1 < A.length; i++) { const k = first + j * A.length + i, m = k + A.length; index.push(k, k + 1, m + 1, k, m + 1, m); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setIndex(index);
    const smooth = mergeVertices(g, 1e-4);
    smooth.computeVertexNormals();
    this.put(material, smooth.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2));
    if (piping) for (const s of [0, 1]) {
      const e = q * 0.42, X = [x[0] + e * 0.4, x[1] - e * 0.4], Y = [y[0] + e * 0.4, y[1] - e * 0.4], zz = s ? z[1] - q * 0.55 : z[0] + q * 0.55, c = Math.min(w, d) * 0.12, loop = [];
      for (const [cx, cy, a0] of [[X[1] - c, Y[1] - c, 0], [X[0] + c, Y[1] - c, 90], [X[0] + c, Y[0] + c, 180], [X[1] - c, Y[0] + c, 270]]) for (let k = 0; k <= 4; k++) { const a = (a0 + k * 22.5) * Math.PI / 180; loop.push([cx + c * Math.cos(a), cy + c * Math.sin(a), zz]); }
      this.put(piping, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop.map(v => new THREE.Vector3(...v)), true, 'centripetal'), 48, 0.022, 5, true));
    }
  }

  // Many leaves around a center. Each leaf is a small bent shape. inner is the part of the ball that has no leaves.
  foliage(material, at, r, { count = 200, size = 0.16, seed = 1, flat = 1, inner = 0.55, long = 1.7, up = 0.35 } = {}) {
    const q = random(seed), points = [], normals = [], uv = [], a = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const z = q() * 2 - 1, f = q() * 6.2832, k = Math.sqrt(1 - z * z), d = r * (inner + (1 - inner) * q() ** 0.6);
      n.set(k * Math.cos(f), k * Math.sin(f), z);
      a.copy(n).multiplyScalar(d).multiply({ x: 1, y: 1, z: flat }).add({ x: at[0], y: at[1], z: at[2] });
      t.set(q() - 0.5, q() - 0.5, q() - 0.5 + up * 0.5).addScaledVector(n, 0.5).normalize();
      s.crossVectors(t, n).normalize();
      const l = size * long * (0.7 + q() * 0.6), w = size * 0.5 * (0.7 + q() * 0.6), face = new THREE.Vector3().crossVectors(s, t).lerp(n, 0.55).normalize(), sag = n.clone().multiplyScalar(-l * 0.18);
      const p = [a.clone(), a.clone().addScaledVector(t, l * 0.5).addScaledVector(s, w), a.clone().addScaledVector(t, l * 0.5).addScaledVector(s, -w), a.clone().addScaledVector(t, l).add(sag)];
      for (const j of [0, 1, 2, 1, 3, 2]) { points.push(...p[j]); normals.push(...face); uv.push(p[j].x, p[j].z); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.put(material, g, true);
  }

  // A picture that looks to -y. Its lower left corner is at x[0], z[0].
  picture(material, x, y, z) {
    const g = new THREE.PlaneGeometry(x[1] - x[0], z[1] - z[0]).applyMatrix4(UP).translate((x[0] + x[1]) / 2, y, (z[0] + z[1]) / 2);
    this.put(material, g, true);
  }

  // A flat picture that lies on the floor or on a table. Its top is at y[1].
  mat(material, x, y, z) {
    this.put(material, new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0]).translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z), true);
  }

  // A picture that follows a line on a wall, for example a border beside the stairs. One picture is long feet long.
  strip(material, from, to, height, long, endHeight = height) {
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]) / long, up = z => [0, 0, z];
    const add = (p, q) => p.map((v, i) => v + q[i]);
    const [a, b, c, e] = [from, to, add(to, up(endHeight)), add(from, up(height))], uv = [[0, 0], [d, 0], [d, 1], [0, 1]];
    const g = new THREE.BufferGeometry(), order = [0, 1, 2, 0, 2, 3], points = [a, b, c, e];
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap(i => points[i]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap(i => uv[i]), 2));
    g.computeVertexNormals();
    this.put(material, g, true);
  }

  // A lamp for the light tracer. light is its strength in red, green and blue: a surface that is 1 meter away gets
  // this irradiance. r is the size of a ball. half gives a flat lamp with these half sizes in x and y that shines down.
  // cone is 1 for a wide light down, and more for a narrow light.
  lamp(at, light, { r = 0.15, half = null, cone = half ? 1 : 0, down = [0, 0, -1] } = {}) {
    const world = this.matrix.clone().premultiply(TO_WORLD), turn = v => new THREE.Vector3(...v).transformDirection(world);
    this.lamps.push({ at: new THREE.Vector3(...at).applyMatrix4(world), light, r: r * FOOT, cone, down: turn(down), side: half ? turn([1, 0, 0]).multiplyScalar(half[0] * FOOT) : null, wide: half ? half[1] * FOOT : 0 });
  }

  // Stops a person at a box. The box can be turned with at().
  block(x, y, z = [0, 4]) {
    const w = x[1] - x[0], d = y[1] - y[0], r = Math.min(w, d) / 2, cx = (x[0] + x[1]) / 2, cy = (y[0] + y[1]) / 2;
    const ends = w > d ? [[x[0] + r, cy], [x[1] - r, cy]] : [[cx, y[0] + r], [cx, y[1] - r]];
    const [a, b] = ends.map(([px, py]) => new THREE.Vector3(px, py, 0).applyMatrix4(this.matrix));
    this.blocks.push({ a: [a.x, a.y], b: [b.x, b.y], z0: a.z + z[0], z1: a.z + z[1], r });
  }

  build(name, { cast = true } = {}) {
    const group = new THREE.Group();
    group.name = name;
    for (const [material, parts] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      // The place on the light map. -1 means that the light comes from the probes. All meshes have it, so they share their shaders.
      mesh.geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count * 2).fill(-1), 2));
      mesh.name = `${name}:${material.name}`;
      mesh.castShadow = cast && !material.transparent && !material.userData.noShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

// Do two rectangles in one plane cover each other? p is the middle, and u and v go from there to the middle of an edge.
function covers(a, b) {
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], far = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
  for (const m of [a.u, a.v, b.u, b.v]) { const l = Math.sqrt(dot(m, m)); if (l < 1e-6 || Math.abs(dot(far, m)) > Math.abs(dot(a.u, m)) + Math.abs(dot(a.v, m)) + Math.abs(dot(b.u, m)) + Math.abs(dot(b.v, m)) - 2e-3 * l) return false; }
  return true;
}

export const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Gives each face a texture position in feet, so a pattern has its true size everywhere. The three corners of a
// triangle look in the same direction, or the pattern on a round shape gets stretched.
function flatUv(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const sum = k => Math.abs(n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k)), ax = sum(0), ay = sum(1), az = sum(2), side = ax > ay && ax > az, flat = az > ax && az > ay;
    for (let j = i; j < i + 3; j++) { uv[j * 2] = side ? p.getY(j) : p.getX(j); uv[j * 2 + 1] = flat ? p.getY(j) : p.getZ(j); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
