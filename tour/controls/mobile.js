import { icon } from '../shared/icons.js';
import { menuLine } from './topmenu.js';
import { sound } from '../shared/sound.js';

const compact = matchMedia('(max-width: 760px), (max-height: 520px) and (max-width: 1024px), (pointer: coarse) and (max-width: 1366px)');
const make = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (title, sign, onclick) => {
  const b = make('button', { type: 'button', title, onclick }, icon(sign));
  b.setAttribute('aria-label', title);
  return b;
};

// Keep the desktop menu and tools as the single source of commands. Only
// their presentation changes when a phone rotates or a window gets narrower.
export class MobileControls {
  constructor(tour) {
    this.tour = tour;
    this.root = make('div', { id: 'mobile-controls', hidden: true });
    this.menu = button('Main menu', 'hamburger', () => this.showMenu());
    this.menu.id = 'hamburger';
    const place = tour.furnishings.find(([id]) => id === tour.furnishing)?.[1];
    if (place) {
      this.menu.append(make('span', { textContent: place }));
      this.menu.title = place;
      this.menu.setAttribute('aria-label', 'Main menu, ' + place);
    }
    this.menu.className = 'glass';
    this.menu.setAttribute('aria-haspopup', 'dialog');
    this.menu.setAttribute('aria-controls', 'mobile-panel');
    this.root.append(this.menu);
    this.buildPanel();
    this.buildPad();
    this.buildFan();
    document.body.append(this.root, this.panel);
    const layout = () => {
      const active = compact.matches;
      if (this.active === active) return;
      this.active = active;
      this.reset();
      this.closePanel();
      const { top } = tour.ui;
      top.closeList();
      top.down(false);
      if (active) {
        this.wasHidden = top.plan.hidden;
        top.plan.hidden = true;
        if (tour.controls.mouseLocked) tour.controls.lock(false);
      } else if (this.wasHidden !== undefined) top.plan.hidden = this.wasHidden;
      document.documentElement.toggleAttribute('data-mobile', active);
      this.root.hidden = !active;
      this.syncTool();
    };
    compact.addEventListener('change', layout);
    layout();
    for (const type of ['blur', 'resize', 'pagehide']) addEventListener(type, () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    document.addEventListener('focusin', e => {
      if (this.active && e.target.closest?.('dialog, #inventory, #large, #card')) this.reset();
    });
    addEventListener('keydown', e => {
      if (!this.fan.hidden && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.reset();
        this.launcher.focus();
      }
    }, true);
  }
  get busy() { return this.panel.open || !this.fan.hidden; }

  // The left thumb can slide between directions, including diagonals. Only
  // the captured pointer changes the pad. Another finger can look or tap.
  buildPad() {
    const { controls } = this.tour;
    const pad = this.pad = make('div', { id: 'move-pad', className: 'glass' });
    pad.setAttribute('role', 'group');
    pad.setAttribute('aria-label', 'Movement');
    const arrows = [
      ['Forward', 'up', 0, 1], ['Step right', 'right', 1, 0],
      ['Backward', 'down', 0, -1], ['Step left', 'left', -1, 0]
    ];
    const move = (x, y) => {
      controls.movePad(x, y);
      arrows.forEach(([, , dx, dy], i) => pad.children[i].classList.toggle('pressed', dx * x + dy * y > 0));
    };
    for (const [name, dir, x, y] of arrows) {
      const arrow = button(name, dir === 'up' ? 'down' : dir, event => {
        if (event.detail || this.padId != null) return;
        clearTimeout(this.shortStep);
        move(x, y);
        this.shortStep = setTimeout(() => move(0, 0), 200);
      });
      arrow.className = dir;
      pad.append(arrow);
    }
    const jump = button('Jump', 'jump', () => {
      if (controls.locked || controls.busy()) return;
      controls.onUser?.();
      controls.jump();
      controls.onInput?.();
    });
    jump.className = 'jump';
    pad.append(jump);
    const steer = e => {
      if (e.pointerId !== this.padId) return;
      const rect = pad.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2, y = rect.top + rect.height / 2 - e.clientY;
      const distance = Math.hypot(x, y);
      if (distance < 14) return move(0, 0);
      const component = v => Math.abs(v) > distance * 0.38 ? Math.sign(v) : 0;
      move(component(x), component(y));
    };
    this.stop = () => {
      clearTimeout(this.shortStep);
      if (this.padId != null && pad.hasPointerCapture(this.padId)) pad.releasePointerCapture(this.padId);
      this.padId = null;
      move(0, 0);
    };
    pad.onpointerdown = e => {
      if (jump.contains(e.target) || e.button !== 0 || this.padId != null || controls.locked || this.busy) return;
      e.preventDefault();
      clearTimeout(this.shortStep);
      this.padId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      steer(e);
    };
    pad.onpointermove = steer;
    pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
      if (e.pointerId === this.padId) this.stop();
    };
    this.root.append(pad);
  }

