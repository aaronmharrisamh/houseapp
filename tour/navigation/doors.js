// A closed door stays opaque. An open leaf near the eye fades out of the way.
// Furniture never limits the swing. A door that crosses another one closes it first.
// Each leaf is an object of its own, and the traced light follows it.
import * as THREE from 'three';
import { vec4 } from 'three/tsl';
import { FOOT, Kit, rect, toWorld } from '../shared/kit.js';
import { apart } from './move.js';
import { clip, play } from '../shared/sound.js';
import { glassGrid } from '../shared/structure.js';

const RAD = Math.PI / 180, SPEED = 1.5;            // the part of its way that a door goes in one second
const MINUTE = 60;                                 // minimum open time and delay between automatic closures
const SWING = 98;                                   // degrees, for a closet
const HALF = 0.07;                                  // feet from the pins of the hinges to the middle of a leaf
// Feet between the eye and the leaf: solid from the first distance, and gone at the second. A door in front of the eye
// needs more room than an open door at the side of a person who walks by.
const SOLID = [1.35, 2.2], GONE = [0.6, 1];
const BEHIND = 8, ABOVE = 9;                        // the order of drawing for a leaf that fades

const smooth = k => k * k * (3 - 2 * k), clamp = v => Math.max(0, Math.min(1, v));
const DOOR_GAIN = 0.35;                              // All door sounds, including a locked handle.
const VOLUME = { handle: 0.24, open: 0.24, swing: 0.075, close: 0.37 };
function mechanical(door, action, delay = 0) {
  if (door.silent) return;
  const voice = clip(`door/${action}-${door.take}`, { delay, volume: VOLUME[action] * door.gain, rate: door.rate });
  if (voice) door.voices.push(voice);
}
const LOCKED = [0, 0.11].flatMap(at => [{ noise: 1900, at, long: 0.03, loud: 0.06, q: 2 }, { tone: 150, to: 110, at, long: 0.05, loud: 0.07 }]);

export class Doors {
  constructor(scene, house, M, doorways) {
    Object.assign(this, { scene, house, M, version: 0, automatic: (() => { try { return localStorage.getItem('houseapp-autodoors') === 'on'; } catch { return false; } })() });
    // Only the depth of a leaf that fades. Without it, a person sees the inner faces through the door.
    this.veil = new THREE.NodeMaterial();
    Object.assign(this.veil, { name: 'door veil', colorWrite: false, transparent: true });
    this.veil.fragmentNode = vec4(0);
    this.veil.userData.noShadow = true;
    const count = new Map();
    this.list = doorways.map(way => { const n = (count.get(way.wall) ?? 0) + 1; count.set(way.wall, n); return this.make(way, n > 1 ? `${way.wall} ${n}` : way.wall); });
    this.clock = this.lastClose = 0;
    this.opened = new Map(this.list.filter(d => d.want).map(d => [d, 0]));
    // Two doors that cross cannot be open at the same time.
    const parts = [...Array(26).keys()].map(i => i / 25), cross = (a, b) => a.leaves.some(p => b.leaves.some(q => parts.some(s => apart(this.placeOf(p, s), this.placeOf(q, 1)))));
    for (const a of this.list) a.against = this.list.filter(b => b !== a && b.level === a.level && !a.locked && !b.locked && (cross(a, b) || cross(b, a)));
  }

