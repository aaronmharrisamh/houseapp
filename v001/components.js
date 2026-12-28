import { Matrix4, BufferGeometry, Float32BufferAttribute } from 'three';
import { Kit } from './kit.js';
import { treeMesh } from './tree-mesh.js';

function material(M, key) {
  let value = M;
  for (const segment of key.split('.')) {
    if (!value || !Object.hasOwn(value, segment)) throw new Error('Unknown material ' + key);
    value = value[segment];
  }
  if (!value?.isMaterial) throw new Error('Expected a material for ' + key);
  return value;
}

// Every finish that a V001 house can name. materials.js makes them. The names after
// finishes show a picture from the package, or a drawing if a PuttyPNG left it out.
export const finishes = ('wall ceiling trim door oak darkOak paleFloor vinyl grayVinyl carpet stairCarpet grayCarpet tile wallTile bathTile hexTile terrazzo carrara ceilingPanel mustard siding stucco shingles stone lattice concrete asphalt grass mulch bark paleBark evergreen autumn autumn2 redLeaf hedge darkGlass garageDoor glass showerGlass frost mirror brass chrome steel darkSteel black blackGlass blackMetal knob granite brick marble porcelain white cabinet counterWhite wood cherry mahogany walnut fruitwood pine ivory espresso deck gilt silver plaid swirl sprig damask wicker needlepoint gold sheer drape blind blue paleBlue linen tan leather red blueTowel grayTowel shag scroll shade bulb panelLight leaf pink rose petal pineTree green teal navy crystal cream paper beige').split(' ');
const named = list => Object.fromEntries(list.map(name => [name, { isMaterial: true }]));
export const known = {
  ...named([...finishes, 'border', 'floral', 'paisley', 'stripe', 'towel', 'fire', 'mountain']),
  rug: named(['living', 'dining', 'patio', 'foyer']),
  art: named('wave cabin sailboat ship blossoms bird1 bird2 iris garden tea heron snow park cottage barn roses poster'.split(' '))
};

// The same check runs before a card is saved and before a house is opened.
export function checkMaterials(data, M = { ...named(Object.keys(data.model.palette ?? {})), ...known }) {
  const used = new Set();
  for (const level of data.model.levels) {
    for (const r of level.rooms) for (const k of [r.floor, r.ceilingMaterial, r.wallMaterial]) if (k) used.add(k);
    for (const w of level.walls) if (w.skin) used.add(w.skin);
  }
  for (const g of data.groups) {
    for (const [,key] of g.parts) used.add(key);
    if (g.tree?.finish) used.add(g.tree.finish);
  }
  for (const key of used) material(M, key);
}

// Only the closed list of shape names checked by validateHouse can reach the kit.
export function buildComponents(data, M, doors, colliders, bind) {
  checkMaterials(data, M);
  const furniture = [], groups = [];
  for (const item of data.groups) {
    const kit = new Kit();
    for (const [i, [op, key, args, matrix]] of item.parts.entries()) {
      const base = material(M, key);
      const m = bind ? bind(item, i, base) : base;
      const add = () => {
        if (op !== 'mesh') return kit[op](m, ...args);
        const [p, n, uv, mapped] = args;
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new Float32BufferAttribute(p, 3));
        geometry.setAttribute('normal', new Float32BufferAttribute(n, 3));
        geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
        kit.put(m, geometry, mapped);
      };
      if (matrix) kit.with(new Matrix4().fromArray(matrix), add);
      else add();
    }
    const group = kit.build(item.name, { cast: item.cast });
    if (item.tree) group.add(treeMesh(item, item.tree.finish && material(M, item.tree.finish)));
    if (item.kind === 'decoration') doors.find(d => d.id === item.door).group.add(group);
    else groups.push(group);
    const movable = item.kind === 'furniture' || item.kind === 'decoration';
    const blocks = item.blocks.map(b => ({ ...b, furniture: movable }));
    colliders.push(...blocks);
    if (movable) furniture.push({ name: item.name, group, blocks });
  }
  return { furniture, groups };
}
