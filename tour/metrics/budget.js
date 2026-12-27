// Scale the soft contact shadows before changing the scene. These are linear
// scales. A half-size map has a quarter as many pixels to shade and denoise.
export function contactScale(pixels) {
  return pixels < 2.3e6 ? 1 : Math.max(.5, Math.sqrt(1.5e6 / pixels));
}

const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

export class FrameBudget {
  targetMs = 1000 / 30;
  revision = 0;
  intervals = [];
  samples = [];

  reset(pixels, mode = 'auto', allowSimple = true) {
    this.gap();
    this.mode = mode;
    this.targetMs = 1000 / (mode === 'sd' ? 60 : 30);
    this.recoveryWindows = 4;
    this.index = 0;
    this.decision = null;
    if (mode === 'sd') {
      // Keep the lightweight pass active throughout SD. Space the linear
      // resolution changes about 1/8 apart, ending at 640 x 360 at 16:9.
      const floor = Math.min(1, Math.sqrt((640 * 360) / pixels));
      const count = Math.round((1 - floor) * 8);
      this.steps = [{ sceneScale: 1, shadowScale: 0 }];
      if (allowSimple) this.steps.push({sceneScale:1, shadowScale:0, simple:true});
      this.sceneStart = this.steps.length;
      for (let i = 1; i <= count; i++) {
        this.steps.push({ sceneScale: 1 - (1 - floor) * (i / count), shadowScale: 0, simple:allowSimple });
      }
      return;
    }
    const scale = contactScale(pixels);
    this.steps = [{ sceneScale: 1, shadowScale: scale }];
    if (scale > .75) this.steps.push({ sceneScale: 1, shadowScale: .75 });
    if (scale > .5) this.steps.push({ sceneScale: 1, shadowScale: .5 });
    this.sceneStart = this.steps.length;
    // Keep at least 800 x 450 pixels at 16:9, or the native size of a
    // smaller viewport. Allow more reductions on high-DPI displays.
    const floor = Math.min(1, Math.sqrt(360000 / pixels));
    for (const sceneScale of [.875, .75, .625, .5, .4375, .375, .3125]) {
      if (sceneScale < floor) break;
      this.steps.push({ sceneScale, shadowScale: .5 });
    }
    // The existing Low pipeline skips the depth, contact, denoise and bloom
    // passes. Use it only if even the smallest permitted scene is too slow.
    this.steps.push({ sceneScale: this.steps.at(-1).sceneScale, shadowScale: 0 });
  }

  get current() { return this.steps[this.index]; }

  gap() {
    this.revision++;
    this.last = null;
    this.probing = false;
    this.headroom = 0;
    this.elapsed = this.intervals.length = this.samples.length = 0;
  }

  observeGPU(ms, revision) {
    if (revision === this.revision && Number.isFinite(ms) && ms > 0) this.samples.push(ms);
  }

  // Call just before an active draw. No asynchronous sample may cross a
  // change of resolution. Only this method can advance the quality ladder.
  draw(now) {
    const last = this.last;
    this.last = now;
    if (last === null || now <= last) return false;
    const dt = now - last;
    this.intervals.push(dt);
    this.elapsed += Math.min(250, dt);
    const sd = this.mode === 'sd';
    if (this.elapsed < (sd ? 1000 : 1250)) return false;

    // GPU timestamps exclude CPU-only stalls. With no reliable timestamps
    // use the displayed cadence instead. One hitch cannot move the median.
    const gpu = this.samples.length >= 3;
    const cost = median(gpu ? this.samples : this.intervals);
    // Leave headroom for camera turns. A single delayed frame, or a CPU
    // stall with short GPU passes, is not a reason to shrink the scene.
    const missed = this.intervals.filter(ms => ms > this.targetMs * 1.15).length;
    const behind = missed >= Math.max(2, this.intervals.length * .03);
    const slowPasses = this.samples.filter(ms => ms > this.targetMs * 1.05).length;
    this.elapsed = this.intervals.length = this.samples.length = 0;
    const ratio = cost / this.targetMs;
    const threshold = sd ? (gpu ? behind ? .72 : 1 : 1.06) : (gpu ? 1.05 : 1.12);
    const reduce = ratio > threshold || (gpu && behind && slowPasses >= 2);
    // At 60 Hz a capped frame interval can't show GPU headroom. Try one
    // step up after a stable run. If it misses, wait longer before retrying.
    let limit = this.current.shadowScale ? .65 : .52;
    if (sd && !gpu) limit = 1.02;
    if (gpu && this.index > 0) {
      // Reserve 20% when restoring more pixels or full finishes.
      const previous = this.steps[this.index - 1];
      const materialCost = this.current.simple && !previous.simple ? .6 : 1;
      if (sd || previous.sceneScale > this.current.sceneScale) {
        limit = .8 * materialCost * (this.current.sceneScale / previous.sceneScale) ** 2;
      }
    }
    if (this.probing) {
      this.recoveryWindows = reduce ? Math.min(32, this.recoveryWindows * 2) : 4;
      this.probing = false;
    }
    // Repeated late frames indicate that the next size would overload
    // this view even if some sampled passes were cheap.
    this.headroom = ratio < limit && !(gpu && behind) ? this.headroom + 1 : 0;
    let next = this.index;
    if (reduce) {
      // A very slow device can skip one intermediate step. Automatic HD
      // still measures half-size shadows before reducing scene resolution.
      const lastScene = this.steps.length - (sd ? 1 : 2);
      next = Math.min(this.index + 1, this.steps.length - 1);
      if (ratio > 1.8 && next !== this.sceneStart - 1 && next < lastScene) next++;
    } else if (this.headroom >= (sd ? this.recoveryWindows : 4) && this.index > 0) next--;
    if (next === this.index) return false;
    this.decision = { source: gpu ? 'gpu' : 'interval', medianMs: cost, direction: next > this.index ? 'reduce' : 'restore' };
    this.index = next;
    this.gap();
    this.probing = sd && this.decision.direction === 'restore';
    this.last = now;
    return true;
  }
}
