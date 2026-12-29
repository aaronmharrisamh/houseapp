import { digest } from './hash.js';

export const PACK_FORMAT = 'HarrisXR.Furniture';
export const PACK_VERSION = 'F001';

// The format is data only. Never run expressions or access properties by paths in a patch.
function check(ok, message) {
  if (!ok) throw Error('Invalid furniture pack. ' + message);
}

function fields(value, required, optional = []) {
  check(value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), 'Use a JSON object.');
  for (const key of required) check(Object.hasOwn(value, key), 'Missing ' + key + '.');
  for (const key of Reflect.ownKeys(value)) {
    check(required.includes(key) || optional.includes(key), 'Unexpected field ' + String(key) + '.');
    const field = Object.getOwnPropertyDescriptor(value, key);
    check(field.enumerable && field.value !== undefined, 'Use only JSON values.');
  }
}

function list(value, min, max, label) {
  check(Array.isArray(value) && value.length >= min && value.length <= max &&
    Object.keys(value).length === value.length, 'Use ' + min + ' to ' + max + ' ' + label + '.');
  for (let i = 0; i < value.length; i++)
    check(Object.getOwnPropertyDescriptor(value, i)?.value !== undefined, 'Use a complete JSON list for ' + label + '.');
  return value;
}

function identifier(value) {
  check(typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value), 'Use a short lowercase ID.');
  return value;
}

function name(value) {
  check(typeof value === 'string' && value.length <= 200 && [...value].length <= 100 && value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f]/.test(value), 'Use a display name of 1 to 100 characters.');
  return value;
}

function vector(value, min) {
  const values = list(value, 3, 3, 'coordinates');
  check(values.every(n => Number.isFinite(n) && n >= min && n <= 100), 'Check the dimensions in feet.');
  return Object.freeze([...values]);
}

