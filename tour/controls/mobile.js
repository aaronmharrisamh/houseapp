import { Pickup } from './pickup.js';
import { houseIcon } from './house-icons.js';
import { icon } from '../shared/icons.js';
import { isFull, setFull } from './corner.js';
import { menuLine } from './topmenu.js';
import { sound, soundOn } from '../shared/sound.js';

export const compact = matchMedia('(max-width: 760px), (max-height: 520px) and (max-width: 1024px), (pointer: coarse) and (max-width: 1366px)');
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
      // Reuse the facade from the library. Packages carry the level data, never executable SVG.
      const portrait = make('i', { className: 'house-portrait' });
      portrait.innerHTML = houseIcon(tour.house.levels.length > 1 ? 'demo' : 'house');
      const name = tour.house.title?.trim();
      this.caption = make('span', { textContent:name && name !== place ? name+' · '+place : place });
      this.menu.append(portrait, this.caption);
      this.menu.title = this.caption.textContent;
      this.menu.setAttribute('aria-label', 'Main menu, '+this.menu.title);
    }
    this.menu.className = 'glass';
    this.menu.setAttribute('aria-haspopup', 'dialog');
    this.menu.setAttribute('aria-controls', 'mobile-panel');
    this.root.append(this.menu);
    this.buildPanel();
    this.buildPad();
    this.buildMiniMap();
    this.buildFan();
    this.pickup = new Pickup(this);
    this.bindScene();
    document.body.append(this.root, this.panel);
    const layout = () => {
      const active = compact.matches;
      if (this.active === active) return;
      this.active = active;
      if (!active) this.pickup.end(true);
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
      tour.ui.pack.layout(active);
      this.root.hidden = !active;
      this.syncTool();
    };
    const header = new ResizeObserver(() => this.fitTitle());
    header.observe(this.root);
    header.observe(tour.ui.corner.box);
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
  fitTitle() {
    if (!this.active || !this.caption) return;
    const {menu,caption} = this;
    const available = this.tour.ui.corner.box.getBoundingClientRect().left - menu.getBoundingClientRect().left - 6;
    menu.style.maxWidth = available+'px';
    menu.classList.remove('long-title');
    // Put an address on its own line when it cannot share the toolbar.
    const wrap = caption.scrollWidth > caption.clientWidth+1 || caption.scrollHeight > 33;
    menu.classList.toggle('long-title',wrap);
    document.documentElement.style.setProperty('--address-space',(wrap ? caption.offsetHeight+7 : 0)+'px');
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
    const thumb = make('i', { className: 'thumb' });
    const move = (x, y) => {
      const scale = 62 / Math.max(1, Math.hypot(x, y));
      thumb.style.translate = (scale * x) + '% ' + (-scale * y) + '%';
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
    pad.append(thumb);
    const actions = make('div', { id: 'move-actions' });
    const leap = () => {
      if (controls.locked || controls.busy()) return;
      controls.onUser?.();
      controls.jump();
      controls.onInput?.();
    };
    const jump = button('Jump', 'jump', e => { if (!e.detail) leap(); });
    // A second finger does not always receive a synthetic click.
    jump.onpointerdown = e => { if (!e.button) leap(); };
    const duck = pressed => {
      controls.touchDuck = pressed;
      crouch.setAttribute('aria-pressed', pressed);
      controls.onInput?.();
    };
    const crouch = button('Crouch', 'crouch', e => {
      if (!e.detail) duck(!controls.touchDuck);
    });
    crouch.setAttribute('aria-pressed', 'false');
    crouch.onpointerdown = e => {
      if (e.button || controls.locked || controls.busy()) return;
      controls.onUser?.();
      crouch.setPointerCapture(e.pointerId);
      duck(true);
    };
    crouch.onpointerup = crouch.onpointercancel = crouch.onlostpointercapture = () => duck(false);
    jump.className = crouch.className = 'glass';
    actions.append(jump,crouch);
    this.root.append(actions);
    const steer = e => {
      if (e.pointerId !== this.padId) return;
      const rect = pad.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2, y = rect.top + rect.height / 2 - e.clientY;
      const distance = Math.hypot(x, y);
      if (distance < 14) return move(0, 0);
      const component = v => Math.abs(v) > distance * 0.38 ? Math.sign(v) : 0;
      move(component(x), component(y));
    };
    this.stop = (all = true) => {
      if (all && controls.touchDuck) duck(false);
      clearTimeout(this.shortStep);
      if (this.padId != null && pad.hasPointerCapture(this.padId)) pad.releasePointerCapture(this.padId);
      this.padId = null;
      move(0, 0);
    };
    pad.onpointerdown = e => {
      if (e.button !== 0 || this.padId != null || controls.locked || this.busy) return;
      e.preventDefault();
      clearTimeout(this.shortStep);
      this.padId = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      steer(e);
    };
    pad.onpointermove = steer;
    pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
      if (e.pointerId === this.padId) this.stop(false);
    };
    this.root.append(pad);
  }

  // One finger belongs to the normal view handler until it rests or a
  // second scene contact arrives. Fingers on the pad never enter this map.
  buildMiniMap() {
    const toggle = button('Floor plan','plan',() => {
      const show = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed',show);
      toggle.title = show ? 'Hide floor plan' : 'Show floor plan';
      this.tour.plan.miniMap(show ? toggle : null);
      if (!show) toggle.replaceChildren(icon('plan'));
      sound('tap');
    });
    toggle.id = 'mini-plan';
    toggle.className = 'glass';
    toggle.setAttribute('aria-pressed','false');
    this.root.append(toggle);
  }

  bindScene() {
    const { canvas, controls, ui } = this.tour;
    const contacts = new Map();
    let pair = false, first, timer, held = false;
    // Some touch browsers send a click to the new dialog when the finger
    // lifts. Only a new press can choose an action.
    document.addEventListener('pointerdown', () => { held = false; }, true);
    document.addEventListener('click', e => {
      if (held && e.detail) { held = false; stop(e); }
    }, true);
    const cancelHold = () => {
      clearTimeout(timer);
      first = null;
      this.ring.hidden = true;
    };
    this.ring = make('div', { className:'hold-ring', hidden:true });
    this.root.append(this.ring);
    this.cancelScene = () => {
      cancelHold();
      controls.travel.clear();
      if (contacts.size) controls.release();
      contacts.clear();
      pair = false;
    };
    const stop = event => { event.preventDefault(); event.stopImmediatePropagation(); };
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || e.pointerType !== 'touch' || controls.locked || this.busy || ui.pack.open) return;
      contacts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (contacts.size > 1) {
        cancelHold();
        pair = true;
        controls.release();
        controls.stopWalk();
        controls.onUser?.();
        canvas.setPointerCapture(e.pointerId);
        stop(e);
        return;
      }
      if (ui.photo || ui.touring || ui.pack.hand) return;
      first = e;
      // A tap-to-walk path can still be moving the view on the next press.
      // Keep the original surface under the finger for the entire hold.
      const hit = controls.pick(e);
      if (controls.goal && (hit?.item || hit?.piece || hit?.door)) controls.stopWalk();
      this.ring.style.left = e.clientX+'px';
      this.ring.style.top = Math.max(34,e.clientY-45)+'px';
      this.ring.hidden = false;
      timer = setTimeout(() => {
        cancelHold();
        controls.release();
        controls.stopWalk();
        pair = true;
        held = true;
        if (ui.measure.remove(e)) return;
        if (this.pickup.active) return this.pickup.end();
        if (!this.pickup.start(hit)) this.context(hit, e);
      }, 350);
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (!contacts.has(e.pointerId)) return;
      if (first && Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)>6) cancelHold();
      const before = [...contacts.values()];
      contacts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (!pair) return;
      stop(e);
      if (contacts.size === 2) controls.travel.change(before, [...contacts.values()], canvas.clientWidth, canvas.clientHeight);
    }, true);
    const end = e => {
      if (!contacts.delete(e.pointerId)) return;
      cancelHold();
      if (pair) stop(e);
      if (!contacts.size) pair = false;
      if (e.type === 'pointercancel') controls.travel.clear();
    };
    for (const type of ['pointerup','pointercancel']) canvas.addEventListener(type,end,true);
  }

  async orientation(mode) {
    const hint = () => this.tour.ui.message('Turn your device to ' + mode + ' to change the view.');
    if (!screen.orientation?.lock) return hint();
    try {
      if (!isFull() && document.fullscreenEnabled) await setFull(true);
      await screen.orientation.lock(mode);
      this.lockedOrientation = true;
    } catch { hint(); }
  }

  visitActions() {
    const { tour } = this;
    const mode = innerWidth > innerHeight ? 'portrait' : 'landscape';
    return [
      { name:'Paste blueprint', sign:'paste', act:() => tour.pasteBlueprint() },
      { name:'Start over', sign:'undo', act:() => {
        tour.ui.endTour();
        tour.ui.setMeasure(false);
        tour.ui.pack.select(null);
        tour.controls.stopWalk();
        tour.scare.retry();
        tour.ui.message('Back at the entrance');
      } },
      { name:isFull() ? 'Exit full screen' : 'Enter full screen', sign:isFull() ? 'small' : 'full', act:() => tour.ui.corner.full.click() },
      { name:'Play in ' + mode, sign:mode, act:() => this.orientation(mode) },
      ...(this.lockedOrientation ? [{ name:'Auto rotate', sign:'redo', act:() => {
        screen.orientation.unlock();
        this.lockedOrientation = false;
      } }] : [])
    ];
  }

  context(hit, e) {
    const items = this.visitActions();
    if (hit?.door) {
      const door = hit.door;
      items.unshift({ name: door.want ? 'Close door' : 'Open door', sign:'door', act:() => this.tour.ui.operate(door) }, null);
    }
    this.openPanel('Visit', items);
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
    if (!this.fan.hidden) return this.launcher.replaceChildren(icon('close'));
    const face = sign === 'tools'
      ? make('span', { className: 'tool-grid' }, ...['plan','ruler','polaroid','sofa'].map(name => icon(name)))
      : icon(sign);
    this.launcher.replaceChildren(face, make('i', { className: 'tool-arrow' }, icon('expandTools')));
  }
  toggleFan(open) {
    if (open === !this.fan.hidden) return;
    if (open) {
      this.pickup?.clearGain?.();
      this.pickup?.end();
      this.stop();
      this.tour.controls.stopWalk();
      sound('tap');
    }
    this.root.classList.toggle('expanded', open);
    const { pack } = this.tour.ui;
    pack.bar.parentElement.classList.toggle('quick-slots', open);
    if (open) pack.bar.scrollLeft = 0;
    this.root.classList.toggle('with-slots', open && pack.slots.slice(0, pack.hot).some(Boolean));
    this.fan.hidden = this.scrim.hidden = !open;
    this.launcher.setAttribute('aria-expanded', open);
    this.highlight(null);
    this.syncTool();
  }
  reset() {
    this.cancelScene?.();
    this.pickup?.clearPress();
    this.pickup?.clearGain?.();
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
    this.pickup.end();
    const signs = { File: 'folder', View: 'display', Gameplay: 'ghost', Tour: 'play', Help: 'info' };
    const groups = ui.top.menus.map(([name, entries]) => ({ name, sign: signs[name], list: entries(ui) }));
    const quality = groups.find(item => item.name === 'View').list.find(item => item?.name === 'Quality');
    const items = [
      { name: 'Houses', sign: 'house', act: library.open },
      { name: soundOn() ? 'Sound on' : 'Sound off', sign: soundOn() ? 'speaker' : 'muted', act:ui.corner.toggleSound },
      { name:'Touch tips', sign:'hand', act:() => ui.toasts.tips('visit',[
        ['walk','Spread two fingers to move forward. Pinch to back up.'],
        ['hand','Slide two fingers sideways to step. Slide up or down to look.'],
        ['jump','Tap the jumper to leap. Hold the crouching figure to duck.'],
        ['sofa','Drag an item into a slot. Open Quick tools to drag it into the room.'],
        ['toBar','Hold furniture to move it or send it to the hotbar.'],
        ['ruler','Use Measure to check the room or mark two points.'],
        ['speaker','Tap a speaker to mute the whole visit.']
      ],true) },
      ...groups, null,
      { ...quality, sign: 'display', name: 'Quality · ' + ui.corner.quality.textContent },
      { name: 'Visit', sign: 'walk', list: this.visitActions() },
      { name: 'Your photos', sign: 'polaroid', act: () => this.photos() }
    ];
    this.openPanel(this.menu.title || ui.top.title.textContent, items);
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
