// Draws trees as copies of a few shapes. A tree far away uses a shape with less detail.
// The tree meshes of the house stay in the scene for the picking tree, but nothing draws them.
import { Frustum, InstancedMesh, Matrix4, Sphere, Vector3 } from 'three';
import { fract, int, referenceAttribute, screenCoordinate, varying, vec2 } from 'three/tsl';
import { geometryOf, nearMaterial, treeGeometry, treeLevel, treeMaterial, treesIn } from '../v001/tree-mesh.js';
import { growTree, levels } from '../v001/trees.js';
import { FOOT } from './shared/kit.js';

const NEAR = 0, MIDDLE = 1, FAR = levels.length - 1, SUN_ONLY = 2;
const FADE = 280, FADES = 4;                 // the time of one change, and the most changes for each shape

// Two shapes of one tree share the pixels while the detail changes. The last number of a matrix
// has no effect on the place of a copy, so it gives the part of the pixels: above 0 for the new
// shape, and below 0 for the old one.
function fading() {
  const material = treeMaterial.clone(), part = varying(referenceAttribute('instanceMatrix', 'mat4').element(int(3)).w);
  const dots = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982));
  material.maskNode = part.greaterThan(0).select(dots.lessThan(part), dots.greaterThanEqual(part.negate()));
  return material;
}

// Grows the near shapes beside the page, so a person who walks does not see a stop. A page
// that cannot start this worker grows them itself.
function gardener(done) {
  const waiting = new Map();
  let worker, address;
  const close = () => { worker?.terminate(); URL.revokeObjectURL(address); worker = null; };
  const alone = () => { close(); for (const [id, work] of waiting) { waiting.delete(id); setTimeout(() => done(id, growTree(...work))); } };
  return (id, work) => {
    waiting.set(id, work);
    try {
      if (!worker) {
        const from = new URL('../v001/trees.js', import.meta.url).href;
        address = URL.createObjectURL(new Blob([`import { growTree } from ${JSON.stringify(from)};
          onmessage = ({ data: [id, work] }) => { const t = growTree(...work); postMessage([id, t], [t.positions, t.normals, t.colors, t.index].map(a => a.buffer)); };`], { type: 'text/javascript' }));
        worker = new Worker(address, { type: 'module' });
        worker.onmessage = ({ data: [id, tree] }) => { if (!waiting.delete(id)) return; if (!waiting.size) close(); done(id, tree); };
        worker.onerror = e => { e.preventDefault(); alone(); };
      }
      worker.postMessage([id, work]);
    } catch { alone(); }
  };
}