  make({ wall, level, line, o, into, t }, id) {
    const { house } = this, middle = line.at((o.from + o.to) / 2), beside = [1, -1].map(side => house.zones[house.zoneAt(middle[0] + line.normal[0] * side * 0.6, middle[1] + line.normal[1] * side * 0.6, o.z0 + 3) - 1]), parents = beside.map(r => r?.closet ?? r?.id ?? 'out');
    const locked = !!o.note, closet = beside.find(r => r?.closet) ?? null, open = !locked && o.open > 0;
    const door = { id, openingId: o.id, exterior: o.exterior, door: true, level: level.id, z: o.z0, middle, rooms: parents, closet, locked, auto: !!o.auto, outside: beside.some(r => !r), part: open ? 1 : 0, want: open ? 1 : 0, leaves: [], shown: true };
    door.scarePoints = o.scarePoints;
    const width = (o.to - o.from) / (o.leaves ?? 1) - 0.02, height = o.z1 - o.z0 - 0.04, swing = o.swing || o.auto || o.open || SWING;
    for (const side of o.leaves === 2 ? ['lo', 'hi'] : [o.hinge]) {
      // The leaf turns around the pins of its hinges, at the face of the wall. So an open leaf stands free in its opening.
      const hi = side === 'hi', s = hi ? o.to - 0.01 : o.from + 0.01, pins = into * (hi ? -1 : 1), y = into * t / 2, kit = new Kit(), [x0, y0] = line.at(s), pin = [x0 + line.normal[0] * y, y0 + line.normal[1] * y];
      drawLeaf(kit, this.M, o.style, width, height, pins);
      const n = door.leaves.length, group = kit.build(`door ${id}${n ? ' b' : ''}`), leaf = { id: `door ${id} ${n}`, shape: { key: '' }, door, group, width, height, pin, middle: -pins * HALF, closed: line.angle + (hi ? 180 : 0), turn: swing * pins, parts: [], fade: 1, soft: false, back: new THREE.Matrix4() };
      for (const mesh of group.children) mesh.geometry.translate(0, 0, -leaf.middle * FOOT);
      group.position.copy(toWorld(...pin, o.z0 + 0.02));
      door.leaves.push(leaf);
      this.dress(leaf, group);
      this.scene.add(group);
    }
    this.turn(door);
    return door;
  }

  // Each mesh of a leaf gets a second mesh that draws only its depth, for the time when the leaf fades.
  dress(leaf, group) {
    for (const mesh of [...group.children]) {
      const { material } = mesh, clear = material.transparent, veil = clear ? null : new THREE.Mesh(mesh.geometry, this.veil);
      if (veil) { veil.visible = false; veil.renderOrder = BEHIND; veil.name = 'door veil'; group.add(veil); }
      // Shut patio doors use a frosted pane and an opaque linen curtain.
      // Keep the shared window finishes and the daylight calculation intact.
      let shut = material;
      if (material === this.M.glass) shut = this.M.like('door', { color: '#d4e2e6', paint: undefined, rough: 0.52, noShadow: true });
      if (material === this.M.sheer) shut = this.M.like('door', { color: '#f6f0e4', paint: undefined, rough: 1, both: true, noShadow: true });
      mesh.userData.solid = material;
      leaf.parts.push({ mesh, veil, solid: material, shut, soft: null, cast: mesh.castShadow });
    }
  }
  // Puts something on a door, for example a wreath. It moves and fades with the door.
  hang(id, group) { const [leaf] = this.get(id).leaves; group.position.z -= leaf.middle * FOOT; leaf.group.add(group); this.dress(leaf, group); leaf.group.updateMatrixWorld(true); }
  get(id) { return this.list.find(d => d.id === id) ?? null; }

  turn(door) {
    for (const [index, pose] of door.leaves.entries()) {
      // Photo alignment supplies a temporary pose. Track the rendered angle
      // on the live leaf so closing a photo restores the actual door.
      const leaf = pose.door.leaves[index];
      const swing = leaf.turn * smooth(door.part) * (1 - (pose.give ?? 0));
      leaf.group.rotation.y = (leaf.closed + swing + (door.shakes ? (Math.random() - 0.35) * 2.2 * Math.sign(leaf.turn) * Math.min(1, door.shakes * 3) : 0)) * RAD;
      leaf.group.updateMatrixWorld(true);
      leaf.back.copy(leaf.group.matrixWorld).invert();
      leaf.rendered = door.part;
      if (leaf.shut !== (door.part === 0)) this.fade(leaf, 1);
    }
  }

