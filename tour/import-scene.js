// Draw the walls and parts with the V001 kit. Give moving doors to the same
// tour controller so the handles, fading, sounds and chase all work.
import { Mesh } from 'three';
import { bool, fract, positionView, screenCoordinate, smoothstep, uniform, vec2 } from 'three/tsl';
import { prepareHouse, wallLine } from '../v001/house.js';
import { makeMaterials, applyPalette } from '../v001/materials.js';
import { buildStructure } from '../v001/structure.js';
import { buildComponents } from '../v001/components.js';
import { FOOT, toWorld } from './shared/kit.js';
import { kinds, shapeOf } from './shared/catalog.js';
import { Doors } from './navigation/doors.js';
import { Walker } from './navigation/walk.js';

// A porch can start at the outer face of the wall while the room's floor
// ends on its centerline. Cover only the threshold so there is no gap.
function threshold({ line, o, t }) {
  const [nx, ny] = line.normal;
  const edge = (s, sign) => {
    const [x, y] = line.at(s), offset = sign * (t / 2 + 0.01);
    return [x + nx * offset, y + ny * offset];
  };
  return { z: o.z0, poly: [edge(o.from, 1), edge(o.to, 1), edge(o.to, -1), edge(o.from, -1)] };
}

// A Studio group carries portable parts and, optionally, a native catalog
// design. Only resolve installed kinds and styles with a usable transform.
function designOf(source, standard) {
  const { design, at, turn } = source;
  const kind = kinds.get(design?.model);
  if (!kind || source.kind !== 'furniture' || typeof design.style !== 'string' ||
      !Object.hasOwn(kind.styles, design.style) || !Number.isFinite(turn) ||
      !Array.isArray(at) || at.length !== 3 || !at.every(n => Number.isFinite(n) && Math.abs(n) <= 10000)) return null;
  try {
    // Native furnishing overrides are data, never material or function lookups from a file.
    const more = design.more && Object.fromEntries(Object.entries(design.more).filter(([k,v]) =>
      /^[a-z][a-zA-Z0-9]{0,31}$/.test(k) && !['constructor','prototype'].includes(k) &&
      (typeof v === 'boolean' || (Number.isFinite(v) && Math.abs(v) <= 100) ||
       (typeof v === 'string' && /^[\w .#-]{1,64}$/.test(v)))));
    return { kind, more, shape: shapeOf(standard, kind.id, design.style, more) };
  } catch (error) {
    // An optional scan can be missing from the installed edition.
    console.warn('Using the packaged parts for', source.name, error.message);
    return null;
  }
}

function addDesign(item, { kind, shape, more }, house) {
  const { at, turn, cast } = item.source;
  const origin = toWorld(...at), angle = turn * Math.PI / 180;
  item.kind = kind;
  item.more = more;
  item.lamps = shape.lamps;
  // The package picker expects world-space triangles. Transform the children,
  // keeping the root at identity and the shared catalog geometry untouched.
  for (const { geometry, material } of shape.meshes) {
    const mesh = new Mesh(geometry, material);
    mesh.name = material.name;
    mesh.position.copy(origin);
    mesh.rotation.y = angle;
    mesh.castShadow = cast !== false && !material.transparent && !material.userData.noShadow;
    mesh.receiveShadow = true;
    item.group.add(mesh);
  }
  item.group.updateMatrixWorld(true);
  if (kind.mirror) {
    const [x, y, z] = kind.mirror.at, c = Math.cos(angle), s = Math.sin(angle);
    const center = [at[0] + x*c - y*s, at[1] + x*s + y*c, at[2] + z];
    (house.mirrors ??= []).push({ ...kind.mirror, at: center, turn, furniture: true });
  }
}

// A V001 mesh may contain an entire room's furnishings. Fade fragments near
// the eye using the same screen threshold as Items, leaving distant parts of
// the same mesh visible. Only furniture gets the masked copy of each finish.
function furnitureFade(furniture) {
  const ghost = uniform(true, 'bool');
  const threshold = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982));
  const fade = smoothstep(0.45 * FOOT, 1.6 * FOOT, positionView.length());
  const mask = ghost.not().or(fade.greaterThan(threshold));
  const copies = new Map();
  for (const { group } of furniture) {
    for (const mesh of group.children) {
      const original = mesh.material;
      if (!copies.has(original)) {
        const copy = original.clone();
        // Native finish nodes reference these extra bindings by material
        // property name. Three's standard clone only copies built-in fields.
        if (original.fa) {
          for (const name of ['fa', 'fb', 'fc', 'fd', 'fe', 'ff', 'fg', 'fh', 'scanColor', 'scanDetail']) {
            if (original[name]) copy[name] = original[name];
          }
        }
        copy.maskNode = mask;
        copy.maskShadowNode = bool(true);
        copies.set(original, copy);
      }
      mesh.material = copies.get(original);
    }
  }
  return walker => { ghost.value = walker.ghost; };
}

export function importScene(data, scene, standard, detailed = false, bind) {
  const house = prepareHouse(data);
  house.imported = true;
  house.zones = house.rooms.filter(room => !room.closed || room.closet);
  const numbers = new Map(house.zones.map((room, i) => [room, i + 1]));
  house.zoneAt = (x, y, z) => numbers.get(house.roomAt(house.levelAt(z), x, y)) ?? 0;

  // Remove only the fixed door panels from the drawing copy. Keep the
  // original openings for the plan, the walk, photos and subsequent saves.
  const doorways = [];
  function drawWall(level, wall) {
    if (wall.kind || !wall.open?.length) return wall;
    const line = wallLine(wall);
    const open = line.openings.map(o => {
      if (o.k !== 'door') return o;
      const into = o.into === '+y' || o.into === '-x' ? 1 : -1;
      const opening = { ...o, exterior: wall.ext, z0: level.z + o.sill, z1: level.z + o.head };
      doorways.push({ wall: wall.id, level, line, o: opening, into, t: house.wallThickness });
      // V001 generates a solid collider for a locked doorway.
      return { ...o, k: o.note ? 'locked' : 'opening', auto: false };
    });
    return { ...wall, open };
  }
  const levels = house.levels.map(level => ({ ...level, walls: level.walls.map(wall => drawWall(level, wall)) }));
  const materials = applyPalette(makeMaterials(data.assets), house.palette, house.surfaceSettings);
  const { groups, colliders } = buildStructure({ ...house, levels }, materials);
  const doors = new Doors(scene, house, standard, doorways);
  const attachments = doors.list.map((d, i) => ({ id: doorways[i].wall, group: d.leaves[0].group }));
  // Keep V001 footprints and decorations authoritative in both render modes.
  // Skip building the proxy mesh when a catalog shape will occupy its group.
  const sources = new Map(data.groups.map(source => [source.name, source]));
  const designs = new Map();
  const drawing = detailed ? data.groups.map(source => {
    const design = designOf(source, standard);
    if (!design) return source;
    designs.set(source.name, design);
    return { ...source, parts: [] };
  }) : data.groups;
  const components = buildComponents({ ...data, groups: drawing }, materials, attachments, colliders, bind);
  const furniture = components.furniture;
  const movable = new Set(furniture.map(item => item.group));
  const structure = groups.concat(components.groups.filter(g => !movable.has(g)));
  for (const item of furniture) {
    item.source = sources.get(item.name);
    const leaf = doors.list.find(d => d.leaves[0].group === item.group.parent)?.leaves[0];
    if (leaf) item.group.position.z -= leaf.middle * FOOT;
    // V001 may group several seats or cabinets as one furnishing. Ambush
    // checks still use each individual footprint and its measured height.
    const design = designs.get(item.name);
    if (design) addDesign(item, design, house);
    else item.kind = { id: item.name, group: /cabinet|shelf|storage/i.test(item.name) ? 'Storage' : 'Seating' };
    for (const block of item.blocks) block.item = item;
  }
  scene.add(...groups, ...components.groups);
  const walker = new Walker(house, colliders);
  for (const way of doorways) if (!way.o.note && !way.o.sill) walker.floors.push(threshold(way));
  const updateFurniture = furnitureFade(furniture);
  // The objects that can have an equal one: all groups that stand in the scene by themselves.
  const pieces = new Map(furniture.map(item => [item.group, item]));
  const objects = components.groups.map(group => ({ group, source: sources.get(group.name), piece: pieces.get(group) }));
  return { house, doors, walker, structure, furniture, materials, updateFurniture, objects };
}
