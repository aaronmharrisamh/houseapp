// The controls panel, the guided tour, the measure tool, the listing photos and the facts of each room.
// "photo" in this file is a photo of the listing. The photos that a person takes are in album.js.
import { Album } from './album.js';
import { Corner, setFull } from './corner.js';
import { Guide, Lens } from './guide.js';
import { icon } from '../shared/icons.js';
import { FOOT, toWorld } from '../shared/kit.js';
import { Pack, sizeText } from './pack.js';
import { Actions, ContextMenu, nextOf } from './menu.js';
import { Marker } from '../navigation/marker.js';
import { sound } from '../shared/sound.js';
import { TopMenu } from './topmenu.js';
import { Toasts } from './toasts.js';
import { Thumbs } from './thumbs.js';
import { Toolbox } from './toolbox.js';

const feet = inches => `${Math.floor(inches / 12)}'${inches % 12}"`;
const REST = 200;               // milliseconds: the pointer rests this long on a thing before it lights up
const $ = name => document.querySelector(`[data-ui=${name}]`);
const label = (name, text, sign = null) => $(name).replaceChildren(...(sign ? [icon(sign)] : []), Object.assign(document.createElement('span'), { textContent: text }));

// Change only the rendered pose. Preserve the swing, timers and clearance from the walker.
function setPhotoDoors({ doors, light }, openDoors) {
  for (const door of doors.list) {
    doors.turn(openDoors ? {
      part: openDoors.includes(door.id) ? 1 : 0,
      leaves: door.leaves.map(leaf => ({ ...leaf, give: 0 }))
    } : door);
  }
  doors.version++;
  light.shadows();
}

// Fit the camera to the photograph in both the tour and the side-by-side checks.
export function alignPhoto(tour, view) {
  const { camera, canvas, house } = tour;
  if (view.openDoors) setPhotoDoors(tour, view.openDoors);
  const { width = 1280, height = 853, center, lens, x, y, eye, yaw, pitch = 0 } = view;
  const level = house.levels.find(l => l.id === view.level);
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(w / width, h / height);
  if (!scale) return;
  const left = (w - width * scale) / 2, top = (h - height * scale) / 2;
  camera.position.copy(toWorld(x, y, level.z + eye));
  camera.rotation.set(pitch * Math.PI / 180, -yaw * Math.PI / 180, 0, 'YXZ');
  camera.fov = 2 * Math.atan(height / (2 * lens)) * 180 / Math.PI;
  camera.aspect = width / height;
  camera.setViewOffset(width, height, width / 2 - center[0] - left / scale, height / 2 - center[1] - top / scale, w / scale, h / scale);
  return { width: `${width * scale}px`, height: `${height * scale}px`, left: `${left}px`, top: `${top}px` };
}

