// An encounter waits for actual discovery before the chase can affect the tour.
import { Vector3 } from 'three';
import { DoorDiscovery } from './discovery.js';
import { doorLine, doorSites, frameSite, crossesDoor } from '../../layout/door-sites.js';
import { visitScare } from '../../blueprint/catalogue.js';
import { FOOT } from '../shared/kit.js';
import { findCeiling, findCover } from './ambush.js';
import { Clues } from './clues.js';
import { makeMotes, makeGuideLight } from './motes.js';
import { Score, SearchMusic } from './score.js';
import { Ending } from './death.js';
import { ExitGuide } from './escape.js';

const SMALL = 0.79, SEARCH = 3500, REACH = 2.45, PACE = 2.2;
const RAD = Math.PI / 180;
const clamp = v => Math.min(1, Math.max(0, v));
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));

export function scaresEnabled(visitMode) {
  if (visitMode !== undefined) return visitMode;
  try { return localStorage.getItem('houseapp-scares') === 'on'; }
  catch { return false; }
}

export class Scare {
  constructor(tour, visitMode) {
    Object.assign(this, { tour, calm: tour.calm, scene: null, feel: [0, 0], door: null, log: [], choice: 'random' });
    this.visit = visitMode !== undefined;
    this.on = scaresEnabled(visitMode);
    this.mode = visitScare(location.search);
    if (!this.mode) {
      this.mode = 'first';
      try { if (localStorage.getItem('houseapp-scare-seen') === 'yes') this.mode = 'random'; } catch { /* This visit only. */ }
    }
    this.roll();
    this.score = new Score();
    this.music = new SearchMusic();
    this.ending = new Ending(tour, () => this.retry());
    this.prompt = document.createElement('div');
    this.prompt.id = 'escape-guide';
    this.prompt.hidden = true;
    this.prompt.setAttribute('role', 'status');
    this.prompt.innerHTML = `<svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r="19"/><path d="M0 -14L10 11 0 6 -10 11Z"/></svg>Escape the house!`;
    this.arrow = this.prompt.querySelector('svg');
    document.body.append(this.prompt);
    this.entry = [tour.walker.x, tour.walker.y, tour.walker.z];
    this.initialDoors = tour.doors.list.filter(d => d.want);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.glow = makeGuideLight(tour);
    this.motes = makeMotes(tour.scene, tour.light.gain);
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.scene) { e.preventDefault(); e.stopImmediatePropagation(); this.end(); }
      else if (this.ending.box.open) e.stopImmediatePropagation();
    }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.music.stop(); this.end(); } });

    tour.doors.onUse = (door, origin) => this.used(door, origin);
  }

  roll(random = Math.random) {
    this.exploration = new DoorDiscovery(this.tour.doors.list, random, this.tour.house, this.mode, this.tour.walker);
    this.clues?.cancel();
    this.clues = new Clues(this.clues?.routes);
    this.announced = false;
    this.frameWait = 0;
    this.music?.stop();
    this.dusk = 0;
    this.tour.light?.sunset(0);
    if (this.tour.ui) this.progress();
  }
  get searching() {
    const search = this.exploration;
    return this.on && !this.calm && search.total > 0 && !search.finished;
  }
  get remaining() { return this.exploration.remaining; }

  selectMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.syncMode();
    this.newSearch();
  }

  syncMode() {
    if (!visitScare(location.search)) return;
    const url = new URL(location.href);
    url.searchParams.set('scare', this.mode);
    history.replaceState(history.state, '', url);
  }

  confirmReveal() {
    if (!this.door || !this.exploration.pending) return;
    this.exploration.revealed = true;
    this.mode = 'random';
    this.syncMode();
    try { localStorage.setItem('houseapp-scare-seen', 'yes'); } catch { /* Keep the mode in memory. */ }
    this.progress();
  }

  progress() {
    const { ui } = this.tour;
    ui.corner.syncScares();
    if (this.on && (this.calm || !this.exploration.total)) {
      const message = this.calm ? 'Jump scares are paused in this view.' : 'This house has no doors to search.';
      ui.toasts.show(message, { key: 'scares', sign: 'ghost-off' });
      return;
    }
    if (this.on && this.exploration.unavailable) {
      ui.toasts.show('No safe doorway. Continue the tour or start a new door search in the Tour menu.',
        { key:'scares', sign:'ghost-off', duration:8000 });
      return;
    }
    if (this.on && this.exploration.clear && !this.announced) {
      this.announced = true;
      ui.toasts.show('The house is clear!', { key: 'scares', kind: 'success', duration: 7000 });
    }
  }

  newSearch() {
    this.end();
    if (this.moody) this.clearMood();
    this.tour.ui.toasts.show('New door search started', { key: 'scares', sign: 'door' });
    this.roll();
  }

  set(on) {
    const changed = this.on !== on;
    this.on = on;
    if (this.visit) {
      const url = new URL(location.href);
      url.searchParams.set('vibe', on ? '1' : '0');
      history.replaceState(history.state, '', url);
    } else try { localStorage.setItem('houseapp-scares', on ? 'on' : 'off'); } catch { /* a private window */ }
    if (!changed) return;
    this.exploration.track(this.tour.walker, false);
    if (!on) {
      this.music?.stop();
      this.end();
      if (this.moody) this.clearMood();
    }
    const { ui } = this.tour;
    const enabled = ui.mobile?.active ? 'Jump scares on' : 'Jump scares on · Esc ends an encounter';
    ui.toasts.show(on ? enabled : 'Jump scares off', {
      key: 'scares', sign: on ? 'ghost' : 'ghost-off'
    });
    this.progress();
  }

  // ---- When ----

  // A threshold can be on a porch or a landing outside the room polygons.
  get exploring() {
    const { ui, changing, shutter, mover, toolbox } = this.tour, { album } = ui;
    if (ui.mobile?.busy) return false;
    return !(document.hidden || this.tour.library?.shown || changing || shutter || mover.hold || toolbox.moving || ui.chosen || ui.welcoming || ui.touring || ui.measuring || ui.photo || ui.pack.open || ui.pack.hand || ui.menu.open || ui.top.at !== null || album.open || album.grab || this.ending.box.open);
  }

  get free() {
    const { walker, plan } = this.tour;
    return this.exploring && !!plan.room && Math.abs(walker.z - plan.room.level.z) <= 0.1;
  }

  used(door, origin) {
    if (!this.on || this.ending.box.open) return;
    if (this.scene === 'hidden' && door === this.door && !door.want) return this.over('lost');
    if (origin !== 'user') return;
    if (this.scene && !door.want && (door === this.door && this.inside || this.blocks(door))) return this.saved(door);
    if (this.searching && this.exploring) this.checked(this.exploration.open(door));
  }

  checked(check) {
    if (!check) return;
    if (check.villain && this.scene === 'hidden' && this.door !== check.door) this.over('lost');
    if (check.villain && !this.scene && !this.start('door', check)) this.missed(check.door, this.spawnSide);
    this.progress();
  }

  missed(door, side, frame = false) {
    this.exploration.miss(door, side, frame);
    this.clues.cancel();
    this.clues.wait = 0;
    this.frameWait = 0;
  }

  // ---- Where ----

  // Use the crossing direction for an open door, even if the player has
  // already taken a step into the new room.
  behind({ door, side }) {
    const { walker: w, doors } = this.tour, { m, n } = doorLine(door);
    if (!side) side = (w.x-m[0])*n[0] + (w.y-m[1])*n[1] > 0 ? -1 : 1;
    const {custom,automatic} = doorSites(w, doors.list, door, side);
    const choices = custom.filter(Boolean);
    this.spawnSide = side;
    this.triedFallback = false;
    return choices.length ? choices[Math.floor(Math.random()*choices.length)] : automatic;
  }
  // An open leaf or a high furnishing may still hide the chosen position.
  // Try the other points, the automatic position and a closer one, once.
  // Never move a visible figure. Recheck the live furniture before moving.
  tryVisiblePosition() {
    this.triedFallback = true;
    const {walker, doors, stranger} = this.tour;
    const {custom, automatic, near} = doorSites(walker, doors.list, this.door, this.spawnSide);
    const original = [stranger.x, stranger.y, stranger.z];
    for (const point of [...custom, automatic, near]) {
      if (!point) continue;
      stranger.put(...point, SMALL);
      if (this.seen) return this.discover(true);
    }
    stranger.put(...original, SMALL);
  }

  // A place that a person can see now, far away and with a free way to the person. A different or a darker room is better.
  lookFor() {
    const { walker: w, controls, picker, camera, light, house, plan, toWorld } = this.tour, eye = camera.position, found = [], zone = house.zoneAt(w.x, w.y, w.z + 3);
    if (!plan.room || plan.room.closet) return null;
    for (const turn of [0, -9, 9, -18, 18, -27, 27, -36, 36]) {
      const a = (controls.yaw + turn) * RAD;
      for (let d = 27; d >= 8; d -= 1.5) {
        const x = w.x + Math.sin(a) * d, y = w.y + Math.cos(a) * d, z = w.ground(x, y, w.z + 0.3), there = z === null || Math.abs(z - w.z) > 0.3 || w.touch(x, y, z) ? 0 : house.zoneAt(x, y, z + 3);
        if (!there || ![2.2, 5.6].every(h => { const to = toWorld(x, y, z + h).sub(eye), far = to.length(), hit = picker.cast(eye, to.normalize(), { far: far + 0.5 }); return !hit || hit.t > far - 0.15; })) continue;
        found.push({ at: [x, y, z], points: d - Math.abs(turn) * 0.12 + (there !== zone ? 4 : 0) + (light.compare([x, y, z + 3], [w.x, w.y, w.z + 5]) < 0.7 ? 5 : 0) + Math.random() * 4 });
        break;
      }
    }
    return found.sort((p, q) => q.points - p.points).slice(0, 3).find(f => w.route(f.at, [w.x, w.y, w.z], SEARCH))?.at ?? null;
  }
  // The door whose opening is below the pointer, while the stranger stands behind it. A click there closes the door, also when the leaf is not below the pointer.
  get doorBelow() {
    if (!this.closing) return null;
    const { controls, camera } = this.tour, { m, u, n, half } = doorLine(this.door), p = camera.position, ray = new Vector3(...controls.spot(), 0.5).unproject(camera).sub(p).normalize(), eye = [p.x / FOOT, -p.z / FOOT, p.y / FOOT], way = [ray.x, -ray.z, ray.y];
    const t = ((m[0] - eye[0]) * n[0] + (m[1] - eye[1]) * n[1]) / (way[0] * n[0] + way[1] * n[1]), [x, y, z] = eye.map((v, i) => v + way[i] * t);
    return t > 0 && Math.abs((x - m[0]) * u[0] + (y - m[1]) * u[1]) < half + 0.2 && z > this.door.z - 0.3 && z < this.door.z + this.door.leaves[0].height + 0.2 ? this.door : null;
  }
  get closing() { return !!(this.scene && this.door?.want && this.inside); }


  // A view test needs both a point in the frustum and a clear ray. A wall
  // between two close rooms must never trigger discovery or a capture.
  get seen() {
    const s = this.tour.stranger;
    return s.shown && this.viewAt(s.x, s.y, [s.faceZ, s.baseZ + Math.cos(s.roll) * s.height * 4.7]) === true;
  }
  // Return null when the player still needs to face the door. Only count
  // time against a blocked position while it is actually in the view.
  viewAt(x, y, heights) {
    const { picker, camera, toWorld } = this.tour;
    if (!picker.tracer.fixed) return null;
    let inFrame = false;
    for (const height of heights) {
      const point = toWorld(x, y, height), ndc = point.clone().project(camera);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || Math.abs(ndc.z) > 1) continue;
      inFrame = true;
      const ray = point.sub(camera.position), far = ray.length() - 0.08;
      if (far > 0 && !picker.cast(camera.position, ray.normalize(), { far })) return true;
    }
    return inFrame ? false : null;
  }

  // A floor may end at the outside wall. In that case use the inside edge
  // of the open frame, only after the route search found no far-side site.
  tryFrame({door, approach}, dt) {
    const {walker:w, doors} = this.tour;
    if (door.locked || !door.want || door.part < .92 || !this.exploration.pending) return;
    const {m,n} = doorLine(door), dx = w.x-m[0], dy = w.y-m[1];
    if ((dx*n[0]+dy*n[1])*approach <= 0 || Math.abs(w.z-door.z) > 1 || Math.hypot(dx,dy) > 10) return;
    const frame = frameSite(w, doors.list, door, approach);
    if (!frame) return this.missed(door, approach, true);
    const [x,y,z] = frame;
    if (Math.hypot(x-w.x,y-w.y) < 1.25) return;
    const visible = this.viewAt(x, y, [z+4.7*SMALL,z+6.52*SMALL]);
    if (visible === null) return;
    if (!visible || this.closedBetween([w.x,w.y,w.z],frame)) {
      this.frameWait += dt;
      if (this.frameWait > 2) this.missed(door, approach, true);
      return;
    }
    if (!this.start('door', {door, villain:true, frame, side:approach})) return;
    if (this.seen) this.discover(true);
    else this.over('lost');
  }

  get away() {
    const { stranger: s, walker: w } = this.tour;
    return Math.hypot(s.x - w.x, s.y - w.y, 2 * (s.z - w.z));
  }
  get close() {
    const { stranger: s, walker: w, picker, toWorld } = this.tour;
    if (this.away > REACH) return false;
    const a = [s.x, s.y, s.z], b = [w.x, w.y, w.z];
    if (this.closedBetween(a, b)) return false;
    const from = toWorld(s.x, s.y, s.z + 3), ray = toWorld(w.x, w.y, w.z + 3).sub(from);
    const far = ray.length();
    return far < 0.01 || !picker.cast(from, ray.normalize(), { far, furniture: false });
  }
  blocks(door) {
    const { stranger: s, walker: w } = this.tour;
    return this.closedBetween([s.x, s.y, s.z], [w.x, w.y, w.z], [door]) === door;
  }
  closedBetween(from, to, doors = this.tour.doors.list) {
    return doors.find(door => !door.want && crossesDoor(from, to, door)) ?? null;
  }


  start(way, what = null) {
    if (!this.on || (way === 'door' && !what?.villain)) return false;
    const { stranger: s, walker: w } = this.tour;
    if (this.scene) this.end();
    const door = way === 'door' ? what.door : null;
    let at, ceiling = 0;
    if (door) {
      at = what.frame ?? this.behind(what);
      if (what.frame) this.spawnSide = what.side;
    } else if (way === 'ceiling') {
      const site = what ?? findCeiling(this.tour);
      if (!site) return false;
      ({ at, height: ceiling } = site);
    } else at = what ?? (way === 'cover' ? findCover(this.tour) : this.lookFor());
    if (!at) return false;
    this.clues?.cancel();
    const choices = ['stranger', 'witch', 'twins', 'alien'];
    const kind = ceiling ? 'twins' : this.choice === 'random' ? choices[Math.floor(Math.random() * choices.length)] : this.choice;
    Object.assign(this, { way, scene: 'hidden', door, atFrame: !!what?.frame, inside: !!door && !what?.frame, path: null, result: null, ceiling,
      wait: 0, age: 0, contact: 0, repath: 0, startAt: [w.x, w.y, w.z], low: way === 'cover' || ceiling ? 1 : 0 });
    this.log.push(way);
    s.choose(kind);
    s.pose(0, this.low, ceiling);
    s.put(...at, SMALL);
    s.level.value = 0.72;
    s.play('stand');
    return true;
  }

  discover(visible = this.seen) {
    if (!this.on || this.scene !== 'hidden') return;
    this.music?.stop();
    this.scene = 'chase';
    // Confirmation changes the mode for the *next* game.
    const theme = this.mode === 'first' ? null : this.tour.stranger.kind;
    if (visible) this.confirmReveal();
    this.score.start(theme);
    const { controls: c } = this.tour;
    this.bearing = [c.yaw, c.pitch];
    c.spin = c.drift = [0, 0];
    c.dream = true;
    c.ability = 0.5;
    c.steer = false;
    this.panels('on');
    this.tour.stranger.play('twitch');
    this.guide = new ExitGuide(this.tour);
    this.guidePlayer();
  }
  guidePlayer() {
    const { walker: w, controls, doors } = this.tour;
    const now = [w.x, w.y, w.z];
    const exit = this.previous && this.guide.crossed(this.previous, now);
    this.previous = now;
    if (exit) {
      if (exit.door) doors.toggle(exit, 1, 'auto');
      this.finish('escaped');
      return true;
    }
    if (this.guide.entrance) {
      const message = this.guide.leaveFirst ? 'Move away from the entrance!' : 'Return to the entrance!';
      if (this.prompt.lastChild.data !== message) this.prompt.lastChild.data = message;
    }
    const t = this.age % 7;
    this.prompt.hidden = t >= 3.5;
    if (!this.prompt.hidden) {
      this.prompt.style.opacity = smooth((3.5 - t) / 0.5);
      const yaw = this.guide.direction();
      this.arrow.style.display = Number.isFinite(yaw) ? '' : 'none';
      this.arrow.style.transform = `rotate(${yaw - controls.yaw}deg)`;
    }
    return false;
  }
  finish(outcome) {
    this.scene = this.result = outcome;
    this.prompt.hidden = true;
    this.score.stop();
    this.ending.begin(outcome === 'escaped');
  }
  focus(t) {
    const { controls: c, walker: w, stranger: s } = this.tour;
    const dx = s.x - w.x, dy = s.y - w.y;
    const [yaw, pitch] = this.bearing, tie = smooth(t / 0.62);
    const turn = ((Math.atan2(dx, dy) / RAD - yaw) % 360 + 540) % 360 - 180;
    const tilt = Math.atan2(s.faceZ - c.eye, Math.max(0.35, Math.hypot(dx, dy))) / RAD;
    const tremor = this.reduced.matches ? 0 : Math.sin(Math.PI * t) * Math.sin(t * 12) * 0.37;
    c.yaw = yaw + turn * tie + tremor;
    c.pitch = pitch + (tilt - pitch) * tie;
    c.drift = [0, 0];
    c.look();
  }
  panels(value) { const page = document.documentElement.dataset; clearTimeout(this.later); page.scare = value; if (value === 'off') this.later = setTimeout(() => { delete page.scare; }, 1200); }

  // Try a path around furniture first. If the walker can pass through a
  // piece, the creature can follow. There is no fallback through walls.
  toward(dt) {
    const { stranger: s, walker: w } = this.tour;
    const from = [s.x, s.y, s.z];
    this.repath -= dt;
    if (this.repath <= 0) {
      this.repath = 0.36;
      // Stand within reach if a wall or a new furnishing touches the player.
      const to = w.touch(w.x, w.y, w.z, w.ghost) ? w.freeNear(w.x, w.y, w.z, 1.5, this.tour.plan.room) : [w.x, w.y, w.z];
      if (!to) { this.path = null; return; }
      const route = ghost => w.straight(from, to, ghost) ? [to] : w.route(from, to, SEARCH, ghost)?.slice(1);
      this.path = route(false) ?? (w.ghost ? route(true) : null);
    }
    if (!this.path?.length) return;
    const [x, y, z] = this.path[0], d = Math.hypot(x - s.x, y - s.y, z - s.z);
    const k = Math.min(1, PACE * dt / Math.max(d, 0.001));
    const next = [s.x + (x - s.x) * k, s.y + (y - s.y) * k, s.z + (z - s.z) * k];
    const shut = this.closedBetween(from, next);
    if (shut) { this.path = null; return; }
    s.put(...next, s.scale);
    if (k === 1) this.path.shift();
    if (this.inside && !this.blocksOriginalDoor()) this.inside = false;
  }
  blocksOriginalDoor() {
    const { m, n } = doorLine(this.door), s = this.tour.stranger;
    const side = (x, y) => (x - m[0]) * n[0] + (y - m[1]) * n[1];
    return side(s.x, s.y) * side(...this.startAt) < 0;
  }

  update(dt) {
    const { stranger: s, ui, changing } = this.tour;
    if (ui.mobile?.busy) return;
    if (changing || this.tour.library?.shown || ui.welcoming || ui.touring || ui.pack.open || ui.album.open || ui.photo || document.hidden) return this.end();
    if (this.scene === 'hidden') {
      if (!(this.door ? this.exploring : this.free)) return;
      this.wait += dt;
      // A fully open door has already tried every visible position.
      // Give the player a moment to turn, then offer another approach.
      const timeout = this.door && this.triedFallback ? 4 : 22;
      if (this.wait > timeout || this.away > 40) return this.over('lost');
      if (!this.door || this.door.part > 0.32) {
        const visible = this.seen;
        if (visible || this.close) this.discover(visible);
        else if (this.door && !this.triedFallback && this.wait > 1 && this.door.part >= .95) this.tryVisiblePosition();
      }
      return;
    }
    if (this.ending.box.open) {
      this.age += dt;
      this.ending.step(dt);
      return;
    }
    this.age += dt;
    // At close range the camera can start facing away. Give it time to turn.
    if (this.door && this.exploration.pending) {
      if (this.seen) this.confirmReveal();
      else if (this.age >= 1) return this.over('lost');
    }
    if (this.guidePlayer()) return;
    this.score.update(this, dt);
    const rise = smooth(this.age / 0.9);
    s.pose(rise, this.low * (1 - rise), rise < 1 ? this.ceiling : 0);
    s.put(s.x, s.y, s.z, s.scale);
    if (this.age < 1) return this.focus(this.age);
    const near = this.close;
    this.contact = near ? this.contact + dt : 0;
    s.play(near ? 'stand' : 'walk');
    if (!near) this.toward(dt);
    if (this.contact >= 2 - 1e-6) this.finish('caught');
  }

  // Locate the center and size of the pursuer in screen space. The same
  // visibility test used for discovery prevents a halo through a wall.
  atmosphere(seconds, active) {
    const { stranger: s, camera, toWorld } = this.tour;
    const reduced = this.reduced.matches, age = this.age;
    const chase = clamp(this.feel[0] / 0.94);
    const shock = active ? smooth(age / 0.24) * (1 - smooth((age - 0.42) / 1.05)) : 0;
    const options = { chase, shock: shock * (reduced ? 0.50 : 1), motion: reduced ? 0 : chase };
    if (!active || !s.shown) return options;
    const present = this.seen;
    this.shade = (this.shade ?? 0) + (Number(present) - (this.shade ?? 0)) * (1 - Math.exp(-seconds * 9));
    if (present) {
      const center = toWorld(s.x, s.y, s.baseZ + Math.cos(s.roll) * 5.4 * s.height).project(camera);
      const face = toWorld(s.x, s.y, s.faceZ).project(camera);
      const radius = Math.min(0.58, Math.max(0.085, Math.abs(face.y - center.y) * 1.1));
      options.shadow = [(1 + center.x) / 2, (1 - center.y) / 2, radius, this.shade * chase];
    }
    return options;
  }

  advanceSun(seconds, playing) {
    const { ui, light, changing, shutter } = this.tour;
    const daylight = !this.searching || ui.welcoming || ui.touring || ui.photo || shutter || changing;
    if (!daylight && !playing) return;
    const target = daylight ? 0 : this.exploration.fraction;
    if (this.dusk === target) return;
    const blend = 1 - Math.exp(-seconds * (daylight ? 5 : 1.25));
    this.dusk = daylight && (!this.on || ui.photo || shutter || changing) || Math.abs(this.dusk-target) < .002 ?
      target : this.dusk + blend * (target - this.dusk);
    light.sunset(this.dusk);
  }

  step(seconds) {
    const { light } = this.tour;
    if (this.searching)
      this.checked(this.exploration.track(this.tour.walker, this.exploring));
    if (this.scene) this.update(seconds);
    let playing = this.searching && !this.scene && this.exploring;
    let cue = playing ? this.clues.step(seconds, this.tour, this.exploration, this.dusk, this.music) : null;
    if (playing && this.exploration.retry) {
      if (this.clues.exhausted) {
        this.exploration.unavailable = true;
        this.clues.cancel();
        this.progress();
      } else if (this.clues.clue?.kind === 'frame') this.tryFrame(this.clues.clue, seconds);
      playing = this.searching && !this.scene;
      if (!playing) cue = null;
    }
    this.doorSearch = this.searching || this.scene ? this.exploration : null;
    this.searchClock = playing;
    this.advanceSun(seconds, playing);
    this.music.step(seconds, playing ? this.dusk : 0);
    if (this.searching && !light.candles) light.prepareCandles(this.tour);
    const flicker = light.candles?.(this.dusk, playing ? seconds : 0, this.reduced.matches, this.on && !this.calm) ?? '';
    if (!playing && (this.clues.clue || this.clues.pending)) this.clues.cancel();
    const trail = this.glow(cue, seconds, this.reduced.matches);
    const {corner} = this.tour.ui;
    if (playing) corner.hint(cue?.message, cue ? cue.yaw - this.tour.controls.yaw : null);
    const goal = corner.goal;
    if (goal && goal.hidden === playing) goal.hidden = !playing;
    const active = this.scene === 'chase' || this.scene === 'caught';
    const speed = 1 - Math.exp(-seconds * (active ? 8 : 2.2)), was = this.moody;
    const target = active ? [0.94, 0.63] : [0, 0];
    this.feel = this.feel.map((v, i) => { const now = v + (target[i] - v) * speed; return Math.abs(now - target[i]) < 0.004 ? target[i] : now; });
    this.moody = this.feel.some(v => v > 0);
    if (was || this.moody) {
      const phase = (this.age ?? 0) % 0.86;
      const beat = t => Math.exp(-(((phase - t) / 0.075) ** 2));
      const pulse = this.reduced.matches ? 0 : beat(0.12) + 0.58 * beat(0.32);
      light.mood(...this.feel, this.age, pulse, this.atmosphere(seconds, active));
      this.motes(seconds, this.tour.camera, this.feel[0]);
    }
    return trail + (this.dusk ? this.dusk.toFixed(4) + '/' + flicker : '') + (this.moody ? this.feel.join() + this.age : '');
  }

  saved(door) {
    this.tour.doors.shake(door, 0.62);
    this.tour.ui.message('It did not get in');
    this.over('saved');
  }
  over(result) {
    if (result === 'lost' && this.door && this.exploration.pending)
      this.missed(this.door, this.spawnSide, this.atFrame);
    this.shade = 0;
    this.guide = this.previous = null;
    this.prompt.hidden = true;
    this.ending.close();
    this.score.stop();
    const { controls: c } = this.tour;
    c.dream = false;
    c.ability = 1;
    c.drift = [0, 0];
    this.result = result;
    this.scene = this.door = this.path = null;
    this.tour.stranger.hide();
    this.panels('off');
    if (this.on && (this.exploration.retry || this.exploration.finished)) this.tour.ui.corner.syncScares();
  }
  clearMood() {
    this.feel = [0, 0];
    this.moody = false;
    this.tour.light.mood(0, 0);
    this.motes(0, this.tour.camera, 0);
  }
  retry() {
    const { controls: c, walker: w, doors } = this.tour;
    this.over('retry');
    this.clearMood();
    w.place(...(w.freeNear(...this.entry) ?? this.entry));
    c.yaw = w.house.imported ? w.house.start[3] : 0; c.pitch = -4;
    c.settle(); c.look();
    doors.all(0);
    for (const door of this.initialDoors) doors.toggle(door, 1, 'all');
    doors.lastClose = doors.clock;
    this.roll();
  }
  end() { if (this.scene) this.over('stopped'); }
}
