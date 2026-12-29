import { isObject } from '../shared/placement.js';
import { FOOT } from '../shared/kit.js';
import { editable, showOriginal } from '../navigation/installed.js';
import { boxOf, furnitureStep, objectHeight } from '../navigation/move.js';
import { Intersections } from '../navigation/overlap.js';
import { icon } from '../shared/icons.js';
import { sound } from '../shared/sound.js';
import { nextOf } from './menu.js';

const LIFT = .16;
const clamp = (v,min,max) => Math.max(min,Math.min(v,max));
const ease = t => t*t*(3-2*t);
const directions = [['Move left',-1,0],['Move right',1,0],['Move away',0,1],['Move closer',0,-1]];

export class Pickup {
  constructor(mobile) {
    this.tour = mobile.tour;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.box = document.createElement('div');
    this.box.id = 'pickup';
    this.box.hidden = true;
    mobile.root.append(this.box);
    const dock = this.dock = document.createElement('div');
    dock.className = 'pickup-dock glass';
    const store = this.button('Send to Hotbar','toBar',() => this.store());
    store.classList.add('store');
    const trash = this.button('Delete furniture','trash',() => this.remove());
    trash.classList.add('trash');
    this.action = this.button('Use furniture','action',() => this.operate());
    dock.setAttribute('role','group');
    dock.setAttribute('aria-label','Furniture controls');
    dock.append(this.button('Cancel move','close',() => this.end(true)),trash,store,this.action,
      this.button('Drop here','check',() => this.end()));
    this.box.append(dock);
    this.axes = document.createElement('div');
    this.axes.className = 'axes';
    this.box.append(this.axes);
    this.keys = [...directions,['Rotate',0,0]].map(([title,x,y])=>{
      const rotate = !x && !y;
      const b = this.button(title,rotate ? 'turnPiece' : 'stepArrow',e=>{
        if (!e.detail) this.move(x,y);
      });
      b.className = rotate ? 'turn' : 'direction';
      if (!rotate) b.style.setProperty('--arrow', Math.atan2(x,y)+'rad');
      b.onpointerdown = e => {
        if (e.button || this.press || !this.active) return;
        b.setPointerCapture(e.pointerId);
        const id = e.pointerId;
        const timer = mobile.showHold(e,()=>{
          this.clearPress();
          this.precision(rotate);
        });
        this.press = {id,timer,x:e.clientX,y:e.clientY};
      };
      b.onpointermove = e => {
        const p = this.press;
        if (p?.id===e.pointerId && Math.hypot(e.clientX-p.x,e.clientY-p.y)>14) this.clearPress();
      };
      b.onpointercancel = b.onlostpointercapture = e => {
        if (this.press?.id===e.pointerId) this.clearPress();
      };
      b.onpointerup = e => {
        if (this.press?.id!==e.pointerId) return;
        this.clearPress();
        this.move(x,y);
      };
      this.axes.append(b);
      return b;
    });
  }

  clearPress() {
    if (!this.press) return;
    clearTimeout(this.press.timer);
    this.press = null;
    this.tour.ui.mobile.ring.hidden = true;
  }

  precision(rotate) {
    const key = rotate ? 'halfTurn' : 'halfStep';
    this[key] = !this[key];
    this.syncSteps();
    const amount = rotate ? (this.halfTurn ? '22.5° turns' : '45° turns') :
      (this.halfStep ? 'Half steps' : 'Full steps');
    this.dismissTips?.();
    this.notice = this.tour.ui.toasts.show(amount,{key:'precision',duration:1150,sign:rotate?'turnPiece':'stepArrow'});
    sound('tap');
  }

  syncSteps() {
    this.keys.forEach((b,i)=>{
      const half = i===4 ? this.halfTurn : this.halfStep;
      b.classList.toggle('half',half);
      b.setAttribute('aria-label',b.title+', '+(i===4 ? (half?'22.5 degrees':'45 degrees') : (half?'half step':'full step')));
    });
  }

