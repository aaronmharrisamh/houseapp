// V001 addresses materials by own properties (including art.wave and rug.living).
// The engine creates a finish lazily, so a small house only loads the scans it uses.
import * as THREE from 'three';
import { wait } from './assets.js';
import { FINISHES } from './finishlist.js';
import { loadScans, makeMaterials } from './finishes.js';

// Supply a quiet landscape print for the picture frames of an unfurnished package.
// Woven and illuminated surfaces have their own generated substitutes below.
function print() {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const x = col / n, y = row / n;
    const rgb = y < 0.22 + 0.11 * Math.cos(x * 5) ? [68, 89, 81]
      : y < 0.37 + 0.1 * Math.sin(x * 6 - 2) ? [131, 150, 141]
      : y < 0.48 + 0.11 * Math.cos(x * 7 - 1) ? [204, 193, 168]
      : (x - 0.67) ** 2 + (y - 0.7) ** 2 < 0.014 ? [195, 127, 87] : [239, 230, 208];
    pixels.set([...rgb, 255], (row * n + col) * 4);
  }
  const t = new THREE.DataTexture(pixels, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// A package owns its JPEGs. In particular two houses may supply entirely different
// art/wave.jpg files. Keep these out of the shared cache for static AVIFs.
function packagePicture(name, data, { repeat, mirror }) {
  const t = new THREE.Texture();
  t.name = name;
  t.flipY = false;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), c => c.charCodeAt(0));
  let disposed = false;
  t.addEventListener('dispose', () => { disposed = true; t.image?.close(); });
  wait(createImageBitmap(new Blob([bytes], { type:'image/jpeg' }), {
    imageOrientation:'flipY', colorSpaceConversion:'none', premultiplyAlpha:'none'
  }).then(image => {
    if (disposed) image.close();
    else { t.image = image; t.needsUpdate = true; }
  }));
  return t;
}

const patterns = {
  'rug-living':'rugModern', 'rug-dining':'rugPersian', 'rug-patio':'rugModern', 'rug-foyer':'rugFrench',
  mountain:'screenLake', border:'damask', floral:'sprig', stripe:'plaid', paisley:'swirl', towel:'scroll'
};
const fraction = v => Number.isFinite(v) && v >= 0 && v <= 1;

export async function highMaterials({model, assets = {}}) {
  await loadScans();
  const definitions = Object.assign(Object.create(null), FINISHES);
  for (const [key,pattern] of Object.entries(patterns)) {
    if (!assets['art/' + key + '.jpg']) definitions[key] = {...definitions[key], picture:undefined, pattern};
  }
  if (!assets['art/fire.jpg']) definitions.fire = {color:'#ad4923', rough:0.4, glow:['#ff7e32', 2.2]};

  // Preserve the original grain, tile joints, paint finish and light response.
  // Newly named colors use eggshell paint until given a roughness of their own.
  for (const [name,color] of Object.entries(model.palette ?? {})) {
    definitions[name] = {...(definitions[name] ?? {paint:'eggshell'}), color};
  }
  for (const [name,opts] of Object.entries(model.surfaceSettings ?? {})) {
    if (!definitions[name]) continue;
    const def = definitions[name] = {...definitions[name]};
    if (fraction(opts?.roughness)) def.roughness = opts.roughness;
    if (fraction(opts?.metalness)) def.metal = opts.metalness;
    if (fraction(opts?.opacity)) def.clear = opts.opacity === 1 ? undefined : opts.opacity;
  }

  const pictures = new Map();
  function artwork(name, options) {
    const data = assets[name], key = data ? name : 'print';
    if (!pictures.has(key)) pictures.set(key, data ? packagePicture(name, data, options) : print());
    return pictures.get(key);
  }
  const native = makeMaterials({definitions, artwork});
  const materials = {art:{}, rug:{}};
  const bind = (target, key, name) => Object.defineProperty(target, key, {
    enumerable:true, get:() => native.of(name)
  });
  for (const name of Object.keys(definitions)) {
    bind(materials, name, name);
    if (name.startsWith('art-') || name.startsWith('rug-')) bind(materials[name.slice(0,3)], name.slice(4), name);
  }

  function dispose() {
    for (const m of native.made.values()) {
      if (m.scanColor?.isCanvasTexture) m.scanColor.dispose();
      m.dispose();
    }
    for (const t of pictures.values()) t.dispose();
    native.made.clear();
    pictures.clear();
  }
  return {materials, native, dispose};
}
