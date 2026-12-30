// The menu of a short right click. On furniture: turn, styles, copy, cut, paste, delete and store. On a wall, a floor
// or a ceiling: paste and the finishes of that part of the room.
import { kinds, shapeOf } from '../shared/catalog.js';
import { editable } from '../navigation/installed.js';
import { activate, acceptDrop, affected, contactHit, duplicateSpot, erase, planPaste, surfaceAt } from '../navigation/place.js';
import { isObject } from '../shared/placement.js';
import { AddFurniture } from './add.js';
import { icon } from '../shared/icons.js';
import { sizeText } from './pack.js';
import { CHOICES, NAMES } from '../navigation/rooms.js';
import { sound } from '../shared/sound.js';
import { menuLine } from './topmenu.js';

const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

// The next position of a thing with parts that move, as [its command, its value].
export function nextOf(item) {
  const { key, steps } = item.kind.moves, now = item.more?.[key] ?? Object.values(item.kind.styles)[0][key] ?? steps[0][1];
  return steps[(steps.findIndex(s => s[1] === now) + 1) % steps.length];
}

export class ContextMenu {
  constructor(tour) {
    this.tour = tour;
    this.picker = new AddFurniture(tour);
    this.box = make('section', { className: 'panel', id: 'context', hidden: true });
    this.box.setAttribute('role', 'menu');
    this.flyout=make('section',{className:'panel',id:'context-flyout',hidden:true});
    this.details=make('dialog',{id:'item-properties',className:'panel'});
    this.details.setAttribute('aria-labelledby','property-title');
    this.details.onkeydown=e=>e.stopPropagation();
    this.details.oncancel=e=>{e.preventDefault();this.close();};
    this.details.onclick=e=>{
      if(e.target!==this.details)return;
      const r=this.details.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)this.close();
    };
    document.body.append(this.box,this.flyout,this.details);
    addEventListener('pointerdown',e=>{
      if(!this.box.hidden && ![this.box,this.flyout,this.picker.panel].some(p=>p.contains(e.target)))this.close();
    },true);
    this.box.onpointerover=e=>{
      const row=e.target.closest('.item');
      // A diagonal path into the flyout can cross another command.
      if(!this.trigger || !row || row.hasAttribute('aria-haspopup') || row.classList.contains('context-paste'))return;
      clearTimeout(this.later);
      this.later=setTimeout(()=>{ if(row.matches(':hover'))this.hideChild(); },220);
    };
    this.box.onscroll=()=>this.align();
    addEventListener('resize',()=>this.align());
    this.picker.panel.addEventListener('close',()=>{
      if(!this.picker.panel.open && this.trigger?.classList.contains('context-add'))this.close();
    });
    this.flyout.oncontextmenu=e=>e.preventDefault();
    addEventListener('keydown', e => this.key(e), true);
    this.box.addEventListener('contextmenu', e => e.preventDefault());
  }
  get open() { return !this.box.hidden || this.picker.panel.open || this.details.open; }

  // Opens for the thing below the pointer.
  show(e, hit=this.tour.controls.pick()) {
    const { ui, controls } = this.tour;
    if (ui.photo || ui.touring || this.tour.mover.hold && !ui.pack.hand) return;
    if (ui.pack.hand) { ui.pack.select(null); ui.pack.letGo(); return; }
    ui.clearAction();
    controls.stopWalk();
    if (!hit&&!this.tour.pasteBlueprint) return;
    const { x, y } = controls.mouseLocked ? { x: innerWidth / 2, y: innerHeight / 2 } : {x:e?.clientX ?? controls.pointer.x,y:e?.clientY ?? controls.pointer.y};
    controls.lock(false);
    this.hideChild();
    this.tour.effects.clearPaste();
    this.hit = hit;
    const target=contactHit(this.tour,hit);
    this.tour.effects.mark(target,surfaceAt(this.tour,target)?.raised || isObject((hit?.item??hit?.piece)?.kind));
    if (!hit) this.box.replaceChildren(make('div',{className:'commands'}));
    else if (hit.item || hit.piece) this.forItem(hit.item ?? hit.piece); else if (hit.door) this.forDoor(hit.door); else this.forSurface(hit);
    const history=make('div',{className:'context-history'});
    for(const [by,name] of [[-1,'Undo'],[1,'Redo']]) {
      const b=this.line(name,name.toLowerCase(),'',()=>this.tour.undo(by));
      b.disabled=!this.tour.history.can(by);
      b.setAttribute('aria-label',b.title=name);
      b.replaceChildren(icon(name.toLowerCase()));
      history.append(b);
    }
    const commands=this.box.querySelector('.commands');
    if(hit && !hit.door && !this.tour.items.hidden) {
      const add = (name, sign, section) => {
        const row = this.branch(name,sign,()=>this.picker.show(contactHit(this.tour,this.hit),x,y,section));
        row.classList.add('context-add');
        return row;
      };
      commands.prepend(add('Add Furniture','sofa','Furniture'),add('Add Knickknacks','trinkets','Objects'));
    }
    if (this.tour.pasteBlueprint) {
      const shortcut = commands.querySelector('.context-paste') ? '' : 'Ctrl V';
      commands.append(this.line('Paste blueprint','plan',shortcut,this.tour.pasteBlueprint));
    }
    this.box.append(history);
    const mark = this.tour.effects.target;
    if (ui.mobile.active && mark) {
      const point = mark.position.clone().project(this.tour.camera);
      if (Math.abs(point.y) < 1) return this.openAt(x, (1-point.y)*innerHeight/2);
    }
    this.openAt(x, y);
  }
  openAt(x, y) {
    this.box.hidden = false;
    this.box.scrollTop = 0;
    this.anchor={x,y};
    this.align();
    sound('open');
  }

  align() {
    if(this.box.hidden)return;
    const {box,anchor:{x,y}}=this, gap=this.tour.ui.mobile.active ? 6 : 28;
    const maxX=innerWidth-box.offsetWidth-8;
    const right=x<innerWidth/2;
    box.style.left=Math.max(8,Math.min(maxX,right ? x+gap : x-gap-box.offsetWidth))+'px';
    // Leave the animated placement mark clear of a wide phone menu.
    const space = innerHeight-box.offsetHeight-8;
    let top = y-20;
    if (this.tour.ui.mobile.active) {
      if (y+48 <= space) top = y+48;
      else if (y-48-box.offsetHeight >= 8) top = y-48-box.offsetHeight;
    }
    box.style.top=Math.max(8,Math.min(top,space))+'px';
    if(this.trigger && !(this.tour.ui.mobile.active && this.picker.panel.open))
      this.alignChild(this.picker.panel.open ? this.picker.panel : this.flyout);
  }

  alignChild(panel) {
    if(!this.trigger)return;
    const {box,trigger}=this, w=panel.offsetWidth, h=panel.offsetHeight;
    const left=box.offsetLeft, right=left+box.offsetWidth;
    const row=trigger.getBoundingClientRect();
    // Use the outer edge of the menu. Flip the panel at a screen edge.
    const onRight=right+4+w<=innerWidth-8 || (left<w+12 && left<innerWidth-right);
    // Keep a gap for the marker when the two panels straddle the click.
    const {x:click}=this.anchor;
    const x=onRight ? Math.max(right+4,click+30) : Math.min(left-4-w,click-30-w);
    panel.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';
    panel.style.top=Math.max(8,Math.min(row.top,innerHeight-h-8))+'px';
    panel.style.transformOrigin=onRight ? 'left top' : 'right top';
  }

  hideChild(focus=false) {
    clearTimeout(this.later);
    const trigger=this.trigger;
    if(!trigger)return;
    this.trigger=null;
    trigger.setAttribute('aria-expanded','false');
    this.flyout.hidden=true;
    this.flyout.replaceChildren();
    if(this.picker.panel.open) {
      this.picker.clear();
      this.picker.panel.close();
    }
    if(focus)trigger.focus({preventScroll:true});
  }

  branch(name,sign,show) {
    const b=menuLine({name,sign,list:true});
    b.setAttribute('aria-expanded','false');
    const open=focus=>{
      clearTimeout(this.later);
      if(this.trigger!==b) {
        this.hideChild();
        this.trigger=b;
        b.setAttribute('aria-expanded','true');
        show();
      }
      if(focus) {
        if(this.picker.panel.open)this.picker.focus();
        else this.flyout.querySelector('button,input')?.focus({preventScroll:true});
      }
    };
    b.onclick=()=>open(true);
    b.onpointerenter=e=>{
      if(e.pointerType!=='mouse' || this.tour.ui.mobile.active)return;
      clearTimeout(this.later);
      this.later=setTimeout(()=>open(false),190);
    };
    b.onpointerleave=()=>clearTimeout(this.later);
    b.onkeydown=e=>{
      if(e.key==='ArrowRight'){ e.preventDefault(); e.stopPropagation(); open(true); }
    };
    return b;
  }

  choices(title,...content) {
    const back=make('button',{className:'round',type:'button',title:'Back',onclick:()=>this.hideChild(true)},icon('left'));
    back.setAttribute('aria-label','Back to menu');
    const head=make('header',{},back,make('h2',{textContent:title}));
    this.flyout.replaceChildren(head,...content);
    this.flyout.hidden=false;
    this.alignChild(this.flyout);
  }

  close() {
    if(this.box.hidden && !this.details.open)return;
    if(this.details.open)this.details.close();
    this.hideChild();
    this.box.hidden=true;
    this.tour.effects.clearPaste();
    this.tour.effects.unmark();
    this.tour.canvas.focus({preventScroll:true});
    if (!this.tour.toolbox.moving) this.tour.ui.choose(null);
  }

  line(name, sign, keys, act, danger = false) { return menuLine({ name, sign, keys, danger, act: () => { this.close(); act(); } }); }

  pasteRow() {
    const {actions,effects,ui}=this.tour;
    const kind=kinds.get(actions.clip.kind), label=kind?.name??'item';
    const name=ui.mobile.active ? 'Paste '+label : isObject(kind) ? 'Paste object' : 'Paste furniture';
    let proposal;
    const row=this.line(name,'paste','Ctrl V',()=>actions.paste(this.hit,proposal));
    row.title='Paste '+label;
    row.setAttribute('aria-label',row.title);
    row.classList.add('context-paste');
    const show=()=>{
      if(ui.mobile.active || this.box.hidden)return;
      this.hideChild();
      proposal=actions.preparePaste(this.hit);
      if(!proposal)return;
      effects.showPaste(proposal);
      const {plan}=proposal;
      row.title=plan.message??(plan.overlaps?.length?'Paste with some overlap. Keep both pieces.':'Paste '+label);
      row.classList.toggle('overlap',!!plan.overlaps?.length);
    };
    row.onpointerenter=e=>{
      if(e.pointerType!=='mouse')return;
      if(!this.trigger)return show();
      clearTimeout(this.later);
      this.later=setTimeout(()=>{if(row.matches(':hover'))show();},220);
    };
    row.onfocus=show;
    row.onpointerleave=row.onblur=()=>effects.clearPaste();
    return row;
  }

  resetTarget() {
    this.hideChild();
    this.hit=null;
    this.tour.effects.clearPaste();
    this.tour.effects.unmark();
  }

  showTool(name, entries, x, y) {
    this.resetTarget();
    const rows = entries.map(entry => menuLine({ ...entry, act: () => { this.close(); entry.act(); } }));
    this.box.replaceChildren(make('h2', { textContent: name }), make('div', { className: 'commands' }, ...rows));
    this.openAt(x, y);
    rows[0].focus({ preventScroll: true });
  }

  properties(target,hit) {
    this.hit=hit;
    const box=this.details;
    this.forItem(target,box);
    const name=box.querySelector('h2');
    name.id='property-title';
    const close=make('button',{className:'round',type:'button',title:'Close',onclick:()=>this.close()},icon('close'));
    close.setAttribute('aria-label','Close properties');
    const header=make('header',{},name,close);
    box.prepend(header);
    const commands=box.querySelector('.commands');
    for(const [section,name,sign] of [['Furniture','Add Furniture','sofa'],['Objects','Add Knickknacks','trinkets']]) {
      commands.append(this.line(name,sign,'',()=>{
        this.picker.show(contactHit(this.tour,this.hit),innerWidth/2,innerHeight/2,section);
        this.picker.focus();
      }));
    }
    for (const [by,label] of [[-1,'Undo'],[1,'Redo']]) {
      const history=this.line(label,label.toLowerCase(),'',()=>this.tour.undo(by));
      history.disabled=!this.tour.history.can(by);
      commands.append(history);
    }
    box.showModal();
    box.scrollTop=0;
    close.focus({preventScroll:true});
  }

  forItem(target,box=this.box) {
    const { tour } = this, { actions, ui, items } = tour;
    const spec=target.source && editable(tour,target);
    if(target.source && !spec)return this.forSurface(this.hit);
    const kind=spec ? kinds.get(spec.kind) : target.kind;
    let item=spec ? {...spec,kind,shape:shapeOf(tour.materials,spec.kind,spec.style,spec.more)} : target;
    let current=target;
    const live=()=>{
      item=current=activate(tour,current);
      this.hit={...this.hit,piece:null,item};
      return item;
    };
    if(!spec)ui.choose(item);
    const value = make('output', { textContent: `${Math.round(item.turn)}°` }), slider = make('input', { type: 'range', min: 0, max: 359, value: Math.round(item.turn) });
    slider.setAttribute('aria-label', 'Turn');
    slider.oninput = () => { value.textContent = `${slider.value}°`; actions.turnTo(live(), +slider.value, false); };
    slider.onchange = () => actions.turnTo(live(), +slider.value, true);
    const by = d => { actions.turnTo(live(), item.turn + d, true); slider.value = Math.round(item.turn); value.textContent = `${Math.round(item.turn)}°`; };
    const step = (sign, d) => { const b = make('button', { type: 'button', className: 'round', title: `Turn ${Math.abs(d)} degrees to the ${sign.slice(5)}`, onclick: () => { sound('tap'); by(d); } }, icon(sign)); b.setAttribute('aria-label', b.title); return b; };
    const names = Object.keys(kind.styles), styles = make('div', { className: 'choices' });
    if (names.length > 1) for (const name of names) {
      const canvas = make('canvas', { width: 120, height: 120 }), b = make('button', { type: 'button', className: 'slot full', title: name }, canvas, make('small', { textContent: name }));
      b.setAttribute('aria-pressed', name === item.style);
      ui.pack.thumbs.show(canvas, { kind: kind.id, style: name, more: item.more });
      b.onclick = () => { for (const o of styles.children) o.setAttribute('aria-pressed', o === b); actions.restyle(live(), name); };
      styles.append(b);
    }
    box.replaceChildren(make('h2', { textContent: kind.name }), make('p', { className: 'num', textContent: sizeText(item.shape.box) }),
      make('div', { className: 'turn' }, step('turn-left', 45), slider, value, step('turn-right', -45)),
      ...(names.length > 1 ? [make('h3', { textContent: 'Styles' }), styles] : []),
      make('div', { className: 'commands' }, ...(kind.moves ? kind.moves.steps.filter(s => s[1] !== (item.more?.[kind.moves.key] ?? Object.values(kind.styles)[0][kind.moves.key])).map(s => this.line(s[0], 'right', '', () => actions.next(live(), s))) : []), this.line('Copy', 'copy', 'Ctrl C', () => actions.copy(item)), this.line('Cut', 'cut', 'Ctrl X', () => actions.cut(live())), ...(actions.clip ? [this.pasteRow()] : []), make('div', { className: 'gap' }), this.line('Delete', 'trash', 'Del', () => actions.remove(live()), true)));
    const duplicate=this.line('Duplicate','copy','Ctrl D',()=>actions.duplicate(item,current));
    const move=this.line('Move','hand','',()=>ui.mobile.pickup.start(current.source ? this.hit : {...this.hit,item:current,piece:null}));
    const commands=box.querySelector('.commands');
    commands.prepend(move,duplicate);
    const turn=box.querySelector('.turn');
    if(box===this.details)commands.setAttribute('role','menu');
    else if(ui.mobile.active)turn.before(commands);
    else {
      const parts=[turn,...box.querySelectorAll('h3,.choices')];
      for(const part of parts)part.remove();
      commands.prepend(this.branch(names.length>1?'Turn and style':'Turn','turnPiece',()=>this.choices(kind.name,...parts)));
    }
    commands.classList.add('edit-commands');
    if (items.hidden) box.hidden = true;
  }

  // A polaroid of the album
  showPhoto(photo, x, y) {
    this.resetTarget();
    const { album } = this.tour.ui, { photos } = album, line = (...a) => this.line(...a);
    this.box.replaceChildren(make('h2', { textContent: photo.room }), make('p', { className: 'num', textContent: `${new Date(photo.time).toLocaleString([], { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${photo.width} x ${photo.height}` }),
      make('div', { className: 'commands' }, line('Open', 'full', 'Click', () => album.show(photo)), line('Copy', 'copy', '', () => album.copy(photo)), line('Share', 'share', '', () => album.share(photo)), line('Save', 'save', '', () => album.save(photo)), ...(photo.spot ? [line('Put on the pile', 'store', '', () => album.toPile(photo))] : []),
        make('div', { className: 'gap' }), line('Delete', 'trash', '', () => album.remove([photo]), true), ...(photos.length > 1 ? [line(`Delete all ${photos.length} photos`, 'trash', '', () => album.remove([...photos]), true)] : [])));
    this.openAt(x, y);
  }

  forDoor(door) {
    const { doors, house, ui } = this.tour, names = door.rooms.map(id => house.room(id)?.name ?? 'Outside'), title = door.closet ? door.closet.name : door.locked ? 'Closed door' : 'Door';
    this.box.replaceChildren(make('h2', { textContent: title }), make('p', { className: 'num', textContent: door.locked ? 'The room behind it is not in the listing' : door.closet ? names.find(n => n !== 'Outside') : names.join(' and ') }),
      make('div', { className: 'commands' }, ...(door.locked ? [] : [this.line(door.want ? 'Close' : 'Open', 'right', 'Click', () => ui.operate(door))]), this.line('Open all doors', 'right', '', () => doors.all(1)), this.line('Close all doors', 'right', '', () => doors.all(0))));
  }

  forSurface(hit) {
    const { tour, box } = this, { actions, rooms, house } = tour, place = rooms.of(hit.material), list = place && CHOICES[place.part], swatches = make('div', { className: 'choices swatches' });
    if (list) for (const name of list) {
      const m = tour.materials.of(name), c = m.userData.light.albedo, b = make('button', { type: 'button', className: 'slot', title: NAMES[name] }, make('span'), make('small', { textContent: NAMES[name] }));
      // The mean color of the finish, as the eye sees it.
      b.firstChild.style.background = `rgb(${c.map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join()})`;
      b.setAttribute('aria-pressed', rooms.now(place.room, place.part) === name);
      b.onclick = () => { for (const o of swatches.children) o.setAttribute('aria-pressed', o === b); actions.setFinish(place.room, place.part, name); };
      swatches.append(b);
    }
    const title = place ? house.room(place.room).name+' · '+place.part : 'House';
    const commands=make('div',{className:'commands'});
    if(list)commands.append(this.branch('Change surface','pen',()=>this.choices(title,swatches)));
    if(actions.clip)commands.append(this.pasteRow());
    box.replaceChildren(commands);
  }

  key(e) {
    if(this.box.hidden)return;
    if(this.picker.panel.open && this.picker.panel.contains(e.target)) {
      if(e.key==='Escape') {
        e.stopImmediatePropagation();e.preventDefault();
        if(this.tour.ui.mobile.active)this.close();else this.hideChild(true);
      }
      return;
    }
    if(e.key==='Escape' || e.key==='ArrowLeft' && this.trigger && e.target.type!=='range') {
      if(this.trigger)this.hideChild(true);else this.close();
      e.stopImmediatePropagation();e.preventDefault();
    }
    if(e.key==='ArrowDown' || e.key==='ArrowUp') {
      const panel=this.flyout.contains(e.target)?this.flyout:this.box;
      const all=[...panel.querySelectorAll('button:enabled')];
      const i=all.indexOf(document.activeElement);
      all[(i+(e.key==='ArrowDown'?1:all.length-1))%all.length]?.focus();
      e.stopImmediatePropagation();e.preventDefault();
    }
  }
}

