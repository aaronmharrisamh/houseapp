// The photos. The Photo tool takes a picture of the view. The picture is a polaroid: it develops, and it goes to the pile
// at the upper left. The pile opens like a hand of cards below the pointer. A person can drag a polaroid to any place,
// and near the pile it goes back into the pile. A click shows the photo large, with commands to copy, share and save it.
import { icon } from '../shared/icons.js';
import { keep } from '../shared/keep.js';
import { play } from '../shared/sound.js';

const LIMIT = 60;                                          // photos
const LEFT = 86, TOP = 16;                                 // pixels: the pile, beside the tools
const WIDE = 134, EDGE = 8, FOOT = 45, FILM = WIDE - EDGE * 2, HIGH = EDGE + FILM + FOOT;       // pixels: a polaroid
const SMALL = 384;                                         // pixels of the picture on a polaroid. The photo itself is as large as the view.
const JOIN = 118;                                          // a polaroid that a person drops this near to the pile joins it
const PEEK = [[0, 0, -3], [8, 3, 6], [-6, 6, -9], [9, -3, 11], [-9, 1, 4]];      // the polaroids of the pile below the top one: x, y and turn

const SHUTTER = [{ noise: 3400, to: 1900, long: 0.022, loud: 0.17, q: 1.1 }, { noise: 1500, to: 650, at: 0.062, long: 0.035, loud: 0.14 }, { tone: 172, to: 226, at: 0.17, long: 0.5, loud: 0.011, wave: 'sawtooth', rise: 0.05 }, { noise: 1250, at: 0.17, long: 0.5, loud: 0.012, rise: 0.06 }];
const LIFT = [{ noise: 3000, to: 1700, long: 0.07, loud: 0.02, rise: 0.012 }], LAY = [{ noise: 850, to: 330, long: 0.07, loud: 0.06 }, { tone: 150, to: 84, long: 0.06, loud: 0.035 }];
const GROW = [{ noise: 480, to: 1250, long: 0.24, loud: 0.02, rise: 0.07 }], SHRINK = [{ noise: 1100, to: 420, long: 0.22, loud: 0.018, rise: 0.05 }], FALL = [{ noise: 1300, to: 240, long: 0.3, loud: 0.035, rise: 0.02 }];

const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = time => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = time => new Date(time).toLocaleDateString([], { month: 'long', day: 'numeric' });
const fileName = p => { const d = new Date(p.time), two = v => String(v).padStart(2, '0'); return `houseapp-${p.room.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`; };

// Makes a file of a picture. A worker does it, so that the view does not stop. small is the size of a square picture that
// it sends first, and png is for the clipboard.
const lab = { count: 0, open: new Map(), worker: null };
async function labWork({ id, bitmap, small, png }, send) {
  const { width, height } = bitmap, whole = new OffscreenCanvas(width, height), side = Math.min(width, height);
  whole.getContext('2d').drawImage(bitmap, 0, 0);
  if (small) {
    const part = new OffscreenCanvas(small, small), g = part.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, small, small);
    send({ id, small: await part.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) });
  }
  send({ id, file: await whole.convertToBlob(png ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.95 }) });
}
function toFile(bitmap, { small = 0, png = false, onSmall = null } = {}) {
  const id = ++lab.count, answer = m => { const one = lab.open.get(m.id); if (m.small) one.onSmall(m.small); else { lab.open.delete(m.id); one.done(m.file); } };
  if (lab.worker === null) try {
    lab.worker = new Worker(URL.createObjectURL(new Blob([`const work = ${labWork}; onmessage = e => work(e.data, m => postMessage(m));`], { type: 'text/javascript' })));
    lab.worker.onmessage = e => answer(e.data);
    // Without the worker, the page does the work itself.
    lab.worker.onerror = () => { lab.worker = false; for (const one of lab.open.values()) one.stop(new Error('The photo file cannot be made.')); lab.open.clear(); };
  } catch { lab.worker = false; }
  return new Promise((done, stop) => {
    lab.open.set(id, { done, stop, onSmall });
    if (lab.worker) lab.worker.postMessage({ id, bitmap, small, png }, [bitmap]); else labWork({ id, bitmap, small, png }, answer).catch(stop);
  });
}

