// Undo and redo, and the store in the browser. A state is the items, the slots and the finishes of the rooms, as text.
import { editable, showOriginal } from './installed.js';

export class History {
  constructor(tour) { Object.assign(this, { tour, list: [], at: -1 }); }

  state() { const { items, rooms, ui } = this.tour; return JSON.stringify({ layout: 1, removed: (this.tour.packageFurniture ?? []).filter(p => p.removed).map(p => p.name), items: items.specs(true), finishes: rooms.chosen, slots: ui.pack.slots }); }
  start() { this.list = [this.state()]; this.at = 0; }

  // After a change that a person made.
  record(save = true) {
    const now = this.state();
    if (now === this.list[this.at]) return;
    this.list.length = this.at + 1;
    this.list.push(now);
    if (this.list.length > 150) this.list.shift();
    this.at = this.list.length - 1;
    if (save) { this.keep(now); this.tour.blueprintChanged?.(); }
  }

  can(by) {
    const next=this.at+by;
    return !this.busy && next>=0 && next<this.list.length && !this.tour.mover.hold;
  }
  async go(by) {
    if (!this.can(by)) return false;
    const next=this.at+by;
    this.busy=true;
    try {
      this.tour.effects?.clear();
      await this.show(JSON.parse(this.list[next]));
      this.at=next;
      this.keep(this.list[next]);
      this.tour.blueprintChanged?.();
      return true;
    } finally {
      this.busy=false;
    }
  }
  async restore(text) {
    const state = JSON.parse(text);
    await this.show(state);
    this.tour.items.settle(true);
    // Loading must never overwrite a save. Persist only after a user edit.
    this.record(false);
  }

  async show(state) {
    const { items, rooms, ui } = this.tour, { items: list, finishes, slots } = state;
    ui.mobile?.pickup.clearGain?.();
    ui.mobile?.pickup.receipt?.();
    ui.pack.select(null);
    ui.choose(null);
    const removed = new Set(state.removed);
    const installed = new Set([...list,...(slots ?? [])].map(s=>s?.kind));
    for (const [index,piece] of (this.tour.packageFurniture ?? []).entries())
      if (installed.has('installed-'+index)) editable(this.tour,piece);
    for (const piece of this.tour.packageFurniture ?? []) {
      const hidden = removed.has(piece.name);
      if (hidden && (!piece.kind.styles || piece.placement)) editable(this.tour,piece);
      showOriginal(piece,!items.hidden,hidden);
    }
    await items.apply(list);
    rooms.apply(finishes, this.tour.light.tracer.surfaces);
    if (slots) { ui.pack.slots = slots; ui.pack.draw(); }
    items.changed();
  }

  // ---- The store in the browser: one state for each furnishing ----

  key(name = this.tour.furnishing) { return `houseapp-house-${name}`; }
  keep(text) { if (this.tour.quiet) return; try { localStorage.setItem(this.key(), text); } catch { this.tour.ui.message('The browser has no space to keep your changes. Save them to a file.', true); } }
  kept(name) { try { return this.tour.quiet ? null : localStorage.getItem(this.key(name)); } catch { return null; } }
  forget(name) { localStorage.removeItem(this.key(name)); }
}
