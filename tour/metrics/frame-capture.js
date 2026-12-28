// Exclusive main-thread timings. A mark accounts for the time since the
// last boundary. A nested renderer pass suspends its parent in light.js.
import { GPUTimer } from 'three';
import { FrameWindow } from './frame-window.js';

const stages = [
  'Camera and collisions', 'Moving furniture', 'Pointer picking', 'Selection and markers',
  'Encounter', 'Character animation', 'Door movement', 'Item thumbnails',
  'Interface and tour', 'Light tracing', 'Furniture batching', 'Reflection capture',
  'Exposure', 'Scene changes', 'Floor plan', 'Room search', 'Mirrors', 'Visibility',
  'Door fading', 'Furniture fading', 'Selection mask', 'Depth and normals',
  'Contact shadows', 'Shadow denoise', 'Scene and shadows', 'Bloom', 'Composite and effects',
  'Photo capture', 'Adaptive quality',
];
const index = new Map(stages.map((name, i) => [name, i]));

// Nested sections suspend their parents. The clock can round short passes
// down to zero. Drop incomplete samples instead of guessing at missing work.
export function passTime(parts, contact) {
  const required = new Set(['Scene and shadows', 'Composite and effects']);
  if (contact) for (const name of ['Depth and normals', 'Contact shadows', 'Shadow denoise', 'Bloom']) required.add(name);
  let elapsed = 0;
  for (const [name, ms] of parts) {
    if (!Number.isFinite(ms) || ms < 0) return null;
    if (ms > 0 || name !== 'Scene and shadows') required.delete(name);
    elapsed += ms;
  }
  return required.size || !elapsed ? null : elapsed;
}

function distribution(values) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  return { samples: values.length, average: values.reduce((a, b) => a + b, 0) / values.length,
    p95: values[Math.ceil(values.length * .95) - 1], max: values.at(-1) };
}

export class FrameCapture {
  costs = new Float64Array(stages.length);
  window = new FrameWindow(stages);
  pass = 'Composite and effects';
  recording = false;
  revision = 0;
  epoch = 0;
  nextQuery = 0;
  sections = [];
  routes = [];

  constructor(tour) {
    this.tour = tour;
    document.addEventListener('visibilitychange', () => this.gap());
  }

  gap() { this.previous = null; }

  resetTimers() {
    this.gap();
    this.epoch++;
    this.timer = this.sectionTimer = this.pending = this.sectionName = null;
    this.unsupported = this.timing = false;
    this.sections.length = 0;
    this.nextQuery = 0;
  }

  record(on, clear = false) {
    this.gap();
    this.routes = [];
    this.epoch++;
    if (clear) this.window.clear();
    this.recording = on;
  }

  // Requests can start between draws or inside the guide update. Keep their
  // times separate so neither a worker wait nor a nested call inflates CPU time.
  route(sample) {
    if (this.recording && !document.hidden) this.routes.push(sample);
  }

  // Wait for the next eligible animation tick to measure the previous
  // draw's interval. The simulation clamps long steps, the profiler must not.
  begin(now) {
    if (document.hidden) { this.gap(); return null; }
    if (this.previous) {
      this.window.push(now - this.at, this.costs, this.previous);
      this.revision++;
    }
    this.previous = null;
    this.at = now;
    this.costs.fill(0);
    this.boundary = performance.now();
    return this;
  }

  mark(name) {
    if (!this.recording) return;
    const now = performance.now();
    this.costs[index.get(name)] += now - this.boundary;
    this.boundary = now;
  }

  // Automatic quality and the profiler share a single pending readback.
  beginDraw(now) {
    if (this.pending || this.unsupported || now < this.nextQuery) return;
    const { renderer, adaptive, budget } = this.tour;
    this.nextQuery = now + 250;
    if (!renderer.backend.hasTimestamp) { this.unsupported = true; return; }
    try {
      this.timer ??= new GPUTimer(renderer);
      this.sectionTimer ??= new GPUTimer(renderer);
      this.sections.length = 0;
      this.budgetRevision = adaptive() ? budget.revision : null;
      this.timer.begin();
      this.timing = true;
    } catch { this.unsupported = true; }
  }

  // Only one section timer is open inside the whole-draw timer. Split
  // around nested passes so their GPU work is never counted twice.
  section(name) {
    if (!this.timing) return;
    if (this.sectionName) {
      const stage = this.sectionName;
      this.sections.push(this.sectionTimer.end().then(value => [stage, value?.delta]));
    }
    this.sectionName = name;
    if (name) this.sectionTimer.begin();
  }

  frameContext() {
    const { renderer, canvas, plan, quality, resolution, scare, furnishing, walker, controls, toolbox, ui } = this.tour;
    const { render, compute } = renderer.info;
    return {
      room: plan.place ?? 'stairs', positionFt: [walker.x, walker.y, walker.z],
      yaw: controls.yaw, pitch: controls.pitch, tool: toolbox.now, tour: !!ui.touring,
      encounter: scare.scene, furnishing, quality: quality(), buffer: [canvas.width, canvas.height],
      sceneScale: resolution.sceneScale, shadowScale: resolution.shadowScale, decision: this.tour.budget.decision,
      targetMs: this.tour.budget.targetMs, detail: this.tour.budget.detail, indirect: this.tour.light.indirect,
      drawCalls: render.drawCalls, triangles: render.triangles, renderPasses: render.frameCalls,
      computePasses: compute.frameCalls, gpuMs: null, passMs: null, simple: !!this.tour.surfaces?.active,
    };
  }

