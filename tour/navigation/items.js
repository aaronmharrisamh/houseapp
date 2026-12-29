// The furniture in the house. Each piece is an item with a kind, a style, a place and a turn. An item at rest is
// drawn together with the other items of its room, because many separate parts are slow. An item that moves is loose,
// and it is drawn by itself.
import * as THREE from 'three';
import { Fn, attribute, bool, fract, screenCoordinate, vec2 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kinds, loadModels, modelsOf, shapeOf, styleOf } from '../shared/catalog.js';
import { supports } from '../shared/placement.js';
import { FOOT, toWorld } from '../shared/kit.js';

const RAD = Math.PI / 180;
// One screen-space threshold for all surfaces of a piece. The back cannot show
// through the front. The same finish can also be used by a wall or a loose item.
const shadowMask = bool(true);
const sightMask = Fn(builder => {
  if (!builder.hasGeometryAttribute('sight')) return bool(true);
  const threshold = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982));
  return attribute('sight', 'float').greaterThan(threshold);
})();
// A place in the space of an item, as a place in the house.
export const outOf = (item, x, y) => { const c = Math.cos(item.turn * RAD), s = Math.sin(item.turn * RAD); return [item.at[0] + x * c - y * s, item.at[1] + x * s + y * c]; };
export const into = (item, x, y) => { const c = Math.cos(item.turn * RAD), s = Math.sin(item.turn * RAD), dx = x - item.at[0], dy = y - item.at[1]; return [dx * c + dy * s, -dx * s + dy * c]; };

export class Items {
  constructor(scene, house, materials, walker) {
    Object.assign(this, { scene, house, materials, walker, list: [], next: 1, rooms: new Map(), dirty: new Set(), hidden: false, touched: 0 });
    for (const name of [...house.zones.map(z => z.id), 'out']) { const group = new THREE.Group(); group.name = `items-${name}`; scene.add(group); this.rooms.set(name, { group, places: new Map() }); }
    this.loose = new THREE.Group();
    this.loose.name = 'loose';
    scene.add(this.loose);
  }

  // Replaces all items. Loads the models that they need first.
  async open(list) {
    await loadModels(modelsOf(list));
    for (const item of [...this.list]) this.remove(item, true);
    for (const spec of list) this.add(spec, true);
    this.linkParents();
    this.settle(true);
    this.changed();
  }

  // spec: { kind, at, turn, style, more }. The model of the kind must be there already.
  add(spec, quiet = false) {
    const kind = kinds.get(spec.kind);
    if (!kind) { console.warn(`There is no furniture with the name ${spec.kind}.`); return null; }
    const item = { id: this.next++, kind, style: styleOf(kind, spec.style), more: spec.more ?? null, at: [...spec.at], turn: spec.turn ?? 0, group: new THREE.Group(), blocks: [], loose: false, children: new Set(), parent: null };
    item.group.name = `item ${item.id} ${kind.id}`;
    this.list.push(item);
    this.dress(item);
    this.place(item);
    if (kind.on === 'table') this.findParent(item);
    this.dirty.add(item.room);
    if (!quiet) { this.free(item); this.changed(); }
    return item;
  }

  remove(item, quiet = false) {
    if (item.gone || !this.list.includes(item)) return;
    this.hide(item);
    this.dirty.add(item.room);
    this.loose.remove(item.group);
    this.list.splice(this.list.indexOf(item), 1);
    this.unblock(item);
    item.parent?.children.delete(item);
    for (const child of item.children) child.parent = null;
    item.children.clear();
    item.gone = true;
    if (!quiet) this.changed();
  }

  // Gives an item its shape and its materials.
  dress(item) {
    const shape = item.shape = shapeOf(this.materials, item.kind.id, item.style, item.more);
    item.group.clear();
    item.interactive=false;
    for (const { geometry, material, action } of shape.meshes) {
      const mesh = new THREE.Mesh(geometry, action ? material.clone() : material);
      if(action) {
        item.interactive=true;
        mesh.material.userData.furnitureAction=action;
        mesh.material.emissive.setHex(0);
      }
      mesh.castShadow = !material.transparent && !material.userData.noShadow;
      mesh.receiveShadow = true;
      mesh.name = material.name;
      item.group.add(mesh);
    }
    if(item.interactive)this.registerActions?.(item);
  }

  restyle(item, style, more = item.more) {
    this.free(item);
    item.style = styleOf(item.kind, style);
    item.more = more;
    this.dress(item);
    this.place(item);
    this.changed();
  }