// ---- What the menu and the keys do ----

export class Actions {
  constructor(tour) {
    this.tour = tour;
    this.clip = null;
    addEventListener('keydown', e => this.key(e));
    // Let the library inspect clipboard files and house text before pasting
    // a piece of furniture. Some browsers send no paste for an empty clipboard.
    addEventListener('paste', () => clearTimeout(this.pendingPaste), true);
    addEventListener('paste', e => {
      if (!this.clip || e.defaultPrevented || this.typing(e)) return;
      e.preventDefault();
      this.paste();
    });
  }

  typing(e) {
    const { ui } = this.tour;
    return e.target.closest?.('input, textarea, [contenteditable]') || document.querySelector('dialog[open]') ||
      ui?.welcoming || ui?.pack.open || !document.documentElement.dataset.ready;
  }
  value(item) { return { kind:item.kind.id, style:item.style, more:structuredClone(item.more), turn:item.turn }; }
  done(name) { sound(name); this.tour.commit(); }

  copy(item) { this.clip = this.value(item); sound('tap'); this.tour.ui.message(`${item.kind.name} copied`); }
  cut(item) {
    if(item.children?.size)return this.tour.ui.message('Move the objects on top before cutting this piece.',true);
    if(item.gone || this.tour.history.busy)return;
    this.clip = this.value(item);
    this.remove(item);
  }
  remove(item) {
    if(item.gone || this.tour.history.busy)return;
    const victims=affected(this.tour,[item]);
    erase(this.tour,victims);
    this.tour.history.record();
    sound('close');
  }