  // A leaf at a part of its way, as a rectangle on the plan.
  placeOf(leaf, part) {
    const a = (leaf.closed + leaf.turn * part) * RAD, u = [Math.cos(a), Math.sin(a)], along = leaf.width / 2;
    return { x: leaf.pin[0] + u[0] * along - u[1] * leaf.middle, y: leaf.pin[1] + u[1] * along + u[0] * leaf.middle, u, w: along, d: HALF };
  }

  // ---- What a person does with a door ----

  // Only doors to rooms missing from the listing stay locked.
  toggle(door, want = door.want ? 0 : 1, origin = 'user') {
    if (door.locked) { play(LOCKED, DOOR_GAIN); return 'locked'; }
    if (want === door.want) return '';
    // The door that is in the way closes first.
    if (want) for (const other of door.against) this.toggle(other, 0, 'auto');
    door.want = want;
    if (!want) {
      this.opened.delete(door);
      this.closeTimes?.delete(door);
    }
    else if (door.part === 1) this.opened.set(door, this.clock);
    for (const voice of door.voices ?? []) voice.stop();
    door.voices = [];
    door.silent = origin === 'all';
    // Door clips go straight to the master bus, so the latch carries
    // between floors. Only ordinary proximity sounds use the quiet mix.
    const tension = this.search?.fraction ?? 0;
    const closing = this.search && !want;
    door.gain = DOOR_GAIN * (closing ? 1.25 + 0.45 * tension : origin === 'auto' ? 0.35 : 1);
    door.rate = 1 - tension * (want ? 0.16 : 0.26);
    door.pending = true;
    if (want || !door.take) door.take = door.take ? 1 + (door.take + Math.floor(Math.random() * 2)) % 3 : 1 + Math.floor(Math.random() * 3);
    if (want && !door.part) mechanical(door, 'handle');
    this.onUse?.(door, origin);
    return '';
  }
  // Opens or closes all doors. A closet stays closed when its door crosses the open door of a room.
  all(want) { for (const door of this.list) if (!door.locked && !(want && door.closet && door.against.some(o => !o.closet))) this.toggle(door, want, 'all'); }
  // Something hits a closed door from behind.
  shake(door, seconds) { door.shakes = seconds; }
  setAutomatic(on) { this.automatic = on; try { localStorage.setItem('houseapp-autodoors', on ? 'on' : 'off'); } catch { /* a private window */ } }

  // Map order is the order in which doors reached the open stop. The proximity
  // switch has priority for automatic doors while the person stands beside them.
  closeOldest(seconds) {
    this.clock += seconds;
    if (this.clock - this.lastClose < MINUTE) return;
    for (const [door, since] of this.opened) {
      if (this.clock - since < MINUTE) break;
      if (this.automatic && door.auto) continue;
      this.toggle(door, 0, 'auto');
      this.lastClose = this.clock;
      break;
    }
  }

  // Search time only passes while the visitor controls the walk. Leave room
  // for the full swing before 30 seconds. An occupied threshold takes priority.
  closeSearchDoors(seconds, walker, search) {
    if (this.search !== search) {
      this.search = search;
      this.closeTimes = new Map();
    }
    if (!seconds) return;
    for (const door of this.opened.keys()) {
      if (!search.eligible.has(door) || door.locked || (this.automatic && door.auto)) continue;
      const left = (this.closeTimes.get(door) ?? 16 + Math.random() * 12) - seconds;
      this.closeTimes.set(door, left);
      if (left > 0) continue;
      if (Math.abs(walker.z - door.z) < 5 && door.leaves.some(leaf =>
        Math.hypot(walker.x - leaf.pin[0], walker.y - leaf.pin[1]) < leaf.width + 1)) continue;
      this.toggle(door, 0, 'auto');
    }
  }

