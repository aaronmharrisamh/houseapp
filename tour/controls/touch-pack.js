import { sound } from '../shared/sound.js';

// Keep the numbered buttons in the document during capture. The same
// targets work with the catalog and the short row below the open tools.
export class TouchPack {
  constructor(pack) {
    this.pack = pack;
    addEventListener('pointerdown', () => { this.suppressClick = false; }, true);
    addEventListener('click', e => {
      if (!this.suppressClick || !e.detail) return;
      this.suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    addEventListener('pointermove', e => this.move(e), true);
    addEventListener('pointerup', e => this.drop(e), true);
    addEventListener('pointercancel', e => { if (this.drag?.id === e.pointerId) this.cancel(); }, true);
    for (const type of ['resize', 'blur', 'pagehide']) addEventListener(type, () => this.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel(); });
  }

  start(e, value, from) {
    if (this.drag || !value) return;
    const source = e.currentTarget;
    source.setPointerCapture(e.pointerId);
    const p = this.pack;
    const d = this.drag = { id:e.pointerId, from, source, value:{ ...value }, x:e.clientX, y:e.clientY, time:performance.now(),
      left:p.bar.scrollLeft, scroll:p.grid.scrollTop, quick:!p.open };
    if (from === null) d.timer = setTimeout(() => {
      if (this.drag === d && !d.mode) this.lift(d);
    }, 160);
  }

  lift(d) {
    const p = this.pack;
    d.mode = 'drag';
    d.source.classList.add('lifting');
    p.bar.classList.add('receiving');
    document.body.classList.add('slot-drag');
    p.moveGhost(d.x,d.y-36,d.value);
    sound('tap');
  }

  move(e) {
    const p = this.pack, d = this.drag;
    if (!d || d.id !== e.pointerId || d.released) return;
    const x = e.clientX, y = e.clientY, dx = x-d.x, dy = y-d.y;
    if (!d.mode) {
      if (Math.hypot(dx,dy) < 7) return;
      clearTimeout(d.timer);
      // A quick vertical swipe scrolls a long list. Hold briefly to lift.
      if (d.from === null && p.grid.scrollHeight > p.grid.clientHeight &&
          Math.abs(dy) > Math.abs(dx)*1.5 && performance.now()-d.time < 160 &&
          (dy < 0 || d.scroll > 0)) d.mode = 'scroll';
      else if (d.from !== null && Math.abs(dx) > Math.abs(dy)*2.5) d.mode = 'pan';
      else this.lift(d);
    }
    if (d.mode === 'scroll') { p.grid.scrollTop = d.scroll-dy; return; }
    if (d.mode === 'pan') { p.bar.scrollLeft = d.left-dx; return; }
    const { controls, canvas } = p.tour;
    const over = document.elementFromPoint(x,y);
    const room = d.quick && over === canvas;
    if (room) {
      controls.track(e);
      if (!d.loading) {
        d.loading = p.take(d.value).catch(() => {
          if (this.drag === d) p.tour.ui.message('Could not load this piece.', true);
        });
      }
    }
    d.room = room;
    if (d.loading) controls.pointer.inside = room;
    d.target = p.slotAt(x,y);
    p.mark(d.target);
    if (!room || !p.hand) p.moveGhost(x,y-36,d.value);
    else p.ghost.hidden = true;
    this.edge(d,x,y);
  }

  edge(d,x,y) {
    cancelAnimationFrame(d.animation);
    const p = this.pack, r = p.bar.getBoundingClientRect();
    if (y < r.top-20 || y > r.bottom+10 || p.bar.scrollWidth <= r.width) return;
    const dir = x < r.left+20 ? -1 : x > r.right-20 ? 1 : 0;
    if (!dir) return;
    let last = performance.now();
    const slide = now => {
      if (this.drag !== d || d.released) return;
      p.bar.scrollLeft += dir * Math.min(12,(now-last)*.27);
      last = now;
      p.mark(p.slotAt(x,y));
      d.animation = requestAnimationFrame(slide);
    };
    d.animation = requestAnimationFrame(slide);
  }

  async drop(e) {
    const d = this.drag, p = this.pack;
    if (!d || e.pointerId !== d.id) return;
    if (!d.mode) { this.cancel(); return; }
    this.suppressClick = true;
    p.justDragged = true;
    setTimeout(() => { p.justDragged = false; }, 350);
    if (d.mode !== 'drag') { this.cancel(); return; }
    this.move(e);
    d.released = true;
    const { ui, controls, mover } = p.tour;
    try {
      if (d.room) {
        await d.loading;
        if (d !== this.drag || !p.hand) return;
        controls.track(e);
        mover.follow();
        p.hand.item.group.visible = true;
        if (!p.put(false)) return ui.message('Choose a clear spot for this piece.');
        if (d.value.count !== null) p.set(d.from,{ ...d.value, count:d.value.count-1 });
        ui.mobile.toggleFan(false);
        ui.toasts.show('Placed', {key:'item', sign:'check'});
      } else if (d.from !== null && p.open && d.value.count === null &&
                 p.grid.contains(document.elementFromPoint(e.clientX,e.clientY))) {
        p.set(d.from,null);
        ui.toasts.show('Slot cleared',{key:'item',sign:'check'});
      } else if (d.target) {
        const index = Number(d.target.dataset.slot), old = p.slots[index];
        if (index === d.from) return;
        if (d.from === null && old?.count != null) return ui.message('Move the stored piece to an empty slot first.');
        p.set(index,d.value);
        if (d.from !== null) p.set(d.from,old);
        sound('put');
        ui.toasts.show('Slot ' + (index+1), {key:'item',sign:'sofa',duration:1100});
      }
    } finally { if (this.drag === d) this.cancel(); }
  }

  cancel() {
    const d = this.drag, p = this.pack;
    if (!d) return;
    this.drag = null;
    clearTimeout(d.timer);
    cancelAnimationFrame(d.animation);
    if (d.loading) {
      p.letGo();
      p.tour.controls.pointer.inside = false;
    }
    d.source.classList.remove('lifting');
    p.bar.classList.remove('receiving');
    document.body.classList.remove('slot-drag');
    p.mark(null);
    p.ghost.hidden = true;
  }
}
