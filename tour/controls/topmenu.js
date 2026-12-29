import { visitURL } from '../../blueprint/catalogue.js';
// The menu at the top. A small capsule with the name of the furnishing is always there. When the pointer comes near it,
// or a key moves into it, the menu comes out of the capsule.
import { isFull, setFull } from './corner.js';
import { icon } from '../shared/icons.js';
import { sound, soundOn } from '../shared/sound.js';
import { setTheme, theme } from '../shared/theme.js';

const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const NEAR = 24, FAR = 44;             // pixels around the capsule: the menu opens nearer than NEAR and closes farther than FAR

// One line of a menu. on is true or false for a choice, and list is for a menu at the side.
export function menuLine({ name, act, keys, on, list, sign, danger, disabled=false }) {
  const b = make('button', { type: 'button', disabled, className: danger ? 'item danger' : 'item', onclick: act ?? null }, on ? icon('check') : sign ? icon(sign) : make('i'), make('span', { textContent: name }), list ? make('kbd', {}, icon('right')) : make('kbd', { textContent: keys ?? '' }));
  b.setAttribute('role', on === undefined ? 'menuitem' : 'menuitemcheckbox');
  if (on !== undefined) b.setAttribute('aria-checked', on);
  if (list) b.setAttribute('aria-haspopup', 'menu');
  return b;
}