  // Measure from the open stop, so a yielding leaf never pushes itself back.
  // On the hinge-stop side the leaf can give a little toward the closed position.
  // On the other side it returns to full travel. Each leaf responds independently.
  yieldTo(door, walker, seconds) {
    let moved = false;
    for (const leaf of door.leaves) {
      let target = 0;
      if (Math.abs(walker.z - door.z) < 5 && Math.hypot(walker.x - leaf.pin[0], walker.y - leaf.pin[1]) < leaf.width + 2) {
        const { x, y, u, w } = this.placeOf(leaf, 1), dx = walker.x - x, dy = walker.y - y;
        const along = dx * u[0] + dy * u[1] + w, side = (dy * u[0] - dx * u[1]) * Math.sign(leaf.turn);
        const near = smooth(clamp((1.65 - side) / 1.55)) * smooth(clamp((side + 0.35) / 0.4));
        target = 0.22 * near * smooth(clamp(along / w)) * smooth(clamp(leaf.width + 1 - along));
      }
      const before = leaf.give ?? 0;
      if (target === before) continue;
      const k = 1 - Math.exp(-seconds * (target > before ? 10 : 6));
      leaf.give = Math.abs(target - before) < 0.0005 ? target : before + (target - before) * k;
      moved = true;
    }
    return moved;
  }

  // Returns the doors that moved, including doors that gave way to the walker.
  step(seconds, walker, allowClock = true, search = null) {
    if (search) this.closeSearchDoors(allowClock ? seconds : 0, walker, search);
    else {
      this.search = this.closeTimes = null;
      if (allowClock) this.closeOldest(seconds);
    }
    const moved = [];
    for (const door of this.list) {
      if (this.automatic && door.auto) { const near = Math.abs(walker.z - door.z) < 5 && Math.hypot(walker.x - door.middle[0], walker.y - door.middle[1]) < 4.6; if (near !== !!door.want) this.toggle(door, near ? 1 : 0, 'auto'); }
      if (door.shakes) { door.shakes = Math.max(0, door.shakes - seconds); this.turn(door); this.version++; }
      if (door.want && door.against.some(o => o.part > 0)) continue;
      const moving = door.part !== door.want;
      if (moving && door.pending) {
        door.pending = false;
        if (door.want && !door.part) mechanical(door, 'open', 0.09);
        mechanical(door, 'swing', door.want ? 0.12 : 0);
      }
      const yielding = door.want && this.yieldTo(door, walker, seconds);
      if (!moving && !yielding) continue;
      const distance = Math.hypot(walker.x - door.middle[0], walker.y - door.middle[1], walker.z - door.z);
      const push = door.want ? smooth(clamp((3 - distance) / 2)) : 0;
      door.part = clamp(door.part + Math.sign(door.want - door.part) * seconds * SPEED * (1 + push * 0.65));
      this.turn(door);
      moved.push(door);
      this.version++;
      if (moving && door.part === door.want) {
        if (door.want) this.opened.set(door, this.clock);
        else { for (const leaf of door.leaves) leaf.give = 0; mechanical(door, 'close'); }
        this.onRest?.(door);
      }
    }
    return moved;
  }

  // ---- The fade ----

  // The eye in the space of a leaf, in feet: along the leaf, away from its middle, and up.
  inLeaf(leaf, p) { const v = p.clone().applyMatrix4(leaf.back).divideScalar(FOOT); return [v.x, -v.z - leaf.middle, v.y]; }