  // Puts the group and the blocks at the place of the item.
  place(item) {
    item.group.position.copy(toWorld(...item.at));
    item.group.rotation.y = item.turn * RAD;
    item.group.updateMatrixWorld(true);
    this.unblock(item);
    if (!this.hidden) this.block(item);
    // A piece on a wall belongs to the room in front of it.
    const [x, y] = outOf(item, 0, item.kind.on === 'wall' ? -0.35 : 0), zone = this.house.zoneAt(x, y, item.at[2] + (item.kind.on === 'ceiling' ? -0.4 : 0.3)), room = zone ? this.house.zones[zone - 1].id : 'out';
    if (room !== item.room) { if (item.room) this.dirty.add(item.room); item.room = room; this.dirty.add(room); }
    // free() marks the current room dirty. Resolve it before the first action mesh is drawn.
    if (item.interactive) this.free(item);
  }
  block(item) {
    item.blocks = item.shape.blocks.map(b => ({ a: outOf(item, ...b.a), b: outOf(item, ...b.b), r: b.r, z0: item.at[2] + b.z0, z1: item.at[2] + b.z1, item }));
    this.walker.colliders.push(...item.blocks);
  }
  unblock(item) { if (item.blocks.length) { const old = new Set(item.blocks); this.walker.colliders = this.walker.colliders.filter(c => !old.has(c)); item.blocks = []; } }

  // Moves an item, and the things that stand on it move with it.
  move(item, at, turn = item.turn) {
    const kids = [...item.children].map(child => [child, into(item, child.at[0], child.at[1]), child.at[2] - item.at[2], child.turn - item.turn]);
    item.at = [...at];
    item.turn = ((turn % 360) + 360) % 360;
    this.place(item);
    for (const [child, [x, y], z, t] of kids) this.move(child, [...outOf(item, x, y), item.at[2] + z], item.turn + t);
  }

  // A file can list a lamp before its table. Rebuild links after all positions are final.
  linkParents() {
    for (const item of this.list) { item.children.clear(); item.parent = null; }
    for (const item of this.list) if (item.kind.on === 'table') this.findParent(item);
  }

  // Prefer the closest supporting top. The bounding box of a canopy can enclose the entire table.
  findParent(item) {
    item.parent?.children.delete(item);
    item.parent = null;
    let best = null, gap = Infinity;
    for (const other of this.list) {
      if (other === item || !supports(other.kind,item.kind) || other.at[2] > item.at[2] + 0.05 || this.under(other, item)) continue;
      const { box } = other.shape, [x, y] = into(other, item.at[0], item.at[1]), top = other.at[2] + box.z[1];
      if (x < box.x[0] || x > box.x[1] || y < box.y[0] || y > box.y[1] || item.at[2] > top + 0.12 || other.kind.free) continue;
      if (item.at[2] - other.at[2] < 0.2 && other.kind.on !== 'wall') continue;
      const distance = Math.abs(item.at[2] - top);
      if (distance < gap) { gap = distance; best = other; }
    }
    if (best) { item.parent = best; best.children.add(item); }
  }
  under(item, parent) { for (let p = item.parent; p; p = p.parent) if (p === parent) return true; return false; }
  family(item) { return [item, ...[...item.children].flatMap(c => this.family(c))]; }

  // ---- Loose and at rest ----

  // Takes an item out of the drawing of its room, with the things on it.
  free(item) {
    for (const one of this.family(item)) {
      if (one.loose) continue;
      this.hide(one);
      one.loose = true;
      this.dirty.add(one.room);
      this.loose.add(one.group);
    }
  }
  // Removes the points of an item from the joined shapes, without making them again.
  hide(item) {
    for (const [mesh, from, count] of item.ranges ?? []) {
      const p = mesh.geometry.attributes.position;
      p.array.fill(0, from * 3, (from + count) * 3);
      p.addUpdateRange(from * 3, count * 3);
      p.needsUpdate = true;
    }
    item.ranges = null;
  }