export class Interface {
  constructor(tour) {
    this.tour = tour;
    const { controls } = tour;
    try { tour.walker.ghost = localStorage.getItem('houseapp-ghost') !== 'off'; } catch { /* a private window */ }
    this.toasts = new Toasts();
    this.album = new Album(tour);                  // first, because its large view gets the keys before the rest of the page
    $('begin-tour').onclick = () => { this.close(); this.startTour(0); };
    $('begin-walk').onclick = () => this.close();
    this.pack = new Pack(tour, new Thumbs(tour.renderer, tour.scene, tour.light, tour.materials));
    this.pack.onChange = () => tour.commit();
    this.onChange = this.onPlaced = () => tour.commit();
    tour.actions = new Actions(tour);
    this.menu = new ContextMenu(tour);
    controls.onMenu = e => this.menu.show(e);
    this.top = new TopMenu(tour);
    tour.toolbox = new Toolbox(tour);
    this.corner = new Corner(tour);
    this.guide = new Guide(tour);
    this.lens = new Lens(tour);
    this.marker = new Marker(tour.scene, tour.camera, tour.light.gain, tour.picker);
    controls.onInput = () => this.guide.update();
    controls.onLock = on => { $('cross').hidden = !on; };

    // Furniture
    this.furniture = true;
    this.measuring = false;

    // Guided tour
    $('tour-back').onclick = () => this.goStop(Math.max(0, this.stop - 1));
    $('tour-next').onclick = () => (this.stop + 1 < this.stops.length ? this.goStop(this.stop + 1) : this.endTour());
    $('tour-pause').onclick = () => this.pause(!this.paused);
    $('tour-end').onclick = () => this.endTour();
    controls.onUser = () => { if (this.touring && !this.paused) this.pause(true); };
    controls.busy = () => this.welcoming || this.mobile?.busy || this.top.at !== null || this.menu.open || this.album.open || this.pack.open || this.photo;
    controls.onArrive = () => { if (this.touring && this.state === 'walk') this.arrive(); };

    // Measure
    $('measure-end').onclick = () => this.setMeasure(false);
    controls.onClick = (e, grab) => {
      if (this.measureClick(e)) return;
      if (this.pack.hand) {
        if (e.pointerType === 'touch') {
          // A tap can begin and end between frames, without a hover preview.
          tour.mover.follow();
          this.pack.hand.item.group.visible = true;
        }
        return this.pack.put();
      }
      if (grab) { sound('tap'); return this.click(grab.item); }
      this.choose(null);
      this.point();
      if (this.thing) return this.operate(this.thing);
      if (controls.goBelow(e)) { sound('go'); this.guide.update(); }
    };
    controls.onPress = e => this.press(e);
    // The wheel turns the piece in the hand. Without a piece, it changes the field of view.
    controls.onWheel = e => { if (!tour.mover.hold) return false; tour.mover.turn(e.deltaY > 0 ? 15 : -15); return true; };

    // Listing photo
    $('photo-back').disabled = $('photo-next').disabled = tour.house.views.length < 2;
    $('photo-end').onclick = () => this.closePhoto();
    $('photo-mix').oninput = e => this.mix(+e.target.value);
    $('photo-back').onclick = () => this.stepPhoto(-1);
    $('photo-next').onclick = () => this.stepPhoto(1);

    addEventListener('keydown', e => {
      if (tour.mover.hold && (e.code === 'KeyQ' || e.code === 'KeyE')) return tour.mover.turn(e.code === 'KeyQ' ? 15 : -15);
      if (e.key !== 'Escape') return;
      if (tour.mover.hold && !this.pack.hand) { tour.controls.grab = null; this.pack.ghost.hidden = true; return this.dropped(tour.mover.drop(true)); }
      if (this.photo) this.closePhoto();
      else if (this.touring) this.endTour();
      else if (this.chosen && tour.toolbox.moving) this.choose(null);
      else if (tour.toolbox.chosen !== 'walk') tour.toolbox.select('walk');
      else if (document.fullscreenElement) setFull(false);
    });
  }

  get stops() { return this.tour.house.tour; }
  welcome() { this.endTour(); $('card').hidden = $('shade').hidden = false; $('begin-tour').focus({ preventScroll: true }); }
  close() { if ($('card').hidden) return; $('card').hidden = $('shade').hidden = true; sound('open'); this.tour.canvas.focus({ preventScroll: true }); }
  get welcoming() { return !$('card').hidden; }

  setFurniture(show) {
    if (show !== this.furniture && !this.tour.changing && !this.tour.library?.shown)
      this.toasts.show(show ? 'Furniture shown' : 'Furniture hidden', { key: 'furniture', sign: 'sofa' });
    this.furniture = show;
    this.tour.showFurniture(show);
    this.tour.library?.rememberFurniture(show);
    if (!show) this.pack.select(null);
  }

  toggleGhost() {
    const { controls, walker } = this.tour;
    controls.stopWalk();
    walker.ghost = !walker.ghost;
    this.toasts.show(walker.ghost ? 'Furniture collisions off' : 'Furniture collisions on', { key: 'collisions', sign: 'walk' });
    try { localStorage.setItem('houseapp-ghost', walker.ghost ? 'on' : 'off'); } catch { /* a private window */ }
  }

  // ---- Furniture ----