  duplicate(item,source=item) {
    const plan=duplicateSpot(this.tour,item,source,item.turn);
    if(!plan)return this.tour.ui.message('No clear space beside this piece. Copy and paste it in a clear spot.',true);
    return acceptDrop(this.tour,this.value(item),plan);
  }

  preparePaste(hit) {
    const {clip,tour}=this;
    if (!clip || tour.mover.hold || tour.history.busy || !kinds.has(clip.kind))return;
    const kind=kinds.get(clip.kind);
    const shape=shapeOf(tour.materials,clip.kind,clip.style,clip.more);
    const {menu,mobile}=tour.ui;
    let prefer;
    if(!mobile.active && !menu.box.hidden && menu.hit===hit) {
      // Camera right in plan coordinates. Favor the side away from the menu.
      const m=tour.camera.matrixWorld.elements;
      const side=menu.box.offsetLeft<menu.anchor.x ? 1 : -1;
      prefer=[side*m[0],-side*m[2]];
    }
    const plan=planPaste(tour,{kind,shape},hit,clip.turn,prefer);
    return {clip,shape,plan,hit,version:tour.items.version};
  }

  paste(hit=this.tour.controls.pick(),proposal) {
    const {tour,clip}=this;
    if (!clip || tour.mover.hold || tour.history.busy)return;
    if (proposal?.clip!==clip || proposal.hit!==hit || proposal.version!==tour.items.version)
      proposal=this.preparePaste(hit);
    if (!proposal)return;
    const {plan}=proposal;
    if (!plan.good)return tour.ui.message(plan.message,true);
    const added=acceptDrop(tour,clip,plan);
    if (added && plan.overlaps?.length)tour.ui.message('Pasted with some overlap. Both pieces kept.');
    return added;
  }

