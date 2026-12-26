// A small building kit. All sizes are in feet, with x to the right, y to the back and z up,
// the same as house.json. The kit joins everything of one material into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const FOOT = 0.3048;
export const toWorld = (x, y, z) => new THREE.Vector3(x * FOOT, z * FOOT, -y * FOOT);
const TO_WORLD = new THREE.Matrix4().set(FOOT, 0, 0, 0, 0, 0, FOOT, 0, 0, -FOOT, 0, 0, 0, 0, 0, 1);
const UP = new THREE.Matrix4().makeRotationX(Math.PI / 2);   // three.js cylinders stand on y

export class Kit {
  constructor() {
    this.parts = new Map();
    this.blocks = [];           // what stops a person
    this.matrix = new THREE.Matrix4();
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
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }

  // A box from [x0, x1], [y0, y1], [z0, z1]. round softens the edges.
  box(material, x, y, z, round = 0) {
    const w = x[1] - x[0], d = y[1] - y[0], h = z[1] - z[0];
    const r = Math.min(round, w / 2, d / 2, h / 2) * 0.999;
    const g = r > 0 ? new RoundedBoxGeometry(w, d, h, 3, r) : new THREE.BoxGeometry(w, d, h);
    this.put(material, g.translate((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2));
  }

  // A standing cylinder or cone.
  post(material, x, y, z, r0, r1 = r0, sides = 20) {
    this.put(material, new THREE.CylinderGeometry(r1, r0, z[1] - z[0], sides).applyMatrix4(UP).translate(x, y, (z[0] + z[1]) / 2));
  }

  // A turned part. The profile is a list of [radius, height].
  turned(material, x, y, z, profile, sides = 20) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), sides);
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
    const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const w = Math.max(...outline.map(p => Math.abs(p[0] - cx))), h = Math.max(...outline.map(p => Math.abs(p[1] - cz)));
    const inner = outline.map(([x, z]) => [cx + (x - cx) * (1 - slope / w), cz + (z - cz) * (1 - slope / h)]);
    const points = [], top = y + side * depth;
    const tri = (a, b, c) => points.push(...(side < 0 ? [a, b, c] : [a, c, b]).flat());
    outline.forEach(([x, z], i) => {
      const n = (i + 1) % outline.length, a = [x, y, z], b = [outline[n][0], y, outline[n][1]];
      const c = [inner[n][0], top, inner[n][1]], d = [inner[i][0], top, inner[i][1]];
      tri(a, b, c);
      tri(a, c, d);
      tri(d, c, [cx, top, cz]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
    g.computeVertexNormals();
    this.put(material, g);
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
      mesh.name = `${name}:${material.name}`;
      mesh.castShadow = cast && !material.transparent && !material.userData.noShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

export const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

// Gives each face a texture position in feet, so a pattern has its true size everywhere.
function flatUv(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(n.getZ(i));
    uv[i * 2] = ax > ay && ax > az ? y : x;
    uv[i * 2 + 1] = az > ax && az > ay ? y : z;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
