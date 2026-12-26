// Exclusive main-thread timings. A mark accounts for the time since the
// last boundary. A nested renderer pass suspends its parent in light.js.
import { GPUTimer } from 'three';
import { FrameWindow } from './frame-window.js';

const stages = [
  'Camera and collisions', 'Moving furniture', 'Pointer picking', 'Selection and markers',
  'Pathfinding', 'Character animation', 'Door movement', 'Item thumbnails',
  'Interface and tour', 'Light tracing', 'Furniture batching', 'Reflection capture',
  'Exposure', 'Scene changes', 'Floor plan', 'Room search', 'Mirrors', 'Visibility',
  'Door fading', 'Furniture fading', 'Selection mask', 'Depth and normals',
  'Contact shadows', 'Shadow denoise', 'Scene and shadows', 'Bloom', 'Composite and effects',
  'Photo capture', 'Adaptive quality',
];
const index = new Map(stages.map((name, i) => [name, i]));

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

  constructor(tour) {
    this.tour = tour;
    document.addEventListener('visibilitychange', () => this.gap());
  }

  gap() { this.previous = null; }

  record(on, clear = false) {
    this.gap();
    this.epoch++;
    if (clear) this.window.clear();
    this.recording = on;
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
    const now = performance.now();
    this.costs[index.get(name)] += now - this.boundary;
    this.boundary = now;
  }

  // Automatic quality and the profiler share a single pending readback.
  // When the profiler is closed, only time the whole draw.
  beginDraw(now, profiling) {
    if (this.pending || this.unsupported || now < this.nextQuery) return;
    const { renderer, adaptive, budget } = this.tour;
    this.nextQuery = now + 250;
    if (!renderer.backend.hasTimestamp) { this.unsupported = true; return; }
    try {
      this.timer ??= new GPUTimer(renderer);
      if (profiling) this.sectionTimer ??= new GPUTimer(renderer);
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
      drawCalls: render.drawCalls, triangles: render.triangles, renderPasses: render.frameCalls,
      computePasses: compute.frameCalls, gpuMs: null,
    };
  }

  endDraw(profiling) {
    if (profiling) this.context = this.frameContext();
    if (this.timing) {
      if (profiling) this.section(null);
      this.timing = false;
      const context = profiling ? this.context : null;
      const { epoch, budgetRevision } = this;
      this.pending = Promise.all([this.timer.end(), ...this.sections]).then(([result, ...parts]) => {
        if (!Number.isFinite(result?.delta) || result.delta <= 0) return;
        // The quality and recording sessions can change independently.
        if (budgetRevision !== null && this.tour.adaptive()) this.tour.budget.observeGPU(result.delta, budgetRevision);
        if (!context || epoch !== this.epoch) return;
        context.gpuMs = result.delta;
        context.gpuStages = {};
        for (const [name, ms] of parts) {
          if (Number.isFinite(ms) && ms > 0) context.gpuStages[name] = (context.gpuStages[name] ?? 0) + ms;
        }
        this.revision++;
      }, () => { this.unsupported = true; }).finally(() => { this.pending = null; });
    }
    // Keep profiler bookkeeping out of the photo and quality timings.
    if (profiling) this.boundary = performance.now();
  }

  finish() {
    this.mark('Adaptive quality');
    this.context.cpuMs = this.costs.reduce((a, b) => a + b, 0);
    this.previous = this.context;
  }

  snapshot() {
    const { renderer, version, walker, camera, furnished } = this.tour;
    const adapter = renderer.backend.device?.adapterInfo;
    const stats = this.window.snapshot();
    const samples = { cpuMs: [], gpuMs: [], drawCalls: [], triangles: [], renderPasses: [], computePasses: [] };
    const rooms = new Map(), renderSizes = new Set(), resolutions = [], gpuFrames = [], gpuNames = new Set();
    const { targetMs } = this.tour.budget;
    let overTarget = 0;
    this.window.forEach((ms, costs, frame, kept) => {
      if (ms > targetMs) overTarget++;
      for (const key in samples) if (Number.isFinite(frame[key])) samples[key].push(frame[key]);
      if (frame.gpuStages) {
        gpuFrames.push(frame.gpuStages);
        for (const name in frame.gpuStages) gpuNames.add(name);
      }
      const { quality, buffer: [width, height], sceneScale, shadowScale } = frame;
      let run = resolutions.at(-1);
      if (!run || run.quality !== quality || run.width !== width || run.height !== height ||
          run.sceneScale !== sceneScale || run.shadowScale !== shadowScale) {
        run = { quality, width, height, sceneScale, shadowScale, decision: frame.decision, frames: 0, ms: 0 };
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
      timing: 'Top 20 exclusive CPU stages by total time. GPU draw spans sampled separately up to 4 times/s, excluding raw light tracing. CPU and GPU can overlap. Null means no valid samples.',
      backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2',
      adapter: adapter ? { vendor: adapter.vendor, architecture: adapter.architecture, fallback: adapter.isFallbackAdapter } : null,
      browser: navigator.userAgent, viewport: [innerWidth, innerHeight], pixelRatio: devicePixelRatio,
      targetMs, overTarget, resolutions, renderSizes: [...renderSizes],
      verticalFov: camera.fov, furniture: furnished(), ghost: walker.ghost,
      ...stats, gpuTop,
      metrics: Object.fromEntries(Object.entries(samples).map(([name, values]) => [name, distribution(values)])),
      rooms: [...rooms.values()].map(({ room, frames, ms, maxMs }) => ({ room, frames, averageMs: ms / frames, maxMs })),
    };
  }
}
