// Turns a tree recipe into a mesh. The Studio and the viewer share the shapes and the material.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bool, fract, positionView, screenCoordinate, smoothstep, uv, vec2 } from 'three/tsl';
import { FOOT, toWorld } from './kit.js';
import { growTree, levels, treeRecipe, treeShape } from './trees.js';

// Each point has its own color, so the bark and the leaves need one draw.
export const treeMaterial = new MeshStandardMaterial({ name: 'tree', vertexColors: true, roughness: .92, side: DoubleSide });
treeMaterial.shadowSide = DoubleSide;
treeMaterial.userData.light = { albedo: [.15, .19, .09], emit: [0, 0, 0] };

// A near tree hides the leaves that are very near the eye. A person below a low branch can then
// see the way. The wood stays, and the shadow has all the leaves.
export const nearMaterial = treeMaterial.clone();
nearMaterial.maskNode = uv(1).x.greaterThan(-1.5).or(smoothstep(.4, 1.5, positionView.length())
  .greaterThan(fract(fract(screenCoordinate.xy.dot(vec2(.06711056, .00583715))).mul(52.982))));
nearMaterial.maskShadowNode = bool(true);

const shapes = new Map(), MOST = 150;

// Turns a grown tree into meters, with y up.
export function geometryOf(tree) {
  const turn = (list, k) => {
    const out = new Float32Array(list.length);
    for (let i = 0; i < list.length; i += 3) { out[i] = list[i] * k; out[i + 1] = list[i + 2] * k; out[i + 2] = -list[i + 1] * k; }
    return new BufferAttribute(out, 3);
  };
  const g = new BufferGeometry();
  g.setAttribute('position', turn(tree.positions, FOOT));
  g.setAttribute('normal', turn(tree.normals, 1));
  g.setAttribute('color', new BufferAttribute(tree.colors, 3));
  // A negative value tells the detailed light that this surface has no light map. Leaves have -2.
  g.setAttribute('uv1', new BufferAttribute(new Float32Array(tree.positions.length / 3 * 2).fill(-1, 0, tree.wood * 2).fill(-2, tree.wood * 2), 2));
  g.setIndex(new BufferAttribute(tree.index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// One level of a shape. Equal recipes get the same geometry.
export function treeGeometry({ key, base }, level = 0, color = null) {
  const id = [key, level, color].join('|');
  let g = shapes.get(id);
  // Keep the shapes of the last edits, and drop the oldest one when there are too many.
  if (g) shapes.delete(id);
  else {
    g = geometryOf(growTree(base, level, color));
    if (shapes.size >= MOST) shapes.delete(shapes.keys().next().value);
  }
  shapes.set(id, g);
  return g;
}

// What the drawing needs for one tree group. finish is the material for the leaves, or nothing.
export function treePart(item, finish) {
  const recipe = treeRecipe(item.tree), shape = treeShape(recipe), [w, d, h] = shape.scale, c = finish?.fa ?? finish?.color;
  const color = c ? [c.x ?? c.r, c.y ?? c.g, c.z ?? c.b] : null;
  return { recipe, shape, color, position: toWorld(...item.at), turn: (item.turn + shape.turn) * Math.PI / 180, scale: new Vector3(w, h, d),
    geometry: level => treeGeometry(shape, level, color) };
}

export function treeMesh(item, finish) {
  // Start with the far shape. The first picture selects the correct detail.
  const part = treePart(item, finish), level = levels.length - 1, mesh = new Mesh(part.geometry(level), treeMaterial);
  mesh.name = item.name + ':tree';
  mesh.position.copy(part.position);
  mesh.rotation.y = part.turn;
  mesh.scale.copy(part.scale);
  mesh.castShadow = item.cast !== false;
  mesh.receiveShadow = true;
  // The pointer and the light do not need each leaf.
  Object.assign(mesh.userData, { tree: part, level, pick: mesh.geometry });
  return mesh;
}

// The level for a tree from its size in the picture. zoom is 1 for a view of 62 degrees. A tree
// changes back a little later than it changed, so it does not change two times at one place.
const LIMITS = [.62, .17], LATE = .1;
export function treeLevel(height, spread, distance, zoom = 1, now = null) {
  const size = height / Math.max(.5, distance - spread / 2) * zoom;
  let level = LIMITS.filter(v => size < v).length;
  if (now !== null && level !== now) {
    const edge = LIMITS[Math.min(level, now)], back = level < now;
    if (Math.abs(level - now) === 1 && (back ? size < edge * (1 + LATE) : size > edge * (1 - LATE))) level = now;
  }
  return level;
}

// Changes the detail of separate tree meshes. Returns true when a mesh changed.
export function detailTrees(meshes, camera) {
  if (!meshes.length) return false;
  const zoom = .6009 / Math.tan(camera.fov * Math.PI / 360), { x, y, z } = camera.position;
  let changed = false;
  for (const mesh of meshes) {
    const { tree, level } = mesh.userData, { height, spread } = tree.recipe, p = mesh.position;
    const next = treeLevel(height, Math.max(...[spread].flat()), Math.hypot(p.x - x, p.y + height * FOOT / 2 - y, p.z - z) / FOOT, zoom, level);
    if (next === level) continue;
    mesh.userData.level = next;
    mesh.geometry = tree.geometry(next);
    mesh.material = next ? treeMaterial : nearMaterial;
    changed = true;
  }
  return changed;
}

export function treesIn(roots) {
  const found = [];
  for (const root of roots) root.traverse(o => { if (o.userData.tree) found.push(o); });
  return found;
}
