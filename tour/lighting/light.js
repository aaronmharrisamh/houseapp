// The light of the house: the sun with its shadows, the sky, reflections and mirrors.
import * as THREE from 'three';
import { Fn, If, abs, builtinAOContext, cameraProjectionMatrixInverse, context, dot, faceDirection, float, floor, getViewPosition, interleavedGradientNoise, luminance, max, mix, normalViewGeometry, pass, positionView, reflector, renderGroup, renderOutput, rtt, screenCoordinate, screenSize, screenUV, select, smoothstep, texture, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { packageLighting, roomEnvironment, sunset } from './import-light.js';
import { candlelight } from './candles.js';
import { outOf } from '../navigation/items.js';
import { FOOT, toWorld } from '../shared/kit.js';

function configure(renderer) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

export function makeLight(renderer, scene, camera, house, parts) {
  configure(renderer);
  return renderPasses(renderer, scene, camera, packageLighting(renderer, scene, house, parts));
}

// Keep the CPU picking trees, scene lights and exposure uniform that the
// other controls use. The environment and passes belong to the lost device.
export function restoreLight(renderer, scene, camera, light) {
  configure(renderer);
  scene.environment = roomEnvironment(renderer);
  light.sun.shadow.map = null;
  light.shadows();
  renderPasses(renderer, scene, camera, light);
}

function renderPasses(renderer, scene, camera, light) {
  const { sun } = light;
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
  // Catalog thumbnails reuse room shaders but do not need the contact passes.
  function drawThumbnail(work) {
    const old = renderer.contextNode;
    renderer.contextNode = full._getContextNode(renderer);
    for (const [node] of passes) node.updateBefore = () => false;
    try { work(); }
    finally {
      light.effects(light.contact);
      renderer.contextNode = old;
    }
  }
  // The outline of a piece of furniture: its shape goes to a small picture, and the edge of that shape gets a color.
  const marks = new THREE.Scene(), mask = new THREE.RenderTarget(8, 8, { depthBuffer: false }), ink = new THREE.MeshBasicNodeMaterial({ color: 0xffffff, side: THREE.DoubleSide }), edge = uniform(new THREE.Color(1, 1, 1)), marked = uniform(0), filled = uniform(0.07);
  // A clockwise sector clips the existing silhouette during a long press.
  // xy is the projected object center. zw encodes the sector's half angle.
  const sweep = uniform(new THREE.Vector4(0,0,0,-2));
  const outline = Fn(() => {
    const out = float(0).toVar();
    If(marked.greaterThan(0), () => {
      const shapeAt = texture(mask.texture), step = vec2(1).div(screenSize).toVar(), most = float(0).toVar();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 2.6 : 1.5; most.assign(max(most, shapeAt.sample(screenUV.add(step.mul(vec2(Math.cos(a) * r, Math.sin(a) * r)))).level(0).r)); }
      out.assign(most.sub(shapeAt.sample(screenUV).level(0).r).clamp().add(shapeAt.sample(screenUV).level(0).r.mul(filled)).mul(marked));
      If(sweep.w.greaterThanEqual(-1), () => {
        const offset = screenUV.sub(sweep.xy).mul(screenSize);
        const facing = dot(offset,vec2(sweep.z,sweep.w.negate())).div(max(offset.length(),.001));
        out.mulAssign(smoothstep(-.015,.015,facing.sub(sweep.w)).mul(.82).add(.18));
      });
    });
    return out;
  })().toVar();

  const gain = light.gain ?? uniform(new THREE.Color(1, 1, 1)), pipeline = new THREE.RenderPipeline(renderer), plainPipeline = new THREE.RenderPipeline(renderer);
  // Bright windows and lamps glow a little, as in a lens. A pixel can be much brighter than the screen, so the glow has a limit.
  const seen = full.rgb.mul(gain).toVar(), glow = bloom(vec4(seen.min(4), 1), 0.12, 0.55, 1.05);
  glow.resolutionScale = 0.5;
  // Work on the final image so the original surfaces, lighting and reflections
  // survive the encounter unchanged. The quiet tour pays for no extra samples.
  const gray = uniform(0), dark = uniform(0), flow = uniform(0), pulse = uniform(0);
  const chase = uniform(0), shock = uniform(0), motion = uniform(0);
  const shadow = uniform(new THREE.Vector4(0.5, 0.5, 1, 0));
  const tracking = uniform(new THREE.Vector2());
  const moody = color => Fn(() => {
    const out = color.toVar();
    If(gray.greaterThan(0), () => {
      const radial = screenUV.sub(0.5), edge = smoothstep(0.17, 0.68, radial.length()).toVar();
      // One narrow band of tape slips sideways, then locks again. Keep
      // luminance continuous, even when the band passes over a window.
      const row = floor(screenUV.y.mul(210));
      const jitter = interleavedGradientNoise(vec2(row, flow)).sub(0.5);
      const band = smoothstep(0.006, 0.048, abs(screenUV.y.sub(tracking.x))).oneMinus().mul(tracking.y);
      const slip = band.mul(jitter.mul(0.009).add(0.008)).add(jitter.mul(0.00065)).mul(motion);
      const cell = screenSize.y.div(245).max(2);
      const grid = floor(screenUV.mul(screenSize).div(cell)).add(0.5).mul(cell).div(screenSize).add(vec2(slip, 0));
      const pull = radial.mul(edge).mul(pulse.mul(0.018).add(0.009).add(shock.mul(motion).mul(0.037)));
      const split = vec2(edge.mul(1.7).add(0.55).add(band.mul(3)).mul(chase).div(screenSize.x), 0);
      const sample = at => full.getTextureNode().sample(at.clamp()).level(0).rgb.mul(gain).toVar();
      const mid = sample(grid.sub(pull)), red = sample(grid.add(split)), blue = sample(grid.sub(pull.mul(2)).sub(split));
      const blur = mix(mid, red.add(blue).mul(0.5), edge.mul(0.64));
      const coarse = mix(color, blur, 0.82);
      const mono = vec3(luminance(coarse)).mul(vec3(0.85, 0.93, 0.94));
      const shade = dark.mul(edge.mul(0.5).add(0.58)).add(pulse.mul(edge).mul(0.075));
      const grain = interleavedGradientNoise(screenCoordinate.xy.add(flow)).sub(0.5).mul(0.09);
      const scan = screenCoordinate.y.mul(2.28).sin().mul(0.025).mul(chase);
      const fringe = vec3(red.r, mid.g, blue.b).sub(mid).clamp(-0.45, 0.45).mul(chase.mul(0.095));
      const film = mix(coarse, mono, 0.93).add(fringe).max(0).mul(shade.oneMinus().max(0.04)).mul(grain.add(1).add(scan));
      // A soft oval follows the visible creature. Spare the central face
      // and body. Normalize horizontal distances to the screen height.
      const offset = screenUV.sub(shadow.xy).mul(vec2(screenSize.x.div(screenSize.y), 0.68));
      const r = offset.length().div(shadow.z.max(0.01)).toVar();
      const halo = smoothstep(0.24, 0.57, r).mul(smoothstep(0.58, 1.52, r).oneMinus()).mul(shadow.w);
      const tunnel = shock.mul(edge.mul(0.47).add(0.09));
      const exposure = chase.mul(0.20).oneMinus().mul(halo.mul(0.53).oneMinus()).mul(tunnel.oneMinus());
      out.assign(mix(color, film, gray).mul(exposure));
    });
    return out;
  })();
  pipeline.outputNode = vec4(mix(moody(seen.add(glow.rgb)), edge, outline), 1);
  plainPipeline.outputNode = vec4(mix(moody(full.rgb.mul(gain)), edge, outline), 1);
  // The extra pass reads the lit room, never its own output. Filter the
  // indirect light and broad occlusion together, without a temporal history
  // that could trail a moving camera or a door. Keep WebGL on GTAO.
  const strength = uniform(0), sunRadius = sun.shadow.radius;
  let indirect, bounce, combined;
  if (renderer.backend.isWebGPUBackend) {
    bounce = ssgi(full.getTextureNode(), depth, normal, camera);
    bounce.useTemporalFiltering = false;
    bounce.useScreenSpaceSampling.value = false;
    bounce.radius.value = 1.65;
    bounce.thickness.value = .24;
    bounce.giIntensity.value = 2;
    combined = rtt(vec4(bounce.getGINode().rgb, bounce.getAONode().r));
    const filtered = denoise(combined, { depth, normal, camera, alpha:true, quality:'quality' }).getTextureNode();
    // Limit bleeding from bright windows. GTAO already shades tight corners.
    const indirectLight = filtered.rgb.min(.6).mul(seen.min(1)).mul(.65);
    const occluded = seen.mul(mix(float(1), filtered.a, .46));
    const lit = mix(seen, occluded.add(indirectLight), strength);
    indirect = new THREE.RenderPipeline(renderer);
    indirect.outputNode = vec4(mix(moody(lit.add(glow.rgb)), edge, outline), 1);
  }
  // Three runs these passes inside pipeline.render(). Split nested CPU
  // submission time out of the parent pass, including the final composite.
  let probe = null;
  for (const [pass, name] of [[shape, 'Depth and normals'], [contact, 'Contact shadows'],
    [smooth, 'Shadow denoise'], [full, 'Scene and shadows'], [glow, 'Bloom']]) {
    const update = pass.updateBefore;
    pass.updateBefore = function (frame) {
      if (!probe) return update.call(this, frame);
      const parent = probe.pass;
      probe.section(name);
      probe.mark(parent);
      probe.pass = name;
      try { return update.call(this, frame); }
      finally { probe.mark(name); probe.section(parent); probe.pass = parent; }
    };
  }
  // Without the effects, these three passes do nothing.
  const passes = [shape, contact, smooth].map(node => [node, node.updateBefore]);

  Object.assign(light, { drawThumbnail, shape, full, gain, contact: true, shadows: () => { sun.shadow.needsUpdate = true; } });
  light.sunset ??= sunset(scene, sun);
  light.prepareCandles = tour => light.candles ??= candlelight(tour);
  light.mood = (colorless, dim, time = 0, beat = 0, options = {}) => {
    gray.value = colorless; dark.value = dim;
    motion.value = options.motion ?? 0;
    flow.value = motion.value ? Math.floor(time * 14) * 5.7 : 0;
    pulse.value = beat;
    chase.value = options.chase ?? 0;
    shock.value = options.shock ?? 0;
    shadow.value.fromArray(options.shadow ?? [0.5, 0.5, 1, 0]);
    const cycle = Math.floor(time / 3.7), t = (time % 3.7 - 1.34) / 0.21;
    tracking.value.set(0.47 + 0.25 * Math.sin(1.9 * cycle) + 0.14 * t,
      t > 0 && t < 1 ? Math.sin(t * Math.PI) ** 2 : 0);
  };
  light.setContact = scale => {
    if (scale) contact.resolutionScale = scale;
    if (light.contact !== !!scale) light.effects(!!scale);
  };
  light.setDetail = (detail, extra) => {
    // Keep the sun map and materials. Only change uniforms while fading.
    // Changing GTAO.samples would recompile that shader.
    contact.radius.value = .22 + detail * .14;
    contact.scale.value = 1 + detail * .24;
    sun.shadow.radius = sunRadius + detail * .65;
    glow.strength.value = .12 + detail * .045;
    strength.value = detail;
    light.indirect = !!(indirect && light.contact && detail > 0);
    if (!light.indirect) return;
    renderer.getDrawingBufferSize(size);
    // Keep one-to-one sampling on smaller screens. Fractional sampling
    // can produce a fine pattern on an otherwise plain wall.
    const scale = Math.min(1, Math.sqrt(1.3e6 / (size.x * size.y)));
    bounce.resolutionScale = scale;
    combined.setResolutionScale(scale);
    bounce.sliceCount.value = 2 + Math.round(2 * extra);
    bounce.stepCount.value = 6 + Math.round(6 * extra);
  };
  light.effects = on => { light.contact = contactOn = on; for (const [node, work] of passes) node.updateBefore = on ? work : () => false; };
  light.draw = meter => {
    if (marked.value) {
      meter?.section('Selection mask');
      renderer.getDrawingBufferSize(size);
      if (mask.width !== size.x || mask.height !== size.y) mask.setSize(size.x, size.y);
      const old = [renderer.getRenderTarget(), renderer.toneMapping];
      renderer.setRenderTarget(mask);
      renderer.render(marks, camera);
      renderer.setRenderTarget(old[0]);
    }
    meter?.mark('Selection mask');
    if (meter) meter.section(meter.pass);
    probe = meter;
    const picture = !light.contact ? plainPipeline : light.indirect ? indirect : pipeline;
    try { picture.render(); }
    finally { probe = null; }
    if (meter) meter.mark(meter.pass);
  };
  const size = new THREE.Vector2();
  // Shows the outline of some items, or of nothing.
  let shown = '';
  // strength fades the outline in, and fill is the light on the surface of the piece.
  light.mark = (items, color = '#ffffff', strength = 1, fill = 0.07, hold = null) => {
    // An item has a group with its meshes. The leaves of a door do too, and a wreath can hang on them.
    const key = items.map(i => `${i.id}${i.shape.key}`).join();
    edge.value.set(color);
    marked.value = items.length ? strength : 0;
    filled.value = fill;
    if (hold) {
      const angle = Math.PI * hold.progress;
      sweep.value.set(hold.x,hold.y,Math.sin(angle),Math.cos(angle));
    } else sweep.value.w = -2;
    if (key !== shown) { marks.clear(); for (const item of items) item.group.traverse(mesh => { if (!mesh.isMesh || mesh.name === 'door veil') return; const m = new THREE.Mesh(mesh.geometry, ink); m.matrixAutoUpdate = false; m.userData.of = mesh; marks.add(m); }); shown = key; }
    for (const m of marks.children) { m.matrix.copy(m.userData.of.matrixWorld); m.matrixWorldNeedsUpdate = true; }
    return `${key}${edge.value.getHex()}${marked.value.toFixed(2)}${hold?.progress.toFixed(2) ?? ''}`;
  };

  // Package lighting has a single exposure for the entire scene.
  light.compare = () => 1;

  // Compiles all shaders before the first picture. The graphics driver uses several processors for it. three.js
  // restores the context too early when it compiles a pass, so the context stays here until the work is done.
  light.compile = async beforeReflections => {
    const meshes = [], old = [renderer.getRenderTarget(), renderer.contextNode, globalThis.requestAnimationFrame], size = renderer.getDrawingBufferSize(new THREE.Vector2()), channel = new MessageChannel(), waiting = [];
    // One mesh for each shader is enough. The others wait, because they use the same one.
    const seenKeys = new Set(), id = n => n?.id ?? 0, sideways = t => (t ? `${t.wrapS}${t.magFilter}${t.minFilter}` : '');
    scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const m = o.material, key = [m.type, id(m.colorNode), id(m.roughnessNode), id(m.normalNode), id(m.emissiveNode), id(m.opacityNode), m.side, m.transparent, m.alphaTest > 0, !!m.map, !!m.normalMap, !!m.roughnessMap, !!m.metalnessMap, !!m.aoMap, sideways(m.scanColor), sideways(m.scanDetail), sideways(m.map), !!o.isInstancedMesh, Object.keys(o.geometry.attributes).join()].join();
      if (seenKeys.has(key)) { o.visible = false; meshes.push([o, 'visible']); } else { seenKeys.add(key); if (o.frustumCulled) { o.frustumCulled = false; meshes.push([o, 'frustumCulled']); } }
    });
    // three.js waits for the next picture between the shaders. There is no picture yet, so it does not need to wait.
    channel.port1.onmessage = () => waiting.shift()?.(performance.now());
    globalThis.requestAnimationFrame = work => { waiting.push(work); channel.port2.postMessage(0); return 0; };
    full._setupRenderTarget(renderer);
    full.setSize(size.width, size.height);
    renderer.contextNode = full._getContextNode(renderer);
    try {
      renderer.setRenderTarget(full.renderTarget, 0);
      await renderer.compileAsync(scene, camera);
      beforeReflections?.();
    } finally {
      renderer.setRenderTarget(old[0]);
      renderer.contextNode = old[1];
      globalThis.requestAnimationFrame = old[2];
      for (const [o, what] of meshes) o[what] = true;
    }
  };
  return light;
}