// Moves numbers to a goal like a soft spring. A new goal takes over at once, with the speed of that moment.
class Spring {
  constructor(draw) { Object.assign(this, { draw, now: null, speed: {}, frame: 0, end: null }); }
  stop() { cancelAnimationFrame(this.frame); this.end?.(); this.end = null; }
  put(values) { this.stop(); this.now = { ...values }; this.speed = {}; this.draw(this.now); }
  go(goal, stiff = 235, damp = 27) {
    this.stop();
    if (calm()) { this.put(goal); return Promise.resolve(); }
    return new Promise(done => {
      this.end = done;
      let last = performance.now();
      const step = now => {
        const seconds = Math.min(0.12, Math.max(0, now - last) / 1000), parts = Math.max(1, Math.ceil(seconds / 0.004));
        last = now;
        let moving = false;
        for (const key of Object.keys(goal)) {
          let v = this.now[key], s = this.speed[key] ?? 0;
          for (let i = 0; i < parts; i++) { s += ((goal[key] - v) * stiff - s * damp) * seconds / parts; v += s * seconds / parts; }
          if (Math.abs(goal[key] - v) > 0.12 || Math.abs(s) > 3) moving = true; else { v = goal[key]; s = 0; }
          this.now[key] = v; this.speed[key] = s;
        }
        this.draw(this.now);
        if (moving) this.frame = requestAnimationFrame(step); else { this.end = null; done(); }
      };
      this.frame = requestAnimationFrame(step);
    });
  }
}

export class Album {
  constructor(tour) {
    Object.assign(this, { tour, photos: [], grab: null, spread: false, top: 1000, shown: null, gone: null, later: 0 });
    this.box = make('div', { id: 'album' });
    this.box.setAttribute('role', 'group');
    this.box.setAttribute('aria-label', 'Photos');
    this.light = make('div', { id: 'flash', hidden: true });
    this.again = make('button', { type: 'button', className: 'pill', textContent: 'Undo', onclick: () => this.undo() });
    document.body.append(this.box, this.light);
    addEventListener('pointermove', e => { this.move(e); this.watch(e); });
    addEventListener('pointerup', e => this.drop(e));
    addEventListener('pointercancel', e => this.drop(e, true));
    addEventListener('resize', () => { this.arrange(); if (this.shown) this.spring.go(this.fit(this.shown)); });
    addEventListener('keydown', e => this.key(e), true);
  }

  // ---- Take a photo ----

