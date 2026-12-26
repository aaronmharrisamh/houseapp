// The list of all finishes. finishes.js explains each word. Colors of the present home come from the listing photos.
const wood = (color, more) => ({ scan: 'redwood', color, rough: 0.36, vary: 0.6, bump: 0.5, ...more });
const light = (color, more) => ({ scan: 'paleoak', color, rough: 0.4, vary: 0.9, bump: 0.6, ...more });
const cloth = (color, more) => ({ scan: 'weave', color, rough: 0.92, vary: 0.8, fuzz: 0.35, ...more });
const print = (picture, w, h, more) => ({ picture: [picture, w, h], detail: 'weave', rough: 0.95, fuzz: 0.25, bump: 0.8, ...more });
const drawn = (pattern, more) => ({ pattern, detail: 'weave', rough: 0.95, fuzz: 0.2, bump: 0.8, ...more });
const metal = (color, rough, more) => ({ color, rough, metal: 1, ...more });

export const FINISHES = {
  // Paints
  wall: { paint: 'eggshell', color: '#eeebe4' }, ceiling: { paint: 'flat', color: '#f5f4f0' },
  trim: { paint: 'gloss', color: '#f3f0ea', smooth: true }, door: { paint: 'gloss', color: '#efeae1', smooth: true },
  cabinet: { paint: 'satin', color: '#f3f2ef', smooth: true }, mustard: { paint: 'eggshell', color: '#cbb173' }, white: { color: '#f4f4f1', rough: 0.4 },
  garageDoor: { paint: 'satin', color: '#ece6db' }, stucco: { paint: 'flat', color: '#e0d8c9', bump: 2 },

  'white-paint': { paint: 'eggshell', color: '#f4f4f1' }, 'ivory-paint': { paint: 'eggshell', color: '#efe6d2' }, 'sand-paint': { paint: 'eggshell', color: '#d9c8ab' }, 'sage-paint': { paint: 'eggshell', color: '#b3bfa6' }, 'blue-paint': { paint: 'eggshell', color: '#bfd0d8' }, 'blush-paint': { paint: 'eggshell', color: '#ead2c8' },
  'gray-paint': { paint: 'eggshell', color: '#c4c5c3' }, 'navy-paint': { paint: 'eggshell', color: '#2f4058' }, 'forest-paint': { paint: 'eggshell', color: '#3f5546' }, 'butter-paint': { paint: 'eggshell', color: '#f0e2b0' }, 'lilac-paint': { paint: 'eggshell', color: '#d5cbdd' },

  // Floors
  darkOak: { scan: 'oak', color: [98, 64, 42], rough: 0.24, boards: true, bump: 0.5 }, paleFloor: { scan: 'oak', color: [206, 176, 138], rough: 0.3, boards: true, bump: 0.5, vary: 0.8 }, grayVinyl: { scan: 'vinyl', color: [158, 150, 140], rough: 0.4, bump: 0.7, boards: true, vary: 0.8 }, grayCarpet: { scan: 'carpet', color: [160, 160, 162], rough: 1, fuzz: 0.3, bump: 1.1 },
  oak: { scan: 'oak', color: [188, 124, 72], rough: 0.24, boards: true, bump: 0.5, vary: 0.95 },
  vinyl: { scan: 'vinyl', color: [176, 142, 106], rough: 0.38, bump: 0.7, boards: true },
  carpet: { scan: 'carpet', color: [212, 202, 188], rough: 1, fuzz: 0.3, bump: 1.1, cloudy: 0.1 },
  stairCarpet: { scan: 'carpet', color: [224, 218, 208], rough: 1, fuzz: 0.3, bump: 1.1 },
  tile: { scan: 'creamstone', color: [236, 229, 218], rough: 0.2, vary: 0.5, tile: { w: 0.67, joint: 0.014, grout: '#c5b9a6' } },
  wallTile: { color: [228, 216, 200], rough: 0.12, tile: { w: 0.5, joint: 0.01, grout: '#cdbfac', shift: 0.5 } },
  terrazzo: { scan: 'terrazzo', gray: 0.55, color: [178, 175, 168], rough: 0.14, bump: 0.2 },
  bathTile: { scan: 'carrara', color: [226, 226, 226], rough: 0.13, vary: 0.8, tile: { w: 1, joint: 0.008, grout: '#c9c9c6', shape: 'cabochon', accent: '#2b2d31' } },
  hexTile: { scan: 'carrara', color: [228, 228, 228], rough: 0.16, vary: 0.8, tile: { w: 0.17, joint: 0.009, grout: '#cfcfcb', shape: 'hex', change: 0.16 } },
  showerStone: { scan: 'carrara', color: [214, 214, 215], rough: 0.14, size: 1.3, tile: { w: 2, h: 1, joint: 0.006, grout: '#c6c6c4', shift: 0.5, change: 0.05 } },

  // Stone, brick and porcelain
  granite: { scan: 'granite', color: [182, 172, 152], rough: 0.1, size: 0.8, vary: 1.1 }, brick: { scan: 'brick', color: [150, 108, 94], rough: 0.9 },
  marble: { scan: 'creamstone', color: [234, 226, 216], rough: 0.12, vary: 0.6 }, carrara: { scan: 'carrara', color: [230, 230, 231], rough: 0.09 },
  goldvein: { scan: 'goldvein', rough: 0.08, bump: 0 }, porcelain: { color: '#f1ede5', rough: 0.07 }, counterWhite: { color: '#efe9e0', rough: 0.2 },
  concrete: { scan: 'concrete', color: [184, 173, 156], rough: 0.92, vary: 0.3 }, stone: { scan: 'rubble', color: [150, 148, 146], rough: 0.85 },

  whiteBoards: { scan: 'paleoak', color: '#eeeeea', rough: 0.55, vary: 0.42, bump: 1.3 }, whiteMetal: { color: '#f1f1ee', rough: 0.35 }, nosingGap: { color: '#b9b9b4', rough: 0.9 }, nosing: { scan: 'vinyl', color: [150, 116, 82], rough: 0.35, bump: 0.4 },

  // Outside
  siding: { pattern: 'siding', detail: 'concrete', bump: 0.15, rough: 0.6, mean: '#d0cbc9' }, shingles: { pattern: 'shingles', rough: 0.95, both: true, mean: '#767066', raise: 0.08 },
  asphalt: { scan: 'asphalt', color: [128, 125, 122], rough: 0.95 }, grass: { scan: 'grass', color: [108, 112, 66], rough: 1, cloudy: 0.22, vary: 0.9 },
  mulch: { scan: 'bark', color: [92, 68, 52], rough: 1 }, bark: { scan: 'bark', color: '#74665a', rough: 1 }, paleBark: { scan: 'bark', color: '#a08d7b', rough: 1 },
  lattice: { pattern: 'lattice', rough: 0.9, mean: '#8a5c3a' }, deck: wood([164, 116, 82], { rough: 0.7, vary: 0.9, bump: 1 }), cedar: wood([176, 122, 80], { rough: 0.62, vary: 0.8 }),
  evergreen: { color: '#38492c', rough: 0.9, both: true }, autumn: { color: '#c9762c', rough: 0.8, both: true }, autumn2: { color: '#db9238', rough: 0.8, both: true }, redLeaf: { color: '#7d3a34', rough: 0.8, both: true }, hedge: { color: '#4d6238', rough: 0.7, both: true },
  darkGlass: { color: '#3c4a58', rough: 0.05, metal: 0.4 },

  // Glass and metal
  glass: { color: '#dfeef5', rough: 0.02, clear: 0.07, noShadow: true }, showerGlass: { color: '#e4eee8', rough: 0.03, clear: 0.1, noShadow: true }, frost: { color: '#e4e6da', rough: 0.5, clear: 0.82 },
  mirror: metal('#e9eef0', 0.02), brass: metal('#b98e4a', 0.2), chrome: metal('#d6d8da', 0.08), steel: metal('#b2b4b6', 0.3), darkSteel: metal('#6f7276', 0.32),
  knob: metal('#4d4944', 0.35), blackMetal: { color: '#222324', rough: 0.42, metal: 0.6 }, gilt: metal('#b08d4c', 0.34), silver: metal('#b9b6ac', 0.36), agedBrass: metal('#a98548', 0.3),
  black: { color: '#17181a', rough: 0.28 }, blackGlass: { color: '#08090b', rough: 0.04 }, crystal: { color: '#e8edf0', rough: 0.03, metal: 0.35 }, crystalGlass: { color: '#f2f6fa', rough: 0.02, clear: 0.3, both: true, noShadow: true },

  // Wood
  wood: wood([158, 92, 44]), cherry: wood([124, 60, 36], { rough: 0.3 }), mahogany: wood([88, 44, 29], { rough: 0.28 }), walnut: wood([106, 68, 44], { rough: 0.34 }),
  fruitwood: wood([154, 94, 50], { rough: 0.32 }), espresso: wood([48, 33, 28], { rough: 0.3 }), pine: light([224, 194, 146]), ivory: light([230, 218, 194]), paleWood: light([204, 176, 138]), whiteWood: light([238, 234, 226], { vary: 0.35 }),

  // Cloth and leather
  floral: print('floral', 2.6, 1.9), paisley: print('paisley', 2.6, 2.4, { both: true }), stripe: print('stripe', 1.6, 2.1), towel: print('towel', 1.1, 1.3, { detail: 'terry' }),
  plaid: drawn('plaid'), swirl: drawn('swirl'), sprig: drawn('sprig', { mean: '#e6e2dc', both: true }), damask: drawn('damask', { mean: '#cbbd9f' }), wicker: drawn('wicker', { mean: '#68493c' }),
  needlepoint: drawn('damask', { with: [[196, 190, 160], [128, 74, 70]], mean: '#a89a80' }), scroll: drawn('scroll', { detail: 'terry' }),
  gold: cloth('#cdae72', { scan: 'linen', both: true, rough: 0.7 }), sheer: { color: '#f6f0e4', rough: 1, clear: 0.62, both: true, noShadow: true }, drape: cloth('#7d7478', { scan: 'linen', both: true }), blind: { color: '#e3e4e1', rough: 0.7, both: true },
  linen: cloth('#eeebe4', { scan: 'linen' }), curtain: cloth('#e9e2d4', { scan: 'linen', both: true }), tan: cloth('#cdb9a2'), cream: { color: '#e9dfce', rough: 0.5 }, creamCloth: cloth('#e6dac6'),
  blue: { scan: 'terry', color: '#6f9ec8', rough: 1, bump: 1.4, fuzz: 0.4, vary: 0 }, paleBlue: cloth('#a9c6cf', { scan: 'linen' }), quilt: { scan: 'quilt', color: '#f0ede6', rough: 0.9, bump: 1.2, fuzz: 0.2 },
  leather: { scan: 'leather', color: '#5a3a22', rough: 0.4, bump: 1.1, vary: 0 }, red: cloth('#a03038'), velvet: { scan: 'velvet', color: '#5b6f63', rough: 0.8, fuzz: 1.2, vary: 0.4 }, jacquard: { scan: 'jacquard', color: '#d8cbb2', rough: 0.6, bump: 1, fuzz: 0.4 },
  blueTowel: { scan: 'terry', color: '#5566a8', rough: 1, fuzz: 0.4 }, grayTowel: { scan: 'terry', color: '#75869c', rough: 1, fuzz: 0.4 }, whiteTowel: { scan: 'terry', color: '#f2efe9', rough: 1, fuzz: 0.3 }, shag: { scan: 'teddy', color: '#c4c4c2', rough: 1, bump: 1.4, fuzz: 0.4 }, teddy: { scan: 'teddy', rough: 1, bump: 1.4, fuzz: 0.5 },

  // Lamps and screens. The strength is the light of the surface; a white wall in this house is near 1.
  shade: { color: '#f4ead6', rough: 0.9, both: true, noShadow: true, glow: ['#ffdcae', 1.3] }, bulb: { color: '#ffffff', rough: 0.4, noShadow: true, glow: ['#ffe2b8', 14] },
  cloudLight: { color: '#fdfbf7', rough: 0.9, noShadow: true, glow: ['#ffe9cc', 1.5] },
  panelLight: { color: '#ffffff', rough: 0.5, noShadow: true, glow: ['#fff3e2', 5] }, fire: { picture: ['fire'], rough: 0.2, repeat: false, glow: ['#ffffff', 2.2] }, mountain: { picture: ['mountain'], rough: 0.08, glow: ['#ffffff', 1.4] },

  // Plants and small things
  leaf: { color: '#3f6b3a', rough: 0.45, both: true }, ivy: { color: '#54783a', rough: 0.45, both: true }, pink: { color: '#e8a08c', rough: 0.8, both: true }, rose: { color: '#b08f88', rough: 0.6 }, petal: { color: '#f6f3ea', rough: 0.8, both: true }, pineTree: { color: '#2f4a34', rough: 0.95 },
  green: { color: '#6fae3c', rough: 0.25 }, teal: { color: '#1f5f55', rough: 0.12 }, navy: { color: '#24408a', rough: 0.14 }, paper: { color: '#f4f2ec', rough: 0.9 }, beige: cloth('#c9a98d', { scan: 'linen' }), plastic: { color: '#e9e9e6', rough: 0.4 },
  ceilingPanel: { pattern: 'ceilingPanels', rough: 1, mean: '#efede8' }, border: { picture: ['border', 1, 1], mirror: true, rough: 0.8, both: true, noShadow: true },
};
for (const name of ['wave', 'cabin', 'sailboat', 'ship', 'blossoms', 'bird1', 'bird2', 'iris', 'garden', 'tea', 'heron', 'snow', 'park', 'cottage', 'barn', 'roses', 'poster']) FINISHES[`art-${name}`] = { picture: [name], rough: 0.55 };
for (const name of ['living', 'dining', 'patio', 'foyer']) FINISHES[`rug-${name}`] = { picture: [`rug-${name}`], detail: 'terry', rough: 1, fuzz: 0.15, bump: 1.2, spread: { living: 12, dining: 7, patio: 3, foyer: 4 }[name], mean: '#8d7468' };
for (const [name, spread, mean] of [['french', 10, '#d5cbb8'], ['modern', 9, '#ddd5c8'], ['nursery', 7, '#ece4da'], ['persian', 9, '#8a6a58']]) FINISHES[`rug-${name}`] = { pattern: `rug${name[0].toUpperCase()}${name.slice(1)}`, detail: 'terry', rough: 1, fuzz: 0.15, bump: 1.2, spread, mean };
for (const [name, power] of [['lake', 1.15], ['blue', 0.95], ['gold', 0.95], ['model', 1.1], ['code', 1.1]]) FINISHES[`screen-${name}`] = { pattern: `screen${name[0].toUpperCase()}${name.slice(1)}`, rough: 0.12, glow: ['#ffffff', power], mean: '#0c0c0c' };
for (const name of ['bear', 'bunny', 'elephant']) FINISHES[`art-${name}`] = { pattern: `art${name[0].toUpperCase()}${name.slice(1)}`, rough: 0.6 };
for (let i = 0; i < 8; i++) FINISHES[`cover-${i}`] = { pattern: 'kidsCover', with: [i], rough: 0.4 };
for (const [i, c] of ['#ff3b30', '#ff9f1a', '#f7e733', '#35e07a', '#2aa8ff', '#b04cff'].entries()) FINISHES[`rgb-${i}`] = { color: c, rough: 0.5, noShadow: true, glow: [c, 1.6] };
FINISHES.greenLight = { color: '#d8ffe0', rough: 0.5, noShadow: true, glow: ['#6dff9a', 2] };
FINISHES['weave-cloth'] = cloth('#2c2e31', { both: true, fuzz: 0.1 });
FINISHES['board-plan'] = { pattern: 'boardPlan', rough: 0.15, mean: '#eeeeec' };
FINISHES['sign-three'] = { pattern: 'signThree', rough: 0.7, mean: '#e6ddcf' };
FINISHES['art-print'] = FINISHES['art-wave'];
