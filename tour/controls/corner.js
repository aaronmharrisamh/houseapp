// Jump scares, theme, rendering quality and fullscreen controls.
import { icon } from '../shared/icons.js';
import { sound, soundOn, setSound } from '../shared/sound.js';
import { onTheme, setTheme, themeShown } from '../shared/theme.js';

const whole = matchMedia('(display-mode: fullscreen)');      // also true after F11
export const isFull = () => !!document.fullscreenElement || whole.matches;

// Goes to the full screen, or leaves it. Returns false when only F11 can leave it.
export async function setFull(on = !isFull()) {
  if (on && !document.documentElement.requestFullscreen) return false;
  if (on) {
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return false; }
    // Esc closes a menu or a panel first. Without this, it also leaves the full screen at once.
    navigator.keyboard?.lock?.(['Escape']).catch(() => {});
  } else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  else return false;
  return true;
}

export class Corner {
  constructor(tour) {
    this.box = document.createElement('div');
    this.box.id = 'corner';
    const button = act => { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'glass', onclick: act }); this.box.append(b); return b; };
    const name = (b, sign, text) => { b.replaceChildren(icon(sign)); b.title = text; b.setAttribute('aria-label', text); };
    this.scares = button(event => {
      sound('tap');
      tour.scare.set(!tour.scare.on);
      if (event.detail) tour.canvas.focus({ preventScroll: true });
    });
    this.scares.id = 'jump-scares';
    this.scares.setAttribute('aria-label', 'Jump scares');
    this.progress = document.createElement('div');
    this.progress.id = 'door-progress';
    this.progress.className = 'glass';
    this.progress.setAttribute('role', 'status');
    this.progress.setAttribute('aria-atomic', 'true');
    const count = document.createElement('strong');
    this.progress.append(icon('door'), 'Doors Checked ', count);
    // The speaker and the search shortcut share the master audio setting.
    this.audio = button(() => this.toggleSound());
    this.audio.id = 'sound-toggle';
    const quick = this.audio.cloneNode();
    quick.id = 'search-sound';
    quick.onclick = this.audio.onclick;
    this.progress.append(quick);
    this.toggleSound = () => {
      setSound(!soundOn());
      if (!soundOn()) tour.scare.score.stop();
      syncAudio();
      tour.ui.toasts.show(soundOn() ? 'Sound on' : 'Sound off', { key:'sound', sign:soundOn() ? 'speaker' : 'muted' });
    };
    const syncAudio = () => {
      for (const button of [this.audio, quick]) {
        name(button, soundOn() ? 'speaker' : 'muted', soundOn() ? 'Mute sound' : 'Unmute sound');
        button.setAttribute('aria-pressed', !soundOn());
      }
    };
    syncAudio();
    document.body.append(this.progress);
    this.syncScares = () => {
      const { on, exploration } = tour.scare;
      this.progress.hidden = !on;
      count.textContent = exploration.checked + '/' + exploration.total;
      this.progress.style.setProperty('--checked', (exploration.total ? 100 * exploration.checked / exploration.total : 100) + '%');
      this.progress.classList.toggle('clear', exploration.clear);
      this.scares.replaceChildren(icon(on ? 'ghost' : 'ghost-off'));
      this.scares.setAttribute('aria-pressed', on);
      this.scares.title = on ? 'Jump scares on · Turn off' : 'Jump scares off · Turn on';
    };
    this.syncScares();
    this.theme = button(() => { sound('tap'); setTheme(themeShown() === 'dark' ? 'light' : 'dark'); });
    this.quality = button(() => {
      sound('tap');
      tour.setQuality(this.quality.dataset.mode === 'sd' ? this.hdMode : 'sd');
      tour.canvas.focus({ preventScroll: true });
    });
    this.quality.id = 'quality';
    this.hdMode = 'auto';
    this.syncQuality = () => {
      const mode = tour.quality(), sd = mode === 'sd' || mode === 'low';
      if (!sd) this.hdMode = mode;
      const b = this.quality;
      b.dataset.mode = sd ? 'sd' : 'hd';
      b.textContent = sd ? 'SD' : 'HD';
      b.title = sd ? 'Switch to HD · Higher detail may lower FPS' : 'Switch to SD · Target 60 FPS';
      b.setAttribute('aria-label', b.textContent + ' quality. ' + b.title);
    };
    this.syncQuality();
    this.full = button(async () => { sound('tap'); if (!await setFull()) tour.ui.message(isFull() ? 'Use the browser to exit full screen' : 'Full screen is unavailable in this browser'); tour.canvas.focus({ preventScroll: true }); });
    this.full.id = 'full-screen';
    document.body.append(this.box);
    onTheme(() => (themeShown() === 'dark' ? name(this.theme, 'sun', 'Light theme') : name(this.theme, 'moon', 'Dark theme')));
    const show = () => (isFull() ? name(this.full, 'small', 'Leave the full screen') : name(this.full, 'full', 'Full screen'));
    document.addEventListener('fullscreenchange', show);
    whole.addEventListener('change', show);
    show();
  }
}