  button(title,sign,onclick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'glass';
    b.title = title;
    b.setAttribute('aria-label',title);
    if (sign) b.append(icon(sign));
    b.onclick = onclick;
    return b;
  }

  start(hit) {
    const {tour} = this, {mover,ui,items} = tour;
    if (mover.hold || items.hidden || (!hit?.item && !hit?.piece)) return false;
    let item = hit.item;
    if (!item) {
      const spec = editable(tour,hit.piece);
      if (!spec) return false;
      item = items.add(spec,true);
      this.source = hit.piece;
      const original = ui.furnitureParts(this.source);
      ui.furnitureParts(item).forEach((part,i) => { if (original[i]?.active) part.toggle(); });
      tour.light.tracer.shape(item.shape.key,item.group);
      showOriginal(this.source,true,true);
      items.linkParents();
    }
    this.clearGain?.();
    ui.clearAction();
    ui.mobile.stop();
    this.liftedAt = performance.now();
    this.receipt?.();
    this.dockLeft = undefined;
    ui.choose(null);
    const hold = this.active = mover.take(item,hit);
    hold.manual = hold.started = true;
    this.mask ??= new Intersections();
    this.mask.attach(tour.scene, hold.family);
    this.halfStep = this.halfTurn = false;
    this.syncSteps();
    this.parts = ui.furnitureParts(item);
    const title = item.kind.moves ? nextOf(item)[0] :
      this.parts.length === 1 ? 'Toggle '+this.parts[0].label : 'Furniture actions';
    this.action.hidden = !item.kind.moves && !this.parts.length;
    this.action.title = title;
    this.action.setAttribute('aria-label',title);
    this.box.hidden = false;
    this.dismissTips = innerHeight > 460 ? ui.toasts.tips('move',[
      ['stepArrow','Move one width or length. Hold an arrow for half steps.'],
      ['turnPiece','Tap to turn 45°. Hold for 22.5° turns.'],
      ['check','Tap outside or hold again to drop.'],
      ['toBar','Send to Hotbar saves the piece in a slot.']
    ]) : null;
    this.lift();
    this.step();
    sound('tap');
    return true;
  }

  lift(height = LIFT) {
    const {items,walker} = this.tour;
    for (const i of this.active.family) {
      i.group.position.y = (i.at[2]+height)*FOOT;
      i.group.updateMatrixWorld(true);
    }
    this.height = height;
    this.mask.update(this.active,walker,height);
    items.moves = (items.moves ?? 0)+1;
  }

  move(x,y) {
    if (!this.active) return;
    this.finishMotion();
    const step = furnitureStep(this.active,this.tour.walker,x,y,x||y ? this.halfStep : this.halfTurn,this.tour.picker);
    if (!step) {
      this.notice?.();
      this.notice = this.tour.ui.toasts.show('No clearance',{key:'precision',sign:'stepArrow',duration:900});
      return;
    }
    this.motion = {...step,start:performance.now(),duration:this.reduced.matches ? 0 : (x||y ? 250 : 290)};
    if (!this.motion.duration) this.finishMotion();
    sound('tap');
  }

  finishMotion() {
    if (!this.motion) return;
    const {at,turn} = this.motion.target;
    this.motion = null;
    this.tour.items.move(this.active.item,at,turn);
    this.lift();
  }