export function plantTrees(scene, structure, house, sun) {
  const lists = new Map(), trees = [], changing = new Set(), last = new Vector3(Infinity, 0, 0), frustum = new Frustum(), matrix = new Matrix4();
  const state = { trees, version: 0, ready: Promise.resolve(), look, stats, sample() {} };
  const originals = treesIn(structure);
  if (!originals.length) return state;

  const faded = fading();
  function copies(geometry, material, most, name) {
    const mesh = new InstancedMesh(geometry, material, most);
    Object.assign(mesh, { name: 'trees ' + name, count: 0, visible: false, receiveShadow: true });
    mesh.frustumCulled = false;              // look() selects the trees that the camera can see
    scene.add(mesh);
    return mesh;
  }
  // The trees that use one shape at one level
  function listOf({ shape, color }, level, tree) {
    const id = [level, shape.key, color].join('|');
    if (!lists.has(id)) lists.set(id, { id, shape, level, color, all: [], mesh: null, fade: null, stale: false, asked: false });
    lists.get(id).all.push(tree);
    return lists.get(id);
  }
  function show(list, geometry) {
    list.mesh = copies(geometry, list.level === NEAR ? nearMaterial : treeMaterial, list.all.length, list.level);
    list.stale = true;
  }
  for (const mesh of originals) {
    const { tree } = mesh.userData, { height } = tree.recipe, spread = Math.max(...[tree.recipe.spread].flat());
    mesh.visible = false;
    mesh.updateWorldMatrix(true, false);
    const middle = mesh.position.clone();
    middle.y += height * FOOT / 2;
    const one = { matrix: mesh.matrixWorld, middle, height, spread, level: null, seen: true, fade: null, cast: mesh.castShadow,
      ball: new Sphere(middle, Math.hypot(height, spread * Math.SQRT2) * FOOT / 2 * 1.05) };
    one.lists = levels.map((_, level) => listOf(tree, level, one));
    trees.push(one);
  }
  for (const list of [...lists.values()]) {
    if (list.level === NEAR) continue;
    show(list, treeGeometry(list.shape, list.level, list.color));
    // The sun always uses the middle shape. The shadow stays the same when the detail changes.
    const cast = list.all.filter(t => t.cast);
    if (list.level !== MIDDLE || !cast.length) continue;
    const shade = copies(list.mesh.geometry, treeMaterial, cast.length, 'shadow');
    for (const [i, t] of cast.entries()) shade.setMatrixAt(i, t.matrix);
    Object.assign(shade, { count: cast.length, visible: true, castShadow: true, receiveShadow: false, frustumCulled: true });
    shade.layers.set(SUN_ONLY);
    shade.computeBoundingSphere();
  }
  sun.shadow.camera.layers.enable(SUN_ONLY);

  // The near shapes. Start with the trees that are near the house.
  let arrived = null;
  const grow = gardener((id, tree) => {
    const list = lists.get(id);
    show(list, geometryOf(tree));
    list.asked = false;
    state.version++;
    if (arrived && ![...lists.values()].some(l => l.asked)) arrived();
  });
  function ask(list) {
    if (list.mesh || list.asked) return;
    list.asked = true;
    grow(list.id, [list.shape.base, NEAR, list.color]);
  }
  const points = house.levels.flatMap(l => l.rooms.flatMap(r => r.poly)), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const gap = (v, all) => Math.max(0, Math.min(...all) - v, v - Math.max(...all));
  const first = trees.map(t => [Math.hypot(gap(t.middle.x / FOOT, xs), gap(-t.middle.z / FOOT, ys)), t]).sort((a, b) => a[0] - b[0]);
  for (const [away, t] of first.slice(0, 24)) if (treeLevel(t.height, t.spread, away) === NEAR) ask(t.lists[NEAR]);
  if ([...lists.values()].some(l => l.asked)) state.ready = new Promise(done => { arrived = done; });

  // Selects the detail and the trees for one picture. all includes the trees that only a mirror can show.
  function look(camera, all = false, now = performance.now()) {
    if (!trees.length) return;
    camera.updateMatrixWorld();
    const eye = camera.position, jump = last.distanceTo(eye) > 2, zoom = .6009 / Math.tan(camera.fov * Math.PI / 360);
    last.copy(eye);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (const t of trees) {
      const away = t.middle.distanceTo(eye) / FOOT;
      let level = treeLevel(t.height, t.spread, away, zoom, t.level);
      if (!t.lists[NEAR].mesh) {
        if (treeLevel(t.height, t.spread, away / 1.35, zoom) === NEAR) ask(t.lists[NEAR]);
        level = Math.max(level, MIDDLE);
      }
      const seen = all || frustum.intersectsSphere(t.ball), ends = t.fade && now - t.fade.start >= FADE;
      if (level === t.level && seen === t.seen && !ends) continue;
      t.lists[level].stale = true;
      if (t.level !== null) t.lists[t.level].stale = true;
      if (ends || jump || !seen) t.fade = null;
      if (level !== t.level && t.level !== null && seen && !jump && [level, t.level].every(l => room(t.lists[l]))) t.fade = { from: t.level, start: now };
      Object.assign(t, { level, seen });
      if (t.fade) changing.add(t); else changing.delete(t);
    }
    for (const list of lists.values()) if (list.stale && list.mesh) fill(list);
    if (changing.size || blending) blend(now);
  }
  // With too many changes at one time, a tree changes at once.
  const room = list => [...changing].filter(t => t.lists[t.level] === list || t.lists[t.fade.from] === list).length < FADES;
  function fill(list) {
    const { mesh, level } = list, some = list.all.filter(t => t.level === level && t.seen && !t.fade);
    for (const [i, t] of some.entries()) mesh.setMatrixAt(i, t.matrix);
    mesh.count = some.length;
    mesh.visible = some.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    list.stale = false;
  }
  let blending = false;
  function blend(now) {
    for (const { fade } of lists.values()) if (fade) Object.assign(fade, { count: 0, visible: false });
    for (const t of changing) {
      const part = Math.min(.999, Math.max(.001, (now - t.fade.start) / FADE));
      for (const [level, share] of [[t.level, part], [t.fade.from, -part]]) {
        const list = t.lists[level];
        list.fade ??= copies(list.mesh.geometry, faded, Math.min(FADES, list.all.length), 'change');
        const { fade } = list;
        matrix.copy(t.matrix).elements[15] = share;
        fade.setMatrixAt(fade.count++, matrix);
        fade.visible = true;
        fade.instanceMatrix.needsUpdate = true;
      }
    }
    blending = changing.size > 0;
    state.version++;
  }
  // One very small copy, so the page can prepare the shader for the changes before the first picture.
  const some = [...lists.values()].find(l => l.level === FAR);
  some.fade = copies(some.mesh.geometry, faded, Math.min(FADES, some.all.length), 'change');
  some.fade.setMatrixAt(0, new Matrix4().makeScale(.001, .001, .001));
  state.sample = on => Object.assign(some.fade, { count: +on, visible: on });

  function stats() {
    const all = [...lists.values()];
    return { trees: trees.length, shapes: all.filter(l => l.level === MIDDLE).length, near: all.filter(l => l.level === NEAR && l.mesh).length,
      draws: all.flatMap(l => [l.mesh, l.fade]).filter(m => m?.visible).length, levels: levels.map((_, i) => trees.filter(t => t.level === i && t.seen).length), changing: changing.size };
  }
  return state;
}
