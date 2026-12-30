// How a person moves and looks:
//   Click the floor: walk there. Hold the left or the right button and move the mouse: turn.
//   Hold the middle button and move the mouse: move across the floor. A short right click opens the menu.
//   W A S D or the arrow keys: walk and turn. Shift: faster. F: lock the mouse, so that it always turns the view.
//   Mouse wheel: the field of view. 0: back to the normal field of view.
// The tools and the furniture come first: onPress can take the left button, and onClick decides what a click does.
import * as THREE from 'three';
import { TouchTravel } from './gestures.js';
import { EYE, RouteSearch } from './walk.js';
import { toWorld } from '../shared/kit.js';

const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
const WALK = 5.5, FAST = 10, STILL = 5;                    // feet each second, and the pixels that a hand moves in a click
const GRAVITY = 32.2, JUMP = 1.65, CROUCH = 2.15;         // feet and seconds
const BRAKE = 8;                                          // feet per second squared
const RAD = Math.PI / 180, calm = matchMedia('(prefers-reduced-motion: reduce)');
const LOOK_KEY = 'houseapp-controls';
const DEFAULT_LOOK = {
  desktop: { invertX: false, invertY: false, portrait: 1.4, landscape: 1.2 },
  mobile: { invertX: true, invertY: true, portrait: 2, landscape: 1.2 },
  sticks: { swapSticks: false, invertStickY: false, analog: false, moveSensitivity: 1, lookSensitivity: 1, tightness: 1, stickSize: 100 }
};

function savedLook() {
  const settings = structuredClone(DEFAULT_LOOK);
  try {
    const saved = JSON.parse(localStorage.getItem(LOOK_KEY));
    if (!saved || typeof saved !== 'object') return settings;
    // The old shared horizontal switch applied to swipes. Start mouse look uninverted.
    const { invertY, portrait, landscape } = saved;
    const profiles = saved.mobile || saved.desktop || saved.sticks ? saved :
      { mobile: saved, desktop: { invertY, portrait, landscape }, sticks: saved };
    // Migrate only full, unmodified swipe presets. After a save, 1.4 is
    // an explicit choice, even if all other controls match the old defaults.
    const mobile = profiles.mobile;
    if (!saved.swipeVersion && mobile?.invertX === true && mobile.portrait === 1.4 && mobile.landscape === 1.2 &&
        (mobile.invertY === true || (profiles.sticks?.tightness === undefined && mobile.invertY === false))) {
      profiles.mobile = { ...mobile, ...DEFAULT_LOOK.mobile };
    }
    for (const [group, profile] of Object.entries(settings)) {
      for (const key of Object.keys(profile)) {
        const value = profiles[group]?.[key];
        if (typeof profile[key] === 'boolean') {
          if (typeof value === 'boolean') profile[key] = value;
        } else if (Number.isFinite(value)) {
          if (key === 'stickSize') profile[key] = THREE.MathUtils.clamp(Math.round(value), 70, 100);
          else if (value >= .5 && value <= (group === 'sticks' ? 2 : 3)) profile[key] = Math.round(value * 10) / 10;
        }
      }
    }
  } catch { /* Storage may be unavailable or contain an older format. */ }
  return settings;
}

// ---- The field of view ----------------------------------------------------------------

// The lens readout shows the horizontal angle. Three.js takes a vertical
// angle. On narrow displays leave a little room to zoom out without stretching.
const DEFAULT_HORIZONTAL = 120, DEFAULT_VERTICAL_LIMIT = 90;
const LEAST = 14, MOST = 95, WIDEST = 138;
const NOTCH = 1.1;
const half = angle => Math.tan(angle * RAD / 2), angleOf = h => Math.atan(h) * 2 / RAD;
export const sideways = (angle, shape) => angleOf(half(angle) * shape);
export const naturalView = shape => Math.min(DEFAULT_VERTICAL_LIMIT, angleOf(half(DEFAULT_HORIZONTAL) / shape));
export const viewLimits = shape => [LEAST, Math.min(MOST, angleOf(half(WIDEST) / shape))];