  // The left button on a piece of furniture with the Move tool: a drag slides it, and a click chooses it.
  press() {
    const { controls, mover, tour } = { ...this.tour, tour: this.tour };
    if (!tour.toolbox.moving || this.measuring || this.photo || this.pack.hand) return null;
    const hit = controls.pick();
    if (!hit?.item) return null;
    const grab = { item: hit.item, started: false, drag: e => {
        if (!grab.started) { grab.started = true; this.endTour(); this.choose(null); mover.take(hit.item, hit).started = true; this.pack.showBar(); sound('tap'); }
        // Over the slots, the piece leaves the house.
        const over = this.tour.controls.mouseLocked ? null : this.pack.hover(hit.item, e.clientX, e.clientY);
        grab.over = over;
        for (const one of mover.hold?.family ?? []) one.group.visible = !over;
      }, drop: () => {
        const { over } = grab;
        this.pack.ghost.hidden = true;
        this.pack.mark(null);
        for (const one of mover.hold?.family ?? []) one.group.visible = true;
        if (over) { mover.drop(true); if (this.putAway(hit.item, over.slot)) return this.dropped(null); }
        this.dropped(over ? null : mover.drop());
      } };
    return grab;
  }
  // Puts an item in a slot, and the things on it in the stored slots. The house keeps them when all slots are full.
  putAway(item, slot = null) {
    const { items } = this.tour, family = items.family(item);
    for (const one of family) {
      if (!this.pack.store({ kind: one.kind.id, style: one.style, more: one.more, count: 1 }, one === item ? slot : null)) { sound('no'); return false; }
      items.remove(one, true);
    }
    items.changed();
    sound('put');
    this.onChange?.();
    return true;
  }
  click(item) { this.choose(item); if (item.kind.moves) this.operate(item); }
  // A click opens or closes a door. A thing with parts that move, for example a shutter, goes to its next position.
  operate(thing) {
    if (this.touring) return;
    this.pointKey = '';
    if (!thing.door) return this.tour.actions.next(thing);
    if (this.tour.doors.toggle(thing) === 'locked') this.message('This room is locked.');
  }
  dropped(change) { this.pack.showBar(); this.onChange?.(change); }
  choose(item) { this.chosen = item?.gone ? null : item; }

  message(text, bad = false) {
    if (bad) sound('no');
    return this.toasts.show(text, { kind: bad ? 'error' : 'info' });
  }

  // The line above the hotbar: the name and the size of a piece, and what a person can do with it.
  hintFor() {
    if (this.menu.open) return null;                 // the menu has the name and the size
    const { mover, controls } = this.tour, { hand } = this.pack, hold = mover.hold;
    if (hand && this.mobile?.active) return [hand.item.kind.name, 'Tap to place · Walk cancels'];
    if (hand) return [hand.item.kind.name, hold?.good === false ? 'It cannot stand here' : 'Click to put it down   Q E turn'];
    if (hold?.started) return [hold.item.kind.name, hold.good ? 'Q E or wheel turn   Esc back' : 'It cannot stand here'];
    const item = (this.hover !== this.chosen && this.hover) || this.chosen || (this.thing && !this.thing.door && performance.now() - this.thingAt > REST ? this.thing : null);
    if (item && !this.touring) return [item.kind.name, item.kind.moves ? `Click: ${nextOf(item)[0].toLowerCase()}` : sizeText(item.shape.box)];
    return controls.mouseLocked ? ['Mouse look', 'F or Esc ends it'] : null;
  }

