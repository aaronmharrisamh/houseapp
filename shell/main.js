import { visitMode } from '../blueprint/catalogue.js';
import { locationLabel } from '../blueprint/metadata.js';
import * as THREE from 'three';
import { createDisplay } from '../build/renderer.js';
import { installLibrary } from '../tour/controls/library.js';
import { importScene } from '../tour/import-scene.js';
import { picturesReady } from '../v001/materials.js';
import { loadScans, makeMaterials } from '../tour/lighting/finishes.js';
import { filesReady } from '../tour/shared/assets.js';
import { kinds, shapeOf, modelsOf, loadModels } from '../tour/shared/catalog.js';
import { checkFurnishing, download, toFile } from '../tour/navigation/files.js';
import { History } from '../tour/navigation/history.js';
import { showOriginal } from '../tour/navigation/installed.js';
import { Items } from '../tour/navigation/items.js';
import { Mover } from '../tour/navigation/move.js';
import { addFile, recall } from '../tour/navigation/own.js';
import { parts } from './parts.js';
import { Picker } from '../tour/navigation/pick.js';
import { Rooms } from '../tour/navigation/rooms.js';
import { Scare, scaresEnabled } from '../tour/encounter/scare.js';
import { FrameBudget, contactScale } from '../tour/metrics/budget.js';
import { Profiler } from '../tour/metrics/profiler.js';
import { Stranger } from '../tour/encounter/stranger.js';
import '../tour/items/original.js';
import '../tour/items/suite.js';
import '../tour/items/nursery.js';
import '../tour/items/living.js';
import '../tour/items/office.js';
import '../tour/items/outdoor.js';
import { fillIcons } from '../tour/shared/icons.js';
import { FOOT, toWorld } from '../tour/shared/kit.js';
import '../tour/shared/theme.js';
import { EYE } from '../tour/navigation/walk.js';
import { Controls } from '../tour/navigation/controls.js';
import { FloorPlan } from '../tour/navigation/plan.js';
import { makeLight, makeMirrors, restoreLight } from '../tour/lighting/light.js';
import { makeVisibility, roomFinder } from '../tour/lighting/visible.js';
import { makeCopies } from '../tour/copies.js';
import { makeWelds } from '../tour/weld.js';
import { plantTrees } from '../tour/trees.js';
import { simpleSurfaces } from '../tour/lighting/easy.js';
import { Feedback } from '../tour/controls/feedback.js';
import { Interface } from '../tour/controls/ui.js';
import { MobileControls, compact } from '../tour/controls/mobile.js';

const options = new URLSearchParams(location.search);
const page = document.documentElement, status = document.getElementById('status');
const loading = globalThis.houseLoading;
fillIcons();