  step() {
    if (!this.active) return;
    const {item} = this.active, {camera,toWorld,items,controls} = this.tour;
    const now = performance.now();
    if (this.motion) {
      const f = clamp((now-this.motion.start)/this.motion.duration,0,1);
      const pose = this.motion.position(ease(f));
      if (f===1 || !pose) this.finishMotion();
      else {
        items.move(item,pose.at,pose.turn);
        this.lift();
      }
    } else {
      // Change only the rendered height. The constraints and saved pose stay on the support.
      const height = LIFT + (this.reduced.matches ? 0 : .045*Math.sin((now-this.liftedAt)*Math.PI/1150));
      if (height !== this.height) this.lift(height);
    }
    const {x,y} = boxOf(item,item.at,item.turn);
    const [lo,hi] = item.shape.box.z;
    const center = toWorld(x,y,item.at[2]+LIFT+lo+(hi-lo)*.36);
    const depth = -center.clone().applyMatrix4(camera.matrixWorldInverse).z;
    this.axes.hidden = depth <= .05;
    if (this.axes.hidden) return;
    const p = center.project(camera), w = innerWidth, h = innerHeight;
    // Pick the less crowded side once. Crossing the center of the screen
    // during a step must never swap Cancel and Accept under the finger.
    this.dockLeft ??= p.x>0;
    const cx = clamp((1+p.x)*w/2,this.dockLeft ? 190 : 112,w-(this.dockLeft ? 112 : 190));
    const cy = clamp((1-p.y)*h/2,Math.min(276,h*.57),h-128);
    this.dock.style.left = (cx+(this.dockLeft ? -142 : 142))+'px';
    // At phone landscape heights the header and five buttons share 320 px.
    this.dock.style.top = (h <= 460 ? h/2+25 : clamp(cy,212,h-152))+'px';
    // Keep the circles on the furniture axes as the item or the camera turns.
    this.axes.style.transform = 'translate('+Math.round(cx)+'px,'+Math.round(cy)+'px)';
    this.axes.style.setProperty('--heading', (item.turn+controls.yaw)+'deg');
  }

  operate() {
    if (!this.active || this.action.hidden) return;
    const {ui} = this.tour;
    const {item} = this.active;
    if (item.kind.moves) {
      this.end();
      return ui.operate(item);
    }
    const toggle = index => {
      if (this.active?.item !== item) return;
      const {from} = this.active;
      // A drawer tap alone need not turn an installed original into a moved copy.
      const unchanged = !this.motion && item.turn === from.turn && item.at.every((v,i) => v === from.at[i]);
      const target = unchanged && this.source ? this.source : item;
      this.end(target !== item);
      ui.operatePart(ui.furnitureParts(target)[index]);
    };
    if (this.parts.length === 1) return toggle(0);
    ui.mobile.openPanel('Furniture actions',this.parts.map((part,i) =>
      ({name:part.label, sign:'action', act:() => toggle(i)})));
  }

  remove() {
    if (!this.active) return;
    const {actions,history,ui} = this.tour;
    const item = this.end(false,true);
    actions.remove(item);
    // Save the final deletion alone, including removal of an installed original.
    history.record();
    const deleted = history.list[history.at];
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'pill';
    undo.textContent = 'Undo';
    undo.onclick = () => {
      this.receipt?.();
      if (history.list[history.at] === deleted && history.state() === deleted) this.tour.undo(-1);
      else ui.message('Undo the newer changes first.');
    };
    this.receipt = ui.toasts.show(item.kind.name+' deleted',{key:'item',sign:'trash',action:undo});
  }

  store() {
    if (!this.active) return;
    const {ui,items} = this.tour, {pack} = ui;
    const family = [...this.active.family], row = pack.reserve(family);
    if (!row) {
      sound('no');
      this.notice = ui.toasts.show('Hotbar full. Make room for this piece.',{key:'item',kind:'error'});
      return;
    }
    // reserve() only replaces the slots that gain something. A stack can
    // receive an item even when every slot already has a thumbnail.
    const changed = row.flatMap((v,i)=>v===pack.slots[i] ? [] : [i]);
    const {kind} = this.active.item;
    const index = changed.find(i=>row[i].kind===kind.id);
    const source = (this.axes.hidden ? this.dock : this.keys.at(-1)).getBoundingClientRect();
    this.end(false,true);
    sound('put');
    for (const item of family) items.remove(item,true);
    pack.slots.splice(0,pack.hot,...row);
    pack.draw();
    items.changed();
    ui.dropped();
    const text = family.length>1 ? family.length+' items added to hotbar' : kind.name+' added to slot '+(index+1);
    this.received(pack,index,changed,source);
    this.receipt = ui.toasts.show(text,{key:'item',sign:'toBar',duration:2400});
  }

