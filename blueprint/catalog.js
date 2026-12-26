import library from '../build/library.json' with {type:'json'};
import {digest} from './hash.js';

// A family is a functional match, independent of the library's display group.
// Single-purpose items (a crib, a piano, etc.) have their own category.
const families = {
  bed: 'king-bed queen-bed twin-bed',
  nightstand: 'french-nightstand nightstand carved-nightstand',
  dresser: 'french-commode tall-chest dresser carved-chest',
  wardrobe: 'wardrobe armoire',
  cabinet: 'hutch sideboard',
  'media-cabinet': 'tv-stand',
  bookcase: 'bookcase nursery-shelf',
  bench: 'velvet-bench shoe-shelf',
  chair: 'french-armchair dining-chair oval-chair plaid-chair open-armchair window-chair slipper-chair needlework-chair cloth-chair lounge-chair',
  'rocking-chair': 'rocking-chair feeding-chair',
  sofa: 'french-settee floral-sofa leather-sofa tufted-settee garden-sofa',
  stool: 'pouf bar-stool bath-stool',
  ottoman: 'plaid-ottoman leather-ottoman nursery-ottoman',
  'console-table': 'french-console hall-table metal-table',
  'side-table': 'french-table corner-table side-table small-round-table pedestal-table glass-side-table',
  'dining-table': 'round-table dining-table patio-table',
  'coffee-table': 'game-table garden-table',
  cart: 'glass-cart',
  vase: 'white-vase blue-vase round-vase',
  clock: 'mantel-clock tall-clock old-clock',
  picture: 'table-picture picture picture-sheet nursery-picture',
  mirror: 'standing-mirror gilt-mirror bath-mirror',
  book: 'book book-stack',
  lamp: 'wall-sconce table-lamp candle-lamp ball-lamp floor-lamp desk-lamp cloud-lamp lantern',
  chandelier: 'crystal-chandelier long-chandelier brass-chandelier',
  plant: 'tall-tree orchid pot-plant fern-plant leaf-plant broad-leaf planter',
  flowers: 'flower-bowl flower-vase small-vase',
  shelf: 'wall-shelf book-ledge',
  curtain: 'french-drapes curtain rod-curtains',
  rug: 'large-rug rug mat round-rug outdoor-rug',
  vanity: 'double-vanity',
  bathtub: 'clawfoot-tub',
  shower: 'stone-shower',
  toilet: 'modern-toilet',
  desk: 'secretary small-desk office-desk',
  'desk-chair': 'desk-chair office-chair',
  keyboard: 'apple-keyboard rgb-keyboard',
  mouse: 'apple-mouse m650-mouse',
  monitor: 'asus-monitor',
  computer: 'imac thinkcentre',
  tv: 'tv wall-tv',
  'board-game': 'chess-set board-game',
  toy: 'toy-rings toy-blocks teddy-bear',
};
const categoryById = new Map();
for (const [category, ids] of Object.entries(families)) {
  for (const id of ids.split(' ')) {
    if (!Object.hasOwn(library, id) || categoryById.has(id)) throw Error('Check stock classification for ' + id);
    categoryById.set(id, category);
  }
}
const categoryOf = id => categoryById.get(id) ?? id;
export const categories = Object.freeze([...new Set(Object.keys(library).map(categoryOf))].sort());

// Bump the individual entry when a shape changes without a change to its
// measured bounds. New models must not invalidate existing model references.
const geometryRevisions = new Map();
const geometryRevision = id => geometryRevisions.get(id) ?? 1;
function freezeRecord(value) {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) freezeRecord(v);
    Object.freeze(value);
  }
  return value;
}
async function stockRecord([id, source]) {
  const {name, group, on: mount, box, styles, blocks} = structuredClone(source);
  const category = categoryOf(id);
  const size = [box.x, box.y, box.z].map(([a,b]) => +(b-a).toFixed(6));
  const record = {id, name, category, group, mount, size, styles, box, blocks, geometryRevision:geometryRevision(id)};
  const hash = await digest({type:'HarrisXR.Stock', ...record});
  return freezeRecord({...record, hash});
}

let stock;
export async function stockCatalog() {
  stock ??= Promise.all(Object.entries(library).map(stockRecord)).then(Object.freeze);
  return stock;
}

const sizeOK = v => Array.isArray(v) && v.length === 3 && [0,1,2].every(i => Number.isFinite(v[i]) && v[i] > 0);
const mounts = new Set(['floor','ceiling','wall','table']);

// Use the actual clearance on each local axis. A volume comparison
// could put a narrow but deep chair through the wall. Never change scale.
export function findSubstitute(wanted, candidates) {
  if (!wanted?.category || typeof wanted.category !== 'string' || !mounts.has(wanted.mount) ||
      !sizeOK(wanted.size) || !Array.isArray(candidates)) return null;
  let best = null, score = Infinity;
  for (const c of candidates) {
    if (c?.category !== wanted.category || c.mount !== wanted.mount || !sizeOK(c.size)) continue;
    const ratios = c.size.map((v,i) => v / wanted.size[i]);
    if (ratios.some(r => r < .8 || r > 1)) continue;
    const error = ratios.reduce((s,r) => s + (1-r)**2, 0);
    if (error < score || (error === score && c.id < best.id)) {
      best = c;
      score = error;
    }
  }
  return best;
}
