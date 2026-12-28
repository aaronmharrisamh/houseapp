import { FrameCapture } from './frame-capture.js';
import { fillIcons, icon } from '../shared/icons.js';

const number = ms => ms > 0 && ms < .01 ? '<0.01' : ms.toFixed(2);
const template = `
  <header>
    <h2>FPS profiler</h2>
    <span class="signal"></span>
    <button type="button" class="round" data-action="compact"></button>
    <button type="button" class="round" data-icon="close" data-action="close" title="Close profiler (F8)" aria-label="Close profiler"></button>
  </header>
  <div class="readout">
    <strong data-stat="fps"></strong>
    <span>avg FPS</span>
    <div class="sample"><b data-stat="duration"></b> / 20 s<br><span data-stat="frames"></span></div>
  </div>
  <div class="track"><i></i></div>
  <div class="detail">
    <dl>
      <div><dt title="95 percent of frame intervals were this short or shorter">P95 frame</dt><dd data-stat="p95"></dd></div>
      <div><dt title="Mean time inside measured JavaScript stages">CPU avg</dt><dd data-stat="cpu"></dd></div>
      <div><dt title="Longest main-thread work for a walk request">Route CPU</dt><dd data-stat="route"></dd></div>
      <div><dt title="Sum of complete GPU passes. This work can overlap the CPU.">GPU avg</dt><dd data-stat="gpu"></dd></div>
    </dl>
    <div class="caption"><b>Frame time</b><span data-stat="late"></span></div>
    <div class="bins" aria-label="Frame time histogram in milliseconds"></div>
    <div class="caption"><b>Top 20 costs</b><span>ms per frame</span>
      <div class="switch" role="group" aria-label="Timing source">
        <button type="button" data-action="cpu" aria-pressed="true">CPU</button>
        <button type="button" data-action="gpu" aria-pressed="false" title="Sampled GPU passes">GPU</button>
      </div>
    </div>
    <div class="stage-list" tabindex="0" aria-label="Ranked frame costs">
      <table>
        <thead><tr><th>Stage</th><th>Avg</th><th>P95</th><th>Peak</th></tr></thead>
        <tbody></tbody>
      </table>
      <p class="waiting">Move or turn to collect frames.</p>
    </div>
    <p class="detail-note"></p>
  </div>
  <footer>
    <button type="button" data-action="pause" class="pill" title="Pause or resume capture (Shift+F8)"></button>
    <button type="button" data-action="reset" class="pill">Reset</button>
    <button type="button" data-action="copy" data-icon="copy" class="pill main">Copy report</button>
  </footer>
  <p role="status" hidden></p>
  <textarea aria-label="Profiler report for manual copy" readonly hidden></textarea>`;

// This panel is independent of the 3D canvas. Its updates must never wake
// a stationary view, allocate a chart per frame or enter a saved photo.
export class Profiler extends FrameCapture {
  constructor(tour) {
    super(tour);
    const panel = this.panel = document.createElement('section');
    panel.id = 'profiler';
    panel.className = 'panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'FPS profiler');
    panel.innerHTML = template;
    fillIcons(panel);
    document.body.append(panel);
    const get = selector => panel.querySelector(selector);
    this.stats = Object.fromEntries([...panel.querySelectorAll('[data-stat]')].map(el => [el.dataset.stat, el]));
    this.actions = Object.fromEntries([...panel.querySelectorAll('[data-action]')].map(el => [el.dataset.action, el]));
    this.signal = get('.signal');
    this.progress = get('.track i');
    this.note = get('.detail-note');
    this.status = get('[role=status]');
    this.field = get('textarea');
    this.waiting = get('.waiting');
    const bins = get('.bins'), table = get('tbody');
    // Boundary labels are upper limits. Each bar also gives the exact
    // interval and count on hover and to a screen reader.
    this.bars = this.window.snapshot().histogram.map(() => {
      const bar = document.createElement('div');
      bar.innerHTML = '<b></b><div><i></i></div><span></span>';
      bins.append(bar);
      return bar;
    });
    this.rows = Array.from({ length: 20 }, () => {
      const row = table.insertRow();
      for (let i = 0; i < 4; i++) row.insertCell();
      return row;
    });
    this.actions.close.onclick = () => this.toggle();
    this.actions.pause.onclick = () => this.pause();
    this.actions.reset.onclick = () => this.reset();
    this.actions.copy.onclick = () => this.copy();
    this.actions.compact.onclick = () => this.compact(!this.compacted);
    for (const source of ['cpu', 'gpu']) this.actions[source].onclick = () => {
      this.gpu = source === 'gpu';
      get('.stage-list').scrollTop = 0;
      this.update();
    };
    this.field.onkeydown = e => e.stopPropagation();
    this.compact(false);
    addEventListener('pagehide', () => this.gap());
  }

  get open() { return !this.panel.hidden; }

  toggle() {
    if (this.open) {
      this.panel.hidden = true;
      clearInterval(this.refresh);
      this.record(false, true);
      this.message();
      this.tour.canvas.focus({ preventScroll: true });
    } else {
      this.panel.hidden = false;
      this.reset();
      this.refresh = setInterval(() => {
        if (this.recording && !document.hidden && (this.revision !== this.lastDraw || this.wasActive !== !!this.previous)) this.update();
      }, 500);
    }
  }

