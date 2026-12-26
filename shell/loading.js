// Start only after the visitor has selected a house. Idle time at Home
// must not affect elapsed time or the next twenty load estimates.
globalThis.houseLoading = (() => {
  const key = 'houseapp-load-times-v1', limit = 20;
  const stages = {
    engine: 'Loading the 3D engine',
    data: 'Reading floor plans and textures',
    graphics: 'Starting the graphics device',
    structure: 'Building walls, floors and doors',
    materials: 'Preparing surfaces and lighting',
    furniture: 'Placing furniture',
    assets: 'Finishing models and textures',
    lighting: 'Indexing rooms and furniture',
    shaders: 'Compiling room shaders',
    mirrorShaders: 'Preparing mirrors',
    restore: 'Restoring your last visit',
    preview: 'Drawing the first view',
  };
  const names = Object.keys(stages);
  function read() {
    try {
      const runs = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(runs)) return runs.filter(run => run && names.every(id =>
        Number.isFinite(run[id]) && run[id] >= 0 && run[id] < 3600000) && names.some(id => run[id] > 0)).slice(-limit);
    } catch { /* Storage can be blocked or contain interrupted data. */ }
    return [];
  }

  const previous = read(), count = previous.length, timings = {};
  // Blend equal steps with their measured costs. Keep a visible step even
  // when a fast stage usually completes within one clock tick.
  const warm = count >= 3;
  const means = names.map(id => warm ? previous.reduce((sum, run) => sum + run[id], 0) / count : 1);
  const average = means.reduce((a,b) => a + b, 0) / names.length;
  const confidence = warm ? Math.min(.9, .5 + count / 40) : 0;
  const weights = means.map(mean => average + confidence * (mean - average));
  const total = weights.reduce((a, b) => a + b, 0);
  const byId = id => document.getElementById(id);
  const task = byId('load-task'), eta = byId('load-eta'), history = byId('load-history');
  const bar = document.querySelector('#loading [role=progressbar]'), percent = byId('load-percent');
  const started = performance.now();
  let index = 0, since = started, completed = 0, shown = 0, stopped = false;

  function duration(ms) {
    const seconds = Math.ceil(ms / 1000);
    return seconds < 60 ? seconds + 's' : Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's';
  }

  function show(value) {
    if (shown === value) return;
    shown = value;
    bar.setAttribute('aria-valuenow', value);
    bar.firstElementChild.style.transform = 'scaleX(' + value / 100 + ')';
    percent.textContent = value + '%';
  }

  function update() {
    const now = performance.now(), elapsed = now - since, weight = weights[index];
    // Interpolate only within the current task. Time alone cannot complete it.
    const partial = warm ? Math.min(.9, elapsed / weight) : 0;
    show(Math.min(99, Math.floor(100 * (completed + weight * partial) / total)));
    const future = Math.max(0, total - completed - weight);
    const remaining = future + Math.max(0, weight - elapsed);
    const text = !warm ? duration(Math.floor((now - started) / 1000) * 1000) + ' elapsed'
      : remaining < 1 ? 'Finishing up…' : 'About ' + duration(remaining) + ' left';
    if (eta.textContent !== text) eta.textContent = text;
  }

  function label() {
    task.textContent = stages[names[index]];
    const left = names.length - index;
    history.textContent = left + (left === 1 ? ' step left' : ' steps left') +
      (warm ? ' · ' + count + ' loads' : '');
    update();
  }

  function closeStage() {
    const now = performance.now();
    timings[names[index]] = now - since;
    since = now;
    completed += weights[index];
  }

  label();
  const timer = setInterval(update, 250);
  function stop() { clearInterval(timer); stopped = true; }

  return {
    stage(id, title) {
      closeStage();
      index = names.indexOf(id);
      label();
      if (title) task.textContent = title;
    },
    // Give the browser a chance to paint before CPU-heavy work.
    paint() {
      if (document.hidden) return;
      return new Promise(done => requestAnimationFrame(() => setTimeout(done, 0)));
    },
    stop,
    finish() {
      if (stopped) return;
      stop();
      closeStage();
      show(100);
      history.textContent = 'All steps complete';
      task.textContent = 'Ready';
      eta.textContent = 'Loaded in ' + duration(since - started);
      // Re-read in case another tab finished during this load.
      if (!names.every(id => Number.isFinite(timings[id]))) return;
      try { localStorage.setItem(key, JSON.stringify([...read(), timings].slice(-limit))); } catch { /* private window or full storage */ }
    },
  };
})();