  buildFan() {
    const { toolbox, ui } = this.tour;
    this.scrim = make('div', { className: 'fan-shade', hidden: true, onclick: () => this.reset() });
    this.fan = make('div', { id: 'quick-tools', hidden: true });
    this.fan.setAttribute('role', 'group');
    this.fan.setAttribute('aria-label', 'Quick tools');
    const tools = [
      ['plan', 'Plan', 'plan'], ['measure', 'Measure', 'ruler'], ['photo', 'Photo', 'polaroid'],
      ['inventory', 'Items', 'sofa'], ['move', 'Move', 'hand'], ['walk', 'Walk', 'walk']
    ];
    tools.forEach(([id, label, sign], i) => {
      const tool = toolbox.get(id);
      const b = button(tool?.command ?? tool?.name ?? 'Floor plan', sign, () => {
        this.reset();
        if (ui.pack.hand) ui.pack.select(null);
        if (id === 'plan') this.showPlan();
        else toolbox.use(tool);
      });
      b.dataset.tool = id;
      b.className = 'glass';
      b.append(make('span', { textContent: label }));
      const angle = i * Math.PI / 8;
      b.style.setProperty('--left', i === 5 ? .39 : Math.sin(angle));
      b.style.setProperty('--up', i === 5 ? .39 : Math.cos(angle));
      this.fan.append(b);
    });
    const trigger = this.launcher = button('Quick tools', 'tools', e => {
      if (e.detail && this.sliding) return;
      this.toggleFan(this.fan.hidden);
      if (!e.detail && !this.fan.hidden) this.fan.firstElementChild.focus();
    });
    trigger.id = 'quick-toggle';
    trigger.setAttribute('aria-controls', this.fan.id);
    trigger.setAttribute('aria-expanded', 'false');
    this.root.append(this.scrim, trigger, this.fan);
    // A tap leaves the choices open. Sliding from the launcher selects on lift.
    trigger.onpointerdown = e => {
      if (e.button !== 0 || this.slide) return;
      this.slide = e;
      this.sliding = false;
      trigger.setPointerCapture(e.pointerId);
    };
    trigger.onpointermove = e => {
      if (e.pointerId !== this.slide?.pointerId) return;
      if (!this.sliding && Math.hypot(e.clientX - this.slide.clientX, e.clientY - this.slide.clientY) < 10) return;
      this.sliding = true;
      if (this.fan.hidden) this.toggleFan(true);
      this.highlight(document.elementFromPoint(e.clientX, e.clientY)?.closest('#quick-tools button'));
    };
    trigger.onpointerup = e => {
      if (e.pointerId !== this.slide?.pointerId) return;
      this.slide = null;
      if (this.sliding) {
        if (this.hot) this.hot.click();
        else this.reset();
      }
    };
    trigger.onpointercancel = trigger.onlostpointercapture = e => {
      if (e.pointerId === this.slide?.pointerId) this.reset();
    };
    this.root.oncontextmenu = e => e.preventDefault();
  }

