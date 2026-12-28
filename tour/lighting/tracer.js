// CPU picking trees for fixed structure, package furniture and live additions.
import * as THREE from 'three';
import { treesInBackground, trianglesOf } from './bvh.js';

const solid = m => m && m.visible !== false && !(m.transparent && m.opacity < 0.95) && !m.userData.noShadow && m.name !== 'reflection';

// The triangles of a mesh in the space of root.
function pointsOf(mesh, root = null) {
  const g = mesh.userData.pick ?? mesh.geometry, p = g.attributes.position, index = g.index, n = index ? index.count : p.count, out = new Float32Array(n * 3), v = new THREE.Vector3();
  const m = root ? new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld) : mesh.matrixWorld;
  for (let i = 0; i < n; i++) v.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(m).toArray(out, i * 3);
  return out;
}

export class Surfaces {
  list = []; ids = new Map();
  of(material) {
    if (!this.ids.has(material)) { this.ids.set(material, this.list.length); this.list.push(material); }
    return this.ids.get(material);
  }
  table() {
    return this.list.flatMap(m => [...(m.userData.light?.albedo ?? m.color.toArray().map(v => Math.min(0.85, v * 0.6))), m.side === THREE.DoubleSide ? 1 : 0]);
  }
}

// A door that fades near the eye is as solid for the light as before.
const partsOf = (root, surfaces) => {
  const parts = [];
  root.updateMatrixWorld(true);
  root.traverse(o => { const material = o.userData.solid ?? o.material; if (o.isMesh && solid(material)) parts.push({ position: pointsOf(o, root), surface: surfaces.of(material) }); });
  return parts;
};

export class Tracer {
  surfaces = new Surfaces();
  shapes = new Map();
  objects = [];
  version = 0;

  constructor(groups, furniture) {
    this.groups = groups;
    this.furniture = furniture.filter(f => f.group.parent?.isScene);
    for (const [index, item] of this.furniture.entries()) item.shape = { key: 'package:' + index };
  }

  async prepare() {
    const fixed = [];
    for (const group of this.groups) {
      group.updateMatrixWorld(true);
      group.traverse(mesh => {
        if (mesh.isMesh && solid(mesh.material))
          fixed.push({ position: pointsOf(mesh), surface: this.surfaces.of(mesh.material) });
      });
    }
    const shapes = new Map();
    for (const o of this.objects) shapes.set(o.key, o.root);
    for (const f of this.furniture) shapes.set(f.shape.key, f.group);
    const lists = [fixed, ...Array.from(shapes.values(), root => partsOf(root, this.surfaces))];
    const trees = await treesInBackground(lists.map(l => l.length ? l : null));
    this.fixed = trees[0];
    let i = 1;
    for (const key of shapes.keys()) this.shapes.set(key, trees[i++]);
    this.groups = null;
    this.objects = [];
  }

  // One shape for the ray test: the solid meshes of a piece of furniture in its own space.
  shape(key, root) {
    if (!this.shapes.has(key)) {
      const parts = partsOf(root, this.surfaces);
      this.shapes.set(key, parts.length ? trianglesOf(parts) : null);
    }
    return this.shapes.get(key);
  }

  setObjects(objects) {
    if (this.fixed) {
      for (const o of objects) this.shape(o.key, o.root);
      this.version++;
    } else this.objects = objects;
  }
}

export { pointsOf, solid };
