// A package keeps its original geometry for undo. Create a live item only
// for the piece that the visitor moves. Do not change the imported data.
import * as THREE from 'three';
import { kinds } from '../shared/catalog.js';
import { FOOT } from '../shared/kit.js';

export function showOriginal(piece, show, removed) {
  piece.removed = removed;
  piece.group.visible = show && !removed;
  for (const block of piece.blocks) block.off = !piece.group.visible;
  // The copies and the joined meshes of a room show or hide this piece.
  for (const update of piece.drawn ?? []) update(piece);
}

// Action meshes store vertices in the original package coordinates.
// Ignore their temporary pose when measuring a piece for an edit or copy.
export function restingBounds(piece) {
  const box=new THREE.Box3();
  piece.group.updateWorldMatrix(true,true);
  piece.group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const part=g.boundingBox.clone();
    if(!mesh.material.userData.furnitureAction)part.applyMatrix4(mesh.matrixWorld);
    box.union(part);
  });
  return box;
}

export function editable(tour, piece) {
  const source = piece.source;
  if (piece.kind.styles && !piece.placement) return { kind:piece.kind.id, style:source.design.style,
    more:piece.more, at:source.at, turn:source.turn };

  // Older V001 files can group several pieces into a single world-space mesh.
  // Preserve that grouping and its footprints. Center it for slot previews.
  const id = 'installed-' + tour.packageFurniture.indexOf(piece);
  if (!kinds.has(id)) {
    const world = restingBounds(piece);
    if (world.isEmpty()) return;
    const origin = world.getCenter(new THREE.Vector3());
    origin.y = world.min.y;
    const at = [origin.x / FOOT, -origin.z / FOOT, origin.y / FOOT];
    const size = world.getSize(new THREE.Vector3()).divideScalar(FOOT);
    const box = { x:[-size.x/2,size.x/2], y:[-size.z/2,size.z/2], z:[0,size.y] };
    const local = new THREE.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z);
    const meshes = [];
    piece.group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const action=mesh.material.userData.furnitureAction;
      const g = mesh.geometry.clone().applyMatrix4(action ? local : local.clone().multiply(mesh.matrixWorld));
      g.computeBoundingBox();
      for (const attr of ['uv','uv1']) if (!g.attributes[attr])
        g.setAttribute(attr, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2).fill(-1),2));
      meshes.push({geometry:g,material:mesh.material,action:action && {...action,
        p:{...action.p,at:action.p.at.map((n,i)=>n-at[i])}}});
    });
    const rel = ([x,y]) => [x-at[0], y-at[1]];
    const blocks = piece.blocks.map(b => ({ a:rel(b.a), b:rel(b.b), r:b.r, z0:b.z0-at[2], z1:b.z1-at[2] }));
    // Preserve the source operations, material keys and UVs in a saved
    // blueprint. Only their transforms and obstacle positions change.
    const packageGroup = item => {
      const group = structuredClone(source);
      const delta = new THREE.Matrix4().makeTranslation(...item.at)
        .multiply(new THREE.Matrix4().makeRotationZ(item.turn*Math.PI/180))
        .multiply(new THREE.Matrix4().makeTranslation(-at[0],-at[1],-at[2]));
      for (const part of group.parts) {
        const matrix = part[3] ? new THREE.Matrix4().fromArray(part[3]) : new THREE.Matrix4();
        part[3] = matrix.premultiply(delta).toArray();
      }
      group.at = new THREE.Vector3(...(source.at ?? at)).applyMatrix4(delta).toArray();
      group.turn = ((source.turn ?? 0)+item.turn)%360;
      const end = ([x,y]) => new THREE.Vector3(x,y,0).applyMatrix4(delta).toArray().slice(0,2);
      const dz = item.at[2]-at[2];
      for (const block of group.blocks) {
        block.a = end(block.a);
        block.b = end(block.b);
        block.z0 += dz;
        block.z1 += dz;
      }
      return group;
    };
    kinds.set(id, { id, name:source.label ?? source.name, group:piece.placement?.category ?? piece.kind.group,
      placement:piece.placement, on:piece.placement?.mount ?? 'floor', styles:{Standard:{}}, at, packageGroup,
      localShape:{ key:id, meshes, box, blocks, lamps:[], solid:!!blocks.length } });
  }
  return {kind:id, style:'Standard', at:kinds.get(id).at, turn:0};
}
