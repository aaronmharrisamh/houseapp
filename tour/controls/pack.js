// The hotbar with nine desktop slots or ten mobile slots, and the inventory. A slot holds { kind, style, more, count }. count is a number for
// pieces from this house, and null for new pieces from the catalog, which never run out.
import { TouchPack } from './touch-pack.js';
import { GROUPS, kinds, loadModels, styleOf } from '../shared/catalog.js';
import { icon } from '../shared/icons.js';
import { sound } from '../shared/sound.js';

const HOT = 9, STORED = 27;
const same = (a, b) => a && b && a.kind === b.kind && a.style === b.style && JSON.stringify(a.more ?? null) === JSON.stringify(b.more ?? null);
const foot = v => { const inches = Math.round(v * 12); return `${Math.floor(inches / 12)}'${inches % 12}"`; };
export const sizeText = box => ['x', 'y', 'z'].map(k => foot(box[k][1] - box[k][0])).join(' x ');

export class Pack {
  constructor(tour, thumbs) {
    Object.assign(this, { tour, thumbs, slots: Array(HOT + STORED).fill(null), selected: null, group: 'Seating', styles: new Map(), carried: null, turn: null });
    const bar = this.bar = document.getElementById('hotbar'), box = this.box = document.getElementById('inventory');
    const round = (sign, title, act) => { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'round', title, onclick: act }); b.setAttribute('aria-label', title); b.append(icon(sign)); return b; };
    this.hot = HOT;
    this.touch = new TouchPack(this);
    this.views = this.slots.map((_, i) => this.makeSlot(i));
    bar.append(...this.views.slice(0, HOT), round('sofa', 'Inventory (I)', () => this.toggle()));
    box.querySelector('.store > div').append(...this.views.slice(HOT));
    this.grid = box.querySelector('.grid');
    this.search = box.querySelector('input');
    this.search.oninput = () => this.fill();
    box.querySelector('[data-ui=inventory-close]').onclick = () => this.close();
    this.place = box.querySelector('[data-ui=place-item]');
    this.grid.oncontextmenu = e => { if (this.hot === 10) e.preventDefault(); };
    this.place.onclick = () => {
      this.close();
      this.take(this.told);
    };
    this.tabs = GROUPS.map(name => { const b = document.createElement('button'); Object.assign(b, { type: 'button', onclick: () => { this.group = name; this.search.value = ''; sound('tap'); this.fill(); } }); b.dataset.group = name; return b; });
    box.querySelector('.groups').append(...this.tabs);
    this.ghost = document.getElementById('ghost');

    addEventListener('pointermove', e => { this.toInfo = this.heading(e); this.movedAt = performance.now(); this.last = [e.clientX, e.clientY]; this.drag(e); }, true);
    box.querySelector('.info').addEventListener('pointerenter', () => clearTimeout(this.later));
    addEventListener('pointerup', e => this.drop(e), true);
    addEventListener('keydown', e => this.key(e));
    this.draw();
  }

  get open() { return !this.box.hidden && !this.box.classList.contains('aside'); }

  // Reuse the first stored position as slot ten on a phone. Switching
  // layouts never rewrites the 36 positions in an existing save.
  layout(mobile) {
    const limit = mobile ? 10 : HOT;
    if (this.hot === limit) return;
    this.hot = limit;
    const tenth = this.views[HOT];
    if (mobile) this.bar.insertBefore(tenth, this.bar.lastElementChild);
    else {
      this.box.querySelector('.store > div').prepend(tenth);
      tenth.removeAttribute('aria-pressed');
    }
    this.draw();
  }

  makeSlot(index) {
    const b = document.createElement('button'), canvas = document.createElement('canvas');
    canvas.width = canvas.height = 120;
    b.type = 'button';
    b.className = 'slot';
    b.dataset.slot = index;
    b.append(canvas, document.createElement('b'));
    if (index <= HOT) { const n = document.createElement('i'); n.textContent = index + 1; b.append(n); }
    b.addEventListener('pointerdown', e => { if (e.button === 0) this.lift(e, this.slots[index], index); });
    b.addEventListener('click', e => { if (this.justDragged) return;
      if (this.hot === 10) {
        if (!this.slots[index]) return;
        if (this.open) this.close();
        this.tour.ui.mobile.toggleFan(false);
      }
      if (index < this.hot) this.select(this.selected === index ? null : index); else if (this.slots[index]) this.toHotbar(this.slots[index], index); });
    b.addEventListener('contextmenu', e => { e.preventDefault(); if (this.hot === 10) return; if (this.slots[index]) { this.set(index, null); sound('close'); } });
    b.addEventListener('pointerenter', e => { this.over = this.slots[index]; if (this.slots[index]) this.look(this.slots[index], e); });
    b.addEventListener('pointerleave', () => { this.over = null; clearTimeout(this.later); });
    b.addEventListener('focus', () => { this.over = this.slots[index]; if (this.slots[index]) this.tell(this.slots[index]); });
    return b;
  }

  // The hotbar is there only when it is useful: with the inventory, with a piece in the hand, or when a slot has a piece.
  // While the hand is full, the guide at the bottom makes room for it.
  showBar() {
    const busy = !!this.hand || !!this.carried?.started || !!this.tour.mover?.hold?.started;
    this.bar.hidden = !(busy || this.open || this.slots.slice(0, this.hot).some(Boolean));
    this.bar.parentElement.classList.toggle('busy', busy);
  }

  // ---- What is in the slots ----

  set(index, value) { this.slots[index] = value && value.count !== 0 ? value : null; this.draw(index); if (index === this.selected) this.refreshHand(); this.onChange?.(); }

  draw(only = null) {
    for (const [i, view] of this.views.entries()) {
      if (only !== null && i !== only) continue;
      const v = this.slots[i], canvas = view.firstChild, kind = v && kinds.get(v.kind);
      view.classList.toggle('full', !!v);
      if (v) this.thumbs.show(canvas, v); else { canvas.dataset.key = ''; canvas.getContext('2d').clearRect(0, 0, 120, 120); }
      view.children[1].textContent = v?.count > 1 ? v.count : '';
      view.setAttribute('aria-label', `${i < this.hot ? `Slot ${i + 1}` : `Stored ${i - HOT + 1}`}: ${v ? `${kind.name}${v.count === null ? '' : `, ${v.count}`}` : 'empty'}`);
    }
    for (const [i, view] of this.views.slice(0, this.hot).entries()) view.setAttribute('aria-pressed', i === this.selected);
    this.box.querySelector('.store .num').textContent = `${this.slots.slice(HOT).filter(Boolean).length} of ${STORED}`;
    this.showBar();
  }

  // Puts a piece from the house in a slot: this one, an equal one, or the first free one. false when all are full.
  // Reserve the whole group before removing any of it from the room.
  reserve(family) {
    const row = this.slots.slice(0,this.hot);
    for (const item of family) {
      const value = { kind:item.kind.id, style:item.style, more:item.more, count:1 };
      let slot = row.findIndex(v => same(v,value) && v.count !== null);
      if (slot < 0) slot = row.findIndex(v => !v);
      if (slot < 0) return null;
      row[slot] = { ...value, count:(row[slot]?.count ?? 0)+1 };
    }
    return row;
  }

  store(value, index = null) {
    if (this.hot === 10) {
      const hot = this.slots.slice(0, this.hot);
      let at = hot.findIndex(v => same(v, value) && v.count !== null);
      if (at < 0) at = hot.findIndex(v => !v);
      if (at < 0) return false;
      this.set(at, { ...value, count: (hot[at]?.count ?? 0) + (value.count ?? 1) });
      return true;
    }
    const fits = i => !this.slots[i] || same(this.slots[i], value) && this.slots[i].count !== null;
    let at = index !== null && fits(index) ? index : this.slots.findIndex(s => same(s, value) && s.count !== null);
    if (at < 0) at = this.slots.findIndex((s, i) => !s && i >= HOT);
    if (at < 0) at = this.slots.findIndex(s => !s);
    if (at < 0) return false;
    this.set(at, { ...value, count: (this.slots[at]?.count ?? 0) + (value.count ?? 1) });
    return true;
  }
  toHotbar(value, from = null, index = null) {
    const at = index ?? (this.slots.slice(0, this.hot).findIndex(s => !s) + 1 || (this.selected ?? 0) + 1) - 1, old = this.slots[at];
    if (from === at) return;
    if (this.hot === 10 && from === null && old?.count != null)
      return this.tour.ui.message('Move the stored piece to an empty slot first.');
    this.set(at, { ...value });
    if (from !== null) this.set(from, old);
    sound('put');
  }

  // ---- The piece in the hand ----

  select(index) {
    if (index === this.selected && index !== null) index = null;
    this.selected = index;
    this.draw();
    sound(index === null ? 'close' : 'tap');
    this.tour.ui?.choose(null);
    this.refreshHand();
  }
  refreshHand() { const v = this.selected === null ? null : this.slots[this.selected]; if (v) this.take(v); else this.letGo(); }

  // Shows a piece at the pointer in the house. A click then puts it down.
  async take(value) {
    this.letGo();
    const token = this.token = {}, kind = kinds.get(value.kind), { items, mover, controls, walker, house } = this.tour;
    const mobile = this.tour.ui.mobile;
    const placement = mobile?.active && !this.touch.drag && this.selected !== null;
    if (placement) mobile.beginPlacement(value,kind);
    try {
      if (kind.model) await loadModels([kind.model.file]);
    } catch (error) {
      if (!placement) throw error;
      if (token === this.token) {
        this.select(null);
        this.tour.ui.message('Could not load this piece.',true);
      }
      return;
    }
    if (token !== this.token) return;
    const hit = controls.pointer.inside ? controls.pick() : null, z = house.levelAt(walker.z).z, at = hit ? [hit.feet[0], hit.feet[1], kind.on === 'floor' ? z : hit.feet[2]] : [walker.x, walker.y, z];
    const item = items.add({ ...value, at, turn: this.turn ?? Math.round(-controls.yaw / 90) * 90 }, true);
    item.preview = true;
    this.hand = { item, value };
    const hold = mover.take(item, { feet: [...item.at] });
    Object.assign(hold, { started: true, preview: true, slide: 0, grip: 0 });
    item.group.visible = false;               // until the pointer is over the house
    if (placement) mobile.showPlacement();
    this.showBar();
  }
  letGo() {
    this.tour.ui?.mobile?.endPlacement();
    this.token = null;
    if (!this.hand) return;
    const { item } = this.hand, { mover, items } = this.tour;
    this.turn = mover.hold?.want ?? this.turn;
    this.hand = null;
    mover.hold = null;
    items.busy = false;
    items.remove(item, true);
    items.dirty.delete(item.room);
    this.showBar();
  }
  // Puts the piece in the hand down. again keeps a next one in the hand.
  put(again = true) {
    const { mover, items, ui } = this.tour, { hand } = this;
    if (!hand || !mover.hold) return null;
    if (!mover.hold.good || !hand.item.group.visible) { sound('no'); return null; }
    this.turn = mover.hold.want;
    const { item } = hand;
    this.hand = null;
    item.preview = false;
    delete mover.hold.preview;
    mover.drop();
    sound('put');
    if (ui.mobile?.placing) {
      // Update the finite stack before the single history snapshot is taken.
      const slot = this.selected, value = this.slots[slot];
      this.selected = null;
      if (value?.count != null) this.slots[slot] = value.count > 1 ? {...value,count:value.count-1} : null;
      ui.mobile.endPlacement();
      this.draw(slot);
    }
    ui.onPlaced?.(item);
    this.showBar();
    if (again && this.selected !== null) {
      const v = this.slots[this.selected];
      if (v && v.count !== null) this.set(this.selected, { ...v, count: v.count - 1 }); else this.refreshHand();
    }
    return item;
  }

  // ---- Dragging between the slots and the house ----

  lift(e, value, from) {
    if (!value) return;
    if (e.pointerType === 'touch' && this.hot === 10) return this.touch.start(e, value, from);
    e.preventDefault();
    this.carried = { value: { ...value }, from, x: e.clientX, y: e.clientY, started: false };
  }
  slotAt(x, y) { return document.elementFromPoint(x, y)?.closest?.('[data-slot]') ?? null; }
  mark(view) { if (this.marked !== view) { this.marked?.classList.remove('over'); view?.classList.add('over'); this.marked = view; } }
  moveGhost(x, y, value) { if (this.ghost.hidden || this.ghost.dataset.key === undefined || this.ghostOf !== value) { this.ghostOf = value; this.thumbs.show(this.ghost, value); } this.ghost.hidden = false; this.ghost.style.transform = `translate(${x}px, ${y}px)`; }

  drag(e) {
    const c = this.carried;
    if (!c) return;
    if (!c.started && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 6) return;
    if (!c.started) { c.started = true; if (this.selected !== null) { this.selected = null; this.letGo(); this.draw(); } this.showBar(); }
    const over = document.elementFromPoint(e.clientX, e.clientY), inHouse = over === this.tour.canvas || this.box.classList.contains('aside') && !over?.closest('#hotbar, #plan');
    this.mark(inHouse ? null : this.slotAt(e.clientX, e.clientY));
    if (inHouse && !c.live) { c.live = true; this.box.classList.add('aside'); this.ghost.hidden = true; this.take({ ...c.value }); }
    else if (!inHouse && c.live && over?.closest('#hotbar')) { c.live = false; this.letGo(); this.box.classList.remove('aside'); }
    if (!c.live) this.moveGhost(e.clientX, e.clientY, c.value);
  }

  drop(e) {
    const c = this.carried;
    if (!c) return;
    this.carried = null;
    this.ghost.hidden = true;
    this.mark(null);
    if (!c.started) return;
    this.justDragged = true;
    setTimeout(() => { this.justDragged = false; this.showBar(); }, 0);
    if (c.live) {
      const item = this.put(false);
      if (item && c.from !== null && c.value.count !== null) this.set(c.from, { ...c.value, count: c.value.count - 1 });
      this.letGo();
      this.close(true);
      return;
    }
    const view = this.slotAt(e.clientX, e.clientY);
    if (!view) return;
    const to = +view.dataset.slot;
    if (to === c.from) return;
    if (c.from !== null && same(this.slots[to], c.value) && this.slots[to].count !== null && c.value.count !== null) { this.set(to, { ...c.value, count: this.slots[to].count + c.value.count }); this.set(c.from, null); }
    else { const old = this.slots[to]; this.set(to, c.value); if (c.from !== null) this.set(c.from, old); }
    sound('put');
  }

  // A piece from the house is over the slots. Returns true when it is there, and then the picture replaces it.
  hover(item, x, y) {
    const view = this.slotAt(x, y), here = !!document.elementFromPoint(x, y)?.closest?.('#hotbar, #inventory:not(.aside)');
    this.mark(view);
    if (here) this.moveGhost(x, y, this.ghostValue?.of === item ? this.ghostValue : (this.ghostValue = { of: item, kind: item.kind.id, style: item.style, more: item.more })); else this.ghost.hidden = true;
    return here ? { slot: view ? +view.dataset.slot : null } : null;
  }

  // ---- The inventory ----

  toggle() { if (this.open) this.close(); else this.show(); }
  show() {
    this.select(null);
    this.box.hidden = false;
    this.box.classList.remove('aside');
    this.tour.controls.lock(false);
    this.tour.controls.keys.clear();
    this.tour.ui.endTour();
    sound('open');
    this.fill();
    if (!this.tour.ui.mobile?.active) this.search.focus({ preventScroll: true });
    this.tour.toolbox.sync();
  }
  close(quiet = false) { if (this.box.hidden) return; this.box.hidden = true; this.box.classList.remove('aside'); this.thumbs.forget(); this.draw(); if (!quiet) sound('close'); this.tour.canvas.focus({ preventScroll: true }); this.tour.toolbox.sync(); }

  valueOf(kind) { return { kind: kind.id, style: this.styles.get(kind.id) ?? styleOf(kind), count: null }; }

  fill() {
    clearTimeout(this.later);
    const words = this.search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), all = [...kinds.values()].filter(k => !k.localShape);
    for (const b of this.tabs) { const n = all.filter(k => k.group === b.dataset.group).length; b.replaceChildren(b.dataset.group, Object.assign(document.createElement('span'), { textContent: n })); b.hidden = !n; b.setAttribute('aria-pressed', !words.length && b.dataset.group === this.group); }
    const list = words.length ? all.filter(k => words.every(w => `${k.name} ${k.group} ${Object.keys(k.styles).join(' ')}`.toLowerCase().includes(w))) : all.filter(k => k.group === this.group);
    this.grid.replaceChildren(...list.map(kind => {
      const b = document.createElement('button'), canvas = document.createElement('canvas');
      canvas.width = canvas.height = 120;
      Object.assign(b, { type: 'button', className: 'slot full', title: kind.name });
      b.dataset.kind = kind.id;
      b.setAttribute('aria-label', kind.name);
      b.append(canvas);
      this.thumbs.show(canvas, this.valueOf(kind));
      b.addEventListener('pointerdown', e => { if (e.button === 0) { this.tell(this.valueOf(kind)); this.lift(e, this.valueOf(kind), null); } });
      b.addEventListener('dblclick', () => { if (!this.tour.ui.mobile?.active) this.toHotbar(this.valueOf(kind)); });
      b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.toHotbar(this.valueOf(kind)); } });
      b.addEventListener('pointerenter', e => { this.over = this.valueOf(kind); this.look(this.over, e); });
      b.addEventListener('pointerleave', () => { this.over = null; clearTimeout(this.later); });
      b.addEventListener('focus', () => { this.over = this.valueOf(kind); this.tell(this.over); });
      return b;
    }));
    if (!list.length) this.grid.append(Object.assign(document.createElement('p'), { className: 'none', textContent: words.length ? 'No furniture has this name.' : 'Drop a .glb model or a .json furniture file on the page to add your own furniture.' }));
    this.place.hidden = !list.length;
    if (list.length && !list.some(k => k.id === this.told?.kind)) this.tell(this.valueOf(list[0]));
  }

  // The pointer comes to a piece. On the way to the style buttons it also goes over other pieces, and they wait a
  // moment. Without this, the styles of the first piece are gone before the pointer is there.
  look(value, e) {
    clearTimeout(this.later);
    if (!this.heading(e)) return this.tell(value);
    // While the pointer still goes there, the piece waits longer. When the pointer stops, it was for this piece.
    const wait = () => { this.later = setTimeout(() => (this.toInfo && performance.now() - this.movedAt < 200 ? wait() : this.tell(value)), 300); };
    wait();
  }
  // True when the last movement of the pointer goes to the name and the styles.
  heading(e) {
    if (this.box.hidden) return false;
    const to = this.box.querySelector('.info').getBoundingClientRect(), [x, y] = this.last ?? [e.clientX, e.clientY], dx = e.clientX - x, at = y + (e.clientY - y) * (to.left - x) / dx;
    return dx > 0 && at > to.top && at < to.bottom;
  }

  // The name, the size and the styles of a piece.
  tell(value) {
    const kind = kinds.get(value.kind), info = this.box.querySelector('.info');
    if (!kind) return;
    const fresh = this.told?.kind !== value.kind;
    this.told = value;
    const canvas = info.querySelector('canvas');
    if (canvas.width !== 320) canvas.width = canvas.height = 320;
    this.thumbs.show(canvas, value);
    info.querySelector('h3').textContent = kind.name;
    const shape = this.tour.shapeBox(value);
    const help = this.tour.ui.mobile?.active ? 'Drag to a slot or tap Place.' : 'Drag it into the house or to a slot.';
    info.querySelector('p').textContent = (shape ? sizeText(shape) + '. ' : '') + help;
    if (fresh) info.scrollTop = 0;
    if (!fresh && info.querySelector(`[data-style="${CSS.escape(value.style)}"][aria-pressed=true]`)) return;
    const names = Object.keys(kind.styles);
    info.querySelector('.styles').replaceChildren(...(names.length < 2 ? [] : names.map(name => {
      const b = document.createElement('button');
      Object.assign(b, { type: 'button', className: 'pill', textContent: name });
      b.dataset.style = name;
      b.setAttribute('aria-pressed', name === styleOf(kind, value.style));
      b.onclick = () => { this.styles.set(kind.id, name); sound('tap'); const v = this.valueOf(kind), cell = this.grid.querySelector(`[data-kind="${kind.id}"] canvas`); if (cell) this.thumbs.show(cell, v); this.tell(v); };
      return b;
    })));
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !this.tour.ui || !document.documentElement.dataset.ready) return;
    const typing = e.target.closest?.('input, textarea');
    if (e.key === 'Escape') { if (this.open) { this.close(); e.stopImmediatePropagation(); } else if (this.selected !== null) { this.select(null); e.stopImmediatePropagation(); } return; }
    if (typing) return;
    if (e.code === 'KeyI' && !e.repeat) { e.preventDefault(); return this.toggle(); }
    const digit = this.hot === 10 && e.code === 'Digit0' ? 10 : /^Digit([1-9])$/.exec(e.code)?.[1];
    if (!digit || e.repeat) return;
    // Over a piece in the inventory, a number puts it in that slot, as in Minecraft.
    if (!this.open && !this.slots[digit - 1]) return;
    if (this.open && this.over) { const from = this.slots.indexOf(this.over); return this.toHotbar(this.over, from < 0 ? null : from, digit - 1); }
    this.select(digit - 1);
  }
}
