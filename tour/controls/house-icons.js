// Small architectural vignettes for the house library. Coordinates within a
// building start at the top left of its front wall, directly below the eaves.
const path = (d, fill) => `<path fill="${fill}" d="${d}"/>`;
const box = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const at = (x, y, body, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;
const white = '#fffaf0', slate = '#33495d', tile = '#577289';
const stone = ['#f5e6ca', '#c0ae97'], stucco = ['#fff9ed', '#c5ced0'];

function windowAt(x, y, w = 6, h = 8, light = false) {
  const glass = light ? '#ffc87e' : '#7294a8';
  return at(x, y,
    box(-.7, -.7, w+1.4, h+1.4, white) + box(0, 0, w, h, slate) +
    path(`M.7 ${h}V1H${w}Z`, glass) + box(w/2-.35, 0, .7, h, white) +
    box(0, h*.42, w, .65, white) + box(-1.1, h+.5, w+2.2, 1, '#fffdf5'));
}

function entry(x, base, color = '#23575d') {
  return at(x, base-12, box(-1,-1,8,13,white) + box(0,0,6,12,color) +
    box(1,1,4,3,'#ffd292') + box(4.2,6,1,1,white) + box(-2,11,10,1.6,'#969797'));
}

function chimney(x, y) {
  return at(x,y, box(0,0,5,12,'#a55946') + box(3,0,2,12,'#754b46') +
    box(-1,0,7,1.6,'#5f5450') + box(.5,-2,1.5,2,'#a55946') + box(3,-2,1.5,2,'#a55946'));
}

// The facade, shaded return and ridge of a projecting gable.
function gable(x, bottom, w, h, rise, depth, [front, side], details) {
  const d = depth, up = -d*.45, peak = w/2;
  return at(x, bottom-h,
    path(`M${w} 0l${d} ${up}v${h}l-${d} ${-up}Z`, side) +
    path(`M0 0L${peak} -${rise} ${w} 0v${h}H0Z`, front) +
    path(`M${peak} -${rise}l${d} ${up} ${peak+2} ${rise+1} -${d} ${-up}Z`, tile) +
    path(`M${w+1} 0l${d+1} ${up}v2l-${d+1} ${-up}Z`, slate) +
    `<path d="M-1.5 1L${peak} -${rise+1} ${w+1.5} 1" stroke="${slate}" stroke-width="2.7" fill="none"/>` +
    `<path d="M0 2L${peak} -${rise-1} ${w} 2" stroke="${white}" stroke-width="1.1" fill="none"/>` +
    details);
}

function hip(x, bottom, w, h, rise, [front, side], details) {
  return at(x,bottom-h,
    path(`M${w} 0l8 -4v${h}l-8 4Z`,side) + box(0,0,w,h,front) +
    path(`M-2 0L9 -${rise}H${w-2}L${w+2} 0Z`,tile) +
    path(`M${w-2} -${rise}L${w+10} -4l-8 5Z`,slate) +
    box(-2,-.5,w+4,2,slate) + box(0,1.5,w,1,'#65544633') + details);
}

function facade(key) {
  switch (key) {
    case 'demo':
      return chimney(64,10) + hip(15,54,58,28,11,stucco,
        [4,15,26,37,48].map(x=>windowAt(x,4,6,7,true) +
          (x===26 ? entry(26,28) : windowAt(x,17,6,8))).join(''));
    default:
      return hip(39,52,32,15,8,stone,windowAt(14,4,13,9,true)) +
        gable(20,55,29,20,16,12,stucco,windowAt(11,-5,7,7) + windowAt(4,7,10,10) + entry(19,20));
  }
}

function pine(x,y,scale) {
  return at(x,y,box(-.7,-8,1.4,8,'#765e4e') +
    path('M0-28l5 12H3l4 7H4l5 6H-9l5-6h-3l4-7h-2Z','#407c73') +
    path('M0-28v25h-9l5-6h-3l4-7h-2Z','#73a48b'),scale);
}

let nextSky = 0;
export function houseIcon(key) {
  const id = 'house-sky-' + ++nextSky;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 66" aria-hidden="true">
    <defs><linearGradient id="${id}" x2="0" y2="1">
      <stop stop-color="#c5e2f5"/><stop offset=".74" stop-color="#fffdf5"/>
    </linearGradient></defs>
    <rect width="96" height="66" rx="7" fill="url(#${id})"/>
    <circle cx="77" cy="15" r="8" fill="#fff4d1"/>
    <path fill="#ffffffa6" d="M0 17q6-5 11-4q7-8 16-1q9 0 12 5Z"/>
    <path fill="#c5deda" d="M0 39q11-10 21-3q13-11 40-3q27-7 35 3v20H0Z"/>
    <path fill="#a0bf94" d="M0 45q45-6 96 0v14H0Z"/>
    <path fill="#dce7ce" d="M0 54q42-6 96 0v5q0 7-7 7H7q-7 0-7-7Z"/>
    <path fill="#fffaf0" d="M39 52h9l15 14H36Z"/>
    <ellipse cx="49" cy="53" rx="41" ry="5" fill="#426e6e" opacity=".32"/>
    ${pine(9,49,1.14)}${pine(86,48,1.28)}${pine(78,46,.86)}
    ${facade(key)}
    <path fill="#40766c" d="M2 54q1-6 6-5q6-6 11 1q7-1 8 5H2Zm64 0q2-5 6-4q2-9 11-6q3 1 4 5q6-1 7 5Z"/>
    <path fill="#89ad6e" d="M5 55q3-6 7-3q6-5 11 3Zm67 0q4-7 9-4q4-2 9 4Z"/>
  </svg>`;
}