// ---- The controls --------------------------------------------------------------------------

export class Controls {
  ability = 1;
  dream = false;
  drift = [0, 0];
  vertical = 0;
  travel = new TouchTravel();
  pad = [0, 0];          // horizontal and forward input, independent of held keys
  lookPad = [0, 0];      // right and up, at most one unit of deflection
  lookSettings = savedLook();
  pointerDevice = 'desktop';

  constructor(canvas, walker, camera, picker) {
    Object.assign(this, { canvas, walker, camera, picker });
    this.yaw = 0;               // degrees: 0 looks to the back of the house, 90 looks to the right
    this.pitch = -4;
    this.keys = new Set();
    this.speed = [0, 0];
    this.eye = walker.z + EYE;
    this.floor = walker.z;
    this.path = null;
    this.search = new RouteSearch();
    this.goal = null;           // the place of a click, until the person is there
    this.pointer = { x: 0, y: 0, inside: false };
    this.sensitivity = 1;
    this.shape = 16 / 9;
    this.zoom = this.zoomTo = 1;      // how many times larger than normal. The view follows zoomTo smoothly.
    this.spin = [0, 0];               // the last turn goes on for a moment when the button goes up
    this.trail = [];

    addEventListener('keydown', e => {
      this.fast = e.shiftKey;
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, dialog')) return;
      if (e.code === 'KeyF' && !e.repeat) { this.lock(!this.mouseLocked); return; }
      if (e.code === 'Digit0' && !document.documentElement.hasAttribute('data-mobile') && !e.repeat) { this.normalView(); return; }
      if (e.code === 'Space' || e.code === 'KeyC') {
        if (this.locked || e.defaultPrevented || this.busy?.() || e.target.closest?.('button, select, [contenteditable]')) return;
        e.preventDefault();
        if (e.repeat) return;
        this.onUser?.();
        if (this.pendingWalk) this.stopWalk();
        if (e.code === 'KeyC') this.keys.add(e.code);
        else this.jump();
        this.onInput?.();
        return;
      }
      if (!(e.code in KEYS) && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
      e.preventDefault();
      if (this.locked) return;
      this.onUser?.();
      this.keys.add(e.code);
      if (e.code in KEYS) this.stopWalk();
      else this.steer = false;
      this.onInput?.();
    });
    addEventListener('keyup', e => { this.fast = e.shiftKey; if (this.keys.delete(e.code)) this.onInput?.(); });
    addEventListener('blur', () => { this.keys.clear(); this.release(); });
    document.addEventListener('pointerlockchange', () => { this.mouseLocked = document.pointerLockElement === canvas; this.release(); this.onLock?.(this.mouseLocked); });

    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => this.press(e));
    const mine = e => this.pointerId == null || this.pointerId === e.pointerId;
    canvas.addEventListener('pointermove', e => { if (mine(e)) this.moveMouse(e); });
    canvas.addEventListener('pointerup', e => { if (mine(e)) this.up(e); });
    canvas.addEventListener('pointercancel', e => { if (mine(e)) this.release(); });
    canvas.addEventListener('pointerleave', e => { if (mine(e)) this.pointer.inside = false; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (!this.onWheel?.(e)) this.wheel(e); }, { passive: false });
    // Without this, a wheel click starts the scroll mode of the browser.
    canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
  }

  jump() {
    if (!this.locked && !this.walker.lift && !this.vertical) this.vertical = Math.sqrt(2 * GRAVITY * JUMP * this.ability);
  }

  movePad(side, ahead) {
    if (side === this.pad[0] && ahead === this.pad[1]) return;
    if (side || ahead) {
      if (this.locked) return;
      this.onUser?.();
      this.stopWalk();
    }
    if (side || ahead) this.padMotion = true;
    this.pad = [side, ahead];
    this.onInput?.();
  }

  lookDevice(pointerType) {
    if (this.mouseLocked) return 'desktop';
    if (!pointerType) return matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
    return pointerType === 'touch' || pointerType === 'pen' ? 'mobile' : 'desktop';
  }

