// The light of the house: the sun with its shadows, the sky, the traced light, reflections and mirrors.
import * as THREE from 'three';
import { Fn, If, abs, builtinAOContext, cameraProjectionMatrixInverse, context, dot, equirectUV, faceDirection, float, floor, getViewPosition, interleavedGradientNoise, luminance, max, mix, normalViewGeometry, pass, positionView, reflector, renderGroup, screenCoordinate, screenSize, screenUV, select, smoothstep, texture, textureSize, uniform, vec2, vec3, vec4, vogelDiskSample } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fileBytes, fileJson } from './assets.js';
import { loadPicture, white } from './finishes.js';
import { wallLine } from './house.js';
import { MIDDLE, SOFT, makeHouseLight } from './houselight.js';
import { FOOT, toWorld } from './kit.js';
import { Reflections } from './reflections.js';
import { Surfaces, Tracer, findWindows, makeCharts, pointsOf, solid } from './tracer.js';

// The strengths of the light. A white wall in a bright room is near 1 in the picture. The windows give more light
// than they show, as in a photo that joins a picture of the room and a picture of the view.
const SUN = [11, 10, 8.4], SKY_LIGHT = 16, SKY_SHOWN = 1.25;
const ROOM_LIGHT = 2.1, OUTSIDE = [6.1, 6.2, 6.7];
const TO_SUN = toWorld(0.5, 0.71, 0.5).normalize();

// A shadow of the sun is sharp near the thing that makes it and soft far from it, because the sun is a disk.
const SUN_SIZE = 0.006;
const softSun = (span, depth, resolution) => Fn(({ depthTexture, shadowCoord }) => {
  const map = texture(depthTexture), turn = interleavedGradientNoise(screenCoordinate.xy).mul(6.2831853).toVar(), far = float(0).toVar(), count = float(0).toVar();
  for (let i = 0; i < 6; i++) {
    const at = shadowCoord.xy.add(vogelDiskSample(i, 6, turn).mul(0.05 / span)), z = map.load(at.mul(resolution).toIVec2()).x, blocks = z.lessThan(shadowCoord.z);
    far.addAssign(select(blocks, shadowCoord.z.sub(z), float(0)));
    count.addAssign(select(blocks, float(1), float(0)));
  }
  const wide = far.div(max(count, 1)).mul(depth * SUN_SIZE / span).clamp(1.2 / resolution, Math.max(1.2 / resolution, 0.06 / span)).toVar();
  const light = float(0).toVar();
  for (let i = 0; i < 12; i++) light.addAssign(texture(depthTexture, shadowCoord.xy.add(vogelDiskSample(i, 12, turn).mul(wide))).compare(shadowCoord.z));
  return select(count.lessThan(0.5), float(1), light.div(12));
});

