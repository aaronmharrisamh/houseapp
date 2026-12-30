// The small floor plan: where the person is, the names of the rooms, and a jump to each room.
import { inside, wallLine } from '../shared/house.js';
import {locateFloor,stairShapes} from '../../v001/geometry.js';
import {WireView,stairLines} from './wire-view.js';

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
    this.stairs=stairShapes(house);
    this.mode='plan';
    const button=(parent,text,action)=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=text;b.onclick=action;
      parent.append(b);
      return b;
    };
    const jump=room=>{
      const moved=onRoom(room);
      if(moved)this.held=this.previewLevel=null;
      this.onVisit?.(moved);
      return moved;
    };
    this.jump = jump;
    const modes=document.createElement('div');
    modes.className='segments map-modes';
    modes.setAttribute('role','group');
    modes.setAttribute('aria-label','Map view');
    holder.before(modes);
    this.wireBox=node('svg',{viewBox:'0 0 292 213',tabindex:0,class:'wire',hidden:'',
      'aria-label':'3D floor map. Drag or use the left and right arrows to rotate. Home resets the view.'},holder);
    node('title',{},this.wireBox).textContent='Drag or use arrow keys to rotate';
    for(const [mode,title] of [['plan','Plan'],['3d','3D'],['exploded','Exploded']]){
      const b=button(modes,title,()=>{
        if(this.mode===mode)return;
        this.mode=mode;
        for(const e of modes.children)e.setAttribute('aria-pressed',e===b);
        this.wireBox.toggleAttribute('hidden',mode==='plan');
        if(mode!=='plan'){
          this.wire??=new WireView(this.wireBox,this,jump,node);
          this.wire.draw();
        }
        this.show(this.shown??house.levels[0],!!this.held);
      });
      b.setAttribute('aria-pressed',mode==='plan');
    }
    this.follow=button(this.tabs,'Auto',()=>this.show(this.current??house.levels[0]));
    this.follow.title='Follow my floor';
    this.maps = new Map();
    for (const level of [...house.levels].sort((a, b) => b.z - a.z)) {
      const tab = document.createElement('button');
      tab.type = 'button';
      const short=level.name.replace(/ (floor|level)$/i,'');
      const standard={upper:'Upper',main:'Main',basement:'Bsmt',lower:'Lower',ground:'Ground',entry:'Entry'};
      tab.textContent=short.length<=6?short:Object.hasOwn(standard,level.id)?standard[level.id]:short;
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
        const d=[room.poly,...room.floorHoles??[]].map(poly=>'M'+poly.map(([x,y])=>x+','+(-y)).join('L')+'Z').join('');
        const shape = node('path', { d, 'fill-rule':'evenodd',class: room.closed ? 'closed' : 'room' }, svg);
        node('title', {}, shape).textContent = room.name;
        if (!room.closed) {
          shape.setAttribute('role','button');
          shape.setAttribute('aria-label',room.name);
          shape.setAttribute('tabindex','0');
          shape.addEventListener('click', () => jump(room));
          shape.onkeydown = e => {
            if (!['Enter',' '].includes(e.key)) return;
            e.preventDefault();
            if (!e.repeat) jump(room);
          };
        }
        room.shape = shape;
      }
      const flights=stairLines(this.stairs,level);
      if(flights.length)node('path',{class:'riser',d:flights.map(points=>'M'+points.map(([x,y])=>x+','+(-y)).join('L')).join('')},svg);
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

  // The phone preview can browse floors without pinning the full plan.
  miniMap(drawing,onLevel) {
    this.mini = drawing;
    this.onMiniLevel = onLevel;
    this.miniLevel = this.previewLevel = null;
    this.updateMini();
  }

  previewMini(level) {
    this.previewLevel = level;
    this.updateMini();
  }

  updateMini() {
    const level = this.previewLevel ?? this.current;
    if (!level || !this.mini) return;
    const {svg,person} = this.maps.get(level.id);
    if (level !== this.miniLevel) {
      const map = svg.cloneNode(true);
      map.removeAttribute('hidden');
      this.mini.replaceChildren(map);
      this.miniLevel = level;
      this.miniMarker = map.querySelector('.person');
      this.miniRooms = map.querySelectorAll('.room, .closed');
      map.setAttribute('role','group');
      this.miniRooms.forEach((shape,i) => {
        const room = level.rooms[i];
        if (room.closed) return;
        shape.setAttribute('role','button');
        shape.setAttribute('tabindex','0');
        shape.setAttribute('aria-label','Go to '+room.name);
        shape.dataset.roomIndex = i;
      });
      this.miniRoom = null;
      this.onMiniLevel?.(level);
    }
    this.miniMarker.toggleAttribute('hidden',level !== this.current);
    if (level !== this.current) return;
    this.miniMarker.setAttribute('transform',person.getAttribute('transform'));
    if (this.miniRoom !== this.room) {
      this.miniRoom = this.room;
      this.miniRooms.forEach((shape,i) => shape.classList.toggle('here',level.rooms[i] === this.room));
    }
  }

  show(level, held = false) {
    this.held = held ? level : null;
    if (this.shown === level && this.drawn===this.mode && this.manual===held) return;
    this.drawn=this.mode;
    this.manual=held;
    this.follow.setAttribute('aria-pressed',!held);
    this.shown = level;
    for (const [id, { svg, tab }] of this.maps) {
      svg.toggleAttribute('hidden', this.mode!=='plan'||id !== level.id);
      tab.setAttribute('aria-pressed', id === level.id);
    }
    if(this.mode!=='plan')this.wire.update();
  }

  // yaw is in degrees: 0 looks to the back of the house, 90 looks to the right.
  update(x, y, z, yaw) {
    const {level,room}=locateFloor(this.house,this.stairs,x,y,z,this.current);
    if (level !== this.current) this.previewLevel = null;
    this.current=level;
    this.position={x,y,z,yaw};
    if (!this.held) this.show(level);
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
    if(this.mode!=='plan')this.wire.update();
    if (this.mini) this.updateMini();
    return room;
  }
}
