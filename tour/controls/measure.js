import {draggableRibbon} from './buttons.js';
import { Matrix4, Vector4 } from 'three';
import { FloorGrid } from './floor-grid.js';
import { dimensions } from '../navigation/dimensions.js';
import { FOOT, toWorld } from '../shared/kit.js';
import { icon } from '../shared/icons.js';
import { sound } from '../shared/sound.js';

const node = (name, attrs = {}) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg',name);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  return el;
};
const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
export const feet = length => {
  const n = Math.round(length*12);
  return Math.floor(n/12)+'′ '+n%12+'″';
};

// Clip in homogeneous coordinates. A room span can cross the camera or
// extend beyond both sides of the screen while a person walks through it.
function project(a,b,matrix,w,h) {
  const view = p => new Vector4(p.x,p.y,p.z,1).applyMatrix4(matrix);
  const u = view(a), v = view(b);
  let start = 0, end = 1;
  for (const [axis,sign] of [['w',1],['x',1],['x',-1],['y',1],['y',-1]]) {
    const f = p => axis === 'w' ? p.w-.03 : p.w+sign*p[axis];
    const l = f(u), r = f(v);
    if (l<0 && r<0) return;
    if (l<0) start = Math.max(start,l/(l-r));
    if (r<0) end = Math.min(end,l/(l-r));
  }
  if (end < start) return;
  const xy = t => {
    const p = u.clone().lerp(v,t);
    return [w*(1+p.x/p.w)/2,h*(1-p.y/p.w)/2];
  };
  return [...xy(start),...xy(end),start===0,end===1];
}