  look(camera) {
    const eye = camera.position, ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), way = new THREE.Vector3();
    for (const door of this.list) for (const leaf of door.leaves) {
      if (leaf.shut || door.locked) continue;
      const [x, y, z] = this.inLeaf(leaf, eye), far = Math.hypot(Math.max(-x, 0, x - leaf.width), Math.max(Math.abs(y) - 0.09, 0), Math.max(-z, 0, z - leaf.height));
      let fade = 1;
      if (far < SOLID[1]) {
        const facing = Math.abs(way.setFromMatrixColumn(leaf.group.matrixWorld, 2).normalize().dot(ahead)), at = ([a, b]) => a + (b - a) * facing;
        const opacity = smooth(clamp((far - at(GONE)) / (at(SOLID) - at(GONE))));
        // Ease into the proximity effect over the first fifth of travel,
        // including the reverse motion when the leaf returns to the frame.
        fade = 1 - (1 - opacity) * smooth(clamp(leaf.rendered / 0.2));
      }
      this.fade(leaf, fade);
    }
  }
  fade(leaf, fade) {
    const shut = leaf.rendered === 0;
    if (shut) fade = 1;
    const soft = fade < 0.998, seen = leaf.door.shown && fade > 0.004;
    if (soft !== leaf.soft || shut !== leaf.shut) {
      leaf.shut = shut;
      leaf.soft = soft;
      this.version++;
      for (const part of leaf.parts) {
        // The soft materials are ready before the first use (samples), so a new copy needs no new shader.
        part.mesh.material = soft ? part.soft ??= this.M.like(part.solid.name, { near: leaf.id }) : shut ? part.shut : part.solid;
        part.mesh.renderOrder = soft ? ABOVE : 0;
        // three.js cannot draw the shadow of a soft material, so the depth of the leaf makes the shadow for it.
        if (part.veil) { part.veil.visible = soft; part.veil.castShadow = soft && part.cast; part.mesh.castShadow = !soft && part.cast; }
      }
    }
    if (soft && Math.abs(leaf.fade - fade) > 0.002) { for (const { soft: m } of leaf.parts) m.fh.x = fade; this.version++; }
    leaf.fade = fade;
    if (leaf.group.visible !== seen) { leaf.group.visible = seen; this.version++; }
  }

  // Shows only the doors of some areas of the home. test gives true for a room that a person can see from here.
  show(test) { for (const door of this.list) { door.shown = !test || door.rooms.some(test); for (const leaf of door.leaves) leaf.group.visible = door.shown && leaf.fade > 0.004; } }

  // ---- The pointer and the light ----

  // The nearest leaf on a ray, in world meters. A leaf that fades away does not stop the ray.
  cast(origin, direction, far) {
    let best = null;
    for (const door of this.list) for (const leaf of door.leaves) {
      if (!leaf.group.visible || leaf.fade < 0.3) continue;
      const o = origin.clone().applyMatrix4(leaf.back), d = direction.clone().transformDirection(leaf.back), middle = -leaf.middle * FOOT, low = [0, 0, middle - 0.1 * FOOT], high = [leaf.width * FOOT, leaf.height * FOOT, middle + 0.1 * FOOT];
      let t0 = 0, t1 = best?.t ?? far;
      for (const [i, k] of ['x', 'y', 'z'].entries()) { const inv = 1 / (Math.abs(d[k]) < 1e-9 ? 1e-9 : d[k]), a = (low[i] - o[k]) * inv, b = (high[i] - o[k]) * inv; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
      if (t0 < t1) best = { t: t0, door, leaf, item: null, normal: new THREE.Vector3(0, 0, d.z > 0 ? -1 : 1).transformDirection(leaf.group.matrixWorld) };
    }
    return best;
  }

  // The leaves for the light tracer. The inside of a closet has light as if its door is always open, or it is black
  // for a moment when the door opens.
  forLight() { return this.list.filter(d => !d.closet).flatMap(d => d.leaves.map(l => ({ key: l.id, root: l.group, lamps: [], item: null }))); }

  // One small mesh for each soft material, so that the page can prepare the shaders before a door fades the first time.
  samples() {
    const group = new THREE.Group(), shape = new Kit(), names = new Set(this.list.flatMap(d => d.leaves.flatMap(l => l.parts.map(p => p.solid.name))));
    for (const name of names) shape.box(this.M.like(name, { near: 'sample' }), [0, 0.1], [0, 0.1], [0, 0.1]);
    shape.box(this.veil, [0, 0.1], [0, 0.1], [0, 0.1]);
    group.add(...shape.build('door samples').children);
    for (const mesh of group.children) { mesh.castShadow = false; if (mesh.material.fh) mesh.material.fh.x = 0.001; }
    return group;
  }
}