  async take() {
    const { tour } = this, { ui, walker, plan } = tour;
    if (this.photos.length >= LIMIT) return ui.message(`There are ${LIMIT} photos. Delete some of them first`, true);
    if (tour.shutter || tour.changing) return;
    const picture = await new Promise(done => { tour.shutter = done; }), photo = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, time: Date.now(), room: plan.room?.name ?? (walker.y < 0 ? 'Front of the home' : walker.z > 5 ? 'Balcony' : 'Deck'), width: picture.width, height: picture.height, spot: null };
    this.flash();
    play(SHUTTER);
    this.setShown(true);
    this.photos.push(photo);
    this.frame(photo, true);
    this.arrange();
    this.fly(photo);
    if (!this.view) this.build();
    photo.blob = await toFile(picture, { small: SMALL, onSmall: file => { photo.small = file; this.develop(photo); } });
    this.remember(photo);
    if (ui.mobile?.active && this.photos.includes(photo)) {
      const action = make('button', { type: 'button', className: 'pill', textContent: 'View' });
      const close = ui.toasts.show('Photo taken', { key: 'photo', sign: 'polaroid', action });
      action.onclick = () => { close(); if (this.photos.includes(photo)) this.show(photo); };
    }
    return photo;
  }
  flash() {
    this.light.hidden = false;
    this.light.animate([{ opacity: calm() ? 0.25 : 0.82 }, { opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.2,.6,.4,1)' }).finished.then(() => { this.light.hidden = true; }, () => {});
  }

  // ---- A polaroid ----

  frame(photo, fresh = false) {
    const image = make('img', { alt: '', draggable: false }), box = make('button', { type: 'button', className: 'print' }, make('span', { className: 'film' }, image), make('b', { textContent: photo.room }), make('small', { textContent: clock(photo.time) }));
    box.setAttribute('aria-label', `Photo: ${photo.room}, ${clock(photo.time)}`);
    box.addEventListener('pointerdown', e => this.press(e, photo));
    box.addEventListener('click', e => { if (!e.detail) this.show(photo); });          // Enter
    box.addEventListener('contextmenu', e => { e.preventDefault(); this.collapse(); this.tour.ui.menu.showPhoto(photo, e.clientX, e.clientY); });
    Object.assign(photo, { box, image, now: { x: LEFT, y: TOP, turn: 0 } });
    box.classList.toggle('fresh', fresh);
    this.box.append(box);
    if (!fresh) this.develop(photo);
  }
  // The picture comes to the film.
  develop(photo) {
    photo.image.src = photo.url = URL.createObjectURL(photo.small);
    if (photo.box.classList.contains('fresh')) { photo.box.classList.add('develops'); setTimeout(() => photo.box.classList.remove('fresh', 'develops'), 3600); }
  }
  put(photo, x, y, turn, scale = 1) {
    photo.now = { x, y, turn };
    photo.box.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(2)}deg) scale(${scale})`;
  }
  // A new polaroid comes up in the middle, a person can look at it for a moment, and then it goes to its place.
  fly(photo) {
    if (calm()) return;
    const x = (innerWidth - WIDE) / 2, y = (innerHeight - HIGH) / 2, big = clamp(innerHeight / 430, 1.5, 2.6), at = (dy, turn, scale) => `translate3d(${x}px, ${y + dy}px, 0) rotate(${turn}deg) scale(${scale})`;
    photo.box.style.zIndex = 900;
    photo.box.classList.add('flies');
    photo.box.animate([
      { transform: at(innerHeight * 0.16, -1, big * 0.9), opacity: 0, easing: 'cubic-bezier(.15,.75,.3,1)' },
      { transform: at(0, -2.5, big), opacity: 1, offset: 0.26, easing: 'linear' },
      { transform: at(-5, -2, big), opacity: 1, offset: 0.56, easing: 'cubic-bezier(.55,0,.18,1)' },
      { transform: photo.box.style.transform, opacity: 1 },
    ], { duration: 1750 }).finished.then(() => { photo.box.classList.remove('flies'); play(LAY); this.arrange(); }, () => {});
  }

  // ---- The pile ----

  get pile() { return this.photos.filter(p => !p.spot); }
  // Puts each polaroid at its place: the pile, the open pile, or the place where a person left it.
  arrange() {
    const { pile } = this, n = pile.length, room = clamp(innerWidth / 2 - 130 - LEFT, WIDE * 2, 1040), step = n > 1 ? Math.min(WIDE + 10, (room - WIDE) / (n - 1)) : 0;
    this.reach = [LEFT - 12, TOP - 12, LEFT + WIDE + 14 + (this.spread ? step * (n - 1) : 0), TOP + HIGH + (this.spread ? 26 : 16)];
    pile.forEach((p, i) => {
      if (this.grab?.photo === p && this.grab.moved) return;
      const back = n - 1 - i, [x, y, turn] = PEEK[back % PEEK.length];          // back is 0 for the newest photo, which is on top
      if (this.spread) this.put(p, LEFT + back * step, TOP + 4 + Math.abs(turn) * 0.5, turn * 0.32);
      else this.put(p, LEFT + x, TOP + y, turn);
      if (!p.box.classList.contains('flies')) p.box.style.zIndex = i + 1;
      p.box.classList.toggle('under', !this.spread && back >= PEEK.length);
    });
    for (const p of this.photos) if (p.spot && !(this.grab?.photo === p && this.grab.moved)) { this.put(p, clamp(p.spot[0], 6, innerWidth - WIDE - 6), clamp(p.spot[1], 6, innerHeight - HIGH - 6), p.spot[2]); p.box.classList.remove('under'); }
  }
  // The pile opens when the pointer rests on it, and it closes when the pointer goes away.
  watch(e) {
    if (!this.reach || this.grab || this.shown || this.pile.length < 2 || this.tour.ui.menu.open) return;
    const [x0, y0, x1, y1] = this.reach, here = !e.buttons && !this.box.hidden && e.clientX > x0 && e.clientX < x1 && e.clientY > y0 && e.clientY < y1 && (this.spread || this.box.contains(e.target));
    if (here === this.wanted) return;
    this.wanted = here;
    clearTimeout(this.later);
    if (here !== this.spread) this.later = setTimeout(() => { this.spread = here; if (here) play(LIFT); this.arrange(); }, here ? 130 : 280);
  }
  collapse() { clearTimeout(this.later); this.wanted = false; if (this.spread) { this.spread = false; this.arrange(); } }
  setShown(on) { this.box.hidden = !on; }
  get visible() { return !this.box.hidden; }

  // ---- Drag ----

  press(e, photo) {
    if (e.button !== 0 || !e.isPrimary || photo.box.classList.contains('flies')) return;
    const { x, y, turn } = photo.now;
    this.grab = { photo, pointer: e.pointerId, dx: e.clientX - x, dy: e.clientY - y, from: [e.clientX, e.clientY], moved: false, x, y, turn, fast: [0, 0], at: performance.now() };
    photo.box.setPointerCapture(e.pointerId);
  }
  move(e) {
    const g = this.grab;
    if (!g || e.pointerId !== g.pointer) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.from[0], e.clientY - g.from[1]) < 5) return;
      g.moved = true;
      g.photo.box.classList.add('held');
      g.photo.box.style.zIndex = ++this.top;
      play(LIFT);
      this.collapse();
      this.arrange();
      const swing = () => { if (this.grab !== g) return; g.turn += (clamp(g.fast[0] * 13, -19, 19) - g.turn) * 0.15; g.fast[0] *= 0.93; g.fast[1] *= 0.93; this.put(g.photo, g.x, g.y, g.turn, 1.08); requestAnimationFrame(swing); };
      swing();
    }
    const now = performance.now(), x = e.clientX - g.dx, y = e.clientY - g.dy, ms = Math.max(1, now - g.at);
    g.fast = [g.fast[0] * 0.65 + (x - g.x) / ms * 0.35, g.fast[1] * 0.65 + (y - g.y) / ms * 0.35];
    Object.assign(g, { x, y, at: now });
  }
  drop(e, cancel = false) {
    const g = this.grab;
    if (!g || e.pointerId !== g.pointer) return;
    this.grab = null;
    const { photo } = g;
    if (!g.moved) { if (!cancel) this.show(photo); return; }
    // It glides a little in the direction of the hand.
    const rest = performance.now() - g.at > 90, x = g.x + (rest ? 0 : g.fast[0] * 105), y = g.y + (rest ? 0 : g.fast[1] * 105), near = Math.hypot(x - LEFT, y - TOP) < JOIN;
    photo.box.classList.remove('held');
    photo.spot = near ? null : [clamp(x, 6, innerWidth - WIDE - 6), clamp(y, 6, innerHeight - HIGH - 6), clamp(g.turn * 0.6, -9, 9)];
    // A photo that comes back lies on top of the pile.
    if (near) { this.photos.splice(this.photos.indexOf(photo), 1); this.photos.push(photo); photo.order = Date.now(); }
    this.arrange();
    setTimeout(() => play(LAY), 90);
    this.remember(photo);
  }

  // ---- The large view ----

  build() {
    const button = (sign, name, act, words = null) => { const b = make('button', { type: 'button', className: words ? 'pill' : 'round glass', title: name, onclick: act }, icon(sign), ...(words ? [make('span', { textContent: words })] : [])); b.setAttribute('aria-label', name); return b; };
    this.film = make('img', { alt: '', draggable: false });
    this.print = make('figure', { className: 'print' }, make('span', { className: 'film' }, this.film), make('b'), make('small'));
    this.commands = { copy: button('copy', 'Copy (Ctrl C)', () => this.copy(this.shown), 'Copy'), share: button('share', 'Share', () => this.share(this.shown), 'Share'), save: button('save', 'Save (Ctrl S)', () => this.save(this.shown), 'Save'), trash: button('trash', 'Delete (Del)', () => this.remove([this.shown]), 'Delete') };
    this.count = make('output', { className: 'num' });
    this.older = button('left', 'Previous photo (left arrow)', () => this.next(-1)); this.newer = button('right', 'Next photo (right arrow)', () => this.next(1));
    this.older.classList.add('older'); this.newer.classList.add('newer');
    const close = button('close', 'Close (Esc)', () => this.close());
    close.classList.add('close');
    this.view = make('section', { id: 'large', hidden: true, tabIndex: -1 }, make('div', { className: 'dark' }), this.print, this.older, this.newer, close, make('div', { className: 'commands glass' }, this.count, ...Object.values(this.commands)));
    this.view.setAttribute('role', 'dialog');
    this.view.setAttribute('aria-modal', 'true');
    this.view.setAttribute('aria-label', 'Photo');
    this.view.addEventListener('pointerdown', e => { if (e.target === this.view || e.target.className === 'dark') this.close(); });
    document.body.append(this.view);
    this.spring = new Spring(v => {
      const { style } = this.print;
      style.width = `${v.w + v.edge * 2}px`;
      style.height = `${v.h + v.edge + v.foot}px`;
      style.fontSize = `${v.font}px`;
      style.setProperty('--edge', `${v.edge}px`);
      style.setProperty('--foot', `${v.foot}px`);
      style.transform = `translate(${v.x - v.w / 2 - v.edge}px, ${v.y - (v.h + v.edge + v.foot) / 2}px) rotate(${v.turn}deg)`;
    });
  }
  // The polaroid as numbers: the middle, the size of the film, the white edges, the size of the letters and the turn.
  card(photo) { const { x, y, turn } = photo.now; return { x: x + WIDE / 2, y: y + HIGH / 2, w: FILM, h: FILM, edge: EDGE, foot: FOOT, font: 13, turn }; }
  fit(photo) {
    const edge = clamp(innerWidth * 0.011, 10, 20), foot = clamp(innerHeight * 0.075, 48, 78), k = Math.min((innerWidth - Math.min(190, innerWidth * 0.16) - edge * 2) / photo.width, (innerHeight - 122 - edge - foot) / photo.height, 1.7);
    return { x: innerWidth / 2, y: (innerHeight - 62) / 2 + 4, w: photo.width * k, h: photo.height * k, edge, foot, font: clamp(foot * 0.31, 15, 23), turn: 0 };
  }
  get open() { return !!this.shown; }

  // Shows a photo large. The small polaroid grows to the middle, and the rest of its picture comes in from the sides.
  show(photo) {
    if (this.shown || !photo.blob) return;
    if (!this.view) this.build();
    const from = this.card(photo);
    this.tour.ui.endTour();
    this.collapse();
    this.shown = photo;
    this.fill(photo);
    this.view.hidden = false;
    this.view.classList.remove('leaves');
    // The rest of the page does nothing while the photo is large.
    for (const e of document.body.children) if (e !== this.view && e !== this.tour.ui.toasts.box && e !== this.light) e.inert = true;
    this.view.focus({ preventScroll: true });
    photo.box.style.visibility = 'hidden';
    play(GROW);
    this.spring.put(from);
    this.spring.go(this.fit(photo));
  }
  fill(photo) {
    const [, words, time] = this.print.children, n = this.photos.length;
    URL.revokeObjectURL(this.film.src);
    this.film.src = URL.createObjectURL(photo.blob);
    this.film.alt = `Photo of ${photo.room}`;
    this.film.style.backgroundImage = `url(${photo.url})`;                   // until the large picture is ready
    words.textContent = photo.room;
    time.textContent = `${day(photo.time)}, ${clock(photo.time)}`;
    this.count.textContent = n > 1 ? `${this.photos.indexOf(photo) + 1} of ${n}` : '';
    this.count.hidden = this.older.hidden = this.newer.hidden = n < 2;
    for (const b of Object.values(this.commands)) b.normal?.();
  }
  // Goes to the photo before or after this one. The last photo comes before the first one.
  next(by, leave = [{ opacity: 1, translate: '0' }, { opacity: 0, translate: `${-by * 70}px` }]) {
    if (!this.shown || this.turning || this.photos.length < 1) return;
    const old = this.shown, n = this.photos.length, now = this.photos[((this.photos.indexOf(old) + by) % n + n) % n];
    this.shown = now;
    now.box.style.visibility = 'hidden';
    this.turning = this.print.animate(leave, { duration: calm() ? 1 : 150, easing: 'ease-in', fill: 'forwards' });
    this.turning.finished.then(() => {
      if (old !== now && this.photos.includes(old)) old.box.style.visibility = '';
      this.fill(now);
      this.spring.put(this.fit(now));
      this.turning.cancel();
      this.turning = null;
      if (this.shown) this.print.animate([{ opacity: 0, translate: `${(by || 1) * 70}px` }, { opacity: 1, translate: '0' }], { duration: calm() ? 1 : 240, easing: 'cubic-bezier(.15,.8,.3,1)' });
    }, () => {});
    play(LIFT);
  }
  // The page works again.
  leave() {
    this.shown = null;
    this.view.classList.add('leaves');
    for (const e of document.body.children) e.inert = false;
    this.tour.canvas.focus({ preventScroll: true });
  }
  // The photo goes back to its place.
  async close() {
    if (this.turning) await this.turning.finished.catch(() => {});
    const photo = this.shown;
    if (!photo) return;
    this.leave();
    play(SHRINK);
    this.arrange();
    await this.spring.go(this.card(photo), 300, 33);
    photo.box.style.visibility = '';
    if (!this.shown) { this.view.hidden = true; this.film.style.backgroundImage = ''; }
  }

  // ---- What a person does with a photo ----

  // Says on the button that it is done, or in a message when the button is not there.
  done(name, words) {
    const b = this.shown && this.commands[name];
    if (!b) return this.tour.ui.message(`The photo is ${words.toLowerCase()}`);
    const [sign, text] = b.children, old = b.old ??= [sign, text.textContent];
    b.normal?.();
    b.replaceChildren(icon('check'), make('span', { textContent: words }));
    b.classList.add('done');
    b.normal = () => { clearTimeout(b.later); b.replaceChildren(old[0], make('span', { textContent: old[1] })); b.classList.remove('done'); b.normal = null; };
    b.later = setTimeout(b.normal, 1500);
  }
  no(text) { this.tour.ui.message(text, true); }

  // The clipboard takes only PNG pictures.
  async copy(photo) {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': createImageBitmap(photo.blob).then(b => toFile(b, { png: true })) })]); this.done('copy', 'Copied'); return true; } catch (e) { console.warn(e); this.no('This browser cannot copy the photo. Save it instead'); return false; }
  }
  save(photo) {
    const a = make('a', { href: URL.createObjectURL(photo.blob), download: fileName(photo) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    this.done('save', 'Saved');
  }
  async share(photo) {
    const file = new File([photo.blob], fileName(photo), { type: 'image/jpeg' }), all = { files: [file], title: `Aaron's House Viewer · ${photo.room}` };
    if (navigator.canShare?.(all)) try { await navigator.share(all); return; } catch (e) { if (e.name === 'AbortError') return; }
    // Not each browser can share. Then the photo goes to the clipboard, and a person can paste it.
    if (await this.copy(photo)) this.tour.ui.message('Sharing unavailable. The photo is on the clipboard.');
  }
  // Puts a polaroid on the pile again.
  toPile(photo) { photo.spot = null; this.arrange(); play(LAY); this.remember(photo); }

  remove(list) {
    const { shown } = this, last = !!shown && this.photos.length === list.length;
    this.closeUndo?.();
    this.gone = list.map(p => [p, this.photos.indexOf(p)]).sort((a, b) => a[1] - b[1]);
    play(FALL);
    if (shown && list.includes(shown)) {
      const fall = [{ opacity: 1, translate: '0', rotate: '0deg' }, { opacity: 0, translate: '-30px 45vh', rotate: '-13deg' }];
      if (last) { this.print.animate(fall, { duration: 280, easing: 'cubic-bezier(.5,0,.9,.6)' }).finished.then(() => { this.view.hidden = true; }, () => {}); this.leave(); }
      else this.next(1, fall);
    }
    this.photos = this.photos.filter(p => !list.includes(p));
    for (const p of list) {
      p.box.classList.add('falls');
      p.box.animate([{ opacity: 1, translate: '0' }, { opacity: 0, translate: '-12px 130px', rotate: '-18deg' }], { duration: calm() ? 1 : 330, easing: 'cubic-bezier(.45,0,.9,.6)' }).finished.then(() => { if (p.box.classList.contains('falls')) p.box.remove(); }, () => {});
      keep('photos', 'readwrite', s => s.delete(p.id)).catch(() => {});
    }
    this.arrange();
    this.closeUndo = this.tour.ui.toasts.show(list.length > 1 ? `${list.length} photos deleted` : 'Photo deleted', {
      key: 'photo-delete', sign: 'trash', action: this.again,
      onClose: () => { this.gone = null; this.closeUndo = null; }
    });
  }
  undo() {
    for (const [p, at] of this.gone ?? []) { this.photos.splice(at, 0, p); p.box.classList.remove('falls'); p.box.style.visibility = ''; this.box.append(p.box); this.remember(p); }
    this.closeUndo?.();
    play(LAY);
    this.arrange();
    if (this.shown) this.fill(this.shown);
  }

  // While a photo is large, the keys are for the photo only.
  key(e) {
    if (!this.shown) return;
    const ctrl = e.ctrlKey || e.metaKey, act = ctrl ? { KeyC: () => this.copy(this.shown), KeyS: () => this.save(this.shown), KeyZ: () => this.gone && this.undo() }[e.code] : { Escape: () => this.close(), ArrowLeft: () => this.next(-1), ArrowRight: () => this.next(1), Delete: () => this.remove([this.shown]), Backspace: () => this.remove([this.shown]) }[e.key];
    if (act) { e.preventDefault(); if (!e.repeat || e.key.startsWith('Arrow')) act(); }
    if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ' && e.key !== 'F11') e.stopImmediatePropagation();
  }

  // ---- The next visit ----

  remember({ id, time, order, room, width, height, spot, small, blob }) { if (blob) keep('photos', 'readwrite', s => s.put({ time, order, room, width, height, spot, small, blob }, id)).catch(() => { /* a private window keeps nothing */ }); }
  // Reads the photos of the last visit.
  static async read() {
    try {
      const [ids, all] = [await keep('photos', 'readonly', s => s.getAllKeys()), await keep('photos', 'readonly', s => s.getAll())];
      return all.map((p, i) => ({ ...p, id: ids[i] })).sort((a, b) => (a.order ?? a.time) - (b.order ?? b.time));
    } catch { return []; }
  }
  async recall() { for (const p of await Album.read()) { this.photos.push(p); this.frame(p); } this.arrange(); }
}
