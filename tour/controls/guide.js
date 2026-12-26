// The guide at the bottom: small pictures of the keys and the mouse, with one or two words. The parts light up while a
// person uses them. Each tool has its own guide. Also here: the readout of the field of view.
import { viewLimits } from '../navigation/controls.js';
import { play } from '../shared/sound.js';

const box = (w, body) => `<svg class="how" viewBox="0 0 ${w} 30" style="width:${w}px" aria-hidden="true">${body}</svg>`;
// ---- Keys and mice. A part with data-lit lights up. ----
const cap = (x, y, lit, d) => `<g data-lit="${lit}"><rect x="${x}" y="${y}" width="13" height="13" rx="3.6"/><path d="${d}"/></g>`;
const ARROWS = cap(16, 1, 'up', 'M19.6 8.9l2.9-2.9 2.9 2.9') + cap(1, 16, 'left', 'M8.9 19.6L6 22.5l2.9 2.9') + cap(16, 16, 'down', 'M19.6 21.1l2.9 2.9 2.9-2.9') + cap(31, 16, 'right', 'M36.1 19.6l2.9 2.9-2.9 2.9');
const letter = (x, text, lit = '') => `<g data-lit="${lit}"><rect x="${x}" y="8.5" width="${text.length > 1 ? 8 + text.length * 7 : 14}" height="14" rx="3.8"/><text x="${x + (text.length > 1 ? 4 + text.length * 3.5 : 7)}" y="19.1">${text}</text></g>`;
const mouse = (button, lit, wheel = false) => `<g data-lit="${lit}">${button === 'left' ? '<path class="on" d="M2 11.6v-1A8.9 8.9 0 0 1 10.9 1.7v9.9z"/>' : button === 'right' ? '<path class="on" d="M20 11.6v-1a8.9 8.9 0 0 0-8.9-8.9v9.9z"/>' : ''}<rect x="2" y="1.7" width="18" height="26.6" rx="9"/><path d="M2 11.6h18M11 1.7v9.9"${wheel ? ' class="off"' : ''}/>${wheel ? '<rect class="on" x="9" y="5.6" width="4" height="7.6" rx="2"/>' : ''}</g>`;
const RING = '<g data-lit="walk"><ellipse cx="35" cy="21.5" rx="9.2" ry="4.4"/><path d="M35 5.5v12M31.6 14.3l3.4 3.4 3.4-3.4"/></g>', TURN = '<g data-lit="turn"><path d="M27 15h17M30.4 11.4L26.8 15l3.6 3.6M40.6 11.4l3.6 3.6-3.6 3.6"/></g>';
const CROSS = '<path d="M35.5 6v18M26.5 15h18M33 8.6L35.5 6 38 8.6M33 21.4l2.5 2.6 2.5-2.6M29.1 12.5L26.5 15l2.6 2.5M41.9 12.5l2.6 2.5-2.6 2.5"/>';

// What each tool shows: [picture, words]
export const GUIDES = {
  walk: [[box(45, ARROWS), 'Move'], [box(46, mouse('left', 'click') + RING), 'Click to walk'], [box(46, mouse('left', 'hold') + TURN), 'Drag to look'], [box(45, letter(1, 'Space', 'Space')), 'Jump'], [box(16, letter(1, 'C', 'KeyC')), 'Crouch']],
  move: [[box(46, mouse('left', 'hold') + CROSS), 'Drag furniture'], [box(22, mouse('right', '')), 'More'], [box(32, letter(1, 'Q', 'KeyQ') + letter(17, 'E', 'KeyE')), 'Turn it']],
};

export class Guide {
  constructor(tour) {
    this.tour = tour;
    this.shown = (() => { try { return localStorage.getItem('houseapp-guide') !== 'off'; } catch { return true; } })();
    this.box = document.createElement('div');
    this.box.id = 'guide';
    this.box.className = 'glass';
    // Above the hotbar, so that the hotbar does not move when the guide goes away.
    document.getElementById('hotbar').before(this.box);
    this.set('walk');
    addEventListener('keydown', e => { if (['KeyQ', 'KeyE', 'Space', 'KeyC'].includes(e.code)) this.light(e.code, true); });
    addEventListener('keyup', e => { if (['KeyQ', 'KeyE', 'Space', 'KeyC'].includes(e.code)) this.light(e.code, false); });
  }
  // Shows the guide of a tool.
  set(name) {
    if (name === this.name) return;
    this.name = name;
    this.box.innerHTML = (GUIDES[name] ?? GUIDES.walk).map(([picture, words]) => `<div>${picture}<span>${words}</span></div>`).join('');
    this.update();
  }
  show(on) { this.shown = on; try { localStorage.setItem('houseapp-guide', on ? 'on' : 'off'); } catch { /* a private window */ } this.update(); }

  light(name, on) { for (const g of this.box.querySelectorAll(`[data-lit="${name}"]`)) g.classList.toggle('lit', on); }
  // The controls call this when a key or a button changes.
  update() {
    const { controls } = this.tour, { keys, button, dragging } = controls, turning = dragging && (button === 0 || button === 2);
    this.box.hidden = !this.shown;
    for (const [name, on] of Object.entries({
      up: keys.has('ArrowUp') || keys.has('KeyW'), down: keys.has('ArrowDown') || keys.has('KeyS'), left: keys.has('ArrowLeft') || keys.has('KeyA'), right: keys.has('ArrowRight') || keys.has('KeyD'),
      click: button === 0 && !dragging, hold: button === 0 && dragging, turn: turning, walk: !!controls.goal,
    })) this.light(name, on);
  }
}

// ---- The field of view ----

export class Lens {
  constructor(tour) {
    this.controls = tour.controls;
    this.box = document.createElement('div');
    Object.assign(this.box, { id: 'lens', className: 'glass', hidden: true });
    this.box.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.5L4.2 7.2M12 19.5l7.8-12.3M4.2 7.2a14.6 14.6 0 0 1 15.6 0"/></svg><div class="track"><i></i><b></b></div><output></output>';
    [this.normal, this.thumb] = this.box.querySelectorAll('i, b');
    this.text = this.box.querySelector('output');
    document.getElementById('stack').prepend(this.box);
    tour.controls.onView = kind => this.show(kind);
  }
  show(kind) {
    this.until = performance.now() + 1100;
    this.box.hidden = false;
    this.box.classList.toggle('normal', this.controls.zoomTo === 1);
    if (performance.now() - (this.heard ?? 0) > 35) { this.heard = performance.now(); play(kind === 'end' ? [{ tone: 170, to: 120, long: 0.05, loud: 0.05 }] : kind === 'normal' ? [{ tone: 1050, to: 700, long: 0.045, loud: 0.035 }] : [{ tone: 1900, to: 1300, long: 0.02, loud: 0.013 }]); }
    this.draw();
  }
  // The place on the scale is even in steps of the wheel.
  draw() {
    const { controls: c } = this, [least, most] = viewLimits(c.shape), at = angle => { const k = a => Math.log(Math.tan(a * Math.PI / 360)); return `${(k(angle) - k(least)) / (k(most) - k(least)) * 100}%`; };
    this.normal.style.left = at(c.natural);
    this.thumb.style.left = at(c.viewOf(c.zoom));
    this.text.textContent = `${Math.round(Math.atan(Math.tan(c.viewOf(c.zoom) * Math.PI / 360) * c.shape) * 360 / Math.PI)}°`;
  }
  step() { if (this.box.hidden) return; this.draw(); if (performance.now() > this.until && this.controls.zoom === this.controls.zoomTo) this.box.hidden = true; }
}
