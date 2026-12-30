// The tools at the left side of the screen. To add a tool, add one entry to TOOLS:
//   id, name, sign, key     what the button shows (sign is an icon of icons.js), and the letter that selects it
//   guide                   the pictures at the bottom for this tool (GUIDES in guide.js)
//   start(ui), end(ui)      what happens when a person takes the tool and puts it away
//   act(ui), on(ui)         for a button that does one thing at once and is not a tool in the hand. on tells if it is open.
//   options(ui)             extra menu lines for a right click, made when the menu opens
// A null is a thin line. The rest of the page asks tour.toolbox.now for the tool in the hand.
import { icon } from '../shared/icons.js';
import { sound } from '../shared/sound.js';

const TOOLS = [
  { id: 'walk', name: 'Walk', sign: 'walk', key: 'V', guide: 'walk',
    options: ui => [{ name: 'Walk through furniture', on: ui.tour.walker.ghost, act: () => ui.toggleGhost() }] },
  { id: 'move', name: 'Move furniture', sign: 'hand', key: 'G', more: 'Ctrl', guide: 'move' },
  { id: 'measure', name: 'Measure', sign: 'ruler', key: 'M', guide: 'walk', start: ui => ui.measureMode(true), end: ui => ui.measureMode(false) },
  null,
  { id: 'photo', name: 'Photo', sign: 'polaroid', key: 'K', command: 'Take a photo', act: ui => ui.album.take() },
  { id: 'inventory', name: 'Inventory', sign: 'sofa', key: 'I', command: 'Open inventory', act: ui => ui.pack.toggle(), on: ui => ui.pack.open },
];

export class Toolbox {
  constructor(tour) {
    Object.assign(this, { tour, chosen: 'walk', ctrl: false, buttons: new Map() });
    this.box = document.getElementById('toolbox');
    for (const tool of TOOLS) this.add(tool);
    // Ctrl (Cmd on a Mac) is the Move tool for as long as a person holds it.
    const hold = on => { if (on !== this.ctrl) { this.ctrl = on; this.sync(); } };
    addEventListener('keydown', e => { if (e.key === 'Control' || e.key === 'Meta') hold(true); });
    addEventListener('keyup', e => { if (e.key === 'Control' || e.key === 'Meta') hold(false); });
    addEventListener('blur', () => hold(false));
    addEventListener('pointermove', e => { if (this.ctrl && !e.ctrlKey && !e.metaKey) hold(false); });      // the key went up in a different window
    addEventListener('keydown', e => this.key(e));
  }

  add(tool) {
    if (!tool) { this.box.append(Object.assign(document.createElement('div'), { className: 'gap' })); return; }
    const b = document.createElement('button'), tip = document.createElement('span'), keys = [tool.key, tool.more].filter(Boolean);
    Object.assign(b, { type: 'button', onclick: () => this.use(tool) });
    b.setAttribute('aria-label', tool.name);
    b.setAttribute('aria-keyshortcuts', tool.key);
    b.setAttribute('aria-haspopup', 'menu');
    b.oncontextmenu = e => {
      e.preventDefault();
      const { ui } = this.tour, { right, top } = b.getBoundingClientRect();
      const name = tool.command ?? (this.chosen === tool.id && tool.id !== 'walk' ? 'Return to Walk' : 'Select this tool');
      const command = { name, sign: tool.sign, keys: tool.key, act: () => this.use(tool) };
      if (tool.id !== 'measure') ui.setMeasure(false);
      ui.menu.showTool(tool.name, [...(tool.options?.(ui) ?? []), command], right + 6, top);
    };
    tip.className = 'tip glass';
    tip.append(tool.name, ...keys.map(k => Object.assign(document.createElement('kbd'), { textContent: k })));
    b.append(icon(tool.sign), tip);
    this.box.append(b);
    this.buttons.set(tool.id, { b, tool });
  }
  get(id) { return this.buttons.get(id)?.tool; }

  // The tool in the hand. Ctrl is stronger than the tool that a person selected.
  get now() { return this.ctrl && this.chosen === 'walk' ? 'move' : this.chosen; }
  get moving() { return this.now === 'move'; }

  use(tool) {
    const { ui } = this.tour;
    sound('tap');
    if (tool.act) { ui.setMeasure(false); tool.act(ui); this.sync(); } else this.select(tool.id === this.chosen && tool.id !== 'walk' ? 'walk' : tool.id);
    this.tour.canvas.focus({ preventScroll: true });
  }
  // Takes a tool in the hand.
  select(id) {
    if (id === this.chosen) return;
    const { ui } = this.tour, old = this.get(this.chosen), next = this.get(id);
    this.chosen = id;
    old?.end?.(ui);
    next.start?.(ui);
    this.sync();
  }

  // Shows the present tool, its guide and its hotbar.
  sync() {
    const { ui } = this.tour, { now } = this;
    if (!ui) return;
    for (const { b, tool } of this.buttons.values()) b.setAttribute('aria-pressed', tool.act ? !!tool.on?.(ui) : tool.id === now);
    ui.guide.set(this.get(now).guide);
    ui.mobile?.syncTool();
    ui.pack.showBar();
    if (!this.moving && !ui.menu.open) ui.choose(null);
  }

  key(e) {
    const { ui } = this.tour;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !ui || ui.welcoming || ui.pack.open || e.target.closest?.('input:not([type=range]), textarea') || !document.documentElement.dataset.ready) return;
    if (e.code === 'KeyN') {
      e.preventDefault();
      ui.corner.feedback.click();
      return;
    }
    const entry = [...this.buttons.values()].find(({ tool }) => e.code === `Key${tool.key}`);
    if (!entry || entry.tool.id === 'inventory') return;             // the inventory has its own key
    e.preventDefault();
    this.use(entry.tool);
  }
}