export class Measurements {
  constructor(ui) {
    this.ui = ui;
    this.tour = ui.tour;
    this.bar = document.querySelector('[data-ui=measure-bar]');
    this.resetRibbon=draggableRibbon(this.bar,'measurement');
    this.layer = document.querySelector('[data-ui=lines]');
    this.captions = node('g');
    this.center=node('circle',{'data-span':'room',r:5.5,hidden:''});
    this.layer.append(this.center,this.captions);
    this.matrix = new Matrix4();
    this.records = [];
    this.modes = {};
    this.spans = [];
    this.add('points','Points','ruler','Choose two points. Hold a line to remove it or a piece to edit it.');
    this.add('room','Room','roomSize','Room shows wall distances and height.');
    this.add('area','Sq ft','floorGrid','Sq ft lights the floor in one-foot squares.');
    this.floor = new FloorGrid(this.tour);
    this.tour.canvas.addEventListener('pointerdown',e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !ui.measuring || !this.nearest(e)) return;
      const timer = setTimeout(() => {
        stop();
        if (!this.ui.measuring) return;
        this.tour.controls.release();
        this.remove(e);
      },350);
      const stop = () => {
        clearTimeout(timer);
        for (const type of ['pointermove','pointerup','pointercancel','blur']) removeEventListener(type,listen,true);
      };
      const listen = a => {
        if (a.type !== 'pointermove' || Math.hypot(a.clientX-e.clientX,a.clientY-e.clientY)>5) stop();
      };
      for (const type of ['pointermove','pointerup','pointercancel','blur']) addEventListener(type,listen,true);
    });
  }

  add(mode,label,sign,hint) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.measure = mode;
    b.append(icon(sign),label);
    b.setAttribute('aria-pressed',this.modes[mode] = false);
    b.onclick = () => {
      b.setAttribute('aria-pressed',this.modes[mode] = !this.modes[mode]);
      sound('tap');
      this.sync();
      if (this.modes[mode]) this.ui.toasts.show(hint,{key:'measure',sign});
    };
    this.bar.lastElementChild.before(b);
  }

  sync() {
    const {ui} = this;
    if (this.bar.hidden && ui.measuring) this.resetRibbon();
    this.bar.hidden = !ui.measuring;
    ui.toasts.active.get('measure')?.close();
    this.layer.toggleAttribute('hidden',!ui.measuring);
    this.tour.canvas.classList.toggle('measuring',ui.measuring && this.modes.points);
    if (!ui.measuring) this.changeRoom(null);
    this.preview?.label.remove();
    this.preview?.g.remove();
    this.preview = null;
    ui.points = [];
    ui.distance = null;
    this.last = null;
    this.draw();
  }

  create(a,b,kind='points') {
    const g = node('g',{'data-span':kind});
    const line = node('line'), start = node('circle',{r:4.5}), end = node('circle',{r:4.5});
    const leader = node('line',{'class':'leader'});
    const label = node('g'), text = node('text',{y:4}), frame = node('rect',{height:25,y:-12.5,rx:12.5});
    label.append(frame,text);
    g.append(line,start,end,leader);
    this.center.before(g);
    label.dataset.span = kind;
    this.captions.append(label);
    return {a,b,g,line,start,end,label,text,frame,kind,leader};
  }

  click(e) {
    const {ui} = this;
    if (!ui.measuring) return false;
    const hit = this.tour.controls.pick(e,{glass:true});
    if (hit?.door) {
      ui.operate(hit.door);
      return true;
    }
    if (!this.modes.points) return false;
    if (!hit) return true;
    const p = hit.point.clone();
    if (!this.preview) {
      ui.points = [p];
      this.preview = this.create(p,p);
      ui.distance = null;
      ui.toasts.show('Choose the other end',{key:'measure',sign:'ruler',duration:1500});
    } else if (this.preview.a.distanceTo(p) > .001) {
      this.preview.b = p;
      ui.points.push(p);
      ui.distance = Math.round(this.preview.a.distanceTo(p)/FOOT*12);
      this.records.push(this.preview);
      this.preview = null;
      ui.toasts.show(feet(ui.distance/12),{key:'measure',sign:'check',duration:1000});
    }
    sound('tap');
    this.last = null;
    return true;
  }

  nearest(e) {
    if (!this.ui.measuring || !this.modes.points) return;
    const {clientX:x,clientY:y} = e;
    let best, distance = 21;
    for (const record of this.records) {
      if (!record.screen) continue;
      const [x1,y1,x2,y2] = record.screen, dx = x2-x1, dy = y2-y1;
      const t = clamp(((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy || 1),0,1);
      const d = Math.min(Math.hypot(x-x1-t*dx,y-y1-t*dy),
        Math.hypot(Math.max(0,Math.abs(x-record.tx)-record.half),y-record.ty));
      if (d<distance) { distance = d; best = record; }
    }
    return best;
  }

  remove(e) {
    const mark = this.nearest(e);
    if (!mark) return false;
    mark.label.remove();
    mark.g.remove();
    this.records.splice(this.records.indexOf(mark),1);
    this.ui.toasts.show('Measurement removed',{key:'measure',sign:'ruler'});
    sound('close');
    return true;
  }

  render(r,w,h) {
    const p = r.screen = this.modes[r.kind] && project(r.a,r.b,this.matrix,w,h);
    r.g.toggleAttribute('hidden',!p);
    if (!p) { r.label.setAttribute('hidden',''); return; }
    const [x1,y1,x2,y2,left,right] = p;
    for (const [k,v] of Object.entries({x1,y1,x2,y2})) r.line.setAttribute(k,v);
    for (const [dot,x,y,inView] of [[r.start,x1,y1,left],[r.end,x2,y2,right]]) {
      dot.toggleAttribute('hidden',!inView);
      dot.setAttribute('cx',x);
      dot.setAttribute('cy',y);
    }
    const length = r.a.distanceTo(r.b)/FOOT;
    r.label.toggleAttribute('hidden',length<.01);
    const caption = (r.title ?? '')+feet(length);
    if (caption !== r.text.textContent) {
      r.text.textContent = caption;
      r.half = caption.length*3.55+10;
      r.frame.setAttribute('x',-r.half);
      r.frame.setAttribute('width',r.half*2);
    }
    r.tx = clamp((x1+x2)/2,r.half+4,w-r.half-4);
    const mid = (y1+y2)/2;
    const mobile = this.ui.mobile?.active;
    const pad = clamp(Math.min(w,h)*.38,136,162);
    const wide = w>=650 && w>h, middle = Math.abs(r.tx-w/2)<r.half+122;
    const top = mobile ? (this.tour.scare.on ? 184 : 136) : 90;
    const margin = wide && middle && r.tx-r.half>pad+100 && w-r.tx-r.half>pad+75 ? 120 :
      pad+36+(!wide && middle && !this.floor.card.hidden ? 88 : 0);
    const bottom = Math.max(top+30,h-(mobile ? margin : 180));
    const prefer = clamp(mid-18,top,bottom);
    const candidates = [prefer,...this.labels.flatMap(o=>[o.ty-30,o.ty+30])];
    r.ty = candidates.filter(v=>v>=top && v<=bottom && this.labels.every(o=>
      Math.abs(o.tx-r.tx)>o.half+r.half || Math.abs(o.ty-v)>=28))
      .sort((a,b)=>Math.abs(a-prefer)-Math.abs(b-prefer))[0] ?? prefer;
    r.leader.toggleAttribute('hidden',Math.abs(mid-r.ty)<=24);
    for (const [k,v] of Object.entries({x1:(x1+x2)/2,y1:mid,x2:r.tx,y2:r.ty})) r.leader.setAttribute(k,v);
    this.labels.push(r);
    r.label.setAttribute('transform','translate('+r.tx+' '+r.ty+')');
  }

  changeRoom(room) {
    if (room === this.room && this.modes.area === this.floor.grid) return;
    this.room = room;
    this.size = room && dimensions(room,this.tour.house.wallThickness);
    this.origin=this.size?.origin && toWorld(...this.size.origin);
    this.floor.update(room,this.size,this.modes,feet);
    for (const r of this.spans) { r.g.remove(); r.label.remove(); }
    this.spans = [];
    for (const [title,a,b] of this.size?.lines ?? []) {
      const r = this.create(toWorld(...a),toWorld(...b),'room');
      r.title = title+' ';
      this.spans.push(r);
    }
    this.last = null;
  }

  draw() {
    if (!this.ui.measuring) return;
    const {camera,canvas,controls,walker,house} = this.tour;
    const here = (this.modes.room || this.modes.area) && house.roomAt(house.levelAt(walker.z),walker.x,walker.y);
    this.changeRoom(here && !here.closed ? here : null);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const key = [w,h,...this.matrix.elements,controls.pointer.x,controls.pointer.y,controls.pointer.inside].join();
    if (key === this.last) return;
    this.last = key;
    this.labels = [];
    // Preserve the world endpoints. The same camera clipping handles
    // dimensions crossing the eye and measurements made by hand.
    const center=this.modes.room && this.origin && project(this.origin,this.origin,this.matrix,w,h);
    this.center.toggleAttribute('hidden',!center);
    if(center) {
      this.center.setAttribute('cx',center[0]);
      this.center.setAttribute('cy',center[1]);
    }
    for(const r of this.spans)this.render(r,w,h);
    for (const r of this.records) this.render(r,w,h);
    if (this.preview) {
      const hover = !this.ui.mobile?.active && controls.pointer.inside;
      this.preview.b = (hover && controls.pick(controls.pointer,{glass:true})?.point) || this.preview.a;
      this.render(this.preview,w,h);
    }
  }
}