export async function makeLight(renderer, scene, camera, house, { visible, quality='final', ...first } = {}) {
  const preview = quality==='preview' || !renderer.backend.isWebGPUBackend;
  const oldScene = { background:scene.background, backgroundIntensity:scene.backgroundIntensity,
    environment:scene.environment, environmentIntensity:scene.environmentIntensity, environmentNode:scene.environmentNode };
  const oldBackgroundRotation = scene.backgroundRotation.clone(), oldEnvironmentRotation = scene.environmentRotation.clone();
  const previousWhite = white.value, fills = [], retired = new Map();
  let disposed = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // The sky picture turns so that its sun is where the sun of the house is.
  const facts = (await fileJson('assets/surfaces.json')).sky, turn = facts.sunAround / 360 - (Math.atan2(TO_SUN.z, TO_SUN.x) / (2 * Math.PI) + 0.5);
  scene.background = loadPicture('assets/sky.avif', { repeat: false });
  const skyMapForScene = scene.background;
  scene.background.mapping = THREE.EquirectangularReflectionMapping;
  scene.backgroundRotation.y = turn * 2 * Math.PI;
  scene.backgroundIntensity = facts.white * SKY_SHOWN;

  // Floor coordinates are in feet. The shadow radius, camera and shader use meters.
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUN.map(v => v / SUN[0])), preview ? 3.4 : SUN[0]);
  const resolution = preview ? 2048 : 4096;
  sun.castShadow = true;
  sun.shadow.mapSize.set(resolution,resolution);
  sun.shadow.normalBias = 0.012;
  sun.shadow.autoUpdate = false;
  function aim(next) {
    house = next;
    const box = new THREE.Box3();
    for (const level of house.levels) for (const room of level.rooms) for (const [x,y] of room.poly) {
      box.expandByPoint(toWorld(x,y,level.z));
      box.expandByPoint(toWorld(x,y,level.top));
    }
    const middle = house.sunCenter ? toWorld(...house.sunCenter) : box.getCenter(new THREE.Vector3());
    const radius = Math.max(1,house.shadowRadius ?? (box.getSize(new THREE.Vector3()).length()*.55+2));
    const half = radius+3, near = 1;
    sun.position.copy(middle).addScaledVector(TO_SUN,near+half);
    sun.target.position.copy(middle);
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near,far:near+2*half});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.009/half;
    if (!preview && renderer.backend.isWebGPUBackend) sun.shadow.filterNode = softSun(2*radius,2*half,resolution);
    else sun.shadow.radius = preview ? 1.5 : 2;
    sun.shadow.needsUpdate = true;
  }
  aim(house);
  scene.add(sun, sun.target);
  let tracer = null, traced = null, reflections = null, sky = null;
  // The traced light. A home with other fixed parts needs a new light map, and then all of this starts again.
  const meshes = groups => { const list = []; for (const g of groups) { g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.visible && solid(o.material)) list.push(o); }); } return list; };
  let windows = preview ? [] : findWindows(house, wallLine);
  const trace = ({ fixed=[], more=[], lamps=[] }) => {
    const surfaces = new Surfaces(), charts = makeCharts(meshes(fixed), house);
    charts.extra = meshes(more).map(mesh => ({ mesh, points: pointsOf(mesh), charts: null }));
    charts.lamps = lamps;
    return new Tracer(renderer, house, { charts, windows, surfaces, sky: { texture: sky, power: SKY_LIGHT, turn }, sun: { to: [...TO_SUN], light: SUN } });
  };

  if (preview) {
    // An interactive draft uses the same finishes and sky. No mesh charts or
    // probe buffers are needed. Directional fills model the first diffuse bounce.
    scene.environmentNode = null;
    scene.environment = scene.background;
    scene.environmentIntensity = .18 * facts.white;
    scene.environmentRotation.copy(scene.backgroundRotation);
    fills.push(new THREE.HemisphereLight(0xfffdf9,0xead6ba,1.45));
    for (const [x,y,z,color,intensity] of [[1,.2,.85,0xfff3e4,.82],[-1,-.4,.5,0xd7e6ff,.62],[.35,.9,-.15,0xfff5df,.4]]) {
      const fill = new THREE.DirectionalLight(color,intensity);
      fill.position.copy(toWorld(x,y,z));
      fills.push(fill);
    }
    scene.add(...fills);
  } else {
    scene.environment = null;
    const table = new Uint16Array(await fileBytes('assets/sky.bin')), rgba = new Uint16Array(128 * 64 * 4).fill(0x3c00);
    // The field in the sky picture is much greener than the yard of the house, so its light loses most of its color.
    for (let i = 0; i < 128 * 64; i++) {
      const c = [0, 1, 2].map(k => THREE.DataUtils.fromHalfFloat(table[i * 3 + k])), gray = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, keep = i < 128 * 31 ? 0.75 : 0.25;
      for (let k = 0; k < 3; k++) rgba[i * 4 + k] = THREE.DataUtils.toHalfFloat(gray + (c[k] - gray) * keep);
    }
    sky = new THREE.DataTexture(rgba, 128, 64, THREE.RGBAFormat, THREE.HalfFloatType);
    sky.magFilter = sky.minFilter = THREE.LinearFilter;
    sky.needsUpdate = true;
    tracer = trace(first);
    traced = makeHouseLight(house, tracer);
    // Outside, the light comes from the two halves of the sky picture.
    const half = upper => { const c = [0, 0, 0]; let w = 0; for (let y = upper ? 0 : 32; y < (upper ? 32 : 64); y++) { const e = Math.sin((y + 0.5) / 64 * Math.PI); for (let x = 0; x < 128; x++) { for (let k = 0; k < 3; k++) c[k] += THREE.DataUtils.fromHalfFloat(rgba[(y * 128 + x) * 4 + k]) * e; w += e; } } return c.map(v => v / w * Math.PI * SKY_SHOWN); };
    traced.outsideUp.value.setRGB(...half(true));
    traced.outsideDown.value.setRGB(...half(false));
    reflections = new Reflections(renderer, scene, house, visible);
    const skyTurn = float(turn), skyMap = scene.background;
    traced.mirror = reflections.lookup({ zoneAt: traced.zoneAt, probeLight: traced.probeLight, sky: (ray, rough) => { const at = equirectUV(ray); return texture(skyMap, vec2(at.x.add(skyTurn), at.y)).level(rough.sqrt().mul(7)).rgb.mul(facts.white * SKY_SHOWN); } });
    scene.environmentNode = traced.node;
  }

  // The page draws depth and normals first. From them it makes the soft dark lines where surfaces meet.
  const shape = pass(scene, camera);
  shape.transparent = false;
  // One plain material for all shapes. It draws the two sides, and it has no color to compute.
  const plain = new THREE.NodeMaterial();
  plain.side = THREE.DoubleSide;
  plain.fragmentNode = vec4(normalViewGeometry.mul(faceDirection).normalize(), 1);
  shape.overrideMaterial = plain;
  const depth = shape.getTextureNode('depth'), normal = shape.getTextureNode(), contact = ao(depth, normal, camera);
  contact.radius.value = 0.22;
  contact.scale.value = 1;
  contact.thickness.value = 0.4;
  const smooth = denoise(contact.getTextureNode(), { depth, normal, camera });
  const full = pass(scene, camera, { samples: 4 });
  // The reflections and the mirrors use the same context without the contact shadows, so that they can use the same
  // shaders. The contact shadows are only right for the camera of the person.
  let contactOn = true;
  const near = uniform(1).setGroup(renderGroup).onRenderUpdate(frame => (contactOn && frame.camera === camera ? 1 : 0));
  // In a large window, the contact shadows have less resolution than the picture. So each pixel looks at the four values
  // around it, and it takes them only from its own surface. If not, a thin gap becomes a line of dots. Some light always comes back from
  // the surfaces around a corner, so a corner is never black.
  const found = smooth.getTextureNode(), corner = Fn(() => {
    const size = vec2(textureSize(found, 0)).toVar(), at = screenUV.mul(size).sub(0.5).toVar(), base = floor(at).toVar(), part = at.sub(base).toVar(), look = normalViewGeometry.mul(faceDirection).toVar(), soft = positionView.z.negate().mul(0.002).add(0.004).toVar(), sum = float(0).toVar(), total = float(0).toVar(), plain = float(0).toVar();
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const place = base.add(vec2(x, y)).add(0.5).div(size).toVar(), value = found.sample(place).level(0).r.toVar(), away = abs(dot(getViewPosition(place, depth.sample(place).level(0).r, cameraProjectionMatrixInverse).sub(positionView), look));
      const share = (x ? part.x : part.x.oneMinus()).mul(y ? part.y : part.y.oneMinus()).add(0.02), weight = share.mul(smoothstep(soft.mul(4), soft, away)).toVar();
      sum.addAssign(value.mul(weight));
      total.addAssign(weight);
      plain.addAssign(value.mul(share));
    }
    const ao = select(total.greaterThan(0.01), sum.div(total.max(0.01)), plain.div(1.08).add(1).mul(0.5)).toVar();
    return ao.add(ao.oneMinus().pow2().mul(0.22));
  })();
  full.contextNode = builtinAOContext(mix(float(1), corner, near));
  // The pass of the shapes makes the depth that the contact shadows read, so it cannot use them itself.
  shape.contextNode = context({ ao: null });
  if (reflections) reflections.around = work => {
    const old = renderer.contextNode;
    renderer.contextNode = full._getContextNode(renderer);
    // The passes rest in that time. If not, three.js builds their shaders again after each picture of a room.
    for (const [node] of passes) node.updateBefore = () => false;
    try { work(); } finally {
      light.effects(light.contact);
      renderer.contextNode = old;
    }
  };
  // The outline of a piece of furniture: its shape goes to a small picture, and the edge of that shape gets a color.
  const marks = new THREE.Scene(), mask = new THREE.RenderTarget(8, 8, { depthBuffer: false }), ink = new THREE.MeshBasicNodeMaterial({ color: 0xffffff, side: THREE.DoubleSide }), edge = uniform(new THREE.Color(1, 1, 1)), marked = uniform(0), filled = uniform(0.07);
  const outline = Fn(() => {
    const out = float(0).toVar();
    If(marked.greaterThan(0), () => {
      const shapeAt = texture(mask.texture), step = vec2(1).div(screenSize).toVar(), most = float(0).toVar();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 2.6 : 1.5; most.assign(max(most, shapeAt.sample(screenUV.add(step.mul(vec2(Math.cos(a) * r, Math.sin(a) * r)))).level(0).r)); }
      out.assign(most.sub(shapeAt.sample(screenUV).level(0).r).clamp().add(shapeAt.sample(screenUV).level(0).r.mul(filled)).mul(marked));
    });
    return out;
  })().toVar();

  const gain = uniform(new THREE.Color(1, 1, 1)), pipeline = new THREE.RenderPipeline(renderer), plainPipeline = new THREE.RenderPipeline(renderer);
  // Bright windows and lamps glow a little, as in a lens. A pixel can be much brighter than the screen, so the glow has a limit.
  const seen = full.rgb.mul(gain).toVar(), glow = bloom(vec4(seen.min(4), 1), 0.12, 0.55, 1.05);
  glow.resolutionScale = 0.5;
  // Work on the final image so the original surfaces, lighting and reflections
  // survive the encounter unchanged. The quiet tour pays for no extra samples.
  const gray = uniform(0), dark = uniform(0), flow = uniform(0), pulse = uniform(0);
  const moody = color => Fn(() => {
    const out = color.toVar();
    If(gray.greaterThan(0), () => {
      const radial = screenUV.sub(0.5), edge = smoothstep(0.17, 0.68, radial.length());
      const cell = screenSize.y.div(245).max(2);
      const grid = floor(screenUV.mul(screenSize).div(cell)).add(0.5).mul(cell).div(screenSize);
      const pull = radial.mul(edge).mul(pulse.mul(0.018).add(0.009));
      const sample = strength => full.getTextureNode().sample(grid.sub(pull.mul(strength))).level(0).rgb.mul(gain);
      const blur = mix(sample(1), sample(0).add(sample(2)).mul(0.5), edge.mul(0.64));
      const coarse = mix(color, blur, 0.82);
      const mono = vec3(luminance(coarse)).mul(vec3(0.85, 0.93, 0.94));
      const shade = dark.mul(edge.mul(0.5).add(0.58)).add(pulse.mul(edge).mul(0.075));
      const grain = interleavedGradientNoise(screenCoordinate.xy.add(flow)).sub(0.5).mul(0.09);
      const film = mix(coarse, mono, 0.93).mul(shade.oneMinus().max(0.04)).mul(grain.add(1));
      out.assign(mix(color, film, gray));
    });
    return out;
  })();
  pipeline.outputNode = vec4(preview ? seen.add(glow.rgb) : mix(moody(seen.add(glow.rgb)), edge, outline), 1);
  plainPipeline.outputNode = vec4(preview ? seen : mix(moody(full.rgb.mul(gain)), edge, outline), 1);
  // Without the effects, these three passes do nothing.
  const passes = [shape, contact, smooth].map(node => [node, node.updateBefore]);

  let waiting = [], taken = -1, rooms = null, metered = -1, metering = false;
  const light = { preview, sun, shape, windows, full, tracer, traced, reflections, gain, contact: true, shadows: () => { sun.shadow.needsUpdate = true; } };
  // The contact shadows have the full resolution of a normal window. For a very large picture they have less, because
  // they would need too much time.
  light.mood = (colorless, dim, time = 0, beat = 0) => {
    gray.value = colorless; dark.value = dim;
    flow.value = Math.floor(time * 14) * 5.7;
    pulse.value = beat;
  };
  light.fitContact = pixels => { contact.resolutionScale = preview ? .5 : pixels < 2.3e6 ? 1 : Math.max(0.5, Math.sqrt(1.5e6 / pixels)); };
  if (preview) {
    light.aim = aim;
    light.fitContact();
  }
  light.effects = on => { light.contact = contactOn = on; for (const [node, work] of passes) node.updateBefore = on ? work : () => false; };
  light.draw = () => {
    if (marked.value) {
      renderer.getDrawingBufferSize(size);
      if (mask.width !== size.x || mask.height !== size.y) mask.setSize(size.x, size.y);
      const old = renderer.getRenderTarget();
      renderer.setRenderTarget(mask);
      try { renderer.render(marks, camera); } finally { renderer.setRenderTarget(old); }
    }
    (light.contact ? pipeline : plainPipeline).render();
  };
  const size = new THREE.Vector2();
  // Shows the outline of some items, or of nothing.
  light.build = parts => {
    if (preview) return;
    const old = tracer;
    tracer = light.tracer = trace(parts);
    traced.maps.light.value = tracer.lightMap;
    traced.maps.probes.value = tracer.probeMap;
    metered = taken = -1;
    waiting = [];
    // The last picture can still use the old light.
    retired.set(old,setTimeout(() => { retired.delete(old); old.dispose(); },1500));
  };
  let shown = '';
  // strength fades the outline in, and fill is the light on the surface of the piece.
  light.mark = (items, color = '#ffffff', strength = 1, fill = 0.07) => {
    // An item has a group with its meshes. The leaves of a door do too, and a wreath can hang on them.
    const key = items.map(i => `${i.id}${i.shape.key}`).join();
    edge.value.set(color);
    marked.value = items.length ? strength : 0;
    filled.value = fill;
    if (key !== shown) { marks.clear(); for (const item of items) item.group.traverse(mesh => { if (!mesh.isMesh || mesh.name === 'door veil') return; const m = new THREE.Mesh(mesh.geometry, ink); m.matrixAutoUpdate = false; m.userData.of = mesh; marks.add(m); }); shown = key; }
    for (const m of marks.children) { m.matrix.copy(m.userData.of.matrixWorld); m.matrixWorldNeedsUpdate = true; }
    return `${key}${edge.value.getHex()}${marked.value.toFixed(2)}`;
  };

  // ---- The reflections follow the light. While nobody moves, one room for each picture gets a new reflection.
  light.reflect = first => {
    if (!reflections) return false;
    if (tracer.done && taken !== tracer.version) { taken = tracer.version; waiting = [...reflections.rooms].sort((a, b) => (b.id === first) - (a.id === first)); }
    if (!waiting.length) return false;
    reflections.capture(waiting.shift());
    return true;
  };

  // The rooms beside a door that moved.
  light.again = ids => { for (const room of reflections?.rooms ?? []) if (ids.includes(room.id) && !waiting.includes(room)) waiting.push(room); };

  // ---- Exposure. As an eye or a camera does, each room gets its own brightness, and most of the color of its lamps goes away.
  const want = new THREE.Color(1, 1, 1);
  light.meter = async () => {
    if (preview || disposed) return;
    metering = true;
    const source = tracer, version = tracer.version;
    try {
      const means = await source.meter();
      if (source !== tracer || disposed) return;
      rooms = means.map(m => {
        const b = m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722;
        // A narrow room may fall between all probes. Keep a neutral exposure in that case.
        if (!(b>0.001)) return [ROOM_LIGHT,ROOM_LIGHT,ROOM_LIGHT];
        return m.map(v => v * (Math.max(b, 0.02) / MIDDLE) ** (SOFT - 1));
      });
      metered = version;
    } finally { metering = false; }
  };
  // x, y and z are the place of the eye in feet. at once is for the first picture. Returns true while the exposure changes.
  light.expose = (x, y, z, seconds) => {
    if (disposed) return false;
    if (!preview && !metering && metered !== tracer.version && (metered < 0 || tracer.version - metered > 6 || tracer.done)) light.meter();
    if (!preview && !rooms) return false;
    // In a closet, the eye keeps the brightness of its room.
    const here = house.zones?.[house.zoneAt?.(x,y,z)-1] ?? (preview && !house.zoneAt ? house.roomAt(house.levelAt(z),x,y) : null);
    const zone = here && !preview ? (here.closet ? house.zones.findIndex(r=>r.id===here.closet) : house.zones.indexOf(here))+1 : 0;
    const m = preview && here ? [ROOM_LIGHT,ROOM_LIGHT,ROOM_LIGHT] : zone ? rooms[zone-1] : OUTSIDE;
    const bright = Math.max(0.02, m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722);
    const power = (ROOM_LIGHT / bright) ** 0.9;       // a dark room stays a little darker than a bright room
    want.setRGB(...m.map(v => power * (bright / Math.max(v, 0.002)) ** 0.75));
    const f = seconds === Infinity ? 1 : 1 - Math.exp(-seconds * 3.2), off = Math.max(Math.abs(want.r - gain.value.r), Math.abs(want.g - gain.value.g), Math.abs(want.b - gain.value.b)) / want.g;
    gain.value.lerp(want, off < 0.004 ? 1 : f);
    white.value = 1 / (gain.value.r * 0.2126 + gain.value.g * 0.7152 + gain.value.b * 0.0722);
    return off > 0.004;
  };
  // How bright a place is for an eye at a different place: 1 is the same, and less is darker. Both are [x, y, z] in feet.
  light.compare = (place, eye) => {
    const of = p => { const zone = house.zoneAt(...p), m = zone ? rooms[zone - 1] : OUTSIDE; return Math.max(0.02, m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722); };
    return rooms ? of(place) / of(eye) : 1;
  };

  // Compiles all shaders before the first picture. The graphics driver uses several processors for it. three.js
  // restores the context too early when it compiles a pass, so the context stays here until the work is done.
  light.compile = async () => {
    if (preview) return;
    const meshes = [], old = [renderer.getRenderTarget(), renderer.contextNode, globalThis.requestAnimationFrame], size = renderer.getDrawingBufferSize(new THREE.Vector2()), channel = new MessageChannel(), waiting = [];
    // One mesh for each shader is enough. The others wait, because they use the same one.
    const seenKeys = new Set(), id = n => n?.id ?? 0, sideways = t => (t ? `${t.wrapS}${t.magFilter}${t.minFilter}` : '');
    scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const m = o.material, key = [m.type, id(m.colorNode), id(m.roughnessNode), id(m.normalNode), id(m.emissiveNode), id(m.opacityNode), m.side, m.transparent, m.alphaTest > 0, !!m.map, !!m.normalMap, !!m.roughnessMap, !!m.metalnessMap, !!m.aoMap, sideways(m.scanColor), sideways(m.scanDetail), sideways(m.map), Object.keys(o.geometry.attributes).join()].join();
      if (seenKeys.has(key)) { o.visible = false; meshes.push([o, 'visible']); } else { seenKeys.add(key); if (o.frustumCulled) { o.frustumCulled = false; meshes.push([o, 'frustumCulled']); } }
    });
    // three.js waits for the next picture between the shaders. There is no picture yet, so it does not need to wait.
    channel.port1.onmessage = () => waiting.shift()?.(performance.now());
    globalThis.requestAnimationFrame = work => { waiting.push(work); channel.port2.postMessage(0); return 0; };
    full._setupRenderTarget(renderer);
    full.setSize(size.width, size.height);
    renderer.contextNode = full._getContextNode(renderer);
    try {
      for (const [target, eye] of [[full.renderTarget, camera], [reflections.cube, reflections.camera.children[0]]]) { renderer.setRenderTarget(target, 0); await renderer.compileAsync(scene, eye); }
    } finally {
      renderer.setRenderTarget(old[0]);
      renderer.contextNode = old[1];
      globalThis.requestAnimationFrame = old[2];
      // Three may have scheduled its animation loop while compilation was running.
      for (const work of waiting.splice(0)) globalThis.requestAnimationFrame(work);
      channel.port1.close(); channel.port2.close();
      for (const [o, what] of meshes) o[what] = true;
    }
  };
  light.dispose = () => {
    if (disposed) return;
    disposed = true;
    scene.remove(sun,sun.target,...fills);
    // Never dispose the shared sky image, material cache, or renderer.
    if (scene.environmentNode === (traced?.node ?? null) && scene.background===skyMapForScene) {
      Object.assign(scene,oldScene);
      scene.backgroundRotation.copy(oldBackgroundRotation);
      scene.environmentRotation.copy(oldEnvironmentRotation);
      white.value=previousWhite;
    }
    marks.clear();
    for (const [old,timer] of retired) { clearTimeout(timer); old.dispose(); }
    retired.clear();
    for (const resource of [pipeline,plainPipeline,glow,smooth,contact,shape,full,plain,mask,ink,
      reflections,traced?.maps.zones.value,tracer,sky,sun.shadow]) resource?.dispose();
  };
  return light;
}

