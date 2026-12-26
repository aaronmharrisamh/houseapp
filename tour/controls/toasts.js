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
  }

  show(text, { key = text, kind = 'info', sign, action, onClose, duration } = {}) {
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
    resume();
    return close;
  }

  // Skip the spinner when a small file opens immediately.
  pending(text) {
    let close;
    const timer = setTimeout(() => { close = this.show(text, { key: Symbol(), kind: 'progress' }); }, 180);
    return () => { clearTimeout(timer); close?.(); };
  }
}