  endDraw(profiling) {
    if (profiling) this.context = this.frameContext();
    if (this.timing) {
      this.section(null);
      this.timing = false;
      const context = profiling ? this.context : null;
      const { epoch, budgetRevision } = this;
      const contact = this.tour.light.contact;
      const timer = this.timer;
      this.pending = Promise.all([timer.end(), ...this.sections]).then(([result, ...parts]) => {
        if (timer !== this.timer) return;
        // The whole span includes waits between submissions. Only complete
        // passes enter the budget. It uses intervals if timestamps fail.
        const total = passTime(parts, contact);
        if (total !== null && budgetRevision !== null && this.tour.adaptive()) this.tour.budget.observeGPU(total, budgetRevision);
        if (!context || epoch !== this.epoch) return;
        context.passMs = total;
        if (Number.isFinite(result?.delta) && result.delta > 0) context.gpuMs = result.delta;
        context.gpuStages = {};
        for (const [name, ms] of parts) {
          if (Number.isFinite(ms) && ms > 0) context.gpuStages[name] = (context.gpuStages[name] ?? 0) + ms;
        }
        this.revision++;
      }, () => { if (timer === this.timer) this.unsupported = true; }).finally(() => {
        if (timer === this.timer) this.pending = null;
      });
    }
    // Keep profiler bookkeeping out of the photo and quality timings.
    if (profiling) this.boundary = performance.now();
  }

  finish() {
    this.mark('Adaptive quality');
    if (this.routes.length) {
      this.context.routes = this.routes;
      this.routes = [];
    }
    this.context.cpuMs = this.costs.reduce((a, b) => a + b, 0);
    this.previous = this.context;
  }

  snapshot() {
    const { renderer, version, walker, camera, furnished } = this.tour;
    const adapter = renderer.backend.device?.adapterInfo;
    const stats = this.window.snapshot();
    const samples = { cpuMs: [], gpuMs: [], passMs: [], drawCalls: [], triangles: [], renderPasses: [], computePasses: [] };
    const rooms = new Map(), renderSizes = new Set(), resolutions = [], gpuFrames = [], gpuNames = new Set();
    const { targetMs } = this.tour.budget;
    const routes = [];
    let overTarget = 0;
    this.window.forEach((ms, costs, frame, kept) => {
      // A single capture can include moving HD, rest and SD. Compare each
      // interval to the budget that applied when its frame was submitted.
      const target = frame.targetMs ?? targetMs;
      if (ms > target) overTarget++;
      if (frame.routes) routes.push(...frame.routes);
      for (const key in samples) if (Number.isFinite(frame[key])) samples[key].push(frame[key]);
      if (frame.gpuStages) {
        gpuFrames.push(frame.gpuStages);
        for (const name in frame.gpuStages) gpuNames.add(name);
      }
      const { quality, buffer: [width, height], sceneScale, shadowScale } = frame;
      let run = resolutions.at(-1);
      if (!run || run.quality !== quality || run.width !== width || run.height !== height ||
          run.sceneScale !== sceneScale || run.shadowScale !== shadowScale || run.simple !== frame.simple ||
          run.targetMs !== target || run.indirect !== frame.indirect) {
        run = { quality, width, height, sceneScale, shadowScale, simple: frame.simple, targetMs: target,
          indirect: frame.indirect, decision: frame.decision, frames: 0, ms: 0 };
        resolutions.push(run);
        const label = quality + ' ' + width + 'x' + height;
        renderSizes.delete(label); // the last entry is the latest size, even after recovery
        renderSizes.add(label);
      }
      run.frames++;
      run.ms += kept;
      const room = rooms.get(frame.room) ?? { room: frame.room, frames: 0, ms: 0, maxMs: 0 };
      room.ms += ms; room.frames++; room.maxMs = Math.max(room.maxMs, ms);
      rooms.set(frame.room, room);
    });
    const gpuTop = [...gpuNames].map(name => {
      const values = gpuFrames.map(stages => stages[name] ?? 0);
      const { average, p95, max } = distribution(values);
      return { name, avgMs: average, p95Ms: p95, maxMs: max, totalMs: average * values.length, activeFrames: values.filter(Boolean).length };
    }).sort((a, b) => b.totalMs - a.totalMs).slice(0, 20);
    return {
      report: "Aaron's House Viewer FPS", version, capturedAt: new Date().toISOString(),
      method: 'Last 20 s of active draw intervals. FPS uses elapsed time. Frame histogram in ms. Idle, hidden and paused gaps excluded.',
      timing: 'Top 20 exclusive CPU stages by total time. GPU samples up to 4 times/s. gpuMs covers the draw span. passMs sums complete passes for automatic quality. CPU and GPU can overlap. Null means no valid samples.',
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2',
      adapter: adapter ? { vendor: adapter.vendor, architecture: adapter.architecture, fallback: adapter.isFallbackAdapter } : null,
      browser: navigator.userAgent, viewport: [innerWidth, innerHeight], pixelRatio: devicePixelRatio,
      targetMs, overTarget, resolutions, renderSizes: [...renderSizes],
      verticalFov: camera.fov, furniture: furnished(), ghost: walker.ghost,
      ...stats, gpuTop,
      routes: { mainMs: distribution(routes.map(r => r.mainMs)),
        elapsedMs: distribution(routes.map(r => r.elapsedMs)), requests: routes },
      metrics: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, distribution(values)])),
      rooms: [...rooms.values()].map(({ room, frames, ms, maxMs }) => ({ room, frames, averageMs: ms / frames, maxMs })),
    };
  }
}
