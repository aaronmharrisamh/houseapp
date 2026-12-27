import * as THREE from 'three';
import { vec3 } from 'three/tsl';
import { FOOT } from '../shared/kit.js';
import { editable, showOriginal } from '../navigation/installed.js';
import { EYE_ONLY } from '../navigation/marker.js';
import { boxOf, furnitureStep } from '../navigation/move.js';
import { Intersections } from '../navigation/overlap.js';
import { icon } from '../shared/icons.js';
import { sound } from '../shared/sound.js';

const LIFT = .16, RAD = Math.PI/180;
const clamp = (v,min,max) => Math.max(min,Math.min(v,max));
const ease = t => t*t*(3-2*t);
const directions = [['Move left',-1,0],['Move right',1,0],['Move away',0,1],['Move closer',0,-1]];

// Solid arrows on an object-aligned plane. Draw them on the camera's
// control layer and project each mesh center to its transparent touch target.
function makeArrows(tour) {
  const root = new THREE.Group();
  const solid = (rgb) => {
    const mat = new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide});
    mat.colorNode = vec3(...rgb).div(tour.light.gain);
    mat.userData.noShadow = true;
    return mat;
  };
  const arrow = new THREE.Shape();
  arrow.moveTo(-9,-22);
  for (const [x,y] of [[9,-22],[9,-1],[22,-1],[0,24],[-22,-1],[-9,-1]]) arrow.lineTo(x,y);
  arrow.closePath();
  const body = new THREE.ExtrudeGeometry(arrow,{depth:5,bevelEnabled:true,bevelSize:1,bevelThickness:1,bevelSegments:2});
  const face = new THREE.ShapeGeometry(arrow);
  const side = solid([.006,.06,.22]), rim = solid([1,1,1]), blue = solid([.003,.29,1]), teal = solid([.002,.44,.39]);
  for (const [,x,y] of directions) {
    const group = new THREE.Group();
    group.rotation.z = Math.atan2(-x,y);
    const layer = (geo,material,scale,z,order) => {
      const mesh = new THREE.Mesh(geo,material);
      mesh.scale.setScalar(scale);
      mesh.position.z = z;
      mesh.layers.set(EYE_ONLY);
      mesh.renderOrder = order;
      group.add(mesh);
    };
    layer(body,side,1,0,1001);
    layer(face,rim,1.04,6,1002);
    layer(face,x ? blue : teal,.81,6.1,1003);
    root.add(group);
  }
  return root;
}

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
    dock.setAttribute('role','group');
    dock.setAttribute('aria-label','Finish moving furniture');
    dock.append(this.button('Cancel move','close',() => this.end(true)),store,
      this.button('Drop here','check',() => this.end()));
    this.box.append(dock);
    this.axes = document.createElement('div');
    this.axes.className = 'axes';
    this.box.append(this.axes);
    this.keys = [...directions,['Rotate',0,0]].map(([title,x,y])=>{
      const rotate = !x && !y;
      const b = this.button(title,rotate ? 'turnPiece' : null,e=>{
        if (!e.detail) this.move(x,y);
      });
      b.className = rotate ? 'turn' : 'direction';
      b.onpointerdown = e => {
        if (e.button || this.press || !this.active) return;
        b.setPointerCapture(e.pointerId);
        const id = e.pointerId;
        const timer = setTimeout(()=>{
          this.clearPress();
          this.precision(rotate);
        },350);
        this.press = {id,timer,x:e.clientX,y:e.clientY};
        mobile.ring.style.left = e.clientX+'px';
        mobile.ring.style.top = Math.max(30,e.clientY-48)+'px';
        mobile.ring.hidden = false;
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
    this.sizeChange = {from:this.arrowSize ?? 1,to:this.halfStep ? .68 : 1,start:performance.now()};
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
    if (mover.hold || ui.measuring || items.hidden || (!hit?.item && !hit?.piece)) return false;
    let item = hit.item;
    if (!item) {
      const spec = editable(tour,hit.piece);
      if (!spec) return false;
      item = items.add(spec,true);
      this.source = hit.piece;
      tour.light.tracer.shape(item.shape.key,item.group);
      showOriginal(this.source,true,true);
    }
    this.clearGain?.();
    this.receipt?.();
    this.dockLeft = undefined;
    ui.choose(null);
    const hold = this.active = mover.take(item,hit);
    hold.manual = hold.started = true;
    this.mask ??= new Intersections();
    this.mask.attach(tour.scene, hold.family);
    this.arrows ??= makeArrows(tour);
    tour.scene.add(this.arrows);
    this.arrowSize = 1;
    this.halfStep = this.halfTurn = false;
    this.syncSteps();
    this.box.hidden = false;
    this.dismissTips = ui.toasts.tips('move',[
      ['stepArrow','Move one width or length. Hold an arrow for half steps.'],
      ['turnPiece','Tap to turn 45°. Hold for 22.5° turns.'],
      ['check','Tap outside or hold again to drop.'],
      ['toBar','Send to Hotbar saves the piece in a slot.']
    ]);
    this.lift();
    this.step();
    sound('tap');
    return true;
  }

  lift() {
    const {items,walker} = this.tour;
    for (const i of this.active.family) {
      i.group.position.y = (i.at[2]+LIFT)*FOOT;
      i.group.updateMatrixWorld(true);
    }
    this.mask.update(this.active,walker,LIFT);
    items.moves = (items.moves ?? 0)+1;
  }

  move(x,y) {
    if (!this.active) return;
    this.finishMotion();
    const step = furnitureStep(this.active,this.tour.walker,x,y,x||y ? this.halfStep : this.halfTurn);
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
    }
    if (this.sizeChange) {
      const {start,from,to} = this.sizeChange;
      const f = this.reduced.matches ? 1 : clamp((now-start)/200,0,1);
      this.arrowSize = from+(to-from)*ease(f);
      items.moves = (items.moves ?? 0)+1;
      if (f===1) this.sizeChange = null;
    }
    const {x,y} = boxOf(item,item.at,item.turn);
    const [lo,hi] = item.shape.box.z;
    const center = toWorld(x,y,item.at[2]+LIFT+lo+(hi-lo)*.36);
    const depth = -center.clone().applyMatrix4(camera.matrixWorldInverse).z;
    this.arrows.visible = depth>.05;
    this.axes.hidden = !this.arrows.visible;
    if (this.axes.hidden) return;
    const p = center.project(camera), w = innerWidth, h = innerHeight;
    // Pick the less crowded side once. Crossing the center of the screen
    // during a step must never swap Cancel and Accept under the finger.
    this.dockLeft ??= p.x>0;
    const cx = clamp((1+p.x)*w/2,this.dockLeft ? 190 : 112,w-(this.dockLeft ? 112 : 190));
    const cy = clamp((1-p.y)*h/2,Math.min(276,h*.57),h-128);
    this.dock.style.left = (cx+(this.dockLeft ? -142 : 142))+'px';
    this.dock.style.top = cy+'px';
    // Keep the targets thumb-sized at any distance. Tilt the local plane
    // toward the eye near the horizon so two opposite arrows never coincide.
    const unit = 2*depth/(h*camera.projectionMatrix.elements[5]);
    const root = this.arrows;
    root.position.set((cx-w/2)*unit,(h/2-cy)*unit,-depth).applyMatrix4(camera.matrixWorld);
    root.scale.setScalar(unit);
    root.quaternion.copy(camera.quaternion);
    const tilt = .66/(1+Math.hypot(cx-w/2,cy-h/2)*unit/depth);
    root.rotateX(-clamp((90+controls.pitch)*RAD,.08,tilt));
    root.rotateZ((item.turn+controls.yaw)*RAD);
    for (let i=0; i<directions.length; i++) {
      const [,dx,dy] = directions[i], arrow = root.children[i];
      const length = 47+this.arrowSize*24;
      arrow.position.set(dx*length,dy*length,0);
      arrow.scale.set(this.arrowSize,this.arrowSize**1.4,this.arrowSize);
    }
    root.updateMatrixWorld(true);
    for (const [i,b] of this.keys.entries()) {
      const v = (root.children[i] ?? root).getWorldPosition(new THREE.Vector3()).project(camera);
      b.style.transform = 'translate('+Math.round((1+v.x)*w/2)+'px,'+Math.round((1-v.y)*h/2)+'px)';
    }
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
      const floor = this.tour.walker.ground(x,y,this.tour.house.levelAt(from.at[2]+bottom).z+.05);
      if (floor!==null) items.move(item,[item.at[0],item.at[1],floor-bottom]);
    }
    this.motion = null;
    this.halfStep = this.halfTurn = false;
    this.arrows.removeFromParent();
    const change = mover.drop(cancel);
    this.notice?.();
    this.dismissTips?.();
    this.mask.clear();
    this.box.hidden = true;
    this.active = null;
    if (cancel && this.source) {
      items.remove(change.item,true);
      showOriginal(this.source,!items.hidden,false);
    }
    this.source = null;
    if (!cancel) sound('put');
    if (!cancel && !storing) ui.dropped(change);
    return change.item;
  }
}