export class TopMenu {
  constructor(tour) {
    this.tour = tour;
    const one = (names, now, act) => names.map(([id, name]) => ({ name, act: () => act(id), on: now() === id }));
    const display = () => [
      { name: 'Theme', list: one([['auto', 'Same as this PC'], ['dark', 'Dark'], ['light', 'Light']], theme, setTheme) },
      { name: 'Quality', list: one([['sd', 'SD · Automatic (60 FPS)'], ['auto', 'HD · Automatic (30 FPS)'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], tour.quality, tour.setQuality) }
    ];
    // Each menu gives its lines when it opens, from the interface at that moment. null is a thin line between two groups.
    this.goHome = () => location.assign(visitURL('?'));
    const details = { name: 'Edit house details', sign: 'pen', act: () => tour.editDetails() };
    this.quick = ui => [
      { name: 'Main menu', sign: 'house', act: this.goHome },
      { name: soundOn() ? 'Sound on' : 'Sound off', sign: soundOn() ? 'speaker' : 'muted', act: ui.corner.toggleSound },
      details
    ];
    this.menus = [
      ['File', ui => [
        ...(ui.mobile?.active ? [] : [...this.quick(ui), null]),
        { name: 'Houses', sign: 'folder', act: () => tour.library.open() },
        { name: 'Open a file', act: () => this.file.click(), keys: 'Ctrl O' },
        { name: 'Save to a file', sign: 'save', act: () => tour.saveFile(), keys: 'Ctrl S' },
        null,
        { name: 'Open in AI Studio', act: () => {
          if (tour.library.key.startsWith('temporary-')) {
            tour.ui.message('This visit is temporary. Save the house file, then open it in AI Studio.');
            return;
          }
          const url = visitURL('?studio');
          url.searchParams.set('house', tour.library.key);
          location.assign(url);
        } },
      ]],
      ['Edit', ui => [
        { name: 'Undo', sign: 'undo', disabled: !tour.history.can(-1), act: () => tour.undo(-1), keys: 'Ctrl Z' },
        { name: 'Redo', sign: 'redo', disabled: !tour.history.can(1), act: () => tour.undo(1), keys: 'Ctrl Y' },
        null,
        { name: 'Paste blueprint', sign: 'paste', act: () => tour.pasteBlueprint() },
        { name: 'Inventory', sign: 'sofa', act: () => ui.pack.toggle(), keys: 'I' },
        { name: 'Measure', sign: 'ruler', act: () => tour.toolbox.select(ui.measuring ? 'walk' : 'measure'), keys: 'M' }
      ]],
      ['View', ui => [
        { name: 'Floor plan', act: () => this.togglePlan(), on: !this.plan.hidden, keys: 'P' },
        { name: 'Furniture', act: () => ui.setFurniture(!ui.furniture), on: ui.furniture, keys: 'H' },
        { name: 'Reset field of view', act: () => tour.controls.normalView(), keys: '0' },
        ...(ui.mobile?.active ? ui.mobile.rotationItems() : [
          { name: 'Mouse look', act: () => tour.controls.lock(true), keys: 'F' },
          { name: 'Control hints', act: () => ui.guide.show(!ui.guide.shown), on: ui.guide.shown }
        ]),
        null,
        { name: 'Take a photo', sign: 'polaroid', act: () => ui.album.take(), keys: 'K' },
        { name: 'Your photos', act: () => ui.mobile?.active ? ui.mobile.photos() : ui.album.setShown(!ui.album.visible) },
        ...(tour.photos ? [{ name: 'Listing photo', act: () => ui.photo ? ui.closePhoto() : ui.openPhoto(), keys: 'L' }] : []),
        ...(document.fullscreenEnabled || isFull() ? [{ name: 'Full screen', act: () => setFull(), on: isFull(), keys: 'F11' }] : []),
      ]],
      ['Tour', ui => [
        { name: 'Start the guided tour', act: () => ui.startTour(0) },
        { name: 'Start from here', act: () => ui.startTour(ui.nearestStop()) }, ...(ui.touring ? [{ name: 'End the tour', act: () => ui.endTour(), keys: 'Esc' }] : []),
        ...(ui.mobile?.active ? [ui.mobile.restartItem()] : []),
        null,
        { name: 'Jump scares', act: () => tour.scare.set(!tour.scare.on), on: tour.scare.on },
        ...(tour.scare.on ? [
          { name: 'Jump scare mode', list: one([['first', 'First Time'], ['random', 'Not Always There']],
            () => tour.scare.mode, mode => tour.scare.selectMode(mode)) },
          { name: 'New door search', act: () => tour.scare.newSearch(), sign: 'door' }
        ] : []),
      ]],
      ['Settings', ui => [
        { name: 'Controls', sign: 'settings', act: e => this.showControls(e?.pointerType) },
        ...display(),
        null,
        { name: 'Automatic doors', act: () => {
          tour.doors.setAutomatic(!tour.doors.automatic);
          ui.toasts.show(tour.doors.automatic ? 'Automatic doors on' : 'Automatic doors off', { key: 'doors' });
        }, on: tour.doors.automatic },
        { name: 'Furniture collisions', act: () => ui.toggleGhost(), on: !tour.walker.ghost }
      ]],
      ['Help', ui => [
        ui.mobile?.active ? ui.mobile.touchTips() : { name: 'How to play', act: () => ui.welcome() },
        { name: 'FPS profiler', act: () => tour.profiler.toggle(), on: tour.profiler.open, keys: 'F8' },
        { name: 'About', act: () => this.about() }
      ]]
    ];
    this.settings = document.getElementById('control-settings');
    for (const button of this.settings.querySelectorAll('[data-profile]')) {
      button.onclick = () => this.selectControls(button.dataset.profile);
    }
    this.settings.onkeydown = e => e.stopPropagation();
    this.settings.oninput = ({ target }) => {
      const value = target.type === 'checkbox' ? target.checked : target.valueAsNumber;
      tour.controls.setLookSettings(this.controlGroup, { [target.name]: value });
      this.syncControls();
    };
    this.settings.querySelector('[data-defaults]').onclick = () => {
      tour.controls.setLookSettings(this.controlGroup);
      this.syncControls();
    };
    this.plan = document.getElementById('plan');
    this.file = make('input', { type: 'file', accept: '.json,.glb', hidden: true, onchange: async () => { for (const f of this.file.files) await tour.openFile(f); this.file.value = ''; } });
    this.title = make('span');
    // A click on the capsule is for a finger. A mouse has the menu open before it is there.
    this.face = make('button', { type: 'button', className: 'face', title: 'Menu (F10)', onclick: () => (this.open ? this.openList(0) : this.down(true)) }, icon('house'), this.title, make('small',{className:'alpha-tag',textContent:'Alpha'}), icon('down'));
    this.heads = this.menus.map(([name], i) => {
      const b = make('button', { type: 'button', className: 'head', textContent: name, onclick: () => (this.at === i ? this.closeList() : this.openList(i)) });
      b.setAttribute('aria-haspopup', 'menu');
      b.addEventListener('pointerenter', () => { if (this.at !== null && this.at !== i) this.openList(i); });
      return b;
    });
    this.bar = make('nav', { id: 'menu' }, this.face, make('div', { className: 'heads' }, make('div', {}, ...this.heads)));
    this.bar.setAttribute('aria-label', 'Main menu');
    this.list = make('div', { className: 'drop', hidden: true });
    this.more = make('div', { className: 'drop', hidden: true });
    for (const box of [this.list, this.more]) box.setAttribute('role', 'menu');
    document.body.append(this.bar, this.list, this.more, this.file);
    this.more.addEventListener('pointerenter', () => clearTimeout(this.later));
    this.at = null;
    this.named();

    addEventListener('pointermove', e => this.watch(e), true);
    addEventListener('pointerdown', e => { if (this.at !== null && !this.inside(e.target)) this.closeList(); if (this.open && !this.inside(e.target)) this.down(false); }, true);
    this.bar.addEventListener('focusin', () => { if (this.bar.querySelector(':focus-visible')) this.down(true); });
    addEventListener('keydown', e => this.key(e), true);
  }
  inside(e) { return this.bar.contains(e) || this.list.contains(e) || this.more.contains(e); }
  get open() { return this.bar.classList.contains('down'); }
  // The house label also opens the menu.
  named() { this.title.textContent = this.tour.furnishings.find(([id]) => id === this.tour.furnishing)?.[1] ?? 'Menu'; this.face.title = this.title.textContent + ' | Menu (F10)'; }

  watch(e) {
    if (this.tour.ui?.mobile?.active) return;
    if (e.buttons || this.tour.controls.mouseLocked || !this.open && e.clientY > 100) return;
    const r = this.bar.getBoundingClientRect(), off = Math.max(r.left - e.clientX, e.clientX - r.right, r.top - e.clientY, e.clientY - r.bottom);
    if (!this.open) { if (off < NEAR || e.clientY < 5 && Math.abs(e.clientX - innerWidth / 2) < innerWidth * 0.3) this.down(true); }
    else if (this.at === null && off > FAR && !this.bar.querySelector(':focus-visible')) this.down(false);
  }
  down(on) { this.bar.classList.toggle('down', on); }

  row(entry, deep) {
    if (!entry) return make('div', { className: 'gap' });
    const { list, act } = entry, b = menuLine(entry);
    if (list) {
      const show = () => {
        clearTimeout(this.later);
        this.more.replaceChildren(...list.map(a => this.row(a, true)));
        this.more.hidden = false;
        for (const o of this.list.children) o.removeAttribute('aria-expanded');
        b.setAttribute('aria-expanded', true);
        const r = b.getBoundingClientRect(), wide = this.more.offsetWidth;
        const left = r.right + 10 + wide <= innerWidth - 8 ? r.right + 10 : r.left - wide - 10;
        // When neither side fits, overlay the parent menu within the viewport.
        this.more.style.left = `${Math.max(8, left)}px`;
        this.more.style.top = `${Math.max(8, Math.min(r.top - 7, innerHeight - this.more.offsetHeight - 8))}px`;
      };
      b.addEventListener('pointerenter', show);
      b.onclick = () => { show(); this.more.querySelector('button').focus(); };
    } else {
      // The menu at the side waits a moment, because the way to it can go over a different line.
      if (!deep) b.addEventListener('pointerenter', () => { clearTimeout(this.later); this.later = setTimeout(() => { this.more.hidden = true; for (const o of this.list.children) o.removeAttribute('aria-expanded'); }, 320); });
      b.onclick = e => { this.closeList(); this.down(false); this.tour.canvas.focus({ preventScroll: true }); sound('tap'); act(e); };
    }
    return b;
  }

  openList(i, focus = false) {
    this.at = i;
    this.down(true);
    sound('tap');
    this.heads.forEach((h, k) => h.setAttribute('aria-expanded', k === i));
    this.list.replaceChildren(...this.menus[i][1](this.tour.ui).map(e => this.row(e)));
    this.list.hidden = false;
    clearTimeout(this.later);
    this.more.hidden = true;
    const place = () => { this.list.style.left = `${Math.max(8, Math.min(this.heads[this.at ?? i].getBoundingClientRect().left - 6, innerWidth - this.list.offsetWidth - 8))}px`; };
    place();
    // The capsule can still grow, and then its buttons move.
    this.bar.addEventListener('transitionend', place, { once: true });
    if (focus) this.list.querySelector('button').focus();
  }
  closeList() { clearTimeout(this.later); this.at = null; this.list.hidden = this.more.hidden = true; for (const h of this.heads) h.setAttribute('aria-expanded', false); }

  togglePlan() {
    if (this.tour.ui.mobile?.active) return this.tour.ui.mobile.showPlan();
    this.plan.hidden = !this.plan.hidden;
  }
  selectControls(group) {
    this.controlGroup = group;
    for (const button of this.settings.querySelectorAll('[data-profile]')) {
      const selected = button.dataset.profile === group;
      button.setAttribute('aria-pressed', selected);
      button.autofocus = selected;
    }
    for (const panel of this.settings.querySelectorAll('fieldset')) {
      panel.hidden = panel.hasAttribute('data-stick-panel') !== (group === 'sticks');
    }
    this.settings.querySelector('[data-defaults]').textContent = 'Reset ' + group;
    this.syncControls();
  }
  syncControls() {
    const settings = this.tour.controls.lookSettings[this.controlGroup];
    for (const input of this.settings.querySelectorAll('fieldset:not([hidden]) input')) {
      const value = settings[input.name];
      if (input.type === 'checkbox') input.checked = value;
      else {
        input.value = value;
        const label = input.name === 'stickSize' ? value + '%' : value.toFixed(1) + '×';
        input.setAttribute('aria-valuetext', label);
        input.closest('label').querySelector('output').value = label;
      }
    }
    if (this.controlGroup === 'sticks') {
      this.tour.ui.mobile?.syncSticks();
      this.settings.querySelector('[data-sides]').textContent = settings.swapSticks ? 'Look left · Move right' : 'Move left · Look right';
      this.settings.querySelector('[data-mode]').textContent = settings.analog ? 'Free direction and speed' : 'Eight directions';
      this.settings.querySelector('[data-stick-direction]').textContent = settings.invertStickY ? 'Push up to look down' : 'Push up to look up';
      return;
    }
    const mobile = this.controlGroup === 'mobile';
    this.settings.querySelector('[data-direction]').textContent = mobile ? 'Swipe direction' : 'Mouse and trackpad';
    this.settings.querySelector('[data-horizontal]').textContent =
      (mobile ? 'Swipe right' : 'Move right') + (settings.invertX ? ' to look left' : ' to look right');
    this.settings.querySelector('[data-vertical]').textContent =
      (mobile ? 'Swipe up' : 'Move up') + (settings.invertY ? ' to look down' : ' to look up');
  }
  showControls(pointerType) {
    const { controls } = this.tour;
    if (controls.mouseLocked) controls.lock(false);
    controls.keys.clear();
    controls.release();
    this.selectControls(controls.lookDevice(pointerType));
    this.settings.showModal();
  }
  about() {
    const api = this.tour.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
    this.tour.ui.toasts.show(`Aaron's House Viewer v${this.tour.version} Alpha · ${api}. Scans and models by Poly Haven and ambientCG (CC0).`, { duration: 9000 });
  }

  key(e) {
    if (e.target.closest?.('dialog')) return;
    if (this.tour.ui.mobile?.active && e.code === 'F10') {
      e.preventDefault();
      this.tour.ui.mobile.showMenu();
      return;
    }
    const { ui } = this.tour, ctrl = e.ctrlKey || e.metaKey, typing = e.target.closest?.('input:not([type=range]), textarea');
    if (this.open && this.inside(document.activeElement)) {
      const now = document.activeElement, onBar = this.bar.contains(now), i = this.heads.indexOf(now);
      const go = by => { const from = this.more.contains(now) ? this.more : onBar ? this.bar : this.list, all = [...from.querySelectorAll('button')].filter(b => b !== this.face), k = all.indexOf(now); all[(k + by + all.length) % all.length]?.focus(); };
      const act = {
        ArrowDown: () => (onBar ? this.openList(Math.max(0, i), true) : go(1)), ArrowUp: () => go(-1),
        ArrowRight: () => (onBar ? go(1) : now.getAttribute('aria-haspopup') ? now.click() : this.openList((this.at + 1) % this.menus.length, true)),
        ArrowLeft: () => (this.more.contains(now) ? (this.more.hidden = true, this.list.querySelector('[aria-haspopup]').focus()) : onBar ? go(-1) : this.openList((this.at + this.menus.length - 1) % this.menus.length, true)),
        Escape: () => { this.closeList(); this.down(false); this.tour.canvas.focus(); },
      }[e.key];
      if (act) { e.preventDefault(); e.stopImmediatePropagation(); act(); }
      return;
    }
    if (typing || ui.welcoming || e.altKey) return;
    if (ctrl && e.code === 'KeyS') { e.preventDefault(); return this.tour.saveFile(); }
    if (ctrl && e.code === 'KeyO') { e.preventDefault(); return this.file.click(); }
    if (ctrl || ui.pack.open || e.repeat) return;
    if (e.code === 'F8') {
      e.preventDefault();
      if (e.shiftKey && this.tour.profiler.open) this.tour.profiler.pause();
      else this.tour.profiler.toggle();
      return;
    }
    const act = { KeyH: () => ui.setFurniture(!ui.furniture), KeyP: () => this.togglePlan(), KeyL: () => this.tour.photos && (ui.photo ? ui.closePhoto() : ui.openPhoto()), F10: () => { this.down(true); this.heads[0].focus(); } }[e.code];
    if (act) { e.preventDefault(); act(); }
  }
}