// ---- Mirrors ----------------------------------------------------------------

// A flat shape of 1 by 1 with a round top. The top is half a circle when the width is ratio times the height.
function arch(arches, ratio) {
  if (!arches.has(ratio)) { const p = [[-0.5, -0.5], [0.5, -0.5]]; for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; p.push([0.5 * Math.cos(a), 0.5 - ratio / 2 + ratio / 2 * Math.sin(a)]); } arches.set(ratio, new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))))); }
  return arches.get(ratio);
}

// A mirror draws the room a second time, so only the nearest mirror in front of the person does it. There is one
// plane for each shape, and it goes to that mirror. Furniture with a mirror says so in the catalog.
export function makeMirrors(scene, house) {
  const arches = new Map(), turns = { '-y':0, '+x':90, '+y':180, '-x':270 };
  const source = (house.mirrors ?? []).map(m => ({...m,turn:turns[m.looks] ?? m.turn ?? 0,shape:['arch','oval'].includes(m.shape)?m.shape:'flat'}));
  const geometries = new Set([new THREE.PlaneGeometry(1, 1),new THREE.CircleGeometry(0.5,48)]);
  const [flat,oval] = geometries;
  const planes = Object.fromEntries([['flat', flat], ['oval', oval], ['arch', arch(arches,0.6)]].map(([shape, geometry]) => {
    const reflection = reflector({ resolutionScale: 0.75, samples: 4 }), material = new THREE.MeshBasicNodeMaterial({ colorNode: reflection });
    material.name = 'reflection';
    const mesh = new THREE.Mesh(geometry, material);
    mesh.add(reflection.target);
    mesh.visible = false;
    mesh.name = `mirror ${shape}`;
    scene.add(mesh);
    return [shape, mesh];
  }));
  function list(furnished=true) {
    return source.filter(m=>furnished || !m.furniture);
  }
  const put = m => {
    for (const mesh of Object.values(planes)) mesh.visible = false;
    if (!m) return;
    const mesh = planes[m.shape ?? 'flat'];
    if (m.shape === 'arch') mesh.geometry = arch(arches,m.size[0] / m.size[1]);
    mesh.position.copy(toWorld(...m.at));
    mesh.rotation.y = m.turn * Math.PI / 180;
    mesh.scale.set(m.size[0] * FOOT, m.size[1] * FOOT, 1);
    mesh.updateMatrixWorld(true);
    mesh.visible = true;
  };
  return {
    planes, put, list,
    dispose() {
      for (const mesh of Object.values(planes)) {
        mesh.removeFromParent();
        mesh.material.colorNode.dispose();
        mesh.material.dispose();
      }
      for (const geometry of [...geometries,...arches.values()]) geometry.dispose();
      arches.clear();
    },
    // x, y and z are the place of the eye, and sees tells if a person can see a room from there. Returns the room of the mirror.
    update(x, y, z, sees = () => true, furnished = true, camera) {
      if (typeof sees==='boolean') { furnished=sees; sees=()=>true; }
      let best = null, near = 36, place = null;
      // A closer mirror behind the camera should not take the room's reflection.
      let frustum;
      if(camera){
        camera.updateMatrixWorld();
        const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        frustum = new THREE.Frustum().setFromProjectionMatrix(vp,camera.coordinateSystem);
      }
      for (const m of list(furnished)) {
        const nx = Math.sin(m.turn * Math.PI / 180), ny = -Math.cos(m.turn * Math.PI / 180), dx = x - m.at[0], dy = y - m.at[1], d = Math.hypot(dx, dy);
        if (Math.abs(z - m.at[2]) > 4 || dx * nx + dy * ny < 0.1 || d > near) continue;
        const zone = house.zones?.[house.zoneAt?.(m.at[0] + nx * 0.5, m.at[1] + ny * 0.5, m.at[2]) - 1], room = zone?.closet ?? zone?.id ?? null;
        if (room && !sees(room)) continue;
        if (frustum && !frustum.intersectsSphere(new THREE.Sphere(toWorld(...m.at),Math.hypot(...m.size)*FOOT/2))) continue;
        best = m; near = d; place = room;
      }
      put(best);
      return place;
    },
  };
}
