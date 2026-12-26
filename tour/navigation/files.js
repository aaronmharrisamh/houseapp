// Saves the rooms to a file and opens such a file.
import { kinds, loadModels, modelsOf } from '../shared/catalog.js';
import { packOwn, unpackOwn } from './own.js';

const fail = text => { throw new Error(text); };

export function toFile(tour, name) {
  const { items, rooms, ui } = tour, slots = ui.pack.slots;
  const used = [...items.list.map(i => i.kind.id), ...slots.filter(Boolean).map(s => s.kind)], own = packOwn(used);
  return JSON.stringify({ format: 'houseapp-furnishing', version: 1, name, finishes: rooms.chosen, items: items.specs(), slots: slots.some(Boolean) ? slots : undefined, own: Object.keys(own).length ? own : undefined }, null, 1);
}

export function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Checks all of a file before anything changes. Returns { name, items, finishes, slots, skipped }.
export async function checkFurnishing(data, tour) {
  if (!data || !Array.isArray(data.items)) fail('This is not a furnishing file. It has no list of items.');
  if (data.items.length > 3000) fail('The file has more than 3000 items.');
  await unpackOwn(data.own, tour.materials);
  const skipped = new Set(), items = [];
  data.items.forEach((spec, i) => {
    if (typeof spec?.kind !== 'string' || !Array.isArray(spec.at) || spec.at.length !== 3 || !spec.at.every(v => Number.isFinite(v) && Math.abs(v) < 400) || !Number.isFinite(spec.turn ?? 0)) fail(`Item ${i + 1} has no correct kind or place.`);
    if (!kinds.has(spec.kind)) { skipped.add(spec.kind); return; }
    items.push({ kind: spec.kind, at: spec.at, turn: spec.turn ?? 0, style: String(spec.style ?? ''), ...(spec.more && typeof spec.more === 'object' ? { more: spec.more } : {}) });
  });
  if (data.items.length && !items.length) fail('This version does not have any of the furniture in the file.');
  const finishes = {};
  for (const [room, parts] of Object.entries(data.finishes ?? {})) for (const [part, value] of Object.entries(parts ?? {})) { const name = Array.isArray(value) ? value[0] : value; if (tour.house.zones.some(z => z.id === room) && ['wall', 'floor', 'ceiling', 'stairs'].includes(part) && tour.materials.has(name)) (finishes[room] ??= {})[part] = value; }
  const slots = Array.isArray(data.slots) ? Array.from({ length: 36 }, (_, i) => { const s = data.slots[i]; return s && kinds.has(s.kind) ? { kind: s.kind, style: String(s.style), more: s.more ?? null, count: Number.isFinite(s.count) ? s.count : null } : null; }) : null;
  await loadModels(modelsOf([...items, ...(slots ?? []).filter(Boolean)]));
  return { name: String(data.name ?? 'Furnishing').slice(0, 60), items, finishes, slots, skipped: [...skipped] };
}
