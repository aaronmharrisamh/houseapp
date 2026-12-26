// The catalog: every kind of furniture that can stand in the house. docs/Furniture.md tells how to add one.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fileBytes, wait } from './assets.js';
import { FOOT, Kit } from './kit.js';

export const GROUPS = ['Seating', 'Tables', 'Beds', 'Storage', 'Lamps', 'Wall', 'Rugs', 'Curtains', 'Plants', 'Decor', 'Kitchen', 'Bath', 'Office', 'Nursery', 'Leisure', 'Outdoor', 'Own'];
export const kinds = new Map();

// id: a short name without spaces. def:
//   name, group     What a person reads, and one of the GROUPS.
//   on              Where it goes: 'floor', 'wall', 'table' or 'ceiling'. A table piece can also stand on the floor.
//   styles          { 'Name of the style': { cloth: 'linen', wood: ['cherry', { color: '#654' }] } }. The first is the default.
//   draw(kit, s, M) Makes the shape in feet around 0,0. It looks to -y. s has the values of the style, and names of
//                   finishes are finishes there. For a wall piece, the wall is at y = 0 and the middle is at z = 0.
//   model           Or a scanned model: { file, high, turn } with its height in feet. only takes the parts whose names end
//                   with this text, and finish gives a material of the file one of our finishes.
//   free            A person can walk through it, for example a rug.
export function define(id, def) {
  if (!def.name || !GROUPS.includes(def.group) || !(def.draw || def.model)) throw new Error(`The furniture ${id} needs a name, a group and a shape.`);
  kinds.set(id, { id, on: 'floor', styles: { Standard: {} }, ...def });
}

// ---- Styles --------------------------------------------------------------------

// The values of a style. A name of a finish becomes the finish.
function valuesOf(M, kind, style, more) {
  const all = Object.values(kind.styles), out = {};
  for (const [key, v] of Object.entries({ ...all[0], ...kind.styles[style], ...more })) out[key] = typeof v === 'string' && M.has(v) ? M.of(v) : Array.isArray(v) && typeof v[0] === 'string' && M.has(v[0]) && typeof v[1] === 'object' ? M.like(v[0], v[1]) : v;
  return out;
}
export const styleOf = (kind, style) => (kind.styles[style] ? style : Object.keys(kind.styles)[0]);

// ---- Scanned models ----------------------------------------------------------------

const models = new Map();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// The parts of a model file: { geometry, material }, with the file's own sizes.
export function readModel(bytes) {
  return loader.parseAsync(bytes, '').then(file => {
    const parts = [], box = new THREE.Box3();
    file.scene.updateMatrixWorld(true);
    file.scene.traverse(o => {
      if (!o.isMesh) return;
      const g = new THREE.BufferGeometry(), source = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = source.attributes.position.count;
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const a = source.attributes[name], out = new Float32Array(n * size);
        if (a) for (let i = 0; i < n; i++) { out[i * size] = a.getX(i); out[i * size + 1] = a.getY(i); if (size > 2) out[i * size + 2] = a.getZ(i); }
        g.setAttribute(name, new THREE.BufferAttribute(out, size));
      }
      g.applyMatrix4(o.matrixWorld);
      if (!source.attributes.normal) g.computeVertexNormals();
      g.computeBoundingBox();
      box.union(g.boundingBox);
      parts.push({ geometry: g, material: tidy(o.material), name: o.parent?.name || o.name });
    });
    if (!parts.length) throw new Error('The file has no shapes.');
    return { parts, box };
  });
}

function tidy(material) {
  const m = material;
  m.envMapIntensity = 1;
  if (m.alphaTest === 0 && m.transparent && m.map) { m.transparent = false; m.alphaTest = 0.4; }        // leaves
  m.shadowSide = THREE.DoubleSide;
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
  // The mean color for the light tracer.
  let mean = [0.6, 0.55, 0.5];
  if (m.map?.image) {
    const g = new OffscreenCanvas(1, 1).getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(m.map.image, 0, 0, 1, 1);
    mean = new THREE.Color().setRGB(...[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255), THREE.SRGBColorSpace).toArray();
  }
  const glow = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0;
  m.userData.light = { albedo: mean.map((v, i) => Math.min(0.85, v * m.color.toArray()[i] * (1 - m.metalness * 0.5))), emit: [0, 0, 0] };
  if (glow) m.userData.noShadow = true;
  return m;
}

