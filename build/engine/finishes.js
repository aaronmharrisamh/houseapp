// The finishes: every surface of the house and of the furniture. A finish is data, so a new color or a new
// floor needs one line and no new code. docs/Finishes.md tells how.
//
//   scan     A scanned surface from assets/surfaces.json, for example 'oak'. It gives color, slope and gloss.
//   color    The mean color that a person sees. Without it, the scan keeps its own color.
//   vary     How much of the light and dark of the scan stays (1 is all).
//   gray     How much of the color of the scan goes away (1 is a gray picture).
//   rough    0 is a mirror and 1 is chalk.            metal   1 for metal.
//   size     The scale of the scan (2 is two times as large).
//   bump     The strength of the slope.               turn    The grain goes up instead of left to right.
//   boards   Moves each group of boards, so that a floor does not repeat.
//   paint    'flat', 'eggshell', 'satin' or 'gloss': a paint with a fine roller texture.
//   tile     { w, h, joint, grout, shift, shape, accent }: tiles, also from a scan. Sizes are in feet.
//   pattern  A drawn pattern from textures.js.        picture  A picture from art/, with its size in feet.
//   detail   The scan that gives the slope when the color comes from a pattern or a picture.
//   fuzz     Light at the edge of soft cloth.         glow    [color, strength] of a lamp or a screen.
//   clear    The part of the light that glass stops.  both    A person can see the two sides.
//   near     For a door that comes near: the page can fade it (fh.x of the material, 1 is solid).
import * as THREE from 'three';
import { Fn, abs, cross, dFdx, dFdy, dot, float, floor, fract, fwidth, hash, luminance, materialOpacity, materialReference, max, min, mix, normalMap, normalView, normalViewGeometry, output, positionView, positionViewDirection, select, sign, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { fileBlob, fileJson, wait } from './assets.js';
import * as T from './textures.js';
import { FINISHES } from './finishlist.js';

// The light that is white in the picture now. A door that fades is never brighter, or the shine of its moldings stays in
// the view as thin lines when the rest of the door is gone.
export const white = uniform(1);
const SHEEN = { flat: 0.94, eggshell: 0.62, satin: 0.42, gloss: 0.24 };
let scans = null;
export const loadScans = async () => scans ??= await fileJson('assets/surfaces.json');

// ---- Pictures -----------------------------------------------------------------

const pictures = new Map();
// The picture arrives later. Until then the texture is one gray point.
export function loadPicture(name, { color = true, repeat = true, mirror = false } = {}) {
  const key = `${name}${color}${repeat}${mirror}`;
  if (pictures.has(key)) return pictures.get(key);
  const t = new THREE.Texture();
  t.name = name;
  t.flipY = false;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  pictures.set(key, t);
  wait(fileBlob(name).then(blob => createImageBitmap(blob, { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
    .then(image => { t.image = image; t.needsUpdate = true; }));
  return t;
}

// Noise for large soft changes (red), smudges (green), fine grain (blue) and the roller texture of paint (alpha).
let noiseMap = null;
function noise() {
  if (noiseMap) return noiseMap;
  const S = 256, data = new Uint8Array(S * S * 4), layer = (seed, octaves) => {
    const out = new Float32Array(S * S);
    for (const [cells, weight] of octaves) {
      const r = T.random(seed + cells), g = Float32Array.from({ length: cells * cells }, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const fx = x / S * cells, fy = y / S * cells, i = Math.floor(fx), j = Math.floor(fy), s = v => v * v * (3 - 2 * v), u = s(fx - i), v = s(fy - j);
        const at = (a, b) => g[(b % cells) * cells + a % cells];
        out[y * S + x] += weight * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
      }
    }
    let low = Infinity, high = -Infinity;
    for (const v of out) { low = Math.min(low, v); high = Math.max(high, v); }
    return out.map(v => (v - low) / (high - low) * 255);
  };
  const layers = [layer(1, [[4, 1], [8, 0.5], [16, 0.25]]), layer(2, [[16, 1], [32, 0.7], [64, 0.6], [128, 0.4]]), layer(3, [[128, 1], [256, 0.6]]), layer(4, [[64, 1], [128, 0.8]])];
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = layers[k][i];
  noiseMap = new THREE.DataTexture(data, S, S);
  noiseMap.wrapS = noiseMap.wrapT = THREE.RepeatWrapping;
  noiseMap.magFilter = THREE.LinearFilter;
  noiseMap.minFilter = THREE.LinearMipmapLinearFilter;
  noiseMap.generateMipmaps = true;
  noiseMap.anisotropy = 4;
  noiseMap.needsUpdate = true;
  return noiseMap;
}

// ---- Shader families -----------------------------------------------------------
// Finishes of one family share one shader, and only their values are different. So a house with 200 finishes
// needs a few shaders, and it starts fast. The values are on the material: fa to fg, and the pictures fc and fd.

const value = name => materialReference(name, 'vec4');
let first = null;       // the material that a family is made for
const map = (name, at, near) => { const t = texture(first[name], at).onObjectUpdate(({ material }) => material[name]); return near ? t.grad(dFdx(near), dFdy(near)) : t; };

// Turns a height (in feet) into a slope of the surface. lean is a constant slope along the two directions of feet.
const slopeFrom = (height, feet = null, lean = null) => Fn(() => {
  const px = dFdx(positionView), py = dFdy(positionView), n = normalViewGeometry, h = height.mul(0.3048).toVar();
  const a = cross(py, n), b = cross(n, px), size = dot(px, a), more = lean ? lean.mul(0.3048) : null;
  const dx = more ? dFdx(h).add(dot(dFdx(feet), more)) : dFdx(h), dy = more ? dFdy(h).add(dot(dFdy(feet), more)) : dFdy(h), slope = sign(size).mul(a.mul(dx).add(b.mul(dy)));
  return abs(size).mul(n).sub(slope).normalize();
})();

// The distance to the joint, the number of the tile, and 1 for an accent tile. t is (width, height, joint, shift).
function tileAt(p, t, shape) {
  if (shape === 'hex') {
    const q = p.div(t.x), r = vec2(1, 1.7320508), half = r.mul(0.5);
    const a = fract(q.div(r)).mul(r).sub(half).toVar(), b = fract(q.sub(half).div(r)).mul(r).sub(half).toVar();
    const g = select(dot(a, a).lessThan(dot(b, b)), a, b).toVar(), k = abs(g), d = max(k.x, dot(k, vec2(0.5, 0.8660254)));
    return { gap: float(0.5).sub(d).mul(t.x), id: q.sub(g).mul(2).round(), accent: float(0) };
  }
  const row = floor(p.y.div(t.y)), q = vec2(p.x.div(t.x).add(row.mul(t.w)), p.y.div(t.y)).toVar();
  const f = fract(q), gap = min(min(f.x, f.x.oneMinus()).mul(t.x), min(f.y, f.y.oneMinus()).mul(t.y)).toVar();
  if (shape !== 'cabochon') return { gap, id: floor(q), accent: float(0) };
  const c = abs(fract(q.add(0.5)).sub(0.5)).mul(t.x), d = c.x.add(c.y).toVar(), s = t.x.mul(0.2), inner = d.lessThan(s);
  return { gap: select(inner, s.sub(d), min(gap, d.sub(s))).mul(0.8), id: select(inner, floor(q.add(0.5)).add(71), floor(q)), accent: select(inner, float(1), float(0)) };
}

const families = new Map();
function family(kind, material) {
  const key = Object.entries(kind).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k}=${v}`)).join(' ');
  if (families.has(key)) return families.get(key);
  first = material;
  const feet = kind.turn ? vec2(uv().y, uv().x.negate()) : uv();
  const paint = value('fa'), mean = value('fb'), sizes = value('fc'), look = value('fd'), tiles = value('fe'), grout = value('ff'), accent = value('fg');
  const vary = mean.w, bump = sizes.z, midRough = sizes.w, fuzz = look.x, cloudy = look.y, raise = look.w;
  let shade = paint.rgb, rough = paint.w, normal = null, tile = null, shift = vec2(0);
  const soft = texture(noise(), feet.mul(0.11));

  if (kind.tile) {
    tile = tileAt(feet, tiles, kind.tile);
    shift = vec2(hash(tile.id.x.add(tile.id.y.mul(57)).add(4000)), hash(tile.id.y.add(tile.id.x.mul(131)).add(9000))).mul(5);
  }
  // A floor moves each group of boards, and a tile starts at a new place of the stone. There, the steps must not
  // choose a blurred picture, so these two give the true slope of the position.
  const place = size => {
    const plain = feet.div(size);
    if (kind.boards) return [vec2(plain.x.add(hash(floor(plain.y).add(1000)).mul(7)), plain.y), plain];
    return kind.tile ? [plain.add(shift), plain] : [plain, null];
  };
  if (kind.color === 'scan') {
    const c = map('scanColor', ...place(sizes.x)).rgb.toVar();
    shade = mix(mean.rgb, kind.gray ? mix(c, vec3(luminance(c)), float(kind.gray)) : c, vary).mul(paint.rgb.div(mean.rgb));
  } else if (kind.color === 'picture') shade = map('scanColor', feet.mul(mean.xy)).rgb.mul(paint.rgb);

  if (kind.detail) {
    const d = map('scanDetail', ...place(sizes.y));
    normal = normalMap(vec3(d.rg, 1), vec2(bump));
    rough = d.b.mul(paint.w.div(midRough)).clamp(0.03, 1);
  }
  if (kind.roller) normal = slopeFrom(texture(noise(), feet.mul(3.2)).a.mul(0.0009).add(texture(noise(), feet.mul(0.13)).r.mul(0.004)).mul(bump));   // the bumps of a paint roller, on a wall that is not perfectly flat
  shade = shade.mul(soft.r.sub(0.5).mul(cloudy).add(1));

  if (tile) {
    // A joint that is thinner than a pixel becomes one pixel wide and more transparent, so it does not break up.
    const half = tiles.z.div(2), pixel = fwidth(feet).length().max(0.0005).toVar(), wide = max(half, pixel.mul(0.6)).toVar();
    const inTile = smoothstep(wide.sub(pixel.mul(0.5)), wide.add(pixel.mul(0.5)), tile.gap).oneMinus().mul(half.div(wide)).oneMinus().toVar();
    const tone = hash(tile.id.x.mul(17).add(tile.id.y.mul(311)).add(500)).sub(0.5).mul(grout.w).add(1);
    shade = mix(shade, accent.rgb.mul(soft.g.mul(0.3).add(0.85)), tile.accent);
    shade = mix(grout.rgb, shade.mul(tone), inTile);
    rough = mix(float(0.9), rough, inTile);
    // A soft edge that fades out where it is thinner than a pixel, and each tile lies a little differently.
    const lie = vec2(hash(tile.id.x.add(tile.id.y.mul(7)).add(77)), hash(tile.id.y.add(tile.id.x.mul(3)).add(33))).sub(0.5).mul(0.008);
    normal = slopeFrom(smoothstep(half, half.add(accent.w), tile.gap).mul(0.004).mul(accent.w.div(pixel).sub(0.5).clamp()), feet, lie);
  } else if (kind.raise) normal = slopeFrom(shade.g.mul(raise));
  if (kind.smudge) rough = rough.mul(texture(noise(), feet.mul(0.8)).g.mul(0.5).add(0.78));      // hands and cloths leave smudges
  if (kind.fuzz) shade = shade.mul(dot(normalView, positionViewDirection).clamp().oneMinus().pow(3).mul(fuzz).add(1));

  const nodes = { colorNode: shade, roughnessNode: rough, metalnessNode: look.z, normalNode: normal, emissiveNode: null, opacityNode: null, outputNode: null };
  // Glass reflects more, and lets less through, where a person looks along it.
  if (kind.clear) nodes.opacityNode = mix(materialOpacity, float(1), dot(normalView, positionViewDirection).abs().clamp().oneMinus().pow(5).mul(0.9).add(0.03));
  if (kind.near) { nodes.opacityNode = (nodes.opacityNode ?? materialOpacity).mul(value('fh').x); nodes.outputNode = vec4(min(output.rgb, white), output.a); }
  if (kind.glow) {
    const glow = value('fg');
    nodes.emissiveNode = (kind.color ? shade : vec3(1)).mul(glow.rgb).mul(glow.w);
    if (kind.color) nodes.colorNode = vec3(0);
  }
  families.set(key, nodes);
  return nodes;
}

const toColor = c => (Array.isArray(c) ? new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(c));

// ---- One finish -------------------------------------------------------------------

function makeFinish(name, def, artwork) {
  const material = new THREE.MeshStandardNodeMaterial(), four = (c, w) => new THREE.Vector4(c.r, c.g, c.b, w);
  const scan = key => { if (key && !scans[key]) throw new Error(`The finish ${name} needs the scan ${key}, and it is not there.`); return key ? scans[key] : null; };
  const facts = scan(def.scan), detail = scan(def.detail ?? def.scan), size = def.size ?? 1;
  // Without a part of its color, a scan also has a different mean color.
  const middle = facts && (def.gray ? facts.mean.map(v => v + ((facts.mean[0] * 0.2126 + facts.mean[1] * 0.7152 + facts.mean[2] * 0.0722) - v) * def.gray) : facts.mean);
  const wanted = def.color !== undefined ? toColor(def.color) : facts ? new THREE.Color(...middle) : new THREE.Color(1, 1, 1);
  const rough = def.roughness ?? (def.paint ? SHEEN[def.paint] : def.rough ?? detail?.rough ?? 0.6), picture = def.picture || def.pattern, t = def.tile;
  const kind = {
    color: facts ? 'scan' : picture ? 'picture' : null, gray: facts && def.gray, detail: !!detail && (def.bump ?? 1) > 0 && !t, boards: def.boards, turn: def.turn, tile: t ? t.shape ?? 'rect' : null,
    roller: def.paint && !def.smooth, raise: !!def.raise, smudge: !!def.metal || rough < 0.3, fuzz: !!def.fuzz, glow: !!def.glow, clear: def.clear !== undefined && rough < 0.1, near: !!def.near,
  };
  material.name = name;
  Object.assign(material, {
    fa: four(wanted, rough), fb: new THREE.Vector4(...(middle ?? [1, 1, 1]), def.vary ?? 1),
    fc: new THREE.Vector4((facts?.feet ?? 1) * size, (detail?.feet ?? 1) * (def.detail ? 1 : size), def.bump ?? 1, detail?.rough ?? 1),
    fd: new THREE.Vector4(def.fuzz ?? 0, def.cloudy ?? (def.metal || picture ? 0 : def.paint ? 0.03 : 0.12), def.metal ?? 0, def.raise ?? 0),
  });
  if (t) Object.assign(material, { fe: new THREE.Vector4(t.w, t.h ?? t.w, t.joint ?? 0.012, t.shift ?? 0), ff: four(toColor(t.grout ?? '#cfc7ba'), t.change ?? 0.08), fg: four(toColor(t.accent ?? '#ffffff'), t.edge ?? 0.012) });
  if (facts) material.scanColor = loadPicture(`assets/${def.scan}.c.avif`);
  if (picture) {
    const [path, w, h] = def.picture ?? [], drawn = def.pattern ? T[def.pattern](...(def.with ?? [])) : null;
    material.scanColor = drawn ?? artwork(`art/${path}.jpg`, { repeat: !!w, mirror: def.mirror });
    // A picture that fills its shape once has no size in feet, so its weave has a size of its own.
    material.fb.set(drawn ? drawn.repeat.x : w ? 1 / w : 1, drawn ? drawn.repeat.y : h ? 1 / h : 1, 0, 1);
    if (def.picture && !w || def.spread && !def.picture) material.fc.y /= def.spread ?? 6;
    drawn?.repeat.set(1, 1);
  }
  if (kind.detail) material.scanDetail = loadPicture(`assets/${def.detail ?? def.scan}.d.avif`, { color: false });
  if (def.glow) material.fg = four(toColor(def.glow[0]), def.glow[1]);
  // A door that fades lies exactly on its own depth (the veil in doors.js). It is a hair nearer, so that each graphics
  // card draws all of it.
  if (def.near) Object.assign(material, { fh: new THREE.Vector4(1, 0, 0, 0), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.2, polygonOffsetUnits: -8 });
  Object.assign(material, family(kind, material));
  if (def.both) material.side = THREE.DoubleSide;
  material.shadowSide = THREE.DoubleSide;         // a floor is one flat face, and it must stop the sun from above
  if (def.clear !== undefined) Object.assign(material, { transparent: true, opacity: def.clear, depthWrite: false });

  // What the light tracer needs: the mean color and the light that the surface gives.
  const mean = def.metal ? wanted.clone().multiplyScalar(0.4) : picture ? toColor(def.mean ?? '#a89c8c').multiply(wanted) : wanted.clone();
  material.userData = { def, noShadow: def.noShadow, light: { albedo: mean.toArray().map(v => Math.min(0.9, v)), emit: def.glow ? toColor(def.glow[0]).multiplyScalar(def.glow[1]).toArray() : [0, 0, 0] } };
  return material;
}

// Gives a finish a new color at once, without a new shader.
export function recolor(material, color) {
  const c = toColor(color);
  Object.assign(material.fa, { x: c.r, y: c.g, z: c.b });
  material.userData.light.albedo = c.toArray().map(v => Math.min(0.9, v));
}

// All finishes by name. The page makes a finish when a part asks for it the first time.
export function makeMaterials({ definitions = FINISHES, artwork = loadPicture } = {}) {
  const made = new Map(), get = (name, def) => { if (!made.has(name)) made.set(name, makeFinish(name, def, artwork)); return made.get(name); };
  const group = prefix => new Proxy({}, { get: (_, name) => get(`${prefix}-${name}`, definitions[`${prefix}-${name}`] ?? fail(`${prefix}-${name}`)) });
  const fail = name => { throw new Error(`There is no finish with the name ${name}.`); };
  const own = {
    art: group('art'), rug: group('rug'), made,
    // A finish that is like a different one, for example M.like('leather', { color: '#6b4a35' }).
    like: (name, more) => get(`${name}+${JSON.stringify(more)}`, { ...(definitions[name] ?? fail(name)), ...more }),
    of: name => get(name, definitions[name] ?? fail(name)),
    has: name => Object.hasOwn(definitions, name),
  };
  return new Proxy(own, { get: (target, name) => (name in target || typeof name === 'symbol' ? target[name] : target.of(name)) });
}
