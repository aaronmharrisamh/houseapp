import { Matrix4, BufferGeometry, Float32BufferAttribute } from 'three';
import { Kit } from './kit.js';

function material(M, key) {
  let value = M;
  for (const segment of key.split('.')) {
    if (!value || !Object.hasOwn(value, segment)) throw new Error('Unknown material ' + key);
    value = value[segment];
  }
  if (!value?.isMaterial) throw new Error('Expected a material for ' + key);
  return value;
}

export function checkMaterials(data, M) {
  const used = new Set();
  for (const level of data.model.levels) {
    for (const r of level.rooms) for (const k of [r.floor, r.ceilingMaterial, r.wallMaterial]) if (k) used.add(k);
    for (const w of level.walls) if (w.skin) used.add(w.skin);
  }
  for (const g of data.groups) for (const [,key] of g.parts) used.add(key);
  for (const key of used) {
    material(M, key);
    const name = key.startsWith('art.') ? key.slice(4) : key.startsWith('rug.') ? key.replace('.', '-')
      : ['mountain','border','fire','towel','paisley','stripe','floral'].includes(key) ? key : null;
    if (name && !Object.hasOwn(data.assets, 'art/' + name + '.jpg')) throw new Error('Missing artwork ' + name);
  }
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
    if (item.kind === 'decoration') doors.find(d => d.id === item.door).group.add(group);
    else groups.push(group);
    const movable = item.kind === 'furniture' || item.kind === 'decoration';
    const blocks = item.blocks.map(b => ({ ...b, furniture: movable }));
    colliders.push(...blocks);
    if (movable) furniture.push({ name: item.name, group, blocks });
  }
  return { furniture, groups };
}
