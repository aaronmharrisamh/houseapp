// The small floor plan: where the person is, the names of the rooms, and a jump to each room.
import { inside, wallLine } from '../shared/house.js';

const SVG = 'http://www.w3.org/2000/svg';
const node = (name, attributes, parent) => {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};

export class FloorPlan {
  constructor(element, house, onRoom) {
    this.house = house;
    this.tabs = element.querySelector('[data-tabs]');
    this.label = element.querySelector('[data-room]');
    const holder = element.querySelector('[data-plan]');
    this.maps = new Map();
    for (const level of [...house.levels].sort((a, b) => b.z - a.z)) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = level.name.replace(' floor', '');
      tab.title = level.name;
      tab.setAttribute('aria-label', level.name);
      tab.onclick = () => this.show(level, true);
      this.tabs.append(tab);

      const points = level.rooms.flatMap(r => r.poly).concat(level.walls.flatMap(w => [w.a, w.b]));
      const xs = points.map(p => p[0]), ys = points.map(p => -p[1]);
      const left = Math.min(...xs) - 1, top = Math.min(...ys) - 1;
      const viewBox = [left, top, Math.max(...xs) - left + 1, Math.max(...ys) - top + 1].join(' ');
      const svg = node('svg', { viewBox, role: 'img', 'aria-label': `Plan of the ${level.name.toLowerCase()}` }, holder);
      for (const room of level.rooms) {
        const shape = node('polygon', { points: room.poly.map(([x, y]) => `${x},${-y}`).join(' '), class: room.closed ? 'closed' : 'room' }, svg);
        node('title', {}, shape).textContent = room.name;
        if (!room.closed) shape.addEventListener('click', () => onRoom(room));
        room.shape = shape;
      }
      for (const wall of level.walls) {
        const line = wallLine(wall);
        let s = 0;
        const draw = (from, to, name) => { const a = line.at(from), b = line.at(to); node('line', { x1: a[0], y1: -a[1], x2: b[0], y2: -b[1], class: name }, svg); };
        for (const o of [...line.openings].filter(o => o.sill < 6).sort((a, b) => a.from - b.from)) {
          draw(s, o.from, wall.kind ?? 'wall');
          draw(o.from, o.to, o.k);
          s = o.to;
        }
        draw(s, line.length, wall.kind ?? 'wall');
      }
      const person = node('g', { class: 'person' }, svg);
      node('path', { d: 'M0 0 L-3 -5 A6 6 0 0 1 3 -5 Z', class: 'sight' }, person);
      node('circle', { r: 0.95 }, person);
      this.maps.set(level.id, { svg, tab, person });
    }
  }

  show(level, held = false) {
    this.held = held ? level : null;
    if (this.shown === level) return;
    this.shown = level;
    for (const [id, { svg, tab }] of this.maps) {
      svg.toggleAttribute('hidden', id !== level.id);
      tab.setAttribute('aria-pressed', id === level.id);
    }
  }

  // yaw is in degrees: 0 looks to the back of the house, 90 looks to the right.
  update(x, y, z, yaw) {
    const level = this.house.levelAt(z), room = this.house.roomAt(level, x, y);
    // Go back to the level of the person as soon as the person moves.
    if (this.held && (Math.abs(x - this.x) + Math.abs(y - this.y) > 0.3)) this.held = null;
    if (!this.held) { this.x = x; this.y = y; this.show(level); }
    for (const [id, { person }] of this.maps) {
      person.toggleAttribute('hidden', id !== level.id);
      if (id === level.id) person.setAttribute('transform', `translate(${x.toFixed(2)} ${(-y).toFixed(2)}) rotate(${yaw.toFixed(1)})`);
    }
    const outside = !room && this.house.outside.find(o => Math.abs(o.z - z) < 1 && inside(o.poly, x, y));
    // The id of the room or the outside place. On the stairs there is none.
    this.place = room && (!room.closed || room.closet) && Math.abs(level.z - z) < 0.1 ? room.closet ?? room.id : outside?.id ?? null;
    const name = room && (!room.closed || room.closet) ? room.name : outside?.name ?? 'Stairs';
    if (this.label.textContent !== name) this.label.textContent = name;
    if (room !== this.room) {
      this.room?.shape.classList.remove('here');
      room?.shape.classList.add('here');
      this.room = room;
    }
    return room;
  }
}