  setLookSettings(group, changes = DEFAULT_LOOK[group]) {
    Object.assign(this.lookSettings[group], changes);
    try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...this.lookSettings, swipeVersion: 2 })); } catch { /* Session only. */ }
  }

  aimPad(right, up) {
    if (right || up) {
      if (this.locked) return;
      this.onUser?.();
      this.steer = false;
      this.spin = this.drift = [0, 0];
    }
    this.lookPad = [right, up];
  }

  // The point of the screen that the controls use, from -1 to 1. With a locked mouse it is the middle.
  spot(e = this.pointer) {
    if (this.mouseLocked) return [0, 0];
    const box = this.canvas.getBoundingClientRect();
    return [((e.clientX ?? e.x) - box.left) / box.width * 2 - 1, 1 - ((e.clientY ?? e.y) - box.top) / box.height * 2];
  }
  pick(e = this.pointer, options) { return this.picker.from(this.camera, ...this.spot(e), options); }

  // ---- The mouse ----

  press(e) {
    if (this.locked || this.button !== undefined && this.button !== null) return;
    // A press may be a look drag or a door tap. Wait for the gesture
    // before replacing an active or pending walk.
    this.pressedDoor = e.button === 0 && (this.path || this.pendingWalk) ?
      this.pick(e, { glass:true })?.door : null;
    this.canvas.focus({ preventScroll: true });
    this.track(e);
    if (e.button > 2) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointerId = e.pointerId;
    this.button = e.button;
    this.far = 0;
    this.last = [e.clientX, e.clientY];
    this.spin = [0, 0];
    this.trail = [];
    // The left button takes a piece of furniture if a tool wants that.
    this.grab = e.button === 0 ? this.onPress?.(e) ?? null : null;
    this.held = e.button === 1 ? this.floorBelow(e) : null;
    this.onInput?.();
  }

  track(e) { Object.assign(this.pointer, { x: e.clientX, y: e.clientY, inside: true }); }
  // True while a button is down and the mouse has moved.
  get dragging() { return this.button !== undefined && this.button !== null && this.far > STILL; }

  moveMouse(e) {
    this.track(e);
    const dx = this.mouseLocked ? e.movementX : this.last ? e.clientX - this.last[0] : 0, dy = this.mouseLocked ? e.movementY : this.last ? e.clientY - this.last[1] : 0;
    this.last = [e.clientX, e.clientY];
    const down = this.button === 0 || this.button === 1 || this.button === 2, before = this.dragging;
    if (down) this.far += Math.abs(dx) + Math.abs(dy);
    if (this.locked) return;
    if (this.dragging !== before) this.onInput?.();
    if (this.grab) { if (this.far > STILL || this.grab.started) this.grab.drag(e); if (!this.mouseLocked) return; }
    if (this.button === 1 && !this.mouseLocked) { if (this.far > STILL) { this.onUser?.(); this.stopWalk(); this.pull(e, dx, dy); } return; }
    if (!this.mouseLocked && !down) return;
    // Follow the input even on a hybrid device. A flick keeps the profile
    // of its drag after release. Hovering or resizing cannot change it.
    const device = this.lookDevice(e.pointerType);
    if (this.pointerDevice !== device) {
      this.spin = this.drift = [0, 0];
      this.pointerDevice = device;
    }
    const turn = this.camera.fov / this.canvas.clientHeight * 1.35 * this.sensitivity;
    if (this.dream && !calm.matches) {
      // Mouse displacement adds angular velocity. Friction integrates the
      // impulse over the next few frames, even after the mouse stops.
      this.drift = [dx, -dy].map((v, i) => THREE.MathUtils.clamp(this.drift[i] + v * turn * 6.6, -280, 280));
      this.steer = false;
      return;
    }
    this.turnBy(dx * turn, -dy * turn);
    this.trail.push([performance.now(), dx * turn, -dy * turn]);
    if (this.trail.length > 12) this.trail.shift();
    if (this.far > STILL || (this.mouseLocked && (dx || dy))) { this.onUser?.(); this.steer = false; }         // a person can look around during a walk
  }
  // Only manual camera input comes through here. Walking, tours and furniture
  // use world directions, independent of how a visitor prefers to look.
  turnBy(yaw, pitch, device = this.pointerDevice) {
    const stick = device === 'sticks';
    const camera = this.lookSettings[stick ? 'mobile' : device];
    const invertY = stick ? this.lookSettings.sticks.invertStickY : camera.invertY;
    // A swipe pulls the scene. A stick points the camera.
    this.yaw += (!stick && camera.invertX ? -yaw : yaw) * (this.shape > 1 ? camera.landscape : camera.portrait);
    this.pitch = THREE.MathUtils.clamp(this.pitch + (invertY ? -pitch : pitch), -85, 85);
  }

  up(e) {
    if (e.button !== this.button) return;
    this.pointerId = null;
    const still = this.far <= STILL, { grab, button } = this;
    this.button = null;
    this.grab = this.held = null;
    if (grab?.started) grab.drop(e);
    else if (still && button === 0) this.onClick?.(e, grab, this.pressedDoor);
    else if (still && button === 1) this.goBelow(e);
    else if (still && button === 2) this.onMenu?.(e);
    else if (button !== 1 && !this.mouseLocked && !calm.matches && !this.dream) {
      // The view glides to its rest when the mouse still moves at the end.
      const now = performance.now(), late = this.trail.filter(t => now - t[0] < 90), time = late.length > 1 ? (now - late[0][0]) / 1000 : 0;
      if (time > 0.01) this.spin = [1, 2].map(k => Math.max(-100, Math.min(100, late.reduce((s, t) => s + t[k], 0) / time)));
    }
    this.onInput?.();
  }

  // Ends each press, for example when the window loses the keyboard.
  release() {
    this.pointerId = null;
    if (this.grab?.started) this.grab.drop();
    this.grab = this.button = this.held = null;
    this.last = null;
    this.onInput?.();
  }

  lock(on) { if (on) Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {}); else document.exitPointerLock?.(); }

  // ---- The middle button: the floor stays below the pointer, and the person moves ----

  // The point of the floor below the pointer, on the level of the feet. Near the horizon the point is 12 feet away.
  floorBelow(e) {
    const [sx, sy] = this.spot(e), v = new THREE.Vector3(sx, sy, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const height = this.eye - this.walker.z;
    const flat = Math.hypot(v.x, v.z), down = Math.max(-v.y / Math.max(flat, 1e-4), height / 12), far = height / down;
    return [this.walker.x + v.x / flat * far, this.walker.y - v.z / flat * far];
  }
  pull(e) {
    if (!this.held) return;
    this.look();
    const now = this.floorBelow(e), dx = this.held[0] - now[0], dy = this.held[1] - now[1], d = Math.hypot(dx, dy), k = d > 2 ? 2 / d : 1;
    if (d < 1e-4) return;
    this.walker.move(dx * k * this.ability, dy * k * this.ability);
    this.look();
    // A wall can stop the person. Then the hand slides, and it holds the floor at its new place.
    this.held = this.floorBelow(e);
  }

  // ---- The wheel: the field of view ----

  // The shape of the screen changed. The part that a person chose stays.
  fit(shape) { this.shape = shape; this.zoom = this.zoomTo = this.inLimits(this.zoomTo); this.lens(); }
  get natural() { return naturalView(this.shape); }
  inLimits(zoom) { const h = half(this.natural), [least, most] = viewLimits(this.shape); return Math.max(h / half(most), Math.min(h / half(least), zoom)); }
  viewOf(zoom) { return angleOf(half(this.natural) / zoom); }

  wheel(e) {
    if (this.locked) return;
    const size = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1), steps = e.ctrlKey && Math.abs(size) < 40 ? -size / 12 : -size / 100;       // two fingers on a touchpad come with ctrlKey and small steps
    const before = this.zoomTo;
    let zoom = this.inLimits(before * NOTCH ** Math.max(-3, Math.min(3, steps)));
    // The normal view holds the wheel for a moment.
    if (Math.abs(Math.log(zoom)) < 0.03 || (before - 1) * (zoom - 1) < 0) zoom = 1;
    this.zoomTo = zoom;
    this.onView?.(zoom === before ? 'end' : zoom === 1 ? 'normal' : 'step');
  }
  normalView() { if (this.locked) return; this.zoomTo = 1; this.onView?.('normal'); }
  lens() { this.camera.fov = this.viewOf(this.zoom); this.camera.aspect = this.shape; this.camera.updateProjectionMatrix(); }

  // ---- Walks ----

  stopWalk() {
    this.search.cancel();
    this.pendingWalk = this.path = this.goal = null;
  }

  // The free place on the floor for a point of the screen, or for the thing at that point. null when there is none.
  placeBelow(e = this.pointer) {
    const hit = this.pick(e, { glass: true });
    if (!hit) return null;
    const { house } = this.walker, [x, y, up] = hit.feet, level = house.levelAt(up - 0.5), ground = this.walker.ground(x, y, up + 0.3), n = hit.normal;
    if (ground !== null && !this.walker.touch(x, y, ground)) return [x, y, ground];
    // The floor in front of a wall is in the room of the side that the person sees, and not behind the wall.
    const room = house.roomAt(level, x + n.x * 0.5, y - n.z * 0.5);
    return (room && this.walker.freeNear(x, y, level.z, 4, room)) ?? this.walker.freeNear(x, y, level.z, 4);
  }
  // Walks to the floor below the pointer, or to the floor in front of the thing there.
  async goBelow(e) {
    const place = this.placeBelow(e);
    if (!place) return false;
    this.onUser?.();
    if (!await this.walkTo(place) || !this.path) return false;
    this.goal = place;
    this.steer &&= this.path.length > 1;           // a straight walk keeps the view, and a walk around corners turns it
    return true;
  }

  // Puts the eye at its height at once.
  settle() {
    this.travel.clear();
    this.drift = [0, 0];
    this.vertical = this.walker.lift = this.walker.duck = 0;
    this.floor = this.walker.z;
    this.eye = this.floor + EYE;
    this.speed = [0, 0];
    this.spin = [0, 0];
  }

  // The ground coordinate stays on the floor plan while the body is in the air.
  stance(dt) {
    const w = this.walker;
    this.floor += (w.z - this.floor) * Math.min(1, dt * 10);
    const target = this.keys.has('KeyC') ? CROUCH : 0;
    w.duck += (target - w.duck) * (1 - Math.exp(-dt * 14));
    if (Math.abs(target - w.duck) < 0.001) w.duck = target;
    if (this.vertical || w.lift) {
      w.lift += (this.vertical - GRAVITY * dt / 2) * dt;
      this.vertical -= GRAVITY * dt;
      const above = this.picker.cast(toWorld(w.x, w.y, w.z + 3), new THREE.Vector3(0, 1, 0), { furniture: !w.ghost, far: 1.45 });
      const limit = above ? Math.max(0, above.feet[2] - w.z - EYE + w.duck - 0.24) : JUMP;
      if (w.lift > limit) { w.lift = limit; this.vertical = Math.min(0, this.vertical); }
      if (w.lift <= 0) w.lift = this.vertical = 0;
      if (!w.lift && !w.ghost && w.touch(w.x, w.y, w.z)) {
        const clear = w.freeNear(w.x, w.y, w.z, 4, w.house.roomAt(w.house.levelAt(w.z), w.x, w.y));
        if (clear) w.place(...clear);
      }
    }
    this.eye = this.floor + EYE + w.lift - w.duck;
  }

  // Without a pace, a long walk is faster than a short one.
  async walkTo(place, pace = null) {
    this.stopWalk();
    // A manual turn while the route worker runs also cancels auto-steering.
    this.steer = !this.lookPad.some(Boolean) && !this.keys.has('ArrowLeft') && !this.keys.has('ArrowRight');
    const start = performance.now();
    const w = this.walker, { x, y, z, ghost, routeRevision } = w, from = [x,y,z];
    let path, kind = 'direct', mainMs;
    if (!w.touch(...place, ghost) && w.straight(from,place,ghost)) {
      path = [from,place];
      mainMs = performance.now() - start;
    } else {
      const checkMs = performance.now() - start;
      this.speed = [0,0];
      const request = this.pendingWalk = this.search.search(w,from,place);
      const result = await request;
      if (this.pendingWalk !== request) return null;
      this.pendingWalk = null;
      if (!result || this.locked || w.x !== x || w.y !== y || w.z !== z ||
          ghost !== w.ghost || routeRevision !== w.routeRevision) return null;
      ({path,kind,mainMs} = result);
      mainMs += checkMs;
    }
    this.onRoute?.({ kind, mainMs, elapsedMs: performance.now() - start, found: !!path });
    if (path) {
      this.path = path.slice(1);
      const length = this.left();
      this.pace = Math.min(pace ?? Math.min(FAST, WALK + 0.17 * length), Math.sqrt(10 * length));
      this.ramp = Math.max(0.24, this.pace / 7);
      this.elapsed = this.slow = 0;
      this.initialSpeed = Math.hypot(...this.speed);
    }
    return !!path;
  }
  // The feet that are left on the path.
  left() { let from = [this.walker.x, this.walker.y], sum = 0; for (const p of this.path) { sum += Math.hypot(p[0] - from[0], p[1] - from[1]); from = p; } return sum; }

  // Goes to a room at once and looks to its center.
  goTo(room, yaw = null) {
    this.onUser?.();
    const xs = room.poly.map(p => p[0]), ys = room.poly.map(p => p[1]);
    const center = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const view = this.walker.house.views.find(v => v.level === room.level.id && v.room === room.name);
    const place = (view && this.walker.freeNear(view.x, view.y, room.level.z, 6, room)) ?? this.walker.freeNear(...center, room.level.z, 12, room);
    if (!place) return false;
    this.walker.place(...place);
    this.yaw = yaw ?? view?.yaw ?? Math.atan2(center[0] - place[0], center[1] - place[1]) * 180 / Math.PI;
    this.pitch = -4;
    this.stopWalk();
    this.settle();
    return true;
  }

  step(seconds) {
    const { walker } = this;
    if (this.locked) return;
    // The field of view comes to its new value fast at the start and slowly at the end.
    if (this.zoom !== this.zoomTo) {
      const k = 1 - Math.exp(-seconds * 13);
      this.zoom *= (this.zoomTo / this.zoom) ** k;
      if (Math.abs(this.zoomTo / this.zoom - 1) < 0.0007) this.zoom = this.zoomTo;
      this.lens();
    }
    if (this.dream && (this.drift[0] || this.drift[1])) {
      const k = Math.exp(-seconds * 6);
      this.turnBy(...this.drift.map(v => v * (1 - k) / 6));
      this.drift = this.drift.map(v => Math.abs(v * k) < 0.1 ? 0 : v * k);
    }
    if (this.spin[0] || this.spin[1]) {
      this.turnBy(this.spin[0] * seconds, this.spin[1] * seconds);
      this.spin = this.spin.map(v => { v *= Math.exp(-seconds * 10.5); return Math.abs(v) < 0.8 ? 0 : v; });
    }
    // Stick deflection sets a rate, so a held thumb keeps turning between events.
    const [right, up] = this.lookPad;
    if (right || up) {
      const { lookSensitivity } = this.lookSettings.sticks;
      const rate = seconds * lookSensitivity / this.zoom;
      this.turnBy(right * 90 * rate, up * 72 * rate, 'sticks');
    }
    if (this.keys.has('ArrowLeft')) this.yaw -= 90 * seconds;
    if (this.keys.has('ArrowRight')) this.yaw += 90 * seconds;
    let [side, ahead] = this.pad;
    side *= .86;
    for (const key of this.keys) if (key in KEYS) { side += KEYS[key][0]; ahead += KEYS[key][1]; }

    const a = this.yaw * RAD, factor = this.ability * (1 - 0.48 * walker.duck / CROUCH), top = (this.fast ? FAST : WALK) * factor;
    let want = [0, 0], onPath = false;
    if (side || ahead) {
      const n = top / Math.max(1, Math.hypot(side, ahead));
      want = [(Math.sin(a) * ahead + Math.cos(a) * side) * n, (Math.cos(a) * ahead - Math.sin(a) * side) * n];
    } else if (this.path?.length) {
      const [x, y] = this.path[0], dx = x - walker.x, dy = y - walker.y, d = Math.hypot(dx, dy);
      if (d < 0.4 && this.path.length > 1 || d < 0.012) { this.path.shift(); this.slow = 0; }
      if (this.path.length) {
        const [x, y] = this.path[0], dx = x - walker.x, dy = y - walker.y, d = Math.hypot(dx, dy) || 1e-6;
        // Ease by time on departure and by remaining distance on arrival. A corner
        // does not restart the ramp. The final step cannot overshoot the target.
        this.elapsed += seconds;
        const now = Math.hypot(...this.speed), cruise = this.pace * factor;
        const t = Math.min(1, this.elapsed / this.ramp), start = t * t * (3 - 2 * t);
        // Include half a frame of travel in the stopping distance so a long
        // frame cannot carry the walker to the destination at full speed.
        const remaining = this.left(), halfStep = BRAKE * seconds / 2;
        const limit = Math.sqrt(2 * BRAKE * remaining + halfStep ** 2) - halfStep;
        const pace = Math.min(this.initialSpeed * (1 - start) + cruise * start, limit, remaining / seconds);
        const k = now > 0.3 ? 1 - Math.exp(-seconds * 14) : 1, way = [dx / d, dy / d].map((v, i) => (now > 0.3 ? this.speed[i] / now : v) * (1 - k) + v * k), l = Math.hypot(...way) || 1;
        want = way.map(v => v / l * pace);
        onPath = true;
        // Look where the walk goes, slowly.
        if (this.steer && this.button !== 0 && this.button !== 2 && (this.path.length > 1 || d > 2.5)) {
          const turn = ((Math.atan2(dx, dy) / RAD - this.yaw) % 360 + 540) % 360 - 180;
          this.yaw += turn * Math.min(1, seconds * 2.2);
          this.pitch += (-5 - this.pitch) * Math.min(1, seconds * 1.5);
        }
      }
    }
    if (this.path && !this.path.length) { this.stopWalk(); this.speed = [0, 0]; this.onArrive?.(); }
    // Stick response is time based. Stop faster than we accelerate, without
    // changing the keyboard response or the braking curve of a planned walk.
    const movingPad = this.pad[0] || this.pad[1];
    if (onPath || (!movingPad && (side || ahead))) this.padMotion = false;
    const response = this.padMotion ? (movingPad ? 38 : 64) * this.lookSettings.sticks.tightness : 12;
    const ease = onPath ? 1 : 1 - Math.exp(-seconds * response);
    this.speed = this.speed.map((v, i) => v + (want[i] - v) * ease);
    if (Math.hypot(...this.speed) > 0.02) {
      const moved = walker.move(this.speed[0] * seconds, this.speed[1] * seconds);
      // A route that cannot continue ends, so that the person does not push against a wall.
      if (this.path?.length) { this.slow = moved < 0.2 * seconds ? (this.slow ?? 0) + seconds : 0; if (this.slow > 1) this.stopWalk(); }
    }
    if (!movingPad && Math.hypot(...this.speed) <= .02) this.padMotion = false;
    this.travel.step(seconds, this);
    // The eye follows the steps smoothly.
    this.stance(seconds);
    this.look();
  }

  look() {
    this.camera.position.copy(toWorld(this.walker.x, this.walker.y, this.eye));
    this.camera.rotation.set(this.pitch * RAD, -this.yaw * RAD, 0, 'YXZ');
    this.camera.updateMatrixWorld();      // a click can come before the next picture
  }
}
