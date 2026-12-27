// The menu of a short right click. On furniture: turn, styles, copy, cut, paste, delete and store. On a wall, a floor
// or a ceiling: paste and the finishes of that part of the room.
import { kinds } from '../shared/catalog.js';
import { icon } from '../shared/icons.js';
import { sizeText } from './pack.js';
import { CHOICES, NAMES } from '../navigation/rooms.js';
import { sound } from '../shared/sound.js';
import { menuLine } from './topmenu.js';

const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

// The next position of a thing with parts that move, as [its command, its value].
export function nextOf(item) {
  const { key, steps } = item.kind.moves, now = item.more?.[key] ?? Object.values(item.kind.styles)[0][key] ?? steps[0][1];
  return steps[(steps.findIndex(s => s[1] === now) + 1) % steps.length];
}

export class ContextMenu {
  constructor(tour) {
    this.tour = tour;
    this.box = make('section', { className: 'panel', id: 'context', hidden: true });
    this.box.setAttribute('role', 'menu');
    document.body.append(this.box);
    addEventListener('pointerdown', e => { if (!this.box.hidden && !this.box.contains(e.target)) this.close(); }, true);
    addEventListener('keydown', e => this.key(e), true);
    this.box.addEventListener('contextmenu', e => e.preventDefault());
  }
  get open() { return !this.box.hidden; }

  // Opens for the thing below the pointer.
  show(e) {
    const { ui, controls } = this.tour;
    if (ui.photo || ui.measuring) return;
    if (ui.pack.hand) { ui.pack.select(null); ui.pack.letGo(); return; }
    const hit = controls.pick();
    if (!hit&&!this.tour.pasteHouse) return;
    const { x, y } = controls.mouseLocked ? { x: innerWidth / 2, y: innerHeight / 2 } : controls.pointer;
    controls.lock(false);
    this.hit = hit;
    if (!hit) this.box.replaceChildren(make('div',{className:'commands'}));
    else if (hit.item) this.forItem(hit.item); else if (hit.door) this.forDoor(hit.door); else this.forSurface(hit);
    if(this.tour.pasteHouse)this.box.querySelector('.commands')?.append(this.line('Paste house','paste','Ctrl V',this.tour.pasteHouse));
    this.openAt(x, y);
  }
  openAt(x, y) {
    this.box.hidden = false;
    // The size without the movement of the animation
    const { offsetWidth: wide, offsetHeight: high } = this.box, room = Math.max(high + 16, document.getElementById('stack').getBoundingClientRect().top - 8);
    this.box.style.left = `${Math.max(8, Math.min(x + 6, innerWidth - wide - 8))}px`;
    this.box.style.top = `${Math.max(8, Math.min(y - 10, room - high))}px`;
    sound('open');
  }
  close() { if (this.box.hidden) return; this.box.hidden = true; this.tour.canvas.focus({ preventScroll: true }); if (!this.tour.toolbox.moving) this.tour.ui.choose(null); }

  line(name, sign, keys, act, danger = false) { return menuLine({ name, sign, keys, danger, act: () => { this.close(); act(); } }); }

  showTool(name, entries, x, y) {
    const rows = entries.map(entry => menuLine({ ...entry, act: () => { this.close(); entry.act(); } }));
    this.box.replaceChildren(make('h2', { textContent: name }), make('div', { className: 'commands' }, ...rows));
    this.openAt(x, y);
    rows[0].focus({ preventScroll: true });
  }