  // The things on a table turn with it. A wall piece stays flat on its wall.
  turnTo(item, turn, final) {
    const { items, mover } = this.tour;
    if (item.kind.on === 'wall') return;
    items.free(item);
    let at = item.at, to = ((turn % 360) + 360) % 360;
    if (item.kind.on === 'floor' && final) { const place = mover.settle(item, at[0], at[1], to, new Set(items.family(item))); if (place.good && Math.abs(((place.turn - to + 540) % 360) - 180) < 0.5) at = place.at; }
    items.move(item, at, to);
    if (final) { items.changed(); this.tour.commit(); }
  }

  // The next position of a thing with parts that move.
  next(item, step = nextOf(item)) {
    const { items, light } = this.tour, { key } = item.kind.moves;
    items.restyle(item, item.style, { ...item.more, [key]: step[1] });
    light.shadows();
    this.done('open');
  }

  async restyle(item, style) { this.tour.items.restyle(item, style); this.done('tap'); }

  setFinish(room, part, name) {
    const { rooms, light, items } = this.tour, first = rooms.places.find(p => p.room === room && p.part === part)?.first;
    if (rooms.set(room, part, name === first ? null : name, light.tracer.surfaces)) items.changed();
    this.done('tap');
  }

  key(e) {
    const { tour } = this, { ui, items } = tour;
    if (this.typing(e)) return;
    const item = (ui.chosen && !ui.chosen.gone ? ui.chosen : null) ?? ui.hover, ctrl = e.ctrlKey || e.metaKey, code = e.code;
    const act = work => { e.preventDefault(); work(); };
    if (ctrl && code === 'KeyZ') return act(() => tour.undo(e.shiftKey ? 1 : -1));
    if (ctrl && code === 'KeyY') return act(() => tour.undo(1));
    if (ctrl && code === 'KeyV' && this.clip) {
      if(!ui.menu.box.hidden && ui.menu.hit && ui.menu.box.querySelector('.context-paste'))return act(()=>{
        const hit=ui.menu.hit, proposal=this.preparePaste(hit);
        ui.menu.close();
        this.paste(hit,proposal);
      });
      clearTimeout(this.pendingPaste);
      this.pendingPaste = setTimeout(() => this.paste(), 120);
      return;
    }
    if (!item || items.hidden || tour.mover.hold) return;
    if (ctrl && code === 'KeyD') return act(() => this.duplicate(item));
    if (ctrl && code === 'KeyC') return act(() => this.copy(item));
    if (ctrl && code === 'KeyX') return act(() => this.cut(item));
    if (!ctrl && (code === 'Delete' || code === 'Backspace')) return act(() => this.remove(item));
    if (!ctrl && code === 'KeyR') return act(() => { this.turnTo(item, item.turn + (e.shiftKey ? 45 : -45), true); sound('tap'); });
  }
}