  // The items with an outline, and its color: blue for a piece in the hand and for the chosen one, red where it cannot stand, white below the pointer.
  marked() {
    const { mover, controls, items } = this.tour;
    if (this.chosen?.gone) this.chosen = null;
    if (this.pack.hand || mover.hold?.started) this.hover = this.thing = this.spot = null;
    if (this.pack.hand) { const { item } = this.pack.hand; item.group.visible = controls.mouseLocked || controls.pointer.inside; return { items: item.group.visible ? [item] : [], color: mover.hold?.good ? '#8fdcff' : '#ff5a4d' }; }
    if (mover.hold?.started) return { items: items.family(mover.hold.item), color: mover.hold.good ? '#8fdcff' : '#ff5a4d' };
    this.point();
    if (this.hover && this.hover !== this.chosen) return { items: [this.hover], color: '#e9f6ff' };
    if (this.chosen) return { items: [this.chosen], color: '#8fdcff' };
    // A thing that a click operates lights up a little when the pointer rests on it.
    const late = this.thing && !this.thing.locked ? performance.now() - this.thingAt - REST : 0;
    return late > 0 ? { items: this.thing.leaves ?? [this.thing], color: '#ffffff', strength: Math.min(1, late / 180), fill: 0.12 } : { items: [], color: '#ffffff' };
  }

  // ---- Guided tour ----

  nearestStop() {
    const { x, y, z } = this.tour.walker;
    let best = 0, near = Infinity;
    this.stops.forEach((s, i) => { const d = Math.hypot(s.at[0] - x, s.at[1] - y) + Math.abs(s.at[2] - z) * 3; if (d < near) { near = d; best = i; } });
    return near < 12 ? best : 0;
  }

  startTour(index) {
    this.closePhoto();
    this.setMeasure(false);
    this.touring = true;
    this.pause(false);
    $('caption').hidden = false;
    this.goStop(index, true);
  }

  // Walks to a stop. If it is far away on a different route, the walk still goes through the house.
  goStop(index, jump = false) {
    const { controls, walker } = this.tour, stop = this.stops[index];
    this.stop = index;
    this.pause(false);
    $('caption-title').textContent = stop.title;
    $('caption-count').textContent = `${index + 1} of ${this.stops.length}`;
    $('caption-text').textContent = stop.text;
    label('tour-next', index + 1 < this.stops.length ? 'Next' : 'Finish');
    const place = walker.freeNear(...stop.at, 3) ?? stop.at;
    this.state = 'walk';
    if (jump || !controls.walkTo(place, 7)) {
      walker.place(...place);
      controls.settle();
      controls.yaw = stop.yaw;
      controls.path = null;
      this.arrive();
    }
  }

  arrive() {
    this.state = 'look';
    this.time = 0;
    this.from = this.tour.controls.yaw;
  }

  pause(on) {
    this.paused = on;
    label('tour-pause', on ? 'Continue' : 'Pause', on ? 'play' : 'pause');
    const { controls } = this.tour;
    if (on) { this.rest = controls.path; if (controls.path) controls.path = null; }
    else if (this.rest && this.touring) { this.rest = null; this.goStop(this.stop); }
  }

  endTour() {
    if (!this.touring) return;
    this.touring = false;
    this.rest = null;
    this.tour.controls.path = null;
    $('caption').hidden = true;
  }

