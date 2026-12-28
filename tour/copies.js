// Finds equal objects and draws the heavy ones as copies of one shape. The other objects stay
// separate meshes. The original meshes stay for the pointer, the outline and the edit tools.
import { InstancedMesh, Matrix4 } from 'three';
import { FOOT, toWorld } from './shared/kit.js';

// A copy saves the memory of the triangles that a joined mesh would repeat. One more list costs
// one draw and sometimes a shader, so a small object does not become a copy. The limit comes from
// measurements in five houses. See docs/Drawing.md.
export const WORTH = 5000;
export const method = (uses, triangles) => (uses - 1) * triangles >= WORTH ? 'copies' : 'separate';

// Glass must draw in order. An action, for example a television, changes its own material.
export const still = mesh => mesh.isMesh && !mesh.isInstancedMesh && !Array.isArray(mesh.material) && !mesh.material.transparent &&
  !mesh.material.userData.furnitureAction && !mesh.userData.tree && !mesh.children.length;
export const trianglesOf = geometry => (geometry.index ?? geometry.attributes.position).count / 3;

// Where a group stands, in the space of the scene.
export const placeOf = ({ at, turn = 0 }) => new Matrix4().makeRotationY(turn * Math.PI / 180).setPosition(toWorld(...at));

// The parts of a packaged group in its own space, as text. Equal objects have equal text.
export function partsKey({ at, turn = 0, parts, cast }) {
  const back = new Matrix4().makeRotationZ(turn * Math.PI / 180).setPosition(...at).invert(), round = (key, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : v;
  return JSON.stringify([cast !== false, parts.map(([op, finish, args, matrix]) =>
    [op, finish, args, back.clone().multiply(matrix ? new Matrix4().fromArray(matrix) : new Matrix4()).toArray()])], round);
}

// objects has {group, source} for each object that can have an equal one. roomsOf gives the rooms
// that can see a mesh, so a list hides with its rooms.
export function makeCopies(scene, objects, roomsOf) {
  const alike = new Map(), keys = new Map(), lists = [];
  for (const { group, source, piece } of objects) {
    if (group.parent !== scene || !source?.at) continue;
    group.updateWorldMatrix(true, true);
    for (const [i, mesh] of group.children.entries()) {
      if (!still(mesh)) continue;
      // Pieces from the catalog use the same geometry. Compare the points of other objects only later.
      const shared = !!piece?.kind?.styles, rooms = roomsOf(mesh);
      const id = [shared ? mesh.geometry.id : `${i} ${mesh.geometry.attributes.position.count}`, mesh.material.id, mesh.castShadow, rooms?.join()].join('|');
      if (!alike.has(id)) alike.set(id, []);
      alike.get(id).push({ mesh, group, source, piece, shared, rooms });
    }
  }
  const worth = all => method(all.length, trianglesOf(all[0].mesh.geometry)) === 'copies';
  for (const all of alike.values()) {
    if (!worth(all)) continue;
    const sets = new Map();
    for (const one of all) {
      if (!one.shared && !keys.has(one.source)) keys.set(one.source, partsKey(one.source));
      const key = one.shared ? '' : keys.get(one.source);
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(one);
    }
    for (const set of sets.values()) if (worth(set)) lists.push(join(set));
  }

  function join(members) {
    const [{ mesh: first, source, shared, rooms }] = members, base = shared ? null : placeOf(source).invert();
    const mesh = new InstancedMesh(first.geometry, first.material, members.length);
    Object.assign(mesh, { name: 'copies ' + first.name, castShadow: first.castShadow, receiveShadow: first.receiveShadow });
    for (const one of members) {
      one.matrix = shared ? one.mesh.matrixWorld.clone() : placeOf(one.source).multiply(base);
      one.mesh.visible = false;
    }
    const list = { mesh, rooms, members, fill };
    // Leaves out the objects that a person moved or removed.
    function fill() {
      let n = 0;
      for (const { group, matrix } of members) if (group.visible) mesh.setMatrixAt(n++, matrix);
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    fill();
    mesh.computeBoundingSphere();
    for (const { piece } of members) if (piece) (piece.drawn ??= new Set()).add(fill);
    scene.add(mesh);
    return list;
  }
  return { lists, stats: () => ({ lists: lists.length, copies: lists.reduce((n, l) => n + l.mesh.count, 0),
    triangles: lists.reduce((n, l) => n + (l.members.length - 1) * trianglesOf(l.mesh.geometry), 0) }) };
}
