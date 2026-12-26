// The walls, the floor and the ceiling of each room are separate, so each room can have its own finishes. A
// furnishing can change them, and a person can change them with a right click.
import * as THREE from 'three';
import { FOOT } from '../shared/kit.js';

// What a person can choose. The names are in finishlist.js.
export const CHOICES = {
  wall: ['wall', 'white-paint', 'ivory-paint', 'sand-paint', 'sage-paint', 'blue-paint', 'blush-paint', 'gray-paint', 'navy-paint', 'forest-paint', 'butter-paint', 'lilac-paint'],
  ceiling: ['ceiling', 'white-paint', 'ivory-paint', 'blue-paint', 'blush-paint', 'ceilingPanel'],
  stairs: ['stairCarpet', 'grayCarpet', 'oak', 'darkOak', 'paleFloor', 'vinyl', 'grayVinyl'],
  floor: ['oak', 'darkOak', 'paleFloor', 'vinyl', 'grayVinyl', 'carpet', 'grayCarpet', 'tile', 'bathTile', 'hexTile', 'terrazzo', 'carrara', 'concrete'],
};
export const NAMES = { wall: 'Warm white', stairCarpet: 'Carpet', 'white-paint': 'White', 'ivory-paint': 'Ivory', 'sand-paint': 'Sand', 'sage-paint': 'Sage', 'blue-paint': 'Pale blue', 'blush-paint': 'Blush', 'gray-paint': 'Gray', 'navy-paint': 'Navy', 'forest-paint': 'Forest', 'butter-paint': 'Butter', 'lilac-paint': 'Lilac', ceiling: 'Ceiling white', ceilingPanel: 'Panels', oak: 'Oak strips', darkOak: 'Dark oak', paleFloor: 'Pale oak', vinyl: 'Wood vinyl', grayVinyl: 'Gray vinyl', carpet: 'Carpet', grayCarpet: 'Gray carpet', tile: 'Cream tile', bathTile: 'Marble and black', hexTile: 'Marble hexagons', terrazzo: 'Terrazzo', carrara: 'Marble', concrete: 'Concrete' };

export class Rooms {
  constructor(house, materials, base) {
    Object.assign(this, { house, materials, base, places: [], chosen: Object.create(null) });
  }

  // Split only the level meshes. Preserve the package material and texture on
  // every face until the visitor picks a replacement for that room.
  divide(groups) {
    const finishes = new Set(['wall', 'ceiling']);
    for (const r of this.house.rooms) {
      finishes.add(r.floor);
      finishes.add(r.wallMaterial);
      finishes.add(r.ceilingMaterial);
    }
    for (const [index, group] of groups.entries()) for (const mesh of [...group.children]) {
      const level = this.house.levels[index], name = mesh.material.name;
      if (!finishes.has(name)) continue;
      const { position: p, normal: n } = mesh.geometry.attributes, byRoom = new Map();
      for (let i = 0; i < p.count; i += 3) {
        const at = k => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3, look = k => (n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k)) / 3;
        const own = this.house.roomAt(level, (at(0) + look(0) * 0.09) / FOOT, -(at(2) + look(2) * 0.09) / FOOT);
        const up = look(1);
        const part = !own ? null
          : up > .9 && name === own.floor ? 'floor'
          : up < -.9 && name === (own.ceilingMaterial ?? 'ceiling') ? 'ceiling'
          : Math.abs(up) < .1 && name === (own.wallMaterial ?? 'wall') ? 'wall' : null;
        const key = part ? part + ':' + own.id : '';
        if (!byRoom.has(key)) byRoom.set(key, { room: own?.id, part, list: [] });
        byRoom.get(key).list.push(i);
      }
      group.remove(mesh);
      for (const { room, part, list } of byRoom.values()) {
        const g = new THREE.BufferGeometry();
        for (const [key, a] of Object.entries(mesh.geometry.attributes)) {
          const out = new Float32Array(list.length * 3 * a.itemSize);
          list.forEach((i, k) => out.set(a.array.subarray(i * a.itemSize, (i + 3) * a.itemSize), k * 3 * a.itemSize));
          g.setAttribute(key, new THREE.BufferAttribute(out, a.itemSize));
        }
        const original = part ? mesh.material.clone() : mesh.material;
        const one = new THREE.Mesh(g, original);
        one.castShadow = mesh.castShadow;
        one.receiveShadow = mesh.receiveShadow;
        one.name = [group.name, name, room ?? 'outside'].join(':');
        group.add(one);
        if (part) this.places.push({ room, part, name, mesh: one, first: name, original });
      }
      mesh.geometry.dispose();
    }
  }

  // The V001 palette can encode catalog paints without any external assets.
  exportFinish(value, palette) {
    const key = Array.isArray(value) ? value[0] : value;
    if (Object.hasOwn(this.base, key)) return key;
    const { x, y, z } = this.materials.of(key).fa;
    palette[key] = new THREE.Color(x, y, z).getHex();
    return key;
  }

  finish(value) {
    const key = Array.isArray(value) ? value[0] : value;
    if (Object.hasOwn(this.base, key)) return this.base[key].clone();
    const color = {};
    this.exportFinish(key, color);
    return new THREE.MeshStandardMaterial({ name: key, color: color[key], roughness: .65 });
  }

  // The part of a room that a mesh belongs to, for a right click.
  of(material) { return this.places.find(p => p.mesh.material === material) ?? null; }
  now(room, part) { const p = this.places.find(p => p.room === room && p.part === part); return p && (Array.isArray(p.name) ? p.name[0] : p.name); }

  // Gives a part of a room a finish. null restores the packaged finish. surfaces is the table of the tracer.
  set(room, part, value, surfaces) {
    let changed = false;
    for (const place of this.places) {
      if (place.room !== room || place.part !== part) continue;
      const name = value ?? place.first;
      if (place.name === name) continue;
      const material = value == null ? place.original : this.finish(name);
      const id = surfaces?.ids.get(place.mesh.material);
      if (id !== undefined) { surfaces.list[id] = material; surfaces.ids.delete(place.mesh.material); surfaces.ids.set(material, id); }
      if (place.mesh.material !== place.original) place.mesh.material.dispose();
      place.mesh.material = material;
      place.name = name;
      changed = true;
    }
    if (value) (this.chosen[room] ??= {})[part] = value;
    else if (this.chosen[room]) { delete this.chosen[room][part]; if (!Object.keys(this.chosen[room]).length) delete this.chosen[room]; }
    return changed;
  }

  // All finishes at once: { room: { wall, floor, ceiling } }. Other parts get their first finish.
  apply(all, surfaces) {
    let changed = false;
    for (const room of this.house.zones) for (const part of ['wall', 'floor', 'ceiling', 'stairs']) if (this.set(room.id, part, all?.[room.id]?.[part] ?? null, surfaces)) changed = true;
    return changed;
  }
}