function box(value) {
  fields(value, ['id', 'at', 'size', 'color']);
  const id = identifier(value.id);
  check(typeof value.color === 'string' && /^#[0-9a-f]{6}$/.test(value.color), 'Use #rrggbb for ' + id + '.');
  return Object.freeze({id, at: vector(value.at, -100), size: vector(value.size, .001), color: value.color});
}

function action(value) {
  const optional=['label','ms'];
  fields(value, ['type', 'box'], [...optional,'edge','degrees','distance','direction']);
  if (Object.hasOwn(value,'label')) check(name(value.label).length<=40,'Shorten the action label.');
  if (Object.hasOwn(value,'ms')) check(Number.isInteger(value.ms) && value.ms>=80 && value.ms<=1500,
    'Use 80 to 1500 milliseconds.');
  const target = identifier(value.box);
  switch (value.type) {
    case 'hinge':
      fields(value, ['type', 'box', 'edge', 'degrees'], optional);
      check(['left', 'right', 'top', 'bottom'].includes(value.edge) && Number.isInteger(value.degrees) &&
        value.degrees > 0 && value.degrees <= 135, 'Check the hinge on ' + target + '.');
      break;
    case 'slide':
      fields(value, ['type', 'box', 'distance'], [...optional,'direction']);
      if (Object.hasOwn(value,'direction')) check(['front','back','left','right','up','down'].includes(value.direction),
        'Check the direction of the slide.');
      check(Number.isFinite(value.distance) && value.distance >= .001 && value.distance <= 100,
        'Check the slide on ' + target + '.');
      break;
    case 'light':
      fields(value, ['type', 'box'], optional);
      break;
    default:
      throw Error('Invalid furniture pack. Use hinge, slide or light.');
  }
  return Object.freeze({...value});
}

function geometry(item, base) {
  const boxes = new Map(), edited = new Set();
  const initial = base ? base.boxes : list(item.boxes, 1, 256, 'boxes').map(box);
  for (const part of initial) {
    check(!boxes.has(part.id), 'Duplicate box ' + part.id + '.');
    boxes.set(part.id, part);
  }
  if (base) {
    const patch = key => Object.hasOwn(item, key) ? list(item[key], 1, 256, key + ' entries') : [];
    const claim = id => {
      check(!edited.has(id), 'Multiple operations on ' + id + '.');
      edited.add(id);
    };
    for (const entry of patch('remove')) {
      const id = identifier(entry);
      claim(id);
      check(boxes.delete(id), 'Cannot remove unknown box ' + id + '.');
    }
    for (const entry of patch('change')) {
      fields(entry, ['id'], ['at', 'size', 'color']);
      const id = identifier(entry.id);
      claim(id);
      check(boxes.has(id) && Object.keys(entry).length > 1, 'Check the change to ' + id + '.');
      boxes.set(id, box({...boxes.get(id), ...entry}));
    }
    for (const entry of patch('add')) {
      const part = box(entry);
      claim(part.id);
      check(!boxes.has(part.id), 'Cannot add existing box ' + part.id + '.');
      boxes.set(part.id, part);
    }
  }
  check(boxes.size > 0 && boxes.size <= 256, 'Each resolved item needs 1 to 256 boxes.');
  return boxes;
}

function resolveItem(item, byHash) {
  const variant = Object.hasOwn(item ?? {}, 'base');
  if (variant) {
    fields(item, ['id','name','base'], ['size','actions','add','change','remove']);
    check(Object.keys(item).length > 3, 'Specify a change for the variant.');
    check(typeof item.base === 'string' && /^[0-9a-f]{64}$/.test(item.base) && byHash.has(item.base),
      'Put the exact base revision earlier in the pack.');
  } else {
    fields(item, ['id','name','category','mount','size','boxes'], ['actions']);
  }
  const base = variant ? byHash.get(item.base) : null;
  const id = identifier(item.id), label = name(item.name);
  const mount = base ? base.mount : item.mount;
  check(['floor', 'wall', 'ceiling', 'table'].includes(mount), 'Unknown mounting surface for ' + id + '.');
  const category = identifier(base ? base.category : item.category);
  const size = vector(Object.hasOwn(item, 'size') ? item.size : base.size, .001);
  const parts = geometry(item, base);
  // X and Y run through the center. The underside is at z = 0. Every mount uses this frame.
  for (const part of parts.values()) {
    for (let i = 0; i < 3; i++) {
      const center = i === 2 ? size[i] / 2 : 0;
      check(2 * Math.abs(part.at[i] - center) + part.size[i] <= size[i] + 1e-7,
        part.id + ' exceeds the bounds of ' + id + '.');
    }
  }
  const actions = Object.hasOwn(item, 'actions') ? list(item.actions, 0, 32, 'actions').map(action) : base?.actions ?? [];
  const targets = new Set();
  for (const a of actions) {
    check(parts.has(a.box) && !targets.has(a.box), 'Use one action per existing box. Check ' + a.box + '.');
    targets.add(a.box);
  }
  return {id, name: label, category, mount, size, boxes: Object.freeze([...parts.values()]), actions: Object.freeze(actions)};
}

// Hash the resolved design. Patches and full definitions of the same item share an identity.
// References can only point backward within the pack, so a cycle cannot be loaded.
export async function resolvePack(pack) {
  fields(pack, ['format','schemaVersion','name','items']);
  check(pack.format === PACK_FORMAT && pack.schemaVersion === PACK_VERSION, 'Expected HarrisXR.Furniture F001.');
  name(pack.name);
  const items = list(pack.items, 1, 64, 'items');
  const ids = new Set(), records = new Map();
  for (const item of items) {
    const resolved = resolveItem(item, records);
    check(!ids.has(resolved.id), 'Duplicate item ' + resolved.id + '.');
    ids.add(resolved.id);
    const hash = await digest(resolved);
    records.set(hash, Object.freeze({...resolved, hash}));
  }
  return Object.freeze([...records.values()]);
}