  received(pack,index,changed,source) {
    const {bar,views} = pack, stack = bar.parentElement;
    stack.classList.add('quick-slots','gained');
    bar.inert = true;
    const slot = views[index];
    // Keep a small window of real, numbered slots around the destination.
    // Even slot ten fits in portrait without panning a hidden scroll area.
    const occupied = views.slice(0,pack.hot).filter((_,i)=>pack.slots[i]);
    const first = Math.max(0,Math.min(occupied.indexOf(slot)-1,occupied.length-3));
    const visible = occupied.slice(first,first+3);
    visible.forEach(b=>b.classList.add('receipt-slot'));
    const dest = slot.getBoundingClientRect();
    const gained = changed.map(i=>views[i]);
    gained.forEach(b=>b.classList.add('gained-item'));
    const fly = document.createElement('canvas');
    if (!this.reduced.matches) {
      fly.className = 'to-hotbar';
      fly.setAttribute('aria-hidden','true');
      fly.width = fly.height = 128;
      pack.thumbs.show(fly,pack.slots[index]);
      document.body.append(fly);
      const x = source.left+source.width/2, y = source.top+source.height/2;
      const tx = dest.left+dest.width/2, ty = dest.top+dest.height/2;
      const pose = (x,y,k) => ({transform:'translate('+x+'px,'+y+'px) scale('+k+')'});
      const flight = fly.animate([pose(x,y,.92),{...pose(x+(tx-x)*.28,Math.min(y,ty)-48,1.13),offset:.38},
        pose(tx,ty,.50)],{duration:490,easing:'cubic-bezier(.36,0,.42,1)',fill:'forwards'});
      flight.onfinish = ()=>fly.remove();
    }
    const timer = setTimeout(()=>this.clearGain(),1550);
    this.clearGain = () => {
      clearTimeout(timer);
      fly.remove();
      visible.forEach(b=>b.classList.remove('receipt-slot'));
      gained.forEach(b=>b.classList.remove('gained-item'));
      bar.inert = false;
      stack.classList.remove('quick-slots','gained');
      this.clearGain = null;
    };
  }

  end(cancel = false, storing = false) {
    if (!this.active) return;
    const {items, mover, ui} = this.tour;
    this.clearPress();
    if (!cancel && !storing) {
      this.finishMotion();
      const {item,from} = this.active;
      const {x,y} = boxOf(item,item.at,item.turn);
      const bottom = item.shape.box.z[0];
      const floor = ['floor','table'].includes(item.kind.on) ? this.tour.walker.ground(x,y,this.tour.house.levelAt(from.at[2]+bottom).z+.05) : null;
      if (floor!==null) {
        const z=isObject(item.kind) ? objectHeight(this.active,this.tour.picker,x,y,floor) : floor;
        if(z===null) {
          ui.message('Choose a flat top or a clear floor.',true);
          return;
        }
        items.move(item,[item.at[0],item.at[1],z-bottom]);
      }
    }
    this.motion = null;
    this.halfStep = this.halfTurn = false;
    const change = mover.drop(cancel);
    this.notice?.();
    this.dismissTips?.();
    this.mask.clear();
    this.box.hidden = true;
    this.active = null;
    this.parts = null;
    if (cancel && this.source) {
      items.remove(change.item,true);
      showOriginal(this.source,!items.hidden,false);
    }
    this.source = null;
    if (!cancel && !storing) sound('put');
    if (!cancel && !storing) ui.dropped(change);
    return change.item;
  }
}
