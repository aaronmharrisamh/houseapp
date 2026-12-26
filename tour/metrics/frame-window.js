// The caller supplies only intervals between consecutive active draws.
// Keep individual observations for percentiles and the slow-frame report.
const WINDOW_MS = 20000, CAPACITY = 2048; // at most 1819 draws per window at the 11 ms cap
const EPSILON = 1e-6;                    // fractional milliseconds can round at a boundary
const BOUNDS = [12.5, 16.67, 20, 25, 33.33, 50, 100];
const SLOW_BOUNDS = [33.33, 66.67, 100, 150, 200, 250, 350];
const STALL_BOUNDS = [50, 100, 150, 200, 300, 500, 1000];
const percentile = (sorted, p) => sorted[Math.ceil(sorted.length * p / 100) - 1] ?? 0;

// Split intervals at one-second boundaries. A long frame can span several
// slices. Each receives its fraction of a frame and sees the original stall.
function trend(intervals, durationMs) {
  const points = [];
  let index = 0, left = intervals[0]?.kept;
  for (let end = durationMs; end > EPSILON; ) {
    const length = end % 1000 > EPSILON ? end % 1000 : 1000;
    const times = [];
    let remaining = length, frames = 0;
    while (remaining > EPSILON && index < intervals.length) {
      const taken = Math.min(remaining, left), ms = intervals[index].ms;
      times.push(ms);
      frames += taken / ms;
      remaining -= taken;
      left -= taken;
      if (left <= EPSILON) left = intervals[++index]?.kept;
    }
    points.push({ seconds: length / 1000, fps: frames * 1000 / length, p95Ms: percentile(times.sort((a, b) => a - b), 95) });
    end -= length;
  }
  return points;
}

export class FrameWindow {
  constructor(labels) {
    this.labels = labels.slice();
    this.clear();
  }

  clear() {
    this.ring = new Array(CAPACITY);
    this.first = this.frames = this.durationMs = 0;
  }

  dropFirst() {
    this.durationMs -= this.ring[this.first].kept;
    this.first = (this.first + 1) % CAPACITY;
    this.frames--;
  }

  // No sort or report allocation in the drawing loop. Copy the caller's
  // scratch measurements and reuse storage on the next pass around the ring.
  push(ms, costs, context) {
    if (!Number.isFinite(ms) || ms <= EPSILON) return;
    if (this.frames === CAPACITY) this.dropFirst();
    const slot = (this.first + this.frames++) % CAPACITY;
    const frame = this.ring[slot] ??= { costs: new Float64Array(this.labels.length) };
    frame.ms = ms;
    frame.kept = Math.min(WINDOW_MS, ms);
    frame.context = context;
    for (let i = 0; i < frame.costs.length; i++) {
      const value = costs[i];
      frame.costs[i] = Number.isFinite(value) && value > 0 ? value : 0;
    }
    this.durationMs += frame.kept;
    while (this.frames > 1 && this.durationMs - this.ring[this.first].kept >= WINDOW_MS - EPSILON) this.dropFirst();
    if (this.durationMs > WINDOW_MS) {
      this.ring[this.first].kept -= this.durationMs - WINDOW_MS;
      this.durationMs = WINDOW_MS;
    }
  }

  // Visit in capture order. The costs are owned by the ring and read-only
  // for the duration of the callback.
  forEach(visitor) {
    for (let i = 0; i < this.frames; i++) {
      const { ms, costs, context, kept } = this.ring[(this.first + i) % CAPACITY];
      visitor(ms, costs, context, kept);
    }
  }

  snapshot() {
    const { labels, frames, durationMs } = this;
    const intervals = Array.from({ length: frames }, (_, i) => this.ring[(this.first + i) % CAPACITY]);
    const times = intervals.map(f => f.ms).sort((a, b) => a - b);
    const median = percentile(times, 50);
    const bounds = median > 250 ? STALL_BOUNDS : median > 66.67 ? SLOW_BOUNDS : BOUNDS;
    const histogram = [...bounds, null].map((limit, i) => ({
      label: limit === null ? '>' + bounds.at(-1) : i ? bounds[i - 1] + '-' + limit : '<=' + limit,
      upperMs: limit, minFps: limit ? 1000 / limit : 0, maxFps: i ? 1000 / bounds[i - 1] : null, count: 0,
    }));
    let overBudget = 0;
    for (const { ms } of intervals) {
      let bin = 0;
      while (bin < bounds.length && ms > bounds[bin]) bin++;
      histogram[bin].count++;
      if (ms > BOUNDS[1]) overBudget++;
    }
    // Count each observed frame once in the histograms and timing data.
    // For the rate, only count the fraction of the oldest frame still inside.
    const oldest = intervals[0];
    const fps = frames ? (frames - 1 + oldest.kept / oldest.ms) * 1000 / durationMs : 0;
    const top = [], values = new Float64Array(frames);
    for (let index = 0; index < labels.length; index++) {
      let totalMs = 0, activeFrames = 0;
      for (let i = 0; i < frames; i++) {
        const cost = intervals[i].costs[index];
        values[i] = cost;
        totalMs += cost;
        if (cost > 0) activeFrames++;
      }
      if (!activeFrames) continue;
      values.sort();
      top.push({ name: labels[index], avgMs: totalMs / frames, p95Ms: percentile(values, 95), maxMs: values[frames - 1], totalMs, activeFrames });
    }
    top.sort((a, b) => b.totalMs - a.totalMs);
    const history = trend(intervals, durationMs);
    intervals.sort((a, b) => b.ms - a.ms);
    const slow = intervals.slice(0, 8).map(({ ms, context, costs }) => ({
      ms, context, costs: labels.map((name, i) => ({ name, ms: costs[i] }))
        .filter(c => c.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 4),
    }));
    return {
      durationMs, frames, fps, p50Ms: median, p95Ms: percentile(times, 95),
      p99Ms: percentile(times, 99), maxMs: times.at(-1) ?? 0, overBudget,
      histogram, top: top.slice(0, 20), slow, trend: history,
    };
  }
}