// ---- The shape of a leaf ---------------------------------------------------------------------

// A leaf from its hinge at 0,0 along +x. pins is the side of the hinges: 1 for +y and -1 for -y.
function drawLeaf(kit, M, style, w, h, pins) {
  const d = 0.06, edge = 0.38;
  kit.post(M.door, 0, 0, [0, h], d, d, 12);          // the round edge at the hinges, so that no light comes through the gap
  if (style.startsWith('patio')) {
    kit.box(M.door, [0, 0.42], [-d, d], [0, h]);
    kit.box(M.door, [w - 0.42, w], [-d, d], [0, h]);
    kit.box(M.door, [0.42, w - 0.42], [-d, d], [0, 0.75]);
    kit.box(M.door, [0.42, w - 0.42], [-d, d], [h - 0.45, h]);
    const clear = style === 'patio-clear';
    glassGrid(kit, M, [0.42, w - 0.42], [0.75, h - 0.45], clear ? 1 : 3, clear ? 1 : 5, M.door);
    // The thin curtain hangs on the door, so it moves with it.
    if (style === 'patio-curtain') kit.box(M.sheer, [0.36, w - 0.36], [0.12, 0.14], [0.55, h - 0.25]);
  } else {
    kit.box(M.door, [0, w], [-d, d], [0, h]);
    const middle = w / 2, cols = [[edge * 0.95, middle - 0.14], [middle + 0.14, w - edge * 0.95]];
    const k = h / 6.75;
    for (const [i, [a, b]] of cols.entries()) for (const side of [-1, 1]) {
      const rows = style === 'arch4' ? [[0.75, 2.75]] : style === 'entry' ? [[0.7, 2.6], [3.3, 6.1]] : [[0.65, 2.45], [2.95, 5.0], [5.35, 6.25]];
      for (const [z0, z1] of rows) kit.panel(M.door, rect(a, b, z0 * k, z1 * k), side * d, side);
      if (style !== 'arch4') continue;
      // The two upper panels are higher near the center of the door.
      const top = [], low = 5.75 * k, rise = 0.45 * k;
      for (let j = 0; j <= 10; j++) {
        const f = j / 10, f2 = i === 0 ? f : 1 - f;
        top.push([a + (b - a) * f, low + rise * (0.5 - 0.5 * Math.cos(Math.PI * f2))]);
      }
      kit.panel(M.door, [[a, 3.3 * k], [b, 3.3 * k], ...top.reverse()], side * d, side);
    }
  }
  for (const z of [0.6, h / 2, h - 0.6]) kit.post(M.brass, -0.015, 0.05 * pins, [z - 0.15, z + 0.15], 0.022, 0.022, 8);      // the hinges
  // A lever handle on each side.
  for (const side of [-1, 1]) {
    kit.with(sideways(w - 0.22, side * d, 3.05), () => {
      kit.post(M.brass, 0, 0, [0, 0.04], 0.11);
      kit.post(M.brass, 0, 0, [0.04, 0.17], 0.035);
    });
    kit.bar(M.brass, [w - 0.2, side * (d + 0.17), 3.05], [w - 0.62, side * (d + 0.17), 3.05], 0.05, 0.06, 0.02);
    if (style === 'entry') kit.with(sideways(w - 0.22, side * d, 3.55), () => kit.post(M.brass, 0, 0, [0, 0.06], 0.1));
  }
}

// Turns "up" to look away from a door face.
function sideways(x, y, z) { return new THREE.Matrix4().makeRotationX(-Math.sign(y) * Math.PI / 2).setPosition(x, y, z); }
