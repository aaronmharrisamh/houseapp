import { PlacementGrid } from './floor-grid.js';
import { Pickup } from './pickup.js';
import { houseIcon } from './house-icons.js';
import { icon } from '../shared/icons.js';
import { isFull, setFull } from './corner.js';
import { menuLine } from './topmenu.js';
import { sound, soundOn } from '../shared/sound.js';

export const compact = matchMedia('(max-width: 760px), (max-height: 520px) and (max-width: 1024px), (pointer: coarse) and (max-width: 1366px)');
const LOOK_DEAD_ZONE = 8, TAP_MS = 320, HOLD_MS = 350;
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
    this.root = make('div', { id: 'mobile-controls' });
    this.menu = button('Main menu', 'hamburger', () => { if (!this.panel.open) this.showMenu(); });
    // A touch after a swipe or while walking may end without a browser click.
    this.menu.onpointerup = e => {
      if (e.pointerType === 'touch' && this.menu.contains(document.elementFromPoint(e.clientX, e.clientY))) this.showMenu();
    };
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
    this.syncSticks();
    this.buildPad();
    this.buildLookPad();
    this.buildMiniMap();
    this.buildFan();
    this.pickup = new Pickup(this);
    this.buildPlacement();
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

  syncSticks() {
    const { swapSticks, stickSize } = this.tour.controls.lookSettings.sticks;
    this.root.classList.toggle('swapped', swapSticks);
    document.documentElement.style.setProperty('--stick-scale', stickSize / 100);
  }

  // The movement thumb can slide between directions, including diagonals. Only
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
        if (event.detail || pad.classList.contains('held')) return;
        clearTimeout(this.shortStep);
        move(x, y);
        this.shortStep = setTimeout(() => move(0, 0), 200);
      });
      arrow.className = dir;
      pad.append(arrow);
    }
    pad.append(thumb);
    this.stopMove = this.bindStick(pad, (x, y, radius) => {
      clearTimeout(this.shortStep);
      const distance = Math.hypot(x, y);
      const { analog, moveSensitivity } = controls.lookSettings.sticks;
      const dead = (analog ? 6 : 12) / moveSensitivity;
      if (distance <= dead) return move(0, 0);
      if (analog) {
        const speed = Math.min(1, (distance - dead) * moveSensitivity / (radius - 6));
        return move(x * speed / distance, y * speed / distance);
      }
      const component = v => Math.abs(v) > distance * 0.38 ? Math.sign(v) : 0;
      move(component(x), component(y));
    });
    this.root.append(pad);
  }

  buildLookPad() {
    const { controls } = this.tour;
    const leap = () => {
      if (controls.locked || controls.busy()) return;
      controls.onUser?.();
      controls.jump();
      controls.onInput?.();
    };
    const pad = make('button', { id:'look-pad', type:'button', className:'glass', title:'Drag to look · Tap to jump' });
    pad.setAttribute('aria-label', 'Drag to look around, tap to jump');
    // Keyboard and assistive activation have no pointer sequence.
    pad.onclick = e => { if (!e.detail) leap(); };
    const thumb = make('span', { className:'thumb' }, icon('jump'));
    pad.append(icon('down'), icon('right'), icon('down'), icon('left'), thumb);
    this.stopLook = this.bindStick(pad, (x, y, radius) => {
      const distance = Math.hypot(x, y);
      const scale = distance <= LOOK_DEAD_ZONE ? 0 :
        Math.min(1, (distance - LOOK_DEAD_ZONE) / (radius - LOOK_DEAD_ZONE)) / distance;
      thumb.style.translate = (x * scale * 68) + '% ' + (-y * scale * 68) + '%';
      controls.aimPad(x * scale, y * scale);
    }, leap);
    this.root.append(pad);
  }

  // Each disc owns one pointer. A second finger may never generate a click,
  // so recognize a jump on release, only if the thumb never started looking.
  bindStick(pad, steer, tap) {
    let press;
    const move = e => {
      if (e.pointerId !== press?.id) return;
      const x = e.clientX - press.x, y = press.y - e.clientY;
      if (tap && Math.hypot(x, y) > LOOK_DEAD_ZONE) press.dragged = true;
      steer(x, y, press.radius);
    };
    const stop = () => {
      if (press && pad.hasPointerCapture(press.id)) pad.releasePointerCapture(press.id);
      press = null;
      pad.classList.remove('held');
      steer(0, 0);
    };
    pad.onpointerdown = e => {
      if (e.button || press || this.tour.controls.locked || this.tour.controls.busy()) return;
      e.preventDefault();
      const box = pad.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      // Start a central drag under the finger. Pressing the rim steers immediately.
      const center = tap && Math.hypot(e.clientX - x, e.clientY - y) <= 23;
      press = { id:e.pointerId, time:e.timeStamp, radius:box.width * .32,
        x:center ? e.clientX : x, y:center ? e.clientY : y };
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('held');
      move(e);
    };
    pad.onpointermove = move;
    pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => {
      if (e.pointerId !== press?.id) return;
      const jump = tap && e.type === 'pointerup' && !press.dragged && e.timeStamp - press.time < TAP_MS &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) <= LOOK_DEAD_ZONE;
      stop();
      if (jump) tap();
    };
    return stop;
  }

  stop() {
    this.stopMove();
    this.stopLook();
  }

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

  get placing() { return !this.placementBar.hidden; }

  // A tap on a slot arms exactly one drop. Slot-to-room drags still belong
  // to TouchPack. Capture a surface contact here before the camera sees it.
  buildPlacement() {
    const { canvas, ui } = this.tour;
    this.preview = make('canvas', {width:104, height:104});
    this.pieceName = make('strong');
    this.instruction = make('span');
    this.instruction.setAttribute('role','status');
    this.placementBar = make('div', {id:'placement', className:'glass', hidden:true}, this.preview,
      make('div',{},this.pieceName,this.instruction), button('Cancel placement','close',()=>ui.pack.select(null)));
    this.root.append(this.placementBar);
    const contact = e => {
      if (!this.placing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!ui.pack.hand) return;
      if (e.type === 'pointerdown' && !e.button && this.placePointer == null) {
        this.placePointer = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
      }
      if (this.placePointer !== e.pointerId) return;
      if (e.type === 'pointercancel' || e.type === 'lostpointercapture') {
        this.placePointer = null;
        this.placementBar.classList.remove('blocked');
        this.instruction.textContent = 'Tap or drag to place';
        return;
      }
      const inside = document.elementFromPoint(e.clientX,e.clientY) === canvas;
      if (inside) this.previewAt(e);
      if (e.type !== 'pointerup') return;
      this.placePointer = null;
      if (!inside) {
        this.placementBar.classList.remove('blocked');
        this.instruction.textContent = 'Tap or drag to place';
        return;
      }
      if (ui.pack.put(false)) {
        const done = make('span',{className:'drop-check'},icon('check'));
        done.style.left = e.clientX+'px';
        done.style.top = e.clientY+'px';
        done.setAttribute('role','status');
        done.setAttribute('aria-label','Placed');
        this.root.append(done);
        setTimeout(()=>done.remove(),560);
      }
      else this.instruction.textContent = 'Choose a clear spot';
    };
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
      canvas.addEventListener(type,contact,true);
  }

  beginPlacement(value, kind) {
    const { ui, controls } = this.tour;
    this.stop();
    this.cancelScene();
    controls.stopWalk();
    controls.keys.clear();
    controls.spin = controls.drift = controls.speed = [0,0];
    ui.setMeasure(false);
    ui.clearAction();
    ui.pack.thumbs.show(this.preview,value);
    this.pieceName.textContent = kind.name;
    this.instruction.textContent = 'Loading…';
    this.placementBar.hidden = false;
  }

  showPlacement() {
    const { mover } = this.tour;
    this.grid ??= new PlacementGrid(this.tour);
    mover.hold.manual = true;
    // Start on a visible surface, even if the last touch was on a menu.
    const height = { wall:.48, ceiling:.22 }[mover.hold.item.kind.on] ?? .74;
    for (const x of [.5,.72,.28]) {
      this.previewAt({clientX:innerWidth*x,clientY:innerHeight*height});
      if (mover.hold.good) break;
    }
  }

  previewAt(e) {
    const { controls, mover, items } = this.tour;
    controls.track(e);
    mover.follow();
    mover.hold.item.group.visible = true;
    this.grid.show(mover.hold);
    items.moves = (items.moves ?? 0)+1;
    const drag = this.placePointer != null;
    const hint = {wall:'Tap or drag on a wall',ceiling:'Tap the ceiling'}[mover.hold.item.kind.on] ?? 'Tap or drag to place';
    const text = !drag ? hint : mover.hold.good ? 'Release to place' : 'Choose a clear spot';
    if (this.instruction.textContent !== text) this.instruction.textContent = text;
    this.placementBar.classList.toggle('blocked', drag && !mover.hold.good);
  }

  endPlacement() {
    if (!this.placing) return;
    this.grid?.clear();
    this.placementBar.hidden = true;
    const { canvas, controls } = this.tour;
    if (this.placePointer != null && canvas.hasPointerCapture(this.placePointer)) canvas.releasePointerCapture(this.placePointer);
    this.placePointer = null;
    controls.pointer.inside = false;
  }

  // Only scene contacts participate in holds and two-finger gestures.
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
      this.holding = null;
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
      if (e.button || controls.locked || this.busy || ui.pack.open) return;
      // On desktop, a stationary press can also lift furniture. Keep mouse
      // look, Ctrl-drag, measurements and the floor's normal click behavior.
      if (!this.active && (controls.mouseLocked || controls.busy() || ui.touring || ui.measuring ||
          ui.pack.hand || this.tour.toolbox.moving || this.pickup.active || e.ctrlKey || e.metaKey)) return;
      const hit = controls.pick(e,{glass:!this.tour.toolbox.moving});
      const target = hit?.item ?? hit?.piece;
      if (!this.active && !target) return;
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
      if (controls.goal && (hit?.item || hit?.piece || hit?.door)) controls.stopWalk();
      if (target && !ui.measuring && !this.pickup.active && !this.tour.items.hidden) {
        ui.clearAction();
        this.holding = { target, start:performance.now(), duration:HOLD_MS };
      }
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
        if (!this.pickup.start(hit) && this.active) this.context(hit, e);
      }, HOLD_MS);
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
      ['inventory', 'Items', 'sofa'], ['move', 'Move', 'hand'], ['walk', 'Walk', 'walk'], ['feedback','Feedback','feedback']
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
      b.style.setProperty('--left', i === 6 ? .56 : i === 5 ? .11 : Math.sin(angle));
      b.style.setProperty('--up', i === 6 ? .11 : i === 5 ? .56 : Math.cos(angle));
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
    this.fan.hidden = this.scrim.hidden = !open;
    this.launcher.setAttribute('aria-expanded', open);
    this.highlight(null);
    this.syncTool();
  }
  reset() {
    this.cancelScene?.();
    if (this.placing) this.tour.ui.pack.select(null);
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
    const signs = { File: 'folder', View: 'display', Gameplay: 'ghost', Tour: 'play', Settings: 'settings', Help: 'info' };
    const groups = ui.top.menus.map(([name, entries]) => ({ name, sign: signs[name], list: entries(ui) }));
    const quality = groups.find(item => item.name === 'View').list.find(item => item?.name === 'Quality');
    const items = [
      { name: 'Main menu', sign: 'house', act: ui.top.goHome },
      { name: 'Houses', sign: 'folder', act: () => library.open() },
      { name: 'AI Feedback', sign: 'feedback', act: () => this.tour.feedback.open() },
      groups.find(item => item.name === 'Settings'),
      { name: soundOn() ? 'Sound on' : 'Sound off', sign: soundOn() ? 'speaker' : 'muted', act:ui.corner.toggleSound },
      { name:'Touch tips', sign:'hand', act:() => ui.toasts.tips('visit',[
        ['walk','Move with the plain stick. Drag the look stick or swipe the room to look.'],
        ['jump','Tap the jumping figure on the look stick to jump, even while walking.'],
        ['settings','Open Settings → Controls for Mobile, Desktop and Twin sticks.'],
        ['walk','Spread two fingers to move forward. Pinch to back up.'],
        ['hand','Slide two fingers sideways to step. Slide up or down to look.'],
        ['sofa','Tap a hotbar item in Quick tools. Tap a surface or drag and release to place it.'],
        ['action','Tap furniture to see its action. Tap the icon to use it. Tap a door once.'],
        ['toBar','Hold furniture to move it or send it to the hotbar.'],
        ['ruler','Use Measure to check the room or mark two points.'],
        ['speaker','Tap a speaker to mute the whole visit.']
      ],true) },
      ...groups.filter(item => item.name !== 'Settings'), null,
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
        const row = menuLine({ ...item, keys: undefined, act: e => {
          if (item.list) {
            this.pages.push({ name: item.name, items: item.list });
            this.renderPage();
          } else {
            this.closePanel();
            item.act(e);
          }
        } });
        if (item.act === this.tour.ui.top.goHome) row.classList.add('menu-home');
        list.append(row);
      }
      this.panel.append(list);
    }
    this.panel.scrollTop = 0;
    if (this.panel.open) head.querySelector('button').focus();
  }
}
