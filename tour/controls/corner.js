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
    const label = document.createTextNode('Doors Checked ');
    this.progress.append(icon('door'), label, count);
    this.feedback = button(() => { tour.ui.setMeasure(false); tour.feedback.open(); });
    this.feedback.id = 'ai-feedback';
    name(this.feedback, 'feedback', 'AI Feedback');
    this.feedback.setAttribute('aria-keyshortcuts', 'N');
    const quick = document.createElement('button');
    quick.type = 'button';
    quick.id = 'search-sound';
    quick.onclick = () => this.toggleSound();
    const restart = document.createElement('button');
    restart.type = 'button';
    restart.className = 'new-search';
    restart.textContent = 'New search';
    restart.onclick = () => {
      tour.scare.newSearch();
      tour.canvas.focus({ preventScroll:true });
    };
    this.progress.append(restart, quick);
    this.toggleSound = () => {
      setSound(!soundOn());
      if (!soundOn()) { tour.scare.score.stop(); tour.scare.music.stop(); }
      syncAudio();
      tour.ui.toasts.show(soundOn() ? 'Sound on' : 'Sound off', { key:'sound', sign:soundOn() ? 'speaker' : 'muted' });
    };
    const syncAudio = () => {
      name(quick, soundOn() ? 'speaker' : 'muted', soundOn() ? 'Mute sound' : 'Unmute sound');
      quick.setAttribute('aria-pressed', !soundOn());
    };
    syncAudio();
    this.goal = document.createElement('div');
    this.goal.id = 'search-goal';
    this.goal.className = 'glass';
    this.goal.hidden = true;
    this.goal.setAttribute('role', 'status');
    const bearing = document.createElement('span'), task = document.createElement('span');
    bearing.setAttribute('aria-hidden', 'true');
    this.goal.append(bearing, task);
    this.hint = (message, angle) => {
      const text = message || (tour.scare.exploration.retry ? 'Follow the light to a doorway.' :
        'Open each door or walk through it.');
      if (task.textContent !== text) task.textContent = text;
      bearing.hidden = !Number.isFinite(angle);
      if (!bearing.hidden) bearing.style.transform = 'rotate(' + Math.round(angle) + 'deg)';
    };
    document.body.append(this.progress, this.goal);
    this.syncScares = () => {
      const { on, exploration, calm, scene } = tour.scare;
      this.progress.hidden = !on || !!(scene && exploration.revealed);
      restart.hidden = !exploration.finished || !!scene;
      this.hint();
      const info = calm ? 'Search paused' : !exploration.total ? 'No doors to search' :
        exploration.unavailable ? 'No safe doorway' : exploration.revealed ? 'Search ended' :
        exploration.retry && !scene ? 'Find the doorway' : '';
      label.data = info || 'Doors Checked ';
      count.textContent = info ? '' : exploration.checked + '/' + exploration.total;
      this.progress.style.setProperty('--checked', (exploration.total ? 100 * exploration.fraction : 100) + '%');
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