  compact(on) {
    this.compacted = on;
    this.panel.classList.toggle('compact', on);
    const button = this.actions.compact;
    button.title = on ? 'Show histogram and costs' : 'Compact view';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(!on));
    button.replaceChildren(icon(on ? 'full' : 'small'));
    if (this.open) this.update();
  }

  reset() {
    this.message();
    this.gpu = false;
    this.record(true, true);
    this.update();
  }

  pause() {
    this.record(!this.recording);
    this.message();
    this.update();
  }

  update() {
    this.lastDraw = this.revision;
    this.wasActive = !!this.previous;
    const s = this.snapshot(), { frames, metrics } = s, fields = this.stats;
    const state = !this.recording ? 'Paused' : this.wasActive ? 'Live' : 'Idle';
    this.signal.textContent = this.signal.dataset.state = state;
    const button = this.actions.pause, text = this.recording ? 'Pause' : 'Resume';
    if (button.textContent !== text) button.replaceChildren(icon(this.recording ? 'pause' : 'play'), text);
    this.actions.copy.disabled = !frames;
    fields.fps.textContent = frames ? s.fps.toFixed(1) : '—';
    fields.duration.textContent = (s.durationMs / 1000).toFixed(1);
    fields.frames.textContent = frames + (frames === 1 ? ' frame' : ' frames');
    this.progress.style.width = s.durationMs / 200 + '%';
    if (this.compacted) return;
    fields.p95.textContent = frames ? s.p95Ms.toFixed(1) + ' ms' : '—';
    fields.route.textContent = s.routes.mainMs ? number(s.routes.mainMs.max) + ' ms' : '—';
    fields.cpu.textContent = metrics.cpuMs ? metrics.cpuMs.average.toFixed(1) + ' ms' : '—';
    fields.gpu.textContent = metrics.passMs ? metrics.passMs.average.toFixed(1) + ' ms' : this.unsupported ? 'N/A' : '—';
    const target = s.resolutions.some(run => run.targetMs !== s.targetMs) ? 'target' : s.targetMs.toFixed(2) + ' ms';
    fields.late.textContent = frames ? (100 * s.overTarget / frames).toFixed(1) + '% over ' + target : 'ms';
    const peak = Math.max(1, ...s.histogram.map(bin => bin.count));
    this.bars.forEach((bar, i) => {
      const { label, count, upperMs, minFps, maxFps } = s.histogram[i];
      const pct = 100 * count / (frames || 1);
      const rate = maxFps ? minFps.toFixed(1) + '–' + maxFps.toFixed(1) : minFps.toFixed(1) + '+';
      bar.title = label + ' ms · ' + rate + ' FPS · ' + count + ' frames · ' + pct.toFixed(1) + '%';
      bar.setAttribute('aria-label', bar.title);
      bar.firstChild.textContent = count || '–';
      bar.lastChild.textContent = label.split('-').at(-1).replace('<=', '≤');
      bar.dataset.band = !upperMs || upperMs > 33.33 ? 'slow' : upperMs > 16.67 ? 'medium' : 'fast';
      bar.querySelector('i').style.height = count ? Math.max(3, count / peak * 100) + '%' : '0';
    });
    this.actions.cpu.setAttribute('aria-pressed', String(!this.gpu));
    this.actions.gpu.setAttribute('aria-pressed', String(this.gpu));
    const top = this.gpu ? s.gpuTop : s.top;
    this.waiting.hidden = !!top.length;
    if (!top.length) this.waiting.textContent = this.gpu && this.unsupported ? 'GPU timing is unavailable on this device.'
      : this.recording ? 'Move or turn to collect frames.' : 'Resume to collect frames.';
    this.rows.forEach((row, i) => {
      const stage = top[i];
      row.hidden = !stage;
      if (!stage) return;
      row.style.setProperty('--cost', (stage.totalMs / top[0].totalMs * 100) + '%');
      const { name, avgMs, p95Ms, maxMs } = stage;
      row.title = name + ' · ' + number(stage.totalMs) + ' ms total';
      [name, number(avgMs), number(p95Ms), number(maxMs)].forEach((text, column) => {
        if (row.cells[column].textContent !== text) row.cells[column].textContent = text;
      });
    });
    const calls = metrics.drawCalls?.average, last = s.resolutions.at(-1);
    this.note.textContent = [s.backend, s.renderSizes.at(-1)?.replace('x', '×'),
      last && ('Shadows ' + (last.shadowScale ? Math.round(100 * last.shadowScale) + '%' : 'off')),
      last?.simple && 'Simple surfaces',
      this.gpu ? (metrics.passMs?.samples ?? 0) + ' GPU samples'
        : calls != null && Math.round(calls).toLocaleString() + ' draws/frame'].filter(Boolean).join('  ·  ');
  }

  message(words = '', fallback = '') {
    clearTimeout(this.expire);
    this.status.textContent = words;
    this.status.hidden = !words;
    this.field.value = fallback;
    this.field.hidden = !fallback;
    if (fallback) {
      this.field.focus();
      this.field.select();
    } else if (words) this.expire = setTimeout(() => this.message(), 3000);
  }

  async copy() {
    const epoch = this.epoch;
    const report = JSON.stringify(this.snapshot(), (_, value) => typeof value === 'number' ? +value.toFixed(3) : value, 2);
    try {
      await navigator.clipboard.writeText(report);
      if (epoch === this.epoch) this.message('Report copied. Paste it into the chat.');
    } catch {
      if (epoch === this.epoch) this.message('Clipboard unavailable. Press Ctrl+C to copy.', report);
    }
  }
}
