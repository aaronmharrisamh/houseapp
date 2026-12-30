// All icons of the page: thin lines on a square of 24 by 24. They take the color of the words beside them.
// A part with the class "fill" is a surface and not a line, and "soft" is a pale surface.
const NS = 'http://www.w3.org/2000/svg';
const p = (d, more = '') => `<path d="${d}"${more}/>`, c = (x, y, r, more = '') => `<circle cx="${x}" cy="${y}" r="${r}"${more}/>`, r = (x, y, w, h, round, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}"${more}/>`;
const FILL = ' class="fill"', SOFT = ' class="soft"';

const SHAPES = {
  moveStick: p('M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4'),
  chair: r(6,3,12,9,3)+r(4,12,16,4,2)+p('M6 16v5m12-5v5'),
  cabinet: r(4,3,16,17,2)+p('M4 11h16M10 7h4m-4 8h4'),
  bed: p('M3 6v14M3 16h18v4m0-4v-4a3 3 0 0 0-3-3h-6v7')+c(7.5,11,2),
  table: r(2,7,20,4,1.5)+p('M5 11v9m14-9v9'),
  lamp: p('M7 3h10l4 10H3zM12 13v8m-4 0h8m2-8v3'),
  plant: p('M12 15C12 5 21 4 21 4S21 13 12 13C4 13 3 6 3 6S12 6 12 13M6 15h12l-2 6H8z'),
  trinkets: c(17,16,4) + p('M3 11h8v9H3zM12 3l4 6H8z'),
  lookStick: c(12,12,9.5) + c(12,10,5) + p('M8 15q4 5 8 0'),
  yawLeft: p('M20 16Q19 6 4 10m4-5-4 5 5 4'),
  yawRight: p('M4 16Q5 6 20 10m-4-5 4 5-5 4'),
  feedback: p('M6 3h12a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-7l-5 4v-4a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z') +
    p('M6.8 14l2.6-7 2.6 7m-4.2-2.5H11M14.5 7H18m-1.75 0v7m-1.75 0H18'),
  note: r(4,3,16,18,3)+p('M8 8h8M8 12h8M8 16h4'),
  addView: p('M5 12h14M12 5v14'),
  pen: p('M4 20l1-5L17 3l4 4L9 19ZM14 6l4 4M5 15l4 4'),
  line: p('M4 20 20 4')+c(4,20,1.5,FILL)+c(20,4,1.5,FILL),
  ellipse: c(12,12,8.6), rectangle: r(3,5,18,14,1),
  label: p('M5 8V4h14v4M12 4v16m-4 0h8'),
  eraser: p('m3 14 11-11 7 7-10 10H9ZM8 9l7 7m-4 4h10'),
  width: p('M4 5h16')+p('M4 11h16',' stroke-width="3"')+p('M4 18h16',' stroke-width="5"'),
  voice: r(9,2,6,13,3)+p('M5 10v2a7 7 0 0 0 14 0v-2M12 19v3'),
  dock: p('M5 6h14M5 18h14M12 3v18m-3-10 3-3 3 3m-6 2 3 3 3-3'),
  action: p('M8 10V7a2 2 0 0 1 4 0v5l5-1a3 3 0 0 1 3 3l-1 5a3 3 0 0 1-3 2H11c-1.3 0-2-.5-3-1.5L4 15a1.7 1.7 0 0 1 2-2.6l2 1.2V10ZM4.5 8a5.5 5.5 0 1 1 11 0'),
  floorGrid: p('M3 3h18v18H3ZM3 9h18M3 15h18M9 3v18m6-18v18'),
  roomSize: p('M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10'),
  toBar: p('M3 7h4l3 2v3l-3 1H3zM10 10h2V6a4 4 0 0 1 8 0v6l-3 3h-3l3-4V6a1 1 0 0 0-2 0v5M2 3l2 1m3-2v1.5') +
    r(2,17,20,5,1.5) + p('M9 17v5m6-5v5'),
  turnPiece: p('M4 10a8 8 0 1 1 .8 6 M4 4v6h6'),
  stepArrow: p('M12 20V4m-7 7 7-7 7 7'),
  // Small signs
  down: p('M6.5 9.5l5.5 5.5 5.5-5.5'), right: p('M9.5 6.5l5.5 5.5-5.5 5.5'), left: p('M14.5 6.5L9 12l5.5 5.5'), check: p('M5.5 12.8l4.2 4.2L18.5 7.6'), close: p('M7 7l10 10M17 7L7 17'), more: c(6, 12, 1.4, FILL) + c(12, 12, 1.4, FILL) + c(18, 12, 1.4, FILL),
  search: c(10.8, 10.8, 6.1) + p('M15.4 15.4l4.6 4.6'), house: p('M3.8 11.4L12 4.4l8.2 7M6 9.8v9.4a.8.8 0 0 0 .8.8h10.4a.8.8 0 0 0 .8-.8V9.8M10 20v-5.4a.6.6 0 0 1 .6-.6h2.8a.6.6 0 0 1 .6.6V20'),
  // The window
  hamburger: p('M3 5.5h18M3 12h18M3 18.5h18'),
  folder: p('M2.5 6a2 2 0 0 1 2-2H10l2 2h7.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2ZM3 10h18'),
  tools: r(3, 3, 7, 7, 2) + r(14, 3, 7, 7, 2) + r(3, 14, 7, 7, 2) + r(14, 14, 7, 7, 2),
  plan: p('M3 3h18v18H3ZM11 3v6m0 4v8M3 12h4m8-2h6'),
  speaker: p('M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14'),
  muted: p('M3 9h4l5-4v14l-5-4H3ZM16 9l6 6M22 9l-6 6'),
  portrait: r(6,2,12,20,3) + p('M11 19h2'),
  landscape: r(2,6,20,12,3) + p('M19 11v2'),
  settings: p('M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9') + c(8,6,2) + c(16,12,2) + c(10,18,2),
  expandTools: p('M6 17V6h11M6 6l12 12'),
  jump: c(11,4.3,2.1,FILL) + p('M4.6 5.2 8 8.8l4-.9 3.4-.9L19 2.5M12 8l-1 5.3 4.8-2.1 3.5 4.2M11 13.3 7.5 18 3 16.5M7.5 21.5h8.8'),
  door: p('M3 21h18M5 21V3h14v18M14 12h1'),
  display: r(2.5, 4, 19, 13, 2) + p('M12 17v3M8 20h8'),
  ghost: p('M4 20V10a8 8 0 0 1 16 0v10l-4-3-4 3-4-3-4 3Z') + c(9, 10, 1.25, FILL) + c(15, 10, 1.25, FILL),
  'ghost-off': p('M4 9v11l4-3 4 3 3.5-2.6M7.5 3.4A8 8 0 0 1 20 10v6M2 2l20 20') + c(15, 10, 1.25, FILL),
  info: c(12, 12, 9) + c(12, 8, 1.1, FILL) + p('M12 11.5V16'),
  warning: p('M10.4 4a1.8 1.8 0 0 1 3.2 0l8 14a1.8 1.8 0 0 1-1.6 2.7H4A1.8 1.8 0 0 1 2.4 18ZM12 9v4') + c(12, 16.5, 1.05, FILL),
  spinner: p('M21 12a9 9 0 1 1-9-9'),
  sun: c(12, 12, 3.9) + p('M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4'), moon: p('M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z'), auto: c(12, 12, 8.2) + p('M12 3.8a8.2 8.2 0 0 1 0 16.4z', FILL),
  full: p('M4 9V5.8A1.8 1.8 0 0 1 5.8 4H9M15 4h3.2A1.8 1.8 0 0 1 20 5.8V9M20 15v3.2a1.8 1.8 0 0 1-1.8 1.8H15M9 20H5.8A1.8 1.8 0 0 1 4 18.2V15'), small: p('M9 4v3.2A1.8 1.8 0 0 1 7.2 9H4M20 9h-3.2A1.8 1.8 0 0 1 15 7.2V4M15 20v-3.2a1.8 1.8 0 0 1 1.8-1.8H20M4 15h3.2A1.8 1.8 0 0 1 9 16.8V20'),
  // Tools
  walk: c(13.4, 4.4, 1.9) + p('M12.6 8.6c-1.3-.3-2.3 0-3.1.8L7.4 11.6l-.5 3M12.6 8.6l-1.5 5.6 3 2.7 1.2 4.3M11.1 14.2l-.9 3.3-3 3.7M12.6 8.6l1.9 3 3.1 1.2'),
  hand: p('M8.2 12.4V6.5a1.35 1.35 0 0 1 2.7 0v4.3M10.9 10.6V4.9a1.35 1.35 0 0 1 2.7 0v5.7M13.6 10.8V6.1a1.35 1.35 0 0 1 2.7 0v5.6M16.3 11.6V8.9a1.3 1.3 0 0 1 2.6 0v5.6c0 3.8-2.4 6.3-6 6.3-2.9 0-4.5-1.2-5.9-3.6l-2.7-4.6a1.4 1.4 0 0 1 2.3-1.6l1.6 2'),
  ruler: r(2.2, 8.4, 19.6, 7.2, 1.5, ' transform="rotate(-45 12 12)"') + p('M8.2 12.3l1.5 1.5M10.7 9.8l2.3 2.3M13.2 7.3l1.5 1.5M5.9 14.9l1.3 1.3'),
  polaroid: r(4.2, 3.4, 15.6, 17.2, 1.9) + r(6.9, 6, 10.2, 8.8, 0.7) + p('M7 13.4l3-3 2.2 2 1.7-1.5 3 2.8'),
  sofa: p('M5.4 10.6V8.4A2.4 2.4 0 0 1 7.8 6h8.4a2.4 2.4 0 0 1 2.4 2.4v2.2M3.6 12.3a1.7 1.7 0 0 1 3.4 0v2h10v-2a1.7 1.7 0 0 1 3.4 0v4.5a1 1 0 0 1-1 1H4.6a1 1 0 0 1-1-1zM6.2 17.8v1.8M17.8 17.8v1.8'),
  // Commands
  copy: r(8.6, 8.6, 11.2, 11.2, 2.2) + p('M15.4 8.6V6.4a2.2 2.2 0 0 0-2.2-2.2H6.4a2.2 2.2 0 0 0-2.2 2.2v6.8a2.2 2.2 0 0 0 2.2 2.2h2.2'), cut: c(6.6, 6.8, 2.4) + c(6.6, 17.2, 2.4) + p('M8.6 8.2L20 17.4M8.6 15.8L20 6.6'),
  paste: p('M9 5.2H7.2A2.2 2.2 0 0 0 5 7.4v11a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2v-11a2.2 2.2 0 0 0-2.2-2.2H15') + r(9, 3.4, 6, 3.6, 1.3), trash: p('M5 7h14M9.8 7V5.2a.9.9 0 0 1 .9-.9h2.6a.9.9 0 0 1 .9.9V7M6.8 7l.8 11.8a1.8 1.8 0 0 0 1.8 1.7h5.2a1.8 1.8 0 0 0 1.8-1.7L17.2 7M10.3 10.8v5.8M13.7 10.8v5.8'),
  'turn-left': p('M5 4.8v4.6h4.6M5.4 9.2A7.6 7.6 0 1 1 4.5 13.4'), 'turn-right': p('M19 4.8v4.6h-4.6M18.6 9.2A7.6 7.6 0 1 0 19.5 13.4'), store: p('M4 13.6h4l1.5 2.6h5l1.5-2.6h4M4 13.6v4.6A1.8 1.8 0 0 0 5.8 20h12.4a1.8 1.8 0 0 0 1.8-1.8v-4.6M12 3.8v7M9 8l3 3 3-3'),
  save: p('M12 4v10.6M7.8 10.8L12 15l4.2-4.2M5 19.6h14'), share: p('M12 14.6V3.6M8.2 7.2L12 3.4l3.8 3.8M8 10H6.8A1.8 1.8 0 0 0 5 11.8v7A1.8 1.8 0 0 0 6.8 20.6h10.4a1.8 1.8 0 0 0 1.8-1.8v-7a1.8 1.8 0 0 0-1.8-1.8H16'), undo: p('M8.6 5L4.6 9l4 4M5 9h8.8a5.4 5.4 0 0 1 0 10.8H9.4'), redo: p('M15.4 5l4 4-4 4M19 9h-8.8a5.4 5.4 0 0 0 0 10.8h4.4'),
  play: p('M8.6 6.1v11.8a.6.6 0 0 0 .9.5l9.2-5.9a.6.6 0 0 0 0-1L9.5 5.6a.6.6 0 0 0-.9.5z'), pause: p('M8.8 6v12M15.2 6v12'),
};

export function icon(name, size = null) {
  if (!SHAPES[name]) throw new Error(`There is no icon with the name ${name}.`);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon ${name}`);
  svg.setAttribute('aria-hidden', 'true');
  if (size) svg.style.width = svg.style.height = `${size}px`;
  svg.innerHTML = SHAPES[name];
  return svg;
}

// Gives each element with data-icon its icon.
export const fillIcons = (root = document) => { for (const e of root.querySelectorAll('[data-icon]')) { e.prepend(icon(e.dataset.icon)); e.removeAttribute('data-icon'); } };