  forItem(item) {
    const { tour, box } = this, { actions, ui, items } = tour, { kind } = item;
    ui.choose(item);
    const value = make('output', { textContent: `${Math.round(item.turn)}°` }), slider = make('input', { type: 'range', min: 0, max: 359, value: Math.round(item.turn) });
    slider.setAttribute('aria-label', 'Turn');
    slider.oninput = () => { value.textContent = `${slider.value}°`; actions.turnTo(item, +slider.value, false); };
    slider.onchange = () => actions.turnTo(item, +slider.value, true);
    const by = d => { actions.turnTo(item, item.turn + d, true); slider.value = Math.round(item.turn); value.textContent = `${Math.round(item.turn)}°`; };
    const step = (sign, d) => { const b = make('button', { type: 'button', className: 'round', title: `Turn ${Math.abs(d)} degrees to the ${sign.slice(5)}`, onclick: () => { sound('tap'); by(d); } }, icon(sign)); b.setAttribute('aria-label', b.title); return b; };
    const names = Object.keys(kind.styles), styles = make('div', { className: 'choices' });
    if (names.length > 1) for (const name of names) {
      const canvas = make('canvas', { width: 120, height: 120 }), b = make('button', { type: 'button', className: 'slot full', title: name }, canvas, make('small', { textContent: name }));
      b.setAttribute('aria-pressed', name === item.style);
      ui.pack.thumbs.show(canvas, { kind: kind.id, style: name, more: item.more });
      b.onclick = () => { for (const o of styles.children) o.setAttribute('aria-pressed', o === b); actions.restyle(item, name); };
      styles.append(b);
    }
    box.replaceChildren(make('h2', { textContent: kind.name }), make('p', { className: 'num', textContent: sizeText(item.shape.box) }),
      make('div', { className: 'turn' }, step('turn-left', 45), slider, value, step('turn-right', -45)),
      ...(names.length > 1 ? [make('h3', { textContent: 'Styles' }), styles] : []),
      make('div', { className: 'commands' }, ...(kind.moves ? kind.moves.steps.filter(s => s[1] !== (item.more?.[kind.moves.key] ?? Object.values(kind.styles)[0][kind.moves.key])).map(s => this.line(s[0], 'right', '', () => actions.next(item, s))) : []), this.line('Copy', 'copy', 'Ctrl C', () => actions.copy(item)), this.line('Cut', 'cut', 'Ctrl X', () => actions.cut(item)), ...(actions.clip ? [this.line('Paste', 'paste', 'Ctrl V', () => actions.paste(this.hit))] : []), this.line('Put in the inventory', 'store', '', () => ui.putAway(item)), make('div', { className: 'gap' }), this.line('Delete', 'trash', 'Del', () => actions.remove(item), true)));
    if (items.hidden) box.hidden = true;
  }

  // A polaroid of the album
  showPhoto(photo, x, y) {
    const { album } = this.tour.ui, { photos } = album, line = (...a) => this.line(...a);
    this.box.replaceChildren(make('h2', { textContent: photo.room }), make('p', { className: 'num', textContent: `${new Date(photo.time).toLocaleString([], { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${photo.width} x ${photo.height}` }),
      make('div', { className: 'commands' }, line('Open', 'full', 'Click', () => album.show(photo)), line('Copy', 'copy', '', () => album.copy(photo)), line('Share', 'share', '', () => album.share(photo)), line('Save', 'save', '', () => album.save(photo)), ...(photo.spot ? [line('Put on the pile', 'store', '', () => album.toPile(photo))] : []),
        make('div', { className: 'gap' }), line('Delete', 'trash', '', () => album.remove([photo]), true), ...(photos.length > 1 ? [line(`Delete all ${photos.length} photos`, 'trash', '', () => album.remove([...photos]), true)] : [])));
    this.openAt(x, y);
  }

  forDoor(door) {
    const { doors, house, ui } = this.tour, names = door.rooms.map(id => house.room(id)?.name ?? 'Outside'), title = door.closet ? door.closet.name : door.locked ? 'Closed door' : 'Door';
    this.box.replaceChildren(make('h2', { textContent: title }), make('p', { className: 'num', textContent: door.locked ? 'The room behind it is not in the listing' : door.closet ? names.find(n => n !== 'Outside') : names.join(' and ') }),
      make('div', { className: 'commands' }, ...(door.locked ? [] : [this.line(door.want ? 'Close' : 'Open', 'right', 'Click', () => ui.operate(door))]), this.line('Open all doors', 'right', '', () => doors.all(1)), this.line('Close all doors', 'right', '', () => doors.all(0))));
  }

  forSurface(hit) {
    const { tour, box } = this, { actions, rooms, house } = tour, place = rooms.of(hit.material), list = place && CHOICES[place.part], swatches = make('div', { className: 'choices swatches' });
    if (list) for (const name of list) {
      const m = tour.materials.of(name), c = m.userData.light.albedo, b = make('button', { type: 'button', className: 'slot', title: NAMES[name] }, make('span'), make('small', { textContent: NAMES[name] }));
      // The mean color of the finish, as the eye sees it.
      b.firstChild.style.background = `rgb(${c.map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join()})`;
      b.setAttribute('aria-pressed', rooms.now(place.room, place.part) === name);
      b.onclick = () => { for (const o of swatches.children) o.setAttribute('aria-pressed', o === b); actions.setFinish(place.room, place.part, name); };
      swatches.append(b);
    }
    const title = place ? `${house.room(place.room).name}: ${place.part}` : 'House';
    box.replaceChildren(make('h2', { textContent: title }), ...(list ? [make('h3', { textContent: 'Finish' }), swatches] : []), make('div', { className: 'commands' }, ...(actions.clip ? [this.line(`Paste ${(kinds.get(actions.clip.kind)?.name ?? '').toLowerCase()}`, 'paste', 'Ctrl V', () => actions.paste(hit))] : []), this.line('Inventory', 'sofa', 'I', () => tour.ui.pack.show())));
  }