// ---- Mirrors ----------------------------------------------------------------

// A flat shape of 1 by 1 with a round top. The top is half a circle when the width is ratio times the height.
const arches = new Map();
function arch(ratio) {
  if (!arches.has(ratio)) { const p = [[-0.5, -0.5], [0.5, -0.5]]; for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; p.push([0.5 * Math.cos(a), 0.5 - ratio / 2 + ratio / 2 * Math.sin(a)]); } arches.set(ratio, new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))))); }
  return arches.get(ratio);
}

// A mirror draws the room a second time, so only the nearest mirror in front of the person does it. There is one
// plane for each shape, and it goes to that mirror. Furniture with a mirror says so in the catalog.
export function makeMirrors(scene, items, house) {
  const planes = Object.fromEntries([['flat', new THREE.PlaneGeometry(1, 1)], ['oval', new THREE.CircleGeometry(0.5, 48)], ['arch', arch(0.6)]].map(([shape, geometry]) => {
    const reflection = reflector({ resolutionScale: 0.75, samples: 4 }), material = new THREE.MeshBasicNodeMaterial({ colorNode: reflection });
    material.name = 'reflection';
    const mesh = new THREE.Mesh(geometry, material);
    mesh.add(reflection.target);
    mesh.visible = false;
    mesh.name = `mirror ${shape}`;
    scene.add(mesh);
    return [shape, mesh];
  }));
  const fixed = (house.mirrors ?? []).map(m => ({
    ...m, turn: m.turn ?? ({ '-x': -90, '+x': 90, '+y': 180, '-y': 0 })[m.looks], shape: m.shape ?? (m.oval ? 'oval' : 'flat')
  }));
  const list = () => [...fixed.filter(m => !m.furniture || !items.hidden), ...(items.hidden ? [] : items.list.filter(i => i.kind.mirror).map(i => { const m = i.kind.mirror, [x, y] = outOf(i, m.at[0], m.at[1]); return { ...m, at: [x, y, i.at[2] + m.at[2]], turn: i.turn }; }))];
  const put = m => {
    for (const mesh of Object.values(planes)) mesh.visible = false;
    if (!m) return;
    const mesh = planes[m.shape ?? 'flat'];
    if (m.shape === 'arch') mesh.geometry = arch(m.size[0] / m.size[1]);
    mesh.position.copy(toWorld(...m.at));
    mesh.rotation.y = m.turn * Math.PI / 180;
    mesh.scale.set(m.size[0] * FOOT, m.size[1] * FOOT, 1);
    mesh.updateMatrixWorld(true);
    mesh.visible = true;
  };
  return {
    planes, put, list,
    // x, y and z are the place of the eye, and sees tells if a person can see a room from there. Returns the room of the mirror.
    update(x, y, z, sees = () => true) {
      let best = null, near = 13, place = null;
      for (const m of list()) {
        const nx = Math.sin(m.turn * Math.PI / 180), ny = -Math.cos(m.turn * Math.PI / 180), dx = x - m.at[0], dy = y - m.at[1], d = Math.hypot(dx, dy);
        if (Math.abs(z - m.at[2]) > 4 || dx * nx + dy * ny < 0.1 || d > near) continue;
        const zone = house.zones[house.zoneAt(m.at[0] + nx * 0.5, m.at[1] + ny * 0.5, m.at[2]) - 1], room = zone?.closet ?? zone?.id ?? null;
        if (room && !sees(room)) continue;
        best = m; near = d; place = room;
      }
      put(best);
      return place;
    },
  };
}