export async function start(entry) {
  loading.stage('data');
  await loading.paint();
  await loadScans();
  loading.stage('graphics');
  const canvas = document.getElementById('view');
  const display = await createDisplay(canvas);
  let renderer = display.renderer;

  loading.stage('structure');
  await loading.paint();
  const scene = new THREE.Scene();
  const materials = makeMaterials();
  let bind;
  if (entry.data.furnishings) {
    const { attachStored } = await import('../blueprint/receive.js');
    const { actionBindings } = await import('../blueprint/actions.js');
    entry.data = await attachStored(entry.data);
    bind = await actionBindings(entry.data);
  }
  const designed = entry.data.groups.filter(g => g.kind === 'furniture' && kinds.has(g.design?.model));
  const [{ packageLamps }] = await Promise.all([
    import('../tour/package-lamps.js'),
    loadModels(modelsOf(designed.map(g => ({ kind: g.design.model }))))
  ]);
  const imported = importScene(entry.data, scene, materials, true, bind);
  const updateLamps = packageLamps(entry.data, scene, imported.furniture);
  const { house, structure, walker, doors, furniture } = imported;
  const rooms = new Rooms(house, materials, imported.materials);
  rooms.divide(structure.slice(0, house.levels.length));
  // The package owns the original furniture. Only live additions go in Items.
  const items = new Items(scene, house, materials, walker);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 400);

  const quiet = options.has('tools'), calm = quiet || options.has('calm');
  const furnishings = [[entry.key, entry.data.blueprint?.title || locationLabel(entry.data)]];
  loading.stage('materials');
  await loading.paint();
  let furnished = true;
  const light = makeLight(renderer, scene, camera, house, { fixed: structure, furniture });
  const visit = visitMode(location.search);
  if (!calm && scaresEnabled(visit)) light.prepareCandles({scene,camera,house,walker,doors});
  const trees = plantTrees(scene, structure, house, light.sun);
  const roomsOf = roomFinder(house), copies = makeCopies(scene, imported.objects, roomsOf);
  const mirrors = makeMirrors(scene, items, house);
  const picker = new Picker(light.tracer, items, light.windows, doors);
  // The light follows the furniture and the doors. The page collects the changes of one moment.
  let late = false;
  items.onChange = () => { if (late) return; late = true; queueMicrotask(() => { late = false; light.tracer.setObjects([...items.forLight(), ...doors.forLight()]); light.shadows(); }); };
  doors.onRest = items.onChange;
  loading.stage('furniture');
  await loading.paint();
  await items.open([]);
  const controls = new Controls(canvas, walker, camera, picker), mover = new Mover(items, picker, walker, controls);
  controls.yaw = house.start[3];
  const plan = new FloorPlan(document.getElementById('plan'), house, room => controls.goTo(room));
  const stranger = new Stranger(scene, light.gain);

  // HD starts with the high preset. SD uses the low preset's pixel limit.
  const levels = { high: { pixels: 5.2e6, ratio: 2 }, medium: { pixels: 2.6e6, ratio: 1.25 }, low: { pixels: 1.3e6, ratio: 1 } };
  const budget = new FrameBudget(), resolution = {};
  const modeKey = 'house-viewer-quality';
  const automaticMode = name => name === 'auto' || name === 'sd';
  const validMode = name => automaticMode(name) || Object.hasOwn(levels, name);
  let preferred = options.get('quality');
  try { if (!validMode(preferred) && !calm) preferred = localStorage.getItem(modeKey); } catch { /* storage blocked */ }
  let level = validMode(preferred) ? preferred : compact.matches ? 'auto' : 'sd';
  let width, height, baseRatio, density;
  const surfaces = simpleSurfaces(renderer,scene,camera,light,failed => {
    if (failed && level === 'sd') configure();
    else budget.gap();
  });
  const applyResolution = ({ sceneScale, shadowScale, simple = false }) => {
    // Changing only contact shadows must not clear the main canvas.
    const ratio = baseRatio * sceneScale;
    if (width !== resolution.width || height !== resolution.height || ratio !== renderer.getPixelRatio() ||
        canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio))
      renderer.setDrawingBufferSize(width, height, ratio);
    Object.assign(resolution, { width, height, sceneScale, shadowScale, simple });
    light.setContact(shadowScale);
    surfaces.request(level === 'sd' && simple);
    page.dataset.quality = shadowScale ? level : 'low';
  };
  function configure(fadeFrom = 0) {
    const limit = level === 'sd' ? levels.low : levels[level] ?? levels.high;
    baseRatio = Math.min(devicePixelRatio, limit.ratio, Math.sqrt(limit.pixels / (width * height)));
    const pixels = Math.floor(width * baseRatio) * Math.floor(height * baseRatio);
    budget.reset(pixels, level, !surfaces.failed, fadeFrom);
    if (automaticMode(level)) applyResolution(budget.current);
    else applyResolution({ sceneScale: 1, shadowScale: level === 'low' ? 0 : contactScale(pixels * (level === 'medium' ? 3 : 1)) });
  }
  const setQuality = name => {
    if (!validMode(name) || name === level) return;
    level = name;
    configure(automaticMode(name) && light.contact ? budget.detail : 0);
    tour.ui.corner.syncQuality();
    const notice = {
      sd: 'SD on · Target 60 FPS',
      auto: 'HD on · Target 30 FPS. Lighting improves at rest.',
      high: 'High quality · Switch to SD if movement feels slow.',
      medium: 'Medium quality', low: 'Low quality'
    };
    tour.ui.toasts.show(notice[level], { key: 'quality', sign: 'display' });
    try { if (!calm) localStorage.setItem(modeKey, level); } catch { /* storage blocked */ }
  };
  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    density = devicePixelRatio;
    configure();
    if (window.tour?.feedbackProjection) window.tour.feedbackProjection();
    else controls.fit(width / height);
    if (window.tour?.ui?.photo) tour.ui.placePhoto();
  };
  document.addEventListener('visibilitychange', () => { budget.resetView(); budget.gap(); });
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Hides or shows all the furniture. A person can walk through a place that is empty.
  const showFurniture = show => {
    furnished = show;
    for (const piece of furniture) showOriginal(piece,show,piece.removed);
    items.show(show);
    items.changed();
    // A person who stands where the furniture comes back moves to the nearest free place.
    if (show && walker.touch(walker.x, walker.y, walker.z, walker.ghost)) {
      const place = walker.freeNear(walker.x, walker.y, walker.z);
      if (place) walker.place(...place);
    }
  };
  loading.stage('assets');
  await Promise.all([filesReady(), picturesReady()]);
  if (entry.furnished === false) showFurniture(false);
  // Compile the fading variant too, before a door first approaches the camera.
  const samples = doors.samples();
  scene.add(samples);
  await trees.ready;
  trees.sample(true);
  trees.look(camera, true);
  loading.stage('lighting', 'Indexing rooms and furniture');
  await light.tracer.prepare();
  loading.stage('shaders');
  await loading.paint();
  await light.compile(() => loading.stage('mirrorShaders', 'Preparing mirrors'));
  loading.stage('restore');
  await loading.paint();

  const fixedBlocks = entry.data.groups.filter(g => g.kind === 'fixed').flatMap(g => g.blocks ?? []);
  const tour = { adaptive: () => automaticMode(level), packageFurniture: furniture, fixedBlocks, materials, budget, resolution, setQuality, quality: () => level, showFurniture, furnished: () => furnished, items, rooms, doors, stranger, picker, mover, light, furnishing: entry.key, furnishings, quiet, calm, parts, photos: house.views.length > 0, version: globalThis.HOUSE_VERSION ?? 'in development', mirrors, resize, canvas, house, scene, camera, renderer, walker, controls, plan, trees, copies, toWorld, EYE, hold: false };
  tour.pictures = 0;
  tour.surfaces = surfaces;
  const profiler = tour.profiler = new Profiler(tour);
  controls.onRoute = sample => profiler.route(sample);
  let meter = null;
  // The size of a piece in the catalog, or null while its model is not loaded.
  tour.shapeBox = ({ kind, style, more }) => { try { return shapeOf(materials, kind, style, more).box; } catch { return null; } };
  tour.draw = () => {
    tour.pictures++;
    plan.update(walker.x, walker.y, walker.z, controls.yaw);
    meter?.mark('Floor plan');
    const p = camera.position;
    const mirror = mirrors.update(p.x / FOOT, -p.z / FOOT, p.y / FOOT);
    meter?.mark('Mirrors');
    // Stairs, exterior views and unassigned mirrors need both floors.
    const stairs = Math.abs(house.levelAt(walker.z).z - walker.z) > .01;
    const unknownMirror = mirror == null && Object.values(mirrors.planes).some(m => m.visible);
    tour.visibility?.update(p.x / FOOT, -p.z / FOOT, p.y / FOOT, mirror, tour.showAll || stairs || unknownMirror);
    trees.look(camera, tour.showAll || Object.values(mirrors.planes).some(m => m.visible));
    meter?.mark('Visibility');
    doors.look(camera);
    meter?.mark('Door fading');
    items.look(p);
    imported.updateFurniture(walker);
    updateLamps(camera, tour.scare?.dusk);
    meter?.mark('Furniture fading');
    tour.welds?.begin();
    const drawn = performance.now();
    surfaces.draw(meter ?? (profiler.timing ? profiler : null));
    tour.welds?.end(performance.now() - drawn, renderer.info.render.drawCalls);
  };
  let marked = '', rings = '', turnOf = 0;
  tour.step = seconds => {
    controls.step(seconds);
    meter?.mark('Camera and collisions');
    // A piece in the hand follows the pointer, also while the person walks. Its light and its shadow follow a little later.
    if (mover.hold?.started && !mover.hold.manual && mover.follow() && !mover.hold.preview) {
      items.moves = (items.moves ?? 0) + 1;
      if (turnOf++ % 3 === 0) light.shadows();
    }
    tour.ui.mobile?.pickup.step();
    meter?.mark('Moving furniture');
    const of = tour.ui.marked();
    meter?.mark('Pointer picking');
    marked = light.mark(of.items, of.color, of.strength, of.fill, of.sweep);
    rings = tour.ui.marker.step(seconds, controls.keys.size || controls.pad[0] || controls.pad[1] || controls.mouseLocked ? null : tour.ui.spot, controls.goal);
    meter?.mark('Selection and markers');
    rings += tour.scare.step(seconds);
    meter?.mark('Encounter');
    rings += stranger.step(seconds, camera, tour);
    meter?.mark('Character animation');
    // The sun shines through a door that opens to the outside.
    const clock = !tour.calm && !document.hidden && !tour.ui.welcoming && !tour.ui.touring;
    if (!tour.ui.photo?.openDoors && doors.step(seconds, walker, clock && (!tour.scare.doorSearch || tour.scare.searchClock), tour.scare.doorSearch).some(d => d.outside) && turnOf++ % 3 === 0) light.shadows();
    meter?.mark('Door movement');
    tour.ui.step(seconds, meter);
    rings += tour.ui.measure.floor.step();
    rings += tour.ui.mobile?.grid?.step() ?? 0;
    meter?.mark('Interface and tour');
  };
  // The page draws at most each 11 ms, and it does not draw when nothing changes. So a still view needs no power.
  // tour.shutter is a function that gets the next picture, for a photo. three.js draws the rooms only one time for each
  // refresh of the screen, so the photo must come from this loop.
  let last = performance.now(), still = 0, state = '', lastView = '';
  function resume(now) {
    // The compositor can discard a stationary frame without a resize.
    state = '';
    still = 0;
    last = now - 16;
    profiler.gap();
    budget.gap();
    if (width !== canvas.clientWidth || height !== canvas.clientHeight || density !== devicePixelRatio) resize();
    else applyResolution(resolution);
  }
  function restore(next) {
    renderer = tour.renderer = next;
    tour.ui.pack.thumbs.renderer = next;
    profiler.resetTimers();
    restoreLight(next, scene, camera, light);
    surfaces.restore(next);
    // The replacement renderer starts with its own viewport and pixel ratio.
    resolution.width = undefined;
    resize();
  }
  function frame(now) {
    const seconds = (now - last) / 1000;
    if (tour.hold || tour.changing) { profiler.gap(); budget.resetView(); budget.gap(); return; }
    if (seconds < 0.011) return;
    last = now;
    if (profiler.recording) meter = profiler.begin(now);
    tour.step(Math.min(0.1, seconds));
    // A piece that was moved goes back into the drawing of its room a moment later.
    if (items.dirty.size && !items.busy && now - items.touched > 200 && items.settle()) still = 0;
    if (tour.welds?.step()) still = 0;
    meter?.mark('Furniture batching');
    // A marker or a toast can animate without moving the camera. Keep those
    // changes out of the rest clock, but redraw them as before.
    const view = [...camera.position, ...camera.quaternion, camera.fov, items.moves, doors.version, furnished].join();
    const automatic = automaticMode(level) && page.dataset.ready && !document.hidden && !tour.ui.welcoming && !tour.shutter;
    const moving = view !== lastView || controls.keys.size || controls.dragging ||
      controls.pad.some(Boolean) || controls.lookPad.some(Boolean) || mover.hold || tour.scare.scene;
    if (!tour.shutter) budget.updateView(now, !automatic || moving);
    lastView = view;
    const next = [view, light.tracer.version, tour.visibility?.version, trees.version, tour.welds?.version, surfaces.active, ...light.gain.value.toArray(),
      walker.ghost, marked, rings, level, budget.detail, resolution.shadowScale, canvas.width, canvas.height, light.sun.shadow.needsUpdate].join();
    still = next === state ? still + 1 : 0;
    state = next;
    if (still > 8 && !tour.shutter) {
      if (still === 9) budget.gap();
      meter = null;
      return;
    }
    meter?.mark('Scene changes');
    // For a photo, one picture has no rings and no outline. The page must copy it before the browser shows the next one.
    if (tour.shutter) { tour.ui.marker.hide(); light.mark([]); }
    if (automatic) {
      const changed = budget.draw(now);
      const frame = budget.frame;
      if (changed || frame.shadowScale !== resolution.shadowScale) applyResolution(frame);
    } else if (automaticMode(level)) budget.gap();
    light.setDetail(budget.detail, budget.extra);
    meter?.mark('Adaptive quality');
    if (automatic || meter) profiler.beginDraw(now);
    tour.draw();
    if (automatic || meter) profiler.endDraw(!!meter);
    if (tour.shutter) { tour.shutter(createImageBitmap(canvas)); tour.shutter = null; }
    meter?.mark('Photo capture');
    if (meter) { meter.finish(); meter = null; }
  }
  tour.scare = new Scare(tour, visit);                   // before the interface, because Esc ends a scare first
  tour.ui = new Interface(tour);
  tour.feedback = new Feedback(tour,entry.data);
  tour.library = installLibrary(tour, entry);
  tour.ui.mobile = new MobileControls(tour);
  // Populate the saved-view badge without delaying the walkthrough.
  tour.feedback.ready().catch(()=>{});
  document.title = entry.data.name + " | Aaron's House Viewer Alpha";
  tour.ui.furniture = furnished;
  tour.toolbox.sync();
  tour.history = new History(tour);
  // Changes of one moment are one step of undo.
  let pending = false;
  tour.commit = () => { if (pending) return; pending = true; setTimeout(() => { pending = false; if (!tour.ui.pack.carried) tour.history.record(); }, 0); };
  tour.undo = async by => {
    const changed = await tour.history.go(by);
    const words = by < 0 ? ['Undone', 'Nothing to undo'] : ['Redone', 'Nothing to redo'];
    tour.ui.toasts.show(words[changed ? 0 : 1], { key: 'history', sign: by < 0 ? 'undo' : 'redo' });
  };
  tour.furnish = () => tour.library.open();
  tour.saveFile = () => {
    download(toFile(tour, tour.furnishing), `houseapp-${tour.furnishing}.json`);
    tour.ui.toasts.show('Furnishing download started', { kind: 'success', sign: 'save' });
  };
  // Files that a person drops on the page or opens: a furnishing, a piece of furniture or a model.
  tour.openFile = async file => {
    const done = tour.ui.toasts.pending(`Opening ${file.name}…`);
    try {
      const got = await addFile(file, materials);
      if (got.furnishing) {
        const data = await checkFurnishing(got.furnishing, tour);
        await items.open(data.items);
        rooms.apply(data.finishes, light.tracer.surfaces);
        if (data.slots) { tour.ui.pack.slots = data.slots; tour.ui.pack.draw(); }
        items.changed();
        tour.commit();
        tour.ui.message(data.skipped.length ? `${data.name} is open. Not known: ${data.skipped.join(', ')}` : `${data.name} is open`, data.skipped.length > 0);
      } else {
        tour.ui.pack.group = 'Own';
        const value = tour.ui.pack.valueOf(got.kind = kinds.get(got.id));
        await tour.ui.pack.take(value);
        tour.ui.message(`${got.kind.name} is in the inventory. Click to put it down`);
      }
      return got;
    } catch (e) { tour.ui.message(e.message, true); return null; }
    finally { done(); }
  };
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', async e => { e.preventDefault(); for (const file of e.dataTransfer?.files ?? []) await tour.openFile(file); });
  // The changes of the last visit
  if (!tour.quiet) { tour.ui.album.recall(); await recall(materials); }
  tour.history.start();
  const kept = tour.history.kept();
  if (kept) try { await tour.history.restore(kept); } catch (e) { console.warn(`The changes of the last visit cannot be opened: ${e.message}`); }
  window.tour = tour;
  display.start({ frame, resume, restore });
  loading.stage('preview');
  await warmUp(tour, mirrors, scene);
  scene.remove(samples);
  trees.sample(false);
  status.textContent = renderer.backend.isWebGPUBackend ? 'WebGPU is active' : 'WebGL 2 is active';
  loading.finish();
  tour.visibility = makeVisibility({house,light,structure,furniture,items,doors,rooms,copies:copies.lists,roomsOf});
  items.onSettled = tour.visibility.refresh;
  // The trim of a floor is not in one room, so it always draws.
  const trim = structure.slice(0, house.levels.length).map(group => ({ group, always: true }));
  tour.welds = makeWelds({ scene, objects: [...trim, ...imported.objects], roomsOf, walker, visibility: tour.visibility });
  tour.blueprintChanged();
  page.dataset.ready = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  canvas.focus({ preventScroll: true });
  if (tour.scare.on) tour.scare.progress();
}

