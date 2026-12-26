// A person's own furniture: a .glb model or a .json file with simple shapes. The browser keeps it for the next visit.
import { GROUPS, define, kinds, ownModel, readModel } from '../shared/catalog.js';
import { keep } from '../shared/keep.js';

const LIMIT = 40e6, SHAPES = {
  box: ['x', 'y', 'z', 'round'], post: ['at', 'z', 'r', 'top'], ball: ['at', 'r', 'scale'], bar: ['from', 'to', 'width', 'height', 'round'], tube: ['points', 'r'], turned: ['at', 'profile'], cushion: ['x', 'y', 'z'], solid: ['outline', 'z'], lamp: ['at', 'light', 'r'],
};
const numbers = v => (Array.isArray(v) ? v.every(numbers) : typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 30);
const slug = name => `own-${name.toLowerCase().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece'}`;
const fail = text => { throw new Error(text); };

// Looks at each value of a furniture file before the page uses it.
function checkFurniture(def, materials) {
  if (!def || typeof def !== 'object' || Array.isArray(def)) fail('The file is not a furniture file.');
  if (typeof def.name !== 'string' || !def.name.trim() || def.name.length > 60) fail('The furniture has no name.');
  if (def.on && !['floor', 'wall', 'table', 'ceiling'].includes(def.on)) fail(`"on" cannot be ${def.on}. Use floor, wall, table or ceiling.`);
  if (!Array.isArray(def.parts) || !def.parts.length) fail('The furniture has no parts.');
  if (def.parts.length > 1500) fail('The furniture has more than 1500 parts.');
  const styles = def.styles ?? { Standard: {} }, first = Object.values(styles)[0] ?? {};
  for (const [name, values] of Object.entries(styles)) for (const [key, finish] of Object.entries(values)) if (!materials.has(finish)) fail(`Style ${name}: there is no finish with the name ${finish} (${key}).`);
  def.parts.forEach((part, i) => {
    const wanted = SHAPES[part?.shape] ?? fail(`Part ${i + 1}: there is no shape with the name ${part?.shape}. Use ${Object.keys(SHAPES).join(', ')}.`);
    if (part.shape !== 'lamp' && !(part.finish in first) && !materials.has(part.finish)) fail(`Part ${i + 1}: there is no finish with the name ${part.finish}.`);
    for (const key of wanted) if (part[key] !== undefined && !numbers(part[key])) fail(`Part ${i + 1}: ${key} must be numbers in feet, not larger than 30.`);
    const need = { box: ['x', 'y', 'z'], cushion: ['x', 'y', 'z'], post: ['at', 'z', 'r'], ball: ['at', 'r'], bar: ['from', 'to', 'width'], tube: ['points', 'r'], turned: ['at', 'profile'], solid: ['outline', 'z'], lamp: ['at'] }[part.shape];
    for (const key of need) if (part[key] === undefined) fail(`Part ${i + 1} (${part.shape}) needs ${key}.`);
  });
  return def;
}

const DRAW = {
  box: (kit, m, p) => kit.box(m, p.x, p.y, p.z, p.round ?? 0),
  cushion: (kit, m, p) => kit.pad(m, p.x, p.y, p.z, { piping: m }),
  post: (kit, m, p) => kit.post(m, p.at[0], p.at[1], p.z, p.r, p.top ?? p.r, 28),
  ball: (kit, m, p) => kit.ball(m, ...p.at, p.r, ...(p.scale ?? [1, 1, 1]), 24),
  bar: (kit, m, p) => kit.bar(m, p.from, p.to, p.width, p.height ?? p.width, p.round ?? 0),
  tube: (kit, m, p) => kit.tube(m, p.points, p.r, 10),
  turned: (kit, m, p) => kit.turned(m, ...p.at, p.profile, 28),
  solid: (kit, m, p) => kit.solid(m, p.outline, p.z),
  lamp: (kit, m, p) => kit.lamp(p.at, p.light ?? [2, 1.7, 1.3], { r: p.r ?? 0.2 }),
};

function defineFurniture(def, id = slug(def.name)) {
  define(id, { name: def.name, group: GROUPS.includes(def.group) ? def.group : 'Own', on: def.on ?? 'floor', free: !!def.free, styles: def.styles ?? { Standard: {} }, own: { type: 'json', def }, draw(kit, s, M) { for (const p of def.parts) DRAW[p.shape](kit, p.shape === 'lamp' ? null : s[p.finish] ?? M.of(p.finish), p); } });
  return id;
}

async function defineModel(name, bytes, high = null, id = slug(name)) {
  const model = await readModel(bytes), tall = (model.box.max.y - model.box.min.y) / 0.3048;
  if (!(tall > 0)) fail('The model has no height.');
  // A model file has meters. A size that cannot be furniture becomes 3 feet high.
  high ??= tall > 0.05 && tall < 14 ? tall : 3;
  ownModel(id, model);
  define(id, { name: name.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ').slice(0, 60), group: 'Own', model: { file: id, high }, own: { type: 'glb', name, high, bytes } });
  return id;
}

// Takes a file from the person. Returns the name of the new kind.
export async function addFile(file, materials) {
  if (file.size > LIMIT) fail(`${file.name} is larger than 40 MB.`);
  let id;
  if (/\.glb$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    try { id = await defineModel(file.name, bytes); } catch (e) { fail(`${file.name} cannot be opened as a model: ${e.message}`); }
  } else if (/\.json$/i.test(file.name)) {
    let def;
    try { def = JSON.parse(await file.text()); } catch { fail(`${file.name} is not a correct JSON file.`); }
    if (Array.isArray(def?.items)) return { furnishing: def };
    id = defineFurniture(checkFurniture(def, materials));
  } else fail(`${file.name} cannot be opened. Use a .glb model or a .json file.`);
  await remember(id);
  return { id };
}

// ---- The store in the browser ----

const run = (mode, work) => keep('own', mode, work);
export const remember = async id => { try { await run('readwrite', s => s.put(kinds.get(id).own, id)); } catch { /* a private window keeps nothing */ } };
export async function recall(materials) {
  try {
    const [ids, all] = [await run('readonly', s => s.getAllKeys()), await run('readonly', s => s.getAll())];
    for (const [i, own] of all.entries()) try { if (own.type === 'glb') await defineModel(own.name, own.bytes, own.high, ids[i]); else defineFurniture(checkFurniture(own.def, materials), ids[i]); } catch (e) { console.warn(`Own furniture ${ids[i]}: ${e.message}`); }
  } catch { /* nothing is there */ }
}

// ---- In a furnishing file ----

const text = bytes => { let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
export const packOwn = ids => Object.fromEntries([...new Set(ids)].filter(id => kinds.get(id)?.own).map(id => { const { own } = kinds.get(id); return [id, own.type === 'glb' ? { type: 'glb', name: own.name, high: own.high, data: text(own.bytes) } : own]; }));
export async function unpackOwn(all, materials) {
  for (const [id, own] of Object.entries(all ?? {})) {
    if (!/^own-[a-z0-9-]{1,80}$/.test(id) || kinds.has(id)) continue;
    if (own.type === 'glb') await defineModel(String(own.name), Uint8Array.from(atob(own.data), c => c.charCodeAt(0)).buffer, Number(own.high) || null, id);
    else defineFurniture(checkFurniture(own.def, materials), id);
    await remember(id);
  }
}