  // Joins the items of the rooms that changed. all does all rooms at once, and otherwise one room at each call.
  settle(all = false) {
    const changed = this.dirty.size > 0;
    for (const name of [...this.dirty]) {
      const items = this.list.filter(i => i.room === name && !i.held && !i.landing && !i.interactive);
      this.dirty.delete(name);
      const room = this.rooms.get(name), byMaterial = new Map(), m = new THREE.Matrix4();
      for (const item of items) {
        item.ranges = [];
        item.fade = 1;
        item.loose = false;
        this.loose.remove(item.group);
        for (const mesh of item.group.children) { if (!byMaterial.has(mesh.material)) byMaterial.set(mesh.material, []); byMaterial.get(mesh.material).push([item, mesh]); }
      }
      for (const [material, mesh] of room.places) if (!byMaterial.has(material)) { room.group.remove(mesh); mesh.geometry.dispose(); room.places.delete(material); }
      for (const [material, parts] of byMaterial) {
        const geometry = mergeGeometries(parts.map(([, part]) => {
          const c = new THREE.BufferGeometry();
          for (const n of ['position', 'normal', 'uv', 'uv1']) c.setAttribute(n, part.geometry.attributes[n].clone());
          return c.applyMatrix4(m.copy(part.matrixWorld));
        }));
        geometry.setAttribute('sight', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(1), 1));
        material.maskNode = sightMask;
        material.maskShadowNode = shadowMask;
        let mesh = room.places.get(material);
        if (!mesh) {
          mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = !material.transparent && !material.userData.noShadow;
          mesh.receiveShadow = true;
          mesh.name = `items-${name}:${material.name}`;
          room.places.set(material, mesh);
          room.group.add(mesh);
        } else { mesh.geometry.dispose(); mesh.geometry = geometry; }
        let from = 0;
        for (const [item, part] of parts) { const count = part.geometry.attributes.position.count; item.ranges.push([mesh, from, count]); from += count; }
      }
      if (!all) { this.onSettled?.(); return true; }
    }
    if (changed) this.onSettled?.();
    return false;
  }

  // Fade one piece in the room batch without rebuilding it or changing its light.
  look(eye) {
    const x = eye.x / FOOT, y = -eye.z / FOOT, z = eye.y / FOOT;
    for (const item of this.list) {
      if (!item.ranges) continue;
      const { box } = item.shape, h = z - item.at[2];
      let fade = 1;
      if (this.walker.ghost && h < box.z[1] + 1.6 && h > box.z[0] - 1.6) {
        const [u, v] = into(item, x, y);
        const distance = Math.hypot(Math.max(0, box.x[0] - u, u - box.x[1]), Math.max(0, box.y[0] - v, v - box.y[1]), Math.max(0, box.z[0] - h, h - box.z[1]));
        const t = THREE.MathUtils.clamp((distance - 0.45) / 1.15, 0, 1);
        fade = t * t * (3 - 2 * t);
      }
      if (item.fade === fade) continue;
      item.fade = fade;
      for (const [mesh, from, count] of item.ranges) {
        const sight = mesh.geometry.attributes.sight;
        sight.array.fill(fade, from, from + count);
        sight.addUpdateRange(from, count);
        sight.needsUpdate = true;
      }
    }
  }

  // Shows or hides all furniture.
  show(on) {
    this.hidden = !on;
    for (const item of this.list) { this.unblock(item); if (on) this.block(item); }
    this.loose.visible = on;
  }

  // ---- For the light, the pictures and the files ----

  changed() {
    this.touched = performance.now();
    this.version = (this.version ?? 0) + 1;
    this.walker.routeRevision++;
    this.onChange?.();
  }
  // Goes to a list of items with their numbers, and changes only what is different. Undo uses it.
  async apply(list) {
    await loadModels(modelsOf(list));
    // Numbers are local to the session that saved the layout. After a reload the
    // same number can belong to a completely different kind of furniture.
    const keep = new Map(list.map(s => [s.id, s.kind]));
    for (const item of [...this.list]) if (keep.get(item.id) !== item.kind.id) this.remove(item, true);
    const have = new Map(this.list.map(i => [i.id, i]));
    const order = [];
    for (const spec of list) {
      let item = have.get(spec.id);
      if (!item) { item = this.add(spec, true); if (!item) continue; item.id = spec.id; this.next = Math.max(this.next, spec.id + 1); }
      else {
        const more = spec.more ?? null, look = item.style !== spec.style || JSON.stringify(item.more) !== JSON.stringify(more), move = String(item.at.map(v => +v.toFixed(3))) !== String(spec.at) || Math.abs(item.turn - (spec.turn ?? 0)) > 0.02;
        if (look || move) this.free(item);
        if (look) { item.style = spec.style; item.more = more; this.dress(item); }
        if (look || move) { item.at = [...spec.at]; item.turn = spec.turn ?? 0; this.place(item); }
      }
      order.push(item);
    }
    this.list = order;
    this.linkParents();
  }

  forLight() { return this.hidden ? [] : this.list.filter(i => !i.preview).map(i => ({ key: i.shape.key, root: i.group, lamps: i.shape.lamps, item: i })); }
  specs(ids = false) { return this.list.filter(i => !i.preview).map(({ id, kind, at, turn, style, more }) => ({ ...(ids ? { id } : {}), kind: kind.id, at: at.map(v => +v.toFixed(3)), ...(turn ? { turn: +turn.toFixed(2) } : {}), style, ...(more ? { more } : {}) })); }
}