// Draws every part and every mirror one time while the page loads. Without this, the picture stops for a moment
// when a person enters a room for the first time.
async function warmUp(tour, mirrors, scene) {
  const { camera, controls } = tour, frame = () => new Promise(done => requestAnimationFrame(done)), meshes = [];
  scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; meshes.push(o); } });
  const hold = tour.hold, rings = [...tour.ui.marker.all.map(m => m.mesh), ...tour.stranger.all];
  tour.hold = tour.showAll = true;
  for (const ring of rings) ring.visible = true;
  for (const m of [mirrors.list()[0], { ...mirrors.list()[0], shape: 'oval' }].filter(m => m?.at)) {
    const nx = Math.sin(m.turn * Math.PI / 180), ny = -Math.cos(m.turn * Math.PI / 180), update = mirrors.update;
    camera.position.copy(toWorld(m.at[0] + nx * 4, m.at[1] + ny * 4, m.at[2]));
    camera.lookAt(toWorld(...m.at));
    mirrors.update = () => mirrors.put(m);
    await frame();
    tour.draw();
    mirrors.update = update;
  }
  for (const o of meshes) o.frustumCulled = true;
  for (const ring of rings) ring.visible = false;
  tour.showAll = false;
  controls.settle();
  controls.look();
  // Warm the optional composite behind the loading screen. Driver setup
  // on its first draw would otherwise interrupt the one-second fade.
  if (tour.adaptive() && tour.renderer.backend.isWebGPUBackend) {
    await frame();
    tour.light.setDetail(1, 0);
    try {
      tour.draw();
      await tour.renderer.backend.device.queue.onSubmittedWorkDone();
    } finally {
      tour.light.setDetail(0, 0);
    }
  }
  tour.hold = hold;
  await frame();
  tour.draw();
}