// These models have an inner and an outer wall that almost touch. Each wall shows only its front, or the two flicker.
const TWO_WALLS = new Set(['basket']);
// Loads the models that some kinds need. A shape can be made after this.
export const loadModels = async names => Promise.all([...new Set(names)].filter(n => n && !models.has(n)).map(async n => {
  const model = await wait(fileBytes(`assets/models/${n}.glb`).then(readModel));
  if (TWO_WALLS.has(n)) for (const { material } of model.parts) material.side = THREE.FrontSide;
  models.set(n, model);
}));
export const modelsOf = list => list.map(({ kind }) => kinds.get(kind)?.model?.file).filter(Boolean);
export const ownModel = (name, model) => models.set(name, model);

// ---- Shapes ------------------------------------------------------------------------

// Materials belong to one house. A new palette must never reuse disposed shaders.
const libraries = new WeakMap();

// The shape of a kind with a style. Equal pieces share it. The sizes of the box are in feet: x, y to the back, z up.
export function shapeOf(M, id, style, more = null) {
  const kind = kinds.get(id);
  if (!kind) throw new Error(`There is no furniture with the name ${id}.`);
  style = styleOf(kind, style);
  const key = `${id}|${style}${more ? JSON.stringify(more) : ''}`;
  if (!libraries.has(M)) libraries.set(M,new Map());
  const shapes=libraries.get(M);
  if (shapes.has(key)) return shapes.get(key);
  const s = valuesOf(M, kind, style, more), kit = new Kit(), meshes = [];
  if (kind.model) {
    const model = models.get(kind.model.file);
    if (!model) throw new Error(`The model ${kind.model.file} is not loaded.`);
    const { high, turn = 0, colors = {}, only = null, finish = {} } = { ...kind.model, ...s }, used = model.parts.filter(p => !only || p.name.endsWith(only)), b = only ? used.reduce((box, p) => box.union(p.geometry.boundingBox), new THREE.Box3()) : model.box, k = high * FOOT / (b.max.y - b.min.y), m = new THREE.Matrix4().makeRotationY(turn * Math.PI / 180).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-(b.min.x + b.max.x) / 2, kind.on === 'ceiling' ? -b.max.y : kind.on === 'wall' ? -(b.min.y + b.max.y) / 2 : -b.min.y, kind.on === 'wall' ? -b.min.z : -(b.min.z + b.max.z) / 2));
    if (!used.length) throw new Error(`The model ${kind.model.file} has no part with the name ${only}.`);
    for (const [i, part] of used.entries()) {
      const tint = colors[part.material.name] ?? colors[i] ?? s.tint;
      meshes.push({ geometry: part.geometry.clone().applyMatrix4(m), material: finish[part.material.name] ? M.of(finish[part.material.name]) : tint ? tinted(part.material, tint) : part.material });
    }
    kind.more?.(kit, s, M);
  } else kind.draw(kit, s, M);
  for (const mesh of kit.build(key).children) meshes.push({ geometry: mesh.geometry, material: mesh.material });
  const world = new THREE.Box3();
  for (const { geometry } of meshes) { geometry.computeBoundingBox(); world.union(geometry.boundingBox); if (!geometry.attributes.uv1) geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2).fill(-1), 2)); }
  const box = { x: [world.min.x / FOOT, world.max.x / FOOT], y: [-world.max.z / FOOT, -world.min.z / FOOT], z: [world.min.y / FOOT, world.max.y / FOOT] };
  const shape = { key, meshes, box, lamps: kit.lamps, blocks: kit.blocks, solid: !kind.free };
  // A piece that does not say what stops a person gets its box, when it is on the floor and not flat.
  if (shape.solid && kind.on === 'floor' && !kit.blocks.length && box.z[1] > 0.7) {
    const at = kit; at.block([box.x[0] + 0.05, box.x[1] - 0.05], [box.y[0] + 0.05, box.y[1] - 0.05], [0, box.z[1]]);
  }
  if (kind.free || kind.on === 'ceiling' || kind.on === 'wall' && box.y[0] > -0.6) shape.blocks = [];
  shapes.set(key, shape);
  return shape;
}

const tints = new Map();
function tinted(material, color) {
  const key = `${material.uuid}${color}`;
  if (!tints.has(key)) { const m = material.clone(), c = Array.isArray(color) ? new THREE.Color(...color) : new THREE.Color(color); m.color.copy(c); m.userData = { ...material.userData, light: { albedo: material.userData.light.albedo.map((v, i) => Math.min(0.85, v * c.toArray()[i])), emit: [0, 0, 0] } }; tints.set(key, m); }
  return tints.get(key);
}
