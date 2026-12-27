// The materials of the house. The colors come from the listing photos.
import * as THREE from 'three';
import * as T from './textures.js';

const make = (name, color, roughness, more = {}) => {
  const material = new THREE.MeshStandardMaterial({ color, roughness, ...more });
  material.name = name;
  return material;
};
const own = (list, key, value) => Object.defineProperty(list, key, { value, enumerable: true, writable: true, configurable: true });
const cloth = (name, map, bump, more = {}) => make(name, 0xffffff, 1, { map, bumpMap: bump, bumpScale: 1.5, ...more });

export function makeMaterials(assets) {
  T.useAssets(assets);
  const fuzz = T.fuzz(), weave = T.fuzz(0.35, 9, 110);
  const sprig = T.sprig(), swirl = T.swirl(), plaid = T.plaid(), scroll = T.scroll();
  let landscape;
  const picture = (name, more) => make(name, 0xffffff, 0.8, { map: T.photo(name, () => landscape ??= T.print()), ...more });
  const border = T.photo('border', T.vine);
  border.wrapS = THREE.MirroredRepeatWrapping;
  const M = {
    // Walls, floors and trim
    wall: make('wall', 0xefede8, 0.95), ceiling: make('ceiling', 0xf7f6f3, 1),
    trim: make('trim', 0xf4f1eb, 0.42), door: make('door', 0xece6dd, 0.45),
    oak: make('oak', 0xffffff, 0.3, { map: T.oak() }),
    carpet: make('carpet', 0xffffff, 1, { map: T.carpet(), bumpMap: fuzz, bumpScale: 2.5 }),
    stairCarpet: make('stairCarpet', 0xffffff, 1, { map: T.carpet([228, 223, 214], 4), bumpMap: fuzz, bumpScale: 2.5 }),
    tile: make('tile', 0xffffff, 0.3, { map: T.tiles({ base: [238, 231, 220], joint: [206, 196, 182], size: 0.67, line: 4 }) }),
    wallTile: make('wallTile', 0xffffff, 0.16, { map: T.tiles({ base: [231, 219, 203], joint: [212, 198, 181], size: 0.5, shift: 0.5, line: 4 }) }),
    ceilingPanel: make('ceilingPanel', 0xffffff, 1, { map: T.ceilingPanels() }),
    border: make('border', 0xffffff, 0.85, { map: border, side: THREE.DoubleSide }),
    mustard: make('mustard', 0xcbb173, 0.9),
    // Outside
    siding: make('siding', 0xffffff, 0.85, { map: T.siding() }), stucco: make('stucco', 0xe4dccd, 0.95), shingles: make('shingles', 0xffffff, 0.95, { map: T.shingles(), side: THREE.DoubleSide }),
    stone: make('stone', 0xffffff, 0.9, { map: T.stone() }), lattice: make('lattice', 0xffffff, 0.9, { map: T.lattice() }),
    concrete: make('concrete', 0xffffff, 0.95, { map: T.ground([192, 184, 172], [[210, 204, 192], [168, 160, 148]], 9, 161, 16) }),
    asphalt: make('asphalt', 0xffffff, 0.95, { map: T.ground([134, 130, 126], [[166, 162, 156], [96, 94, 92]], 4, 162, 44) }),
    grass: make('grass', 0xffffff, 1, { map: T.ground([112, 122, 62], [[146, 142, 78], [82, 104, 48], [164, 146, 92]], 7, 163, 40) }),
    mulch: make('mulch', 0xffffff, 1, { map: T.ground([92, 68, 52], [[126, 94, 70], [60, 44, 36]], 3, 164, 50) }),
    bark: make('bark', 0x74665a, 1), paleBark: make('paleBark', 0xa08d7b, 1), evergreen: make('evergreen', 0x3b4f3b, 1), autumn: make('autumn', 0xc9762c, 1), autumn2: make('autumn2', 0xdb9238, 1),
    redLeaf: make('redLeaf', 0x7d3a34, 1), hedge: make('hedge', 0x4d6238, 1), darkGlass: make('darkGlass', 0x4c5f70, 0.08, { metalness: 0.3 }), garageDoor: make('garageDoor', 0xf0eadf, 0.6),
    // Glass and metal
    glass: make('glass', 0xdfeef5, 0.04, { transparent: true, opacity: 0.1, depthWrite: false }),
    showerGlass: make('showerGlass', 0xe8efe9, 0.05, { transparent: true, opacity: 0.16, depthWrite: false }),
    frost: make('frost', 0xe4e6da, 0.5, { transparent: true, opacity: 0.82 }),
    mirror: make('mirror', 0xe9eef0, 0.02, { metalness: 1 }),
    brass: make('brass', 0xd0a548, 0.22, { metalness: 1 }), chrome: make('chrome', 0xd9dcdf, 0.12, { metalness: 1 }),
    steel: make('steel', 0xa9acaf, 0.34, { metalness: 0.9 }), darkSteel: make('darkSteel', 0x74777c, 0.36, { metalness: 0.8 }),
    black: make('black', 0x17181a, 0.28), blackGlass: make('blackGlass', 0x0a0b0d, 0.06), blackMetal: make('blackMetal', 0x222324, 0.45, { metalness: 0.6 }),
    knob: make('knob', 0x4d4944, 0.35, { metalness: 0.9 }),
    // Stone, brick and porcelain
    granite: make('granite', 0xffffff, 0.14, { map: T.granite() }), brick: make('brick', 0xffffff, 0.9, { map: T.brick() }),
    marble: make('marble', 0xffffff, 0.16, { map: T.marble() }), porcelain: make('porcelain', 0xf1ebe2, 0.12), white: make('white', 0xf7f7f5, 0.4),
    cabinet: make('cabinet', 0xf4f4f2, 0.38), counterWhite: make('counterWhite', 0xefe9e0, 0.3),
    // Wood
    wood: make('wood', 0xffffff, 0.46, { map: T.wood([158, 92, 44], [96, 48, 16]) }),
    cherry: make('cherry', 0xffffff, 0.46, { map: T.wood([122, 58, 34], [58, 20, 10], 2.5, 52) }),
    mahogany: make('mahogany', 0xffffff, 0.48, { map: T.wood([82, 42, 28], [34, 14, 8], 2.5, 53) }),
    walnut: make('walnut', 0xffffff, 0.48, { map: T.wood([104, 66, 42], [48, 26, 14], 2.5, 54) }),
    fruitwood: make('fruitwood', 0xffffff, 0.48, { map: T.wood([152, 90, 46], [92, 46, 18], 2.5, 55) }),
    pine: make('pine', 0xffffff, 0.45, { map: T.wood([232, 206, 160], [204, 166, 112], 3, 56) }),
    ivory: make('ivory', 0xffffff, 0.45, { map: T.wood([232, 220, 196], [186, 164, 130], 3, 57) }),
    espresso: make('espresso', 0xffffff, 0.4, { map: T.wood([48, 32, 28], [18, 10, 8], 2.5, 58) }),
    deck: make('deck', 0xffffff, 0.8, { map: T.wood([158, 106, 72], [100, 62, 40], 3, 59) }),
    gilt: make('gilt', 0x9a7a42, 0.4, { metalness: 0.55 }), silver: make('silver', 0xb9b6ac, 0.4, { metalness: 0.6 }),
    // Cloth
    floral: cloth('floral', T.photo('floral', () => sprig, [2.6, 1.9]), weave), paisley: cloth('paisley', T.photo('paisley', () => swirl, [2.6, 2.4]), fuzz),
    stripe: cloth('stripe', T.photo('stripe', () => plaid, [1.6, 2.1]), weave), plaid: cloth('plaid', plaid, weave), swirl: cloth('swirl', swirl, weave),
    sprig: cloth('sprig', sprig, fuzz), damask: cloth('damask', T.damask(), weave), wicker: cloth('wicker', T.wicker(), weave),
    needlepoint: cloth('needlepoint', T.damask([196, 190, 160], [128, 74, 70]), weave), towel: cloth('towel', T.photo('towel', () => scroll, [1.1, 1.3]), weave),
    gold: make('gold', 0xd0b073, 0.75, { bumpMap: weave, side: THREE.DoubleSide }), sheer: make('sheer', 0xf4ecda, 1, { transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    drape: make('drape', 0x7d7478, 0.95, { bumpMap: weave, side: THREE.DoubleSide }), blind: make('blind', 0xe3e4e1, 0.8, { side: THREE.DoubleSide }),
    blue: make('blue', 0x6f9ec8, 1, { bumpMap: fuzz, bumpScale: 4 }), paleBlue: make('paleBlue', 0xa9c6cf, 1, { bumpMap: weave }),
    linen: make('linen', 0xf1efea, 1, { bumpMap: weave }), tan: make('tan', 0xcdb9a2, 1, { bumpMap: weave }),
    leather: make('leather', 0x5a3a22, 0.4, { bumpMap: T.fuzz(0.8, 13, 90), bumpScale: 1.2 }), red: make('red', 0xa03038, 0.9),
    blueTowel: make('blueTowel', 0x5566a8, 1, { bumpMap: fuzz, bumpScale: 4 }), grayTowel: make('grayTowel', 0x75869c, 1, { bumpMap: fuzz, bumpScale: 4 }), shag: make('shag', 0xb9bab9, 1, { bumpMap: fuzz, bumpScale: 6 }), scroll: cloth('scroll', scroll, fuzz),
    // Lamps
    shade: make('shade', 0xf4ead6, 0.9, { emissive: 0xffe9c8, emissiveIntensity: 0.22, side: THREE.DoubleSide }),
    bulb: make('bulb', 0xffffff, 0.4, { emissive: 0xfff0d2, emissiveIntensity: 2.2 }), panelLight: make('panelLight', 0xffffff, 0.5, { emissive: 0xfffdf6, emissiveIntensity: 1.7 }),
    // Plants and small things
    leaf: make('leaf', 0x3f6b3a, 0.8), pink: make('pink', 0xe8a08c, 0.8), rose: make('rose', 0xb08f88, 0.6), petal: make('petal', 0xf6f3ea, 0.8), pineTree: make('pineTree', 0x2f4a34, 0.95),
    green: make('green', 0x6fae3c, 0.35), teal: make('teal', 0x1f5f55, 0.18), navy: make('navy', 0x24408a, 0.2), crystal: make('crystal', 0xe8edf0, 0.05, { metalness: 0.35 }),
    cream: make('cream', 0xe9dfce, 0.5), paper: make('paper', 0xf4f2ec, 0.9), beige: make('beige', 0xc9a98d, 0.95),
  };
  // One picture for each item that crops.py made.
  M.art = Object.fromEntries(['wave', 'cabin', 'sailboat', 'ship', 'blossoms', 'bird1', 'bird2', 'iris', 'garden', 'tea', 'heron', 'snow', 'park', 'cottage', 'barn', 'roses', 'poster']
    .map(name => [name, picture(name)]));
  const rugs = { living: ['#cfc3ae', '#8c7f6d'], dining: ['#7b3a36', '#d8c49a'], patio: ['#a9b1ab', '#66736f'], foyer: ['#d9cdb8', '#5a6a80'] };
  M.rug = Object.fromEntries(Object.entries(rugs).map(([name, colors]) => [name, make(`rug-${name}`, 0xffffff, 1, { map: T.photo(`rug-${name}`, () => T.rug(...colors)), bumpMap: fuzz })]));
  const lit = (name, power, draw) => { const map = T.photo(name, draw); return make(name, 0x000000, 0.2, { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: power }); };
  M.fire = lit('fire', 1.3, T.flames);
  M.mountain = lit('mountain', 0.9, T.lake);
  for (const name of ['glass', 'showerGlass', 'sheer', 'bulb', 'panelLight', 'shade']) M[name].userData.noShadow = true;
  M.border.userData.noShadow = true;

  // The other floors of the finish menu. Draw one only when a house uses it. Until
  // then a floor stays out of Object.values, so nothing draws it by accident.
  const later = (name, create) => {
    let made;
    Object.defineProperty(M, name, { configurable: true, get() {
      made ??= create();
      for (const list of [M, this]) own(list, name, made);
      return made;
    } });
  };
  let boards;
  for (const [name, color, roughness] of [['paleFloor', 0xf6efe6, 0.3], ['vinyl', 0xd2c1b1, 0.38], ['grayVinyl', 0xbccce9, 0.4], ['darkOak', 0x755746, 0.24]])
    later(name, () => make(name, color, roughness, { map: boards ??= T.paleBoards() }));
  later('grayCarpet', () => make('grayCarpet', 0xffffff, 1, { map: T.carpet([160, 160, 162], 5), bumpMap: fuzz, bumpScale: 2.5 }));
  later('carrara', () => make('carrara', 0xffffff, 0.12, { map: T.marble('#e6e6e7', '150,155,162,.42') }));
  later('bathTile', () => make('bathTile', 0xffffff, 0.13, { map: T.tiles({ base: [228, 228, 228], joint: [201, 201, 198], size: 1, line: 3, accent: [43, 45, 49] }) }));
  later('hexTile', () => make('hexTile', 0xffffff, 0.16, { map: T.hexagons({ base: [230, 230, 230], joint: [196, 196, 192], size: 0.17 }) }));
  later('terrazzo', () => make('terrazzo', 0xffffff, 0.14, { map: T.ground([186, 183, 176], [[122, 118, 112], [232, 229, 221], [156, 143, 126]], 4, 165, 6) }));
  return M;
}

export function applyPalette(standard, palette = {}, surfaces = {}) {
  // A spread would leave out the floors that are not drawn yet.
  const M = Object.defineProperties({}, Object.getOwnPropertyDescriptors(standard));
  for (const [key, color] of Object.entries(palette)) {
    if (Object.hasOwn(standard, key) && standard[key].isMaterial) {
      own(M, key, standard[key].clone());
      M[key].color.setHex(color);
    }
    else M[key] = make(key, color, 0.65);
  }
  // Studio stores material properties separately from the V001 base colors.
  // Change local instances only. Optional fields cannot replace art or maps.
  const fraction = n => Number.isFinite(n) && n >= 0 && n <= 1;
  for (const [key, settings] of Object.entries(surfaces ?? {})) {
    if (!Object.hasOwn(M, key) || !M[key]?.isMaterial || !settings) continue;
    if (M[key] === standard[key]) own(M, key, M[key].clone());
    const mat = M[key];
    if (fraction(settings.roughness)) mat.roughness = settings.roughness;
    if (fraction(settings.metalness)) mat.metalness = settings.metalness;
    if (fraction(settings.opacity)) {
      mat.opacity = settings.opacity;
      mat.transparent = mat.opacity < 1;
      mat.depthWrite = !mat.transparent;
    }
  }
  return M;
}
export const { picturesReady } = T;
