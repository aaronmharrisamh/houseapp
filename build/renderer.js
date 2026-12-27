import { WebGPURenderer } from 'three';

// The viewer and Studio both stop drawing when idle. Returning to the page
// invalidates the presented image even if the camera and dimensions match.
export async function createDisplay(canvas) {
  const options = {
    canvas, antialias: true, forceWebGL: new URLSearchParams(location.search).has('webgl'),
    requiredLimits: { maxStorageBuffersPerShaderStage: 8, maxStorageBufferBindingSize: 134217728 }
  };
  let renderer, hooks, dirty = true, suspended = false, closed = false;
  let lost = false, rebuilding = false, failed = false, lastAttempt = -Infinity;
  let notice, timeout;

  async function open() {
    const next = new WebGPURenderer(options);
    await next.init();
    // A canvas keeps the context type it first acquired, including the
    // automatic WebGL fallback on phones without a usable WebGPU adapter.
    options.forceWebGL = !next.backend.isWebGPUBackend;
    next.onDeviceLost = () => loss(next);
    // Three skips the 'destroyed' reason. Ignore our own disposal, but
    // also recover if a live device is destroyed outside the render loop.
    next.backend.device?.lost.then(info => { if (info.reason === 'destroyed') loss(next); });
    return next;
  }

  function tick(now) {
    if (closed || suspended || document.hidden || lost) return;
    if (dirty) {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      dirty = false;
      hooks.resume(now);
    }
    hooks.frame(now);
  }

  function message(text, retry = false) {
    if (!notice) {
      notice = document.createElement('button');
      notice.type = 'button';
      notice.className = 'graphics-status';
      notice.setAttribute('aria-live', 'polite');
      notice.onclick = () => { failed = false; wake(); };
      document.body.append(notice);
    }
    notice.disabled = !retry;
    notice.textContent = text;
  }

  function loss(source) {
    if (closed || source !== renderer || lost) return;
    lost = true;
    source.setAnimationLoop(null);
    // A failing replacement must not start an endless cycle of allocations.
    failed = performance.now() - lastAttempt < 10000;
    wake();
  }

  function wake() {
    dirty = true;
    if (!lost || !hooks || closed || suspended || document.hidden || rebuilding) return;
    if (failed) { message('Try restoring the 3D view again', true); return; }
    message('Restoring the 3D view…');
    if (renderer?.backend.gl?.isContextLost()) {
      // Three cancels webglcontextlost. Wait for Chrome to return a usable
      // context before constructing the new renderer on this same canvas.
      clearTimeout(timeout);
      timeout = setTimeout(() => message('Waiting for the browser to restore graphics…'), 10000);
      return;
    }
    if (canvas.clientWidth && canvas.clientHeight) void rebuild();
  }

  async function rebuild() {
    rebuilding = true;
    clearTimeout(timeout);
    lastAttempt = performance.now();
    try {
      // Detach first. A retry after a failed allocation must never dispose
      // the old renderer twice or handle a delayed loss from that device.
      const previous = renderer;
      renderer = null;
      await previous?.dispose();
      if (closed) return;
      renderer = await open();
      if (closed) { await renderer.dispose(); return; }
      hooks.restore(renderer);
      lost = false;
      renderer.setAnimationLoop(tick);
      notice?.remove();
      notice = null;
    } catch (error) {
      if (closed) return;
      console.warn('Could not restore the 3D view.', error);
      failed = true;
      message('Try restoring the 3D view again', true);
    } finally { rebuilding = false; }
  }

  function pause() { suspended = true; }
  function resume() { suspended = false; wake(); }
  const observer = new ResizeObserver(wake);
  function start(callbacks) {
    hooks = callbacks;
    observer.observe(canvas);
    if (lost) wake();
    else renderer.setAnimationLoop(tick);
  }

  renderer = await open();
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('freeze', pause);
  document.addEventListener('resume', resume);
  window.addEventListener('pageshow', resume);
  window.addEventListener('focus', wake);
  canvas.addEventListener('webglcontextrestored', wake);
  window.addEventListener('pagehide', event => {
    if (event.persisted) { pause(); return; }
    // An actual exit releases GPU memory. Never recover this deliberate loss.
    closed = true;
    observer.disconnect();
    clearTimeout(timeout);
    if (!renderer) return;
    renderer.setAnimationLoop(null);
    const { device, gl } = renderer.backend;
    if (device) device.destroy();
    else gl?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  return { start, get renderer() { return renderer; }, get lost() { return lost; } };
}
