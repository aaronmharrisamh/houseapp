import { deathTitle } from './death-art.js';
import { hand } from './hand.js';

const RAD = Math.PI / 180;
const ramp = (t, start, duration) => {
  const u = Math.max(0, Math.min(1, (t - start) / duration));
  return u * u * (3 - 2 * u);
};

// A modal keeps the underlying tour inert. The animation uses the simulation
// clock so Escape, Retry and tab changes cannot leave delayed tasks behind.
export class Ending {
  constructor(tour, retry) {
    this.tour = tour;
    const box = this.box = document.createElement('dialog');
    box.id = 'ending';
    box.setAttribute('aria-label', 'End of encounter');
    box.innerHTML = `<div class="fingers" aria-hidden="true">${hand}</div>
      <div class="blackout"></div>
      <h1 aria-label="You're dead">${deathTitle}</h1>
      <button type="button" disabled><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 .9 6"/></svg>Retry</button>`;
    document.body.append(box);
    this.button = box.querySelector('button');
    this.button.onclick = retry;
    this.title = box.querySelector('h1');
    this.black = box.querySelector('.blackout');
    this.hand = box.querySelector('.fingers');
    box.oncancel = e => { e.preventDefault(); tour.scare.end(); };
  }
  begin(escaped = false) {
    const { controls: c, ui } = this.tour;
    this.escaped = escaped;
    this.box.classList.toggle('escaped', escaped);
    this.title.innerHTML = escaped ? 'You escaped!' : deathTitle;
    this.title.setAttribute('aria-label', escaped ? 'You escaped!' : "You're dead");
    this.button.lastChild.textContent = escaped ? 'Try again' : 'Retry';
    this.from = [c.yaw, c.pitch, c.eye];
    this.time = 0;
    this.chord = false;
    c.stopWalk();
    c.keys.clear();
    c.release();
    c.fast = false;
    if (c.mouseLocked) c.lock(false);
    c.locked = true;
    ui.menu.close();
    ui.top.closeList();
    this.button.disabled = true;
    this.step(0);
    this.box.showModal();
  }
  step(dt) {
    const { walker: w, controls: c, stranger: s, scare } = this.tour;
    this.time += dt;
    const t = this.time, [yaw, pitch, eye] = this.from;
    if (this.escaped) {
      this.black.style.opacity = ramp(t, 0, 1.1);
      this.title.style.opacity = ramp(t, 1, 0.5);
      this.title.style.transform = 'translate(-50%, -50%)';
      this.showRetry(t - 3.5);
      return;
    }
    const dx = s.x - w.x, dy = s.y - w.y;
    const turn = ((Math.atan2(dx, dy) / RAD - yaw) % 360 + 540) % 360 - 180;
    const focus = ramp(t, 0, 0.62);
    const fall = ramp(t, 0.33, 1.58);
    c.yaw = yaw + turn * focus;
    c.eye = eye + (w.z + 0.68 - eye) * fall;
    const tilt = Math.atan2(s.faceZ - c.eye, Math.max(0.5, Math.hypot(dx, dy))) / RAD;
    c.pitch = pitch + (tilt - pitch) * focus;
    c.look();
    if (!scare.reduced.matches) c.camera.rotateZ(-fall * 0.12);

    const reach = ramp(t, 0.84, 1.85);
    this.hand.style.transform = `translate(-50%, ${-104 + reach * 86}%) scale(${0.89 + reach * 0.19}) rotate(${7 - 13 * reach}deg)`;
    this.hand.style.opacity = ramp(t, 0.84, 0.5);
    this.black.style.opacity = ramp(t, 0.86, 2.06);
    if (t >= 2.45 && !this.chord) { this.chord = true; scare.score.finish(); }
    const title = ramp(t, 2.46, 0.65);
    this.title.style.opacity = title;
    this.title.style.transform = `translate(-50%, -50%) scale(${0.95 + 0.05 * title})`;
    this.showRetry(t - 5.55);
  }
  showRetry(elapsed) {
    this.button.style.opacity = ramp(elapsed, 0, 0.65);
    if (elapsed >= 0.1 && this.button.disabled) {
      this.button.disabled = false;
      this.button.focus({ preventScroll: true });
    }
  }
  close() {
    if (!this.box.open) return;
    this.box.close();
    this.box.classList.remove('escaped');
    const { controls: c, canvas } = this.tour;
    [c.yaw, c.pitch] = this.from;
    c.locked = false;
    c.settle();
    c.look();
    canvas.focus({ preventScroll: true });
  }
}
