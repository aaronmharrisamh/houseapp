import { PlacementGrid } from './floor-grid.js';
import { Pickup } from './pickup.js';
import { houseIcon } from './house-icons.js';
import { icon } from '../shared/icons.js';
import { isFull, setFull } from './corner.js';
import { menuLine } from './topmenu.js';
import { sound } from '../shared/sound.js';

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

// A second thumb and the first touch after a swipe can both miss the
// browser's click. Accept a short contact once, keeping keyboard clicks.
function tapButton(b) {
  const activate = b.onclick;
  let touch, moved;
  b.onpointerdown = e => {
    touch = e.pointerType === 'touch' ? e : null;
    moved = false;
  };
  b.onpointermove = e => {
    if (e.pointerId === touch?.pointerId && Math.hypot(e.clientX-touch.clientX,e.clientY-touch.clientY)>12) moved = true;
  };
  b.onpointerup = e => {
    if (e.pointerId !== touch?.pointerId || moved || b.disabled) return;
    if (b.contains(document.elementFromPoint(e.clientX,e.clientY))) activate(e);
  };
  b.onclick = e => { if (!touch || !e.detail) activate(e); };
}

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
    this.stickToggle(this.pad, 'move', this.stopMove);
    this.stickToggle(this.look, 'look', this.stopLook);
    this.syncPadMode();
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

  stickToggle(pad, kind, stop) {
    const toggle = button('', kind + 'Stick', () => {
      if (!pad.hidden) stop();
      pad.hidden = !pad.hidden;
      if (kind === 'look') this.syncPadMode();
      sync();
      sound('tap');
    });
    const sync = () => {
      toggle.setAttribute('aria-expanded', !pad.hidden);
      toggle.setAttribute('aria-label', toggle.title = (pad.hidden ? 'Open ' : 'Close ') + kind + ' stick');
      toggle.replaceChildren(icon(pad.hidden ? kind + 'Stick' : 'foldStick'));
    };
    tapButton(toggle);
    toggle.id = kind + '-stick';
    toggle.className = 'stick-toggle glass';
    toggle.setAttribute('aria-controls', pad.id);
    pad.hidden = true;
    sync();
    this.root.append(toggle);
  }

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
    let turning = 0;
    const move = (x, y, arrow = false) => {
      // A side arrow steers only while the look stick is closed.
      const turn = arrow && this.look.hidden ? x : 0;
      if (turn !== turning) controls.aimPad(turn, 0);
      turning = turn;
      const scale = 62 / Math.max(1, Math.hypot(x, y));
      thumb.style.translate = (scale * x) + '% ' + (-scale * y) + '%';
      controls.movePad(turn ? 0 : x, y);
      arrows.forEach(([, , dx, dy], i) => pad.children[i].classList.toggle('pressed', dx * x + dy * y > 0));
    };
    for (const [name, dir, x, y] of arrows) {
      const arrow = button(name, dir === 'up' ? 'down' : dir, event => {
        if (event.detail || pad.classList.contains('held')) return;
        clearTimeout(this.shortStep);
        move(x, y, true);
        this.shortStep = setTimeout(() => move(0, 0), 200);
      });
      arrow.className = dir;
      arrow.direction = [x, y];
      pad.append(arrow);
    }
    pad.append(thumb);
    this.syncPadMode = () => {
      if (turning && !this.look.hidden) move(turning, 0);
      for (const side of ['left', 'right']) {
        const arrow = pad.querySelector('.' + side);
        const turn = this.look.hidden && !pad.classList.contains('dragging');
        arrow.setAttribute('aria-label', arrow.title = (turn ? 'Turn ' : 'Step ') + side);
        arrow.replaceChildren(icon(turn ? (side === 'left' ? 'yawLeft' : 'yawRight') : side));
      }
    };
    this.stopMove = this.bindStick(pad, (x, y, radius, arrow) => {
      clearTimeout(this.shortStep);
      if (arrow && this.look.hidden) return move(...arrow, true);
      const distance = Math.hypot(x, y);
      const { analog, moveSensitivity } = controls.lookSettings.sticks;
      const dead = (analog ? 6 : 12) / moveSensitivity;
      if (distance <= dead) return move(0, 0);
      if (!pad.classList.contains('dragging')) {
        pad.classList.add('dragging');
        this.syncPadMode();
      }
      if (analog) {
        const speed = Math.min(1, (distance - dead) * moveSensitivity / (radius - 6));
        return move(x * speed / distance, y * speed / distance);
      }
      // A small lateral error on a straight drag should not cause a diagonal.
      move(Math.abs(x) > distance * .46 ? Math.sign(x) : 0,
        Math.abs(y) > distance * .34 ? Math.sign(y) : 0);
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
    const pad = this.look = make('button', { id:'look-pad', type:'button', className:'glass', title:'Drag to look · Tap to jump' });
    pad.setAttribute('aria-label', 'Drag to look around, tap to jump');
    // Keyboard and assistive activation have no pointer sequence.
    pad.onclick = e => { if (!e.detail) leap(); };
    const thumb = make('span', { className:'thumb' }, icon('jump'));
    pad.append(icon('down'), icon('yawRight'), icon('down'), icon('yawLeft'), thumb);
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
      steer(x, y, press.radius, press.arrow);
    };
    const stop = () => {
      if (press && pad.hasPointerCapture(press.id)) pad.releasePointerCapture(press.id);
      press = null;
      pad.classList.remove('held');
      steer(0, 0);
      if (pad.classList.contains('dragging')) {
        pad.classList.remove('dragging');
        this.syncPadMode();
      }
    };
    pad.onpointerdown = e => {
      if (e.button || press || this.tour.controls.locked || this.tour.controls.busy()) return;
      e.preventDefault();
      const box = pad.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      // Start a central drag under the finger. Pressing the rim steers immediately.
      // Lock a deliberate arrow press until release. A center drag never
      // becomes an arrow press when the finger slides across a button.
      const arrow = !tap && this.look.hidden && e.target.closest('button')?.direction;
      const center = !arrow && Math.hypot(e.clientX - x, e.clientY - y) <= Math.min(23, box.width * .24);
      press = { id:e.pointerId, time:e.timeStamp, radius:box.width * .32, arrow,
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
    const {plan,house,ui} = this.tour;
    const floors = house.levels.filter(level => level.rooms.some(room => !room.closed))
      .sort((a,b) => a.z-b.z);
    const drawing = make('div',{id:'mini-drawing'});
    const label = make('span');
    label.setAttribute('aria-live','polite');
    const step = dir => {
      const next = dir > 0 ? floors.find(level => level.z > plan.miniLevel.z)
        : floors.findLast(level => level.z < plan.miniLevel.z);
      if (next) {
        plan.previewMini(next);
        sound('tap');
      }
    };
    const up = button('Floor above','down',() => step(1));
    const down = button('Floor below','down',() => step(-1));
    const refresh = level => {
      label.textContent = level.name;
      up.disabled = !floors.some(f => f.z > level.z);
      down.disabled = !floors.some(f => f.z < level.z);
    };
    let press;
    const toggle = button('Show floor plan','plan',() => {
      const show = !plan.mini;
      press = null;
      toggle.setAttribute('aria-pressed',show);
      toggle.title = show ? 'Hide floor plan' : 'Show floor plan';
      toggle.setAttribute('aria-label',toggle.title);
      toggle.replaceChildren(icon(show ? 'close' : 'plan'));
      box.classList.toggle('open',show);
      plan.miniMap(show ? drawing : null,show ? refresh : null);
      sound('tap');
    });
    toggle.id = 'mini-plan';
    toggle.setAttribute('aria-pressed','false');
    toggle.setAttribute('aria-controls',drawing.id);
    const box = make('div',{id:'mini-map',className:'glass'},drawing,label,up,toggle,down);
    this.root.append(box);
    for (const b of [up,toggle,down]) tapButton(b);

    const roomAt = e => plan.miniLevel?.rooms[e.target.dataset.roomIndex];
    const visit = room => {
      if (!room || room.closed || room.level !== plan.miniLevel) return;
      if (plan.jump(room)) sound('tap');
      else ui.toasts.show('No clear spot in this room.',{key:'map',sign:'plan'});
    };
    // Capture before leaving a small room. Only a stationary contact is a jump.
    drawing.onpointerdown = e => {
      if (press || e.button) return;
      press = {id:e.pointerId,x:e.clientX,y:e.clientY,room:roomAt(e)};
      drawing.setPointerCapture(e.pointerId);
    };
    drawing.onpointermove = e => {
      if (e.pointerId === press?.id && Math.hypot(e.clientX-press.x,e.clientY-press.y)>9) press.room = null;
    };
    drawing.onpointercancel = drawing.onlostpointercapture = e => {
      if (e.pointerId === press?.id) press = null;
    };
    drawing.onpointerup = e => {
      if (e.pointerId !== press?.id) return;
      const dx = e.clientX-press.x, dy = e.clientY-press.y, {room} = press;
      press = null;
      if (Math.abs(dy) >= 24 && Math.abs(dy) > Math.abs(dx)*1.2) step(-dy);
      else if (Math.hypot(dx,dy) <= 9) visit(room);
    };
    drawing.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!e.repeat) visit(roomAt(e));
    };
    drawing.onclick = e => { if (!e.detail) visit(roomAt(e)); };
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

  showHold(e,complete) {
    const {ring} = this;
    ring.classList.toggle('touch',e.pointerType !== 'mouse');
    ring.style.setProperty('--contact-x',e.clientX+'px');
    ring.style.setProperty('--contact-y',e.clientY+'px');
    ring.hidden = false;
    return setTimeout(complete,HOLD_MS);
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
    this.ring.setAttribute('aria-hidden','true');
    this.ring.style.setProperty('--hold-duration',HOLD_MS+'ms');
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
      if (!this.active && (controls.mouseLocked || controls.busy() || ui.touring ||
          ui.pack.hand || this.tour.toolbox.moving || this.pickup.active || e.ctrlKey || e.metaKey)) return;
      const hit = controls.pick(e,{glass:!this.tour.toolbox.moving});
      const target = hit?.item ?? hit?.piece;
      if (!this.active && (!target || ui.measure.nearest(e))) return;
      contacts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (contacts.size > 1) {
        cancelHold();
        pair = true;
        controls.release();
        controls.onUser?.();
        canvas.setPointerCapture(e.pointerId);
        stop(e);
        return;
      }
      if (ui.photo || ui.touring || ui.pack.hand) return;
      first = e;
      // Only a completed hold should interrupt a walk.
      if (target && !this.pickup.active && !this.tour.items.hidden) {
        ui.clearAction();
        this.holding = { target, start:performance.now(), duration:HOLD_MS };
      }
      timer = this.showHold(e,() => {
        cancelHold();
        controls.release();
        controls.stopWalk();
        pair = true;
        held = true;
        if (ui.measure.remove(e)) return;
        if (this.pickup.active) return this.pickup.end();
        if (!this.active && !ui.measuring && this.pickup.start(hit)) return;
        ui.menu.show(e,hit);
      });
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (!contacts.has(e.pointerId)) return;
      if (first && Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)>6) cancelHold();
      const before = [...contacts.values()];
      contacts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (!pair) return;
      stop(e);
      if (contacts.size === 2) {
        const travel = controls.travel;
        travel.change(before, [...contacts.values()], canvas.clientWidth, canvas.clientHeight);
        if (travel.pitch) controls.steer = false;
        if (controls.path || controls.pendingWalk) {
          if (Math.hypot(travel.side, travel.ahead) > .16) controls.stopWalk();
          else travel.side = travel.ahead = 0;
        }
      }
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

  restartItem() {
    const { tour } = this;
    return { name:'Start over', sign:'undo', act:() => {
        tour.ui.endTour();
        tour.ui.setMeasure(false);
        tour.ui.pack.select(null);
        tour.controls.stopWalk();
        tour.scare.retry();
        tour.ui.message('Back at the entrance');
      } };
  }
  rotationItems() {
    const mode = innerWidth > innerHeight ? 'portrait' : 'landscape';
    return [
      { name:'Play in ' + mode, sign:mode, act:() => this.orientation(mode) },
      ...(this.lockedOrientation ? [{ name:'Auto rotate', sign:'redo', act:() => {
        screen.orientation.unlock();
        this.lockedOrientation = false;
      } }] : [])
    ];
  }

  visitActions() {
    const { tour } = this;
    return [
      { name:'Paste blueprint', sign:'paste', act:() => tour.pasteBlueprint() },
      this.restartItem(),
      { name:isFull() ? 'Exit full screen' : 'Enter full screen', sign:isFull() ? 'small' : 'full', act:() => tour.ui.corner.full.click() },
    ];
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
      b.style.setProperty('--left', i === 5 ? .4 : Math.sin(angle));
      b.style.setProperty('--up', i === 5 ? .4 : Math.cos(angle));
      this.fan.append(b);
    });
    const trigger = this.launcher = button('Quick tools', 'tools', e => {
      if (e.detail && this.sliding) return;
      // Only a second tap on the launcher means Walk. A tool selection
      // and a cancelled swipe close the fan through reset() instead.
      if (!this.fan.hidden) {
        this.reset();
        toolbox.select('walk');
        return;
      }
      this.toggleFan(true);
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
  touchTips() {
    const { ui } = this.tour;
    return { name:'Touch tips', sign:'hand', act:() => ui.toasts.tips('visit',[
        ['walk','Tap the arrows for Move. Hold a side arrow to turn, or drag the center to step sideways.'],
        ['jump','Tap the eye for two sticks. Use Move to step and Look to turn. Tap the center of Look to jump.'],
        ['settings','Open Settings → Controls for Mobile, Desktop and Twin sticks.'],
        ['walk','Spread two fingers to move forward. Pinch to back up.'],
        ['hand','Slide two fingers sideways to step. Slide up or down to look.'],
        ['sofa','Tap a hotbar item in Quick tools. Tap a surface or drag and release to place it.'],
        ['action','Tap furniture to see its action. Tap the icon to use it. Tap a door once.'],
        ['toBar','Hold a spot to add furniture. Hold a piece and choose Move for actions, the hotbar or delete.'],
        ['plan','Swipe up or down on the minimap to preview floors. Tap a room to go there.'],
        ['ruler','Open Measure, then choose Points, Room or Sq ft.'],
        ['feedback','Tap the AI bubble in the top bar to mark feedback on this view.'],
        ['speaker','Use Sound below Main menu to mute the visit.']
      ],true) };
  }
  showMenu() {
    const { ui } = this.tour;
    this.pickup.end();
    const signs = { File: 'folder', Edit: 'pen', View: 'display', Tour: 'play', Settings: 'settings', Help: 'info' };
    const groups = ui.top.menus.map(([name, entries]) => ({ name, sign: signs[name], list: entries(ui) }));
    this.openPanel(this.menu.title || ui.top.title.textContent, [...ui.top.quick(ui), null, ...groups]);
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
    if(this.pages.length===1 && items!==this.tour.ui.top.plan)
      title.after(make('small',{className:'alpha-tag',textContent:'V'+this.tour.version+' Alpha'}));
    if(this.pages.length===1 && this.menu.querySelector('.house-portrait')) {
      const portrait=make('i',{className:'house-portrait'});
      portrait.innerHTML=houseIcon(this.tour.house.levels.length>1?'demo':'house');
      head.prepend(portrait);
    }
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