  highlight(next) {
    this.hot?.classList.remove('hot');
    this.hot = next;
    next?.classList.add('hot');
  }
  syncTool() {
    const { toolbox } = this.tour;
    for (const b of this.fan.children) {
      const id = b.dataset.tool;
      if (['move','measure','walk'].includes(id)) b.setAttribute('aria-pressed', toolbox.now === id);
    }
    const sign = toolbox.now === 'walk' ? 'tools' : toolbox.get(toolbox.now).sign;
    this.launcher.replaceChildren(icon(this.fan.hidden ? sign : 'close'));
  }
  toggleFan(open) {
    if (open === !this.fan.hidden) return;
    if (open) {
      this.stop();
      this.tour.controls.stopWalk();
      sound('tap');
    }
    this.root.classList.toggle('expanded', open);
    this.fan.hidden = this.scrim.hidden = !open;
    this.launcher.setAttribute('aria-expanded', open);
    this.highlight(null);
    this.syncTool();
  }
  reset() {
    this.slide = null;
    this.stop();
    this.toggleFan(false);
  }

  // A single native dialog handles focus, the Back button and the floor
  // plan. Moving the original plan keeps its room links and floor selection.
  buildPanel() {
    this.panel = make('dialog', { id: 'mobile-panel' });
    this.panel.setAttribute('aria-labelledby', 'mobile-title');
    this.panel.oncancel = e => {
      e.preventDefault();
      if (this.pages.length > 1) this.back();
      else this.closePanel();
    };
    this.panel.onkeydown = e => e.stopPropagation();
    this.panel.onclick = e => {
      if (e.target.closest('.room')) return this.closePanel();
      if (e.target !== this.panel) return;
      const r = this.panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.closePanel();
    };
  }
  closePanel() {
    const { plan } = this.tour.ui.top;
    if (this.panel.contains(plan)) {
      plan.hidden = true;
      document.getElementById('side').append(plan);
    }
    if (this.panel.open) this.panel.close();
    this.menu.setAttribute('aria-expanded', 'false');
  }
  back() {
    this.pages.pop();
    this.renderPage();
  }
  showMenu() {
    const { ui, library } = this.tour;
    const signs = { File: 'folder', View: 'display', Gameplay: 'ghost', Tour: 'play', Help: 'info' };
    const groups = ui.top.menus.map(([name, entries]) => ({ name, sign: signs[name], list: entries(ui) }));
    const quality = groups.find(item => item.name === 'View').list.find(item => item?.name === 'Quality');
    const items = [
      { name: 'Houses', sign: 'house', act: library.open }, ...groups, null,
      { ...quality, sign: 'display', name: 'Quality · ' + ui.corner.quality.textContent },
      { name: 'Your photos', sign: 'polaroid', act: () => this.photos() }
    ];
    this.openPanel(ui.top.title.textContent, items);
  }
  photos() {
    const { album } = this.tour.ui;
    const latest = album.photos.findLast(photo => photo.blob);
    if (latest) album.show(latest);
    else this.tour.ui.message('Take a photo from Quick tools to start your album.');
  }
  showPlan() {
    this.openPanel('Floor plan', this.tour.ui.top.plan);
  }
  openPanel(name, items) {
    this.reset();
    if (!this.tour.ui.touring) this.tour.controls.stopWalk();
    this.pages = [{ name, items }];
    this.renderPage();
    this.panel.showModal();
    this.menu.setAttribute('aria-expanded', 'true');
  }
  renderPage() {
    const { name, items } = this.pages.at(-1);
    const title = make('h2', { id: 'mobile-title', textContent: name });
    const head = make('header', {}, title, button('Close', 'close', () => this.closePanel()));
    if (this.pages.length > 1) head.prepend(button('Back', 'left', () => this.back()));
    this.panel.replaceChildren(head);
    if (items === this.tour.ui.top.plan) {
      items.hidden = false;
      this.panel.append(items);
    } else {
      const list = make('div', { className: 'mobile-list' });
      list.setAttribute('role', 'menu');
      for (const item of items) {
        if (!item) { list.append(make('div', { className: 'gap' })); continue; }
        const row = menuLine({ ...item, keys: undefined, act: () => {
          if (item.list) {
            this.pages.push({ name: item.name, items: item.list });
            this.renderPage();
          } else {
            this.closePanel();
            item.act();
          }
        } });
        list.append(row);
      }
      this.panel.append(list);
    }
    this.panel.scrollTop = 0;
    if (this.panel.open) head.querySelector('button').focus();
  }
}