  step(seconds, meter) {
    this.pack.thumbs.work();
    meter?.mark('Item thumbnails');
    const words = this.hintFor(), key = words?.join('|') ?? '';
    if (key !== this.hintKey) {
      this.hintKey = key;
      $('hint').hidden = !words;
      if (words) $('hint').replaceChildren(...[['em', words[0]], ['small', words[1]]].filter(w => w[1]).map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
    }
    if (this.touring && !this.paused && this.state === 'look') {
      // Turn to the view, then look a little to each side.
      const { controls } = this.tour, stop = this.stops[this.stop];
      this.time += seconds;
      const turn = ((stop.yaw - this.from) % 360 + 540) % 360 - 180, f = Math.min(1, this.time / 1.4), ease = f * f * (3 - 2 * f);
      const sway = this.time > 1.4 ? Math.sin((this.time - 1.4) * 0.62) * 20 : 0;
      controls.yaw = this.from + turn * ease + sway;
      controls.pitch += (-5 - controls.pitch) * Math.min(1, seconds * 2);
      if (this.time > 11.5) (this.stop + 1 < this.stops.length ? this.goStop(this.stop + 1) : this.endTour());
    }
    this.lens.step();
    this.facts();
    this.drawMeasure();
  }

  // ---- What is below the pointer ----

  // hover is a piece of furniture for the Move tool, thing is something that a click operates, and spot is the free
  // place on the floor where a click goes. The search is only necessary when the pointer or the view moves.
  point() {
    const { tour } = this, { controls: c, walker: w, items, toolbox } = tour, now = performance.now();
    const pressed = c.button !== undefined && c.button !== null, free = (c.pointer.inside || c.mouseLocked) && !pressed && !c.locked && !this.pack.open && !this.pack.hand && !this.menu.open && !this.welcoming && !this.measuring && !this.photo && !this.touring && tour.light.tracer.fixed;
    if (!free) { this.hover = this.thing = this.spot = null; this.pointKey = ''; tour.canvas.style.cursor = c.button === 1 || c.grab?.started ? 'grabbing' : ''; return; }
    const key = `${c.mouseLocked ? '' : `${c.pointer.x} ${c.pointer.y}`} ${c.yaw.toFixed(3)} ${c.pitch.toFixed(3)} ${w.x.toFixed(3)} ${w.y.toFixed(3)} ${c.eye} ${c.zoom} ${items.version} ${tour.doors.version} ${toolbox.now} ${tour.scare.closing}`;
    if (key !== this.pointKey) {
      this.pointKey = key; this.spotAt = now; this.spotDone = true; this.spot = null;
      const { moving } = toolbox, hit = c.pick(c.pointer, { glass: !moving }), thing = tour.scare.doorBelow ?? hit?.door ?? (!moving && hit?.item?.kind.moves ? hit.item : null);
      this.hover = moving ? hit?.item ?? null : null;
      if (thing !== this.thing) { this.thing = thing; this.thingAt = now; }
      tour.canvas.style.cursor = this.hover ? 'grab' : thing?.locked ? 'not-allowed' : thing ? 'pointer' : '';
      if (hit && !this.hover && !thing) { const [x, y, up] = hit.feet, z = w.ground(x, y, up + 0.3); if (z !== null && !w.touch(x, y, z)) this.spot = [x, y, z]; else this.spotDone = false; }
    }
    // For a wall or a piece of furniture, the search for the floor in front of it takes longer. It waits until the pointer rests.
    if (!this.spotDone && now - this.spotAt > 90) { this.spotDone = true; this.spot = c.placeBelow(); }
  }

  // ---- Facts and estimated marks ----

  facts() {
    const { walker, house, plan } = this.tour, room = plan.room;
    let size = '', note = '';
    if (room && !room.closed) {
      const [w, d] = room.printed ?? [];
      size = w && d ? `${w} by ${d}` : w ? `${w} wide` : '';
      if (room.listedSize) size = 'Listing estimate ' + room.listedSize.join(' × ') + ' ft';
      note = room.ceilingNote ?? (`Ceiling: about ${room.ceilingHeight ?? room.level.ceiling} feet (estimated)`);
    }
    const door = house.unknownDoors.find(o => Math.abs(o.z - walker.z) < 1 && Math.hypot(o.x - walker.x, o.y - walker.y) < 5);
    if (door) note = 'The listing does not show the room behind this door.';
    if (size !== this.sizeText) { this.sizeText = size; $('size').textContent = size; }
    if (note !== this.noteText) { this.noteText = note; $('note').textContent = note; }
  }

  // ---- Measure ----

  setMeasure(on) { const { toolbox } = this.tour; if (on !== this.measuring) toolbox.select(on ? 'measure' : 'walk'); }
  // The toolbox calls this.
  measureMode(on) {
    if (on) { this.endTour(); this.closePhoto(); }
    this.measuring = on;
    this.points = [];
    $('measure-bar').hidden = !on;
    $('distance').hidden = true;
    $('lines').toggleAttribute('hidden', !on);
    this.tour.canvas.classList.toggle('measuring', on);
    this.say();
  }

  say() {
    const [a, b] = this.points;
    this.distance = b ? Math.round(a.distanceTo(b) / FOOT * 12) : null;
    $('measure-text').textContent = b ? `${feet(this.distance)}. Click to start a new measurement.` : a ? 'Click the second point.' : 'Click the first point.';
  }

  measureClick(e) {
    if (!this.measuring) return false;
    const hit = this.tour.controls.pick(e, { glass: true });
    if (hit) {
      if (this.points.length === 2) this.points = [];
      this.points.push(hit.point.clone());
      this.say();
    }
    return true;
  }

  drawMeasure() {
    if (!this.measuring) return;
    const { camera, canvas, controls } = this.tour, w = canvas.clientWidth, h = canvas.clientHeight;
    let end = this.points[1];
    if (this.points.length === 1 && controls.pointer.inside) end = controls.pick(controls.pointer, { glass: true })?.point;
    const screen = p => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, v.z < 1]; };
    const line = $('line'), tag = $('distance'), a = this.points[0] && screen(this.points[0]), b = end && screen(end);
    for (const [dot, p] of [[$('dot-a'), a], [$('dot-b'), b]]) { dot.toggleAttribute('hidden', !p?.[2]); if (p) { dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]); } }
    const show = a?.[2] && b?.[2];
    line.toggleAttribute('hidden', !show);
    tag.hidden = !show;
    if (!show) return;
    for (const [k, v] of Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] })) line.setAttribute(k, v);
    tag.textContent = feet(Math.round(this.points[0].distanceTo(end) / FOOT * 12));
    tag.style.transform = `translate(${(a[0] + b[0]) / 2}px, ${(a[1] + b[1]) / 2}px) translate(-50%, -130%)`;
  }

  // ---- Listing photo ----

  openPhoto(view = null) {
    const { house, walker, controls } = this.tour;
    if (!house.views.length) return;
    if (!view) {
      // The photo of this room whose camera looks most nearly where the person looks.
      const level = house.levelAt(walker.z), turn = v => Math.abs(((v.yaw - controls.yaw) % 360 + 540) % 360 - 180);
      const score = v => (v.level === level.id ? 0 : 500) + Math.hypot(v.x - walker.x, v.y - walker.y) * 12 + turn(v) * 0.5 + (house.roomAt(level, v.x, v.y) === this.tour.plan.room ? 0 : 60);
      view = [...house.views].sort((a, b) => score(a) - score(b))[0];
    }
    this.endTour();
    this.setMeasure(false);
    const level = house.levels.find(l => l.id === view.level);
    this.before ??= { x: walker.x, y: walker.y, z: walker.z, yaw: controls.yaw, pitch: controls.pitch };
    this.restoreDoors();
    this.photo = view;
    controls.locked = true;
    controls.path = null;
    walker.place(view.x, view.y, level.z);
    controls.yaw = view.yaw;
    $('picture').src = house.photoURL(view.photo);
    const label = String(view.photo).replace(/^0+(?=\d)/, '');
    $('photo-text').textContent = $('picture').alt = `Listing photo ${label}: ${view.room}${view.estimated ? ' (estimated view)' : ''}`;
    $('photo-bar').hidden = false;
    $('picture').hidden = false;
    this.mix(+$('photo-mix').value);
    this.placePhoto();
  }

  stepPhoto(by) {
    const list = this.tour.house.views;
    if (list.length) this.openPhoto(list[(list.indexOf(this.photo) + by + list.length) % list.length]);
  }

  // The camera gets the place and the lens of the photographer. The photo covers the same part of the screen.
  placePhoto() {
    if (this.photo) Object.assign($('picture').style, alignPhoto(this.tour, this.photo));
  }

  mix(percent) { $('picture').style.clipPath = `inset(0 0 0 ${100 - percent}%)`; }

  restoreDoors() {
    if (this.photo?.openDoors) setPhotoDoors(this.tour);
  }

  closePhoto() {
    if (!this.photo) return;
    const { walker, controls, camera } = this.tour, b = this.before;
    this.restoreDoors();
    this.photo = this.before = null;
    controls.locked = false;
    walker.place(b.x, b.y, b.z);
    controls.yaw = b.yaw;
    controls.pitch = b.pitch;
    controls.settle();
    camera.clearViewOffset();
    this.tour.resize();
    $('photo-bar').hidden = true;
    $('picture').hidden = true;
  }
}