  key(e) {
    if (this.box.hidden) return;
    if (e.key === 'Escape') { this.close(); e.stopImmediatePropagation(); e.preventDefault(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const all = [...this.box.querySelectorAll('button')], i = all.indexOf(document.activeElement); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus(); e.stopImmediatePropagation(); e.preventDefault(); }
  }
}

// ---- What the menu and the keys do ----

export class Actions {
  constructor(tour) {
    this.tour = tour;
    this.clip = null;
    addEventListener('keydown', e => this.key(e));
    // Let the library inspect clipboard files and house text before pasting
    // a piece of furniture. Some browsers send no paste for an empty clipboard.
    addEventListener('paste', () => clearTimeout(this.pendingPaste), true);
    addEventListener('paste', e => {
      if (!this.clip || e.defaultPrevented || this.typing(e)) return;
      e.preventDefault();
      this.paste();
    });
  }

  typing(e) {
    const { ui } = this.tour;
    return e.target.closest?.('input, textarea, [contenteditable]') || document.querySelector('dialog[open]') ||
      ui?.welcoming || ui?.pack.open || !document.documentElement.dataset.ready;
  }
  value(item) { return { kind: item.kind.id, style: item.style, more: item.more, turn: item.turn }; }
  done(name) { sound(name); this.tour.commit(); }

  copy(item) { this.clip = this.value(item); sound('tap'); this.tour.ui.message(`${item.kind.name} copied`); }
  cut(item) { this.clip = this.value(item); this.tour.items.remove(item); this.done('close'); }
  remove(item) { this.tour.items.remove(item); this.done('close'); }

  // At the pointer when the place is free. If it is not, the piece goes in the hand.
  async paste(hit = this.tour.controls.pick()) {
    const { clip, tour } = this, { items, mover, ui } = tour;
    if (!clip) return;
    const kind = kinds.get(clip.kind), { kind: id, style, more, turn } = clip;
    if (hit && kind.on === 'floor') {
      const item = items.add({ kind: id, style, more, turn, at: [hit.feet[0], hit.feet[1], tour.house.levelAt(hit.feet[2] - 0.3).z] }, true), place = mover.settle(item, item.at[0], item.at[1], turn);
      if (place.good) { items.free(item); items.move(item, place.at, place.turn); items.changed(); ui.choose(item); return this.done('put'); }
      items.remove(item, true);
    }
    ui.pack.turn = turn;
    await ui.pack.take({ kind: id, style, more });
    ui.message(`Click to put the ${kind.name.toLowerCase()} down`);
  }

  // The things on a table turn with it. A wall piece stays flat on its wall.
  turnTo(item, turn, final) {
    const { items, mover } = this.tour;
    if (item.kind.on === 'wall') return;
    items.free(item);
    let at = item.at, to = ((turn % 360) + 360) % 360;
    if (item.kind.on === 'floor' && final) { const place = mover.settle(item, at[0], at[1], to, new Set(items.family(item))); if (place.good && Math.abs(((place.turn - to + 540) % 360) - 180) < 0.5) at = place.at; }
    items.move(item, at, to);
    if (final) { items.changed(); this.tour.commit(); }
  }

  // The next position of a thing with parts that move.
  next(item, step = nextOf(item)) {
    const { items, light } = this.tour, { key } = item.kind.moves;
    items.restyle(item, item.style, { ...item.more, [key]: step[1] });
    light.shadows();
    this.done('open');
  }

  async restyle(item, style) { this.tour.items.restyle(item, style); this.done('tap'); }

  setFinish(room, part, name) {
    const { rooms, light, items } = this.tour, first = rooms.places.find(p => p.room === room && p.part === part)?.first;
    if (rooms.set(room, part, name === first ? null : name, light.tracer.surfaces)) items.changed();
    this.done('tap');
  }

  key(e) {
    const { tour } = this, { ui, items } = tour;
    if (this.typing(e)) return;
    const item = (ui.chosen && !ui.chosen.gone ? ui.chosen : null) ?? ui.hover, ctrl = e.ctrlKey || e.metaKey, code = e.code;
    const act = work => { e.preventDefault(); work(); };
    if (ctrl && code === 'KeyZ') return act(() => tour.undo(e.shiftKey ? 1 : -1));
    if (ctrl && code === 'KeyY') return act(() => tour.undo(1));
    if (ctrl && code === 'KeyV' && this.clip) {
      clearTimeout(this.pendingPaste);
      this.pendingPaste = setTimeout(() => this.paste(), 120);
      return;
    }
    if (!item || items.hidden || tour.mover.hold) return;
    if (ctrl && code === 'KeyC') return act(() => this.copy(item));
    if (ctrl && code === 'KeyX') return act(() => this.cut(item));
    if (!ctrl && (code === 'Delete' || code === 'Backspace')) return act(() => this.remove(item));
    if (!ctrl && code === 'KeyR') return act(() => { this.turnTo(item, item.turn + (e.shiftKey ? 45 : -45), true); sound('tap'); });
  }
}
