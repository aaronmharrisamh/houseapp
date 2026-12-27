import { icon } from '../shared/icons.js';

// Notifications live outside the render loop. Repeated changes to one setting
// replace its message, and completing an old task cannot dismiss a newer one.
export class Toasts {
  constructor() {
    this.box = document.createElement('div');
    this.box.id = 'toasts';
    this.box.setAttribute('role', 'region');
    this.box.setAttribute('aria-label', 'Notifications');
    document.body.append(this.box);
    this.active = new Map();
    this.seen = new Set();
  }

  show(text, { key = text, kind = 'info', sign, action, onClose, duration, steps } = {}) {
    this.active.get(key)?.close();
    const row = document.createElement('div');
    row.className = 'toast glass';
    row.dataset.kind = kind;
    const label = document.createElement('span');
    label.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    label.setAttribute('aria-atomic', 'true');
    const symbols = { info: 'info', success: 'check', error: 'warning', progress: 'spinner' };
    row.append(icon(sign ?? symbols[kind]), label);
    if (action) row.append(action);
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'round';
    dismiss.setAttribute('aria-label', 'Dismiss notification');
    dismiss.append(icon('close'));
    row.append(dismiss);

    let timer;
    const close = () => {
      if (this.active.get(key)?.close !== close) return;
      clearTimeout(timer);
      this.active.delete(key);
      row.remove();
      onClose?.();
    };
    dismiss.onclick = close;
    const pause = () => clearTimeout(timer);
    const resume = () => {
      pause();
      if (!row.isConnected || kind === 'progress' || row.matches(':hover, :focus-within')) return;
      timer = setTimeout(close, duration ?? (action || kind === 'error' ? 9000 : 3600));
    };
    row.addEventListener('pointerenter', pause);
    row.addEventListener('pointerleave', resume);
    row.addEventListener('focusin', pause);
    row.addEventListener('focusout', () => queueMicrotask(resume));

    // Keep an actionable Undo and ongoing operations ahead of routine notices.
    if (this.active.size >= 3) {
      const entries = [...this.active.values()];
      const oldest = entries.find(item => !item.pinned) ?? entries[0];
      oldest.close();
    }
    this.active.set(key, { close, pinned: !!action || kind === 'progress' });
    this.box.append(row);
    label.textContent = text;
    if (steps?.length > 1) this.slides(row,label,steps,resume);
    resume();
    return close;
  }

  tips(topic,steps,replay = false) {
    if (!steps.length || (!replay && this.seen.has(topic))) return;
    this.seen.add(topic);
    const [sign,text] = steps[0];
    return this.show(text,{key:'tips',sign,steps,duration:6400});
  }

  slides(row,label,steps,resume) {
    row.classList.add('slides');
    let i = 0, start;
    const next = document.createElement('button');
    next.className = 'round';
    next.type = 'button';
    next.setAttribute('aria-label','Next tip');
    next.append(icon('right'));
    row.lastElementChild.before(next);
    const marks = document.createElement('i');
    marks.setAttribute('aria-hidden','true');
    for (const _ of steps) marks.append(document.createElement('i'));
    const go = n => {
      i = (n+steps.length)%steps.length;
      const [sign,text] = steps[i];
      row.firstElementChild.replaceWith(icon(sign));
      label.replaceChildren(text,marks);
      label.setAttribute('aria-label',(i+1)+' of '+steps.length+'. '+text);
      [...marks.children].forEach((dot,j)=>dot.classList.toggle('current',i===j));
      row.dataset.step = i+1;
      resume();
    };
    next.onclick = () => go(i+1);
    next.onkeydown = e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        go(i+(e.key === 'ArrowLeft' ? -1 : 1));
      }
    };
    row.onpointerdown = e => {
      if (e.target.closest('button')) return;
      start = e;
      row.setPointerCapture(e.pointerId);
    };
    row.onpointermove = e => {
      if (e.pointerId !== start?.pointerId) return;
      const dx = e.clientX-start.clientX;
      if (Math.abs(dx)>36 && Math.abs(dx)>Math.abs(e.clientY-start.clientY)) {
        start = null;
        go(i+(dx<0 ? 1 : -1));
      }
    };
    row.onpointercancel = () => { start = null; };
    row.onpointerup = e => {
      if (e.pointerId !== start?.pointerId) return;
      const dx = e.clientX-start.clientX, dy = e.clientY-start.clientY;
      start = null;
      if (Math.abs(dx)>26 && Math.abs(dx)>Math.abs(dy)) go(i+(dx<0 ? 1 : -1));
    };
    go(0);
  }

  // Skip the spinner when a small file opens immediately.
  pending(text) {
    let close;
    const timer = setTimeout(() => { close = this.show(text, { key: Symbol(), kind: 'progress' }); }, 180);
    return () => { clearTimeout(timer); close?.(); };
  }
}
