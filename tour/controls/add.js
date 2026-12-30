import {tapButton,finishTouch} from './buttons.js';
import {Group,Mesh} from 'three';
import {toWorld} from '../shared/kit.js';
import {acceptDrop,affected,planDrop,planPaste,surfaceAt,volume} from '../navigation/place.js';
import {Intersections} from '../navigation/overlap.js';
import {kinds,loadModels,shapeOf} from '../shared/catalog.js';
import {isObject,matches,tags} from '../shared/placement.js';
import {icon} from '../shared/icons.js';
import {sound} from '../shared/sound.js';

const primary = {Chairs:'chair', Beds:'bed', Tables:'table', Cabinets:'cabinet', Sofas:'sofa',
  Office:'display', Lamps:'lamp', Plants:'plant', Decor:'trinkets', Bath:'roomSize', Kitchen:'house'};
function includes(kind, tag) {
  const names=tags(kind);
  return tag==='Misc' ? !names.some(name=>Object.hasOwn(primary,name)) : names.includes(tag);
}

function button(name,sign,run) {
  const b=document.createElement('button');
  b.type='button';
  b.title=name;
  b.setAttribute('aria-label',name);
  if(sign)b.append(icon(sign));else b.textContent=name;
  b.onclick=run;
  return b;
}

export class AddFurniture {
  constructor(tour) {
    this.tour=tour;
    const panel=this.panel=document.createElement('dialog');
    panel.id='add-furniture';
    panel.className='panel';
    panel.setAttribute('aria-label','Add Furniture');
    panel.innerHTML=`
      <header><h2></h2></header>
      <div class="find"><label><input type="search" placeholder="Find furniture" aria-label="Find furniture" autocomplete="off" maxlength="64"></label></div>
      <div class="categories" role="group" aria-label="Categories"></div>
      <div class="reel"><div class="results"></div>
        <input type="range" min="0" step="1" aria-label="Browse items">
      </div>
      <footer><output aria-live="polite"></output><small></small></footer>`;
    document.body.append(panel);
    const q=s=>panel.querySelector(s);
    const search=this.search=q('[type=search]'), range=this.range=q('[type=range]');
    const list=this.list=q('.results'), categories=this.categories=q('.categories');
    this.status=q('output');
    this.count=q('small');
    q('.find label').prepend(icon('search'));
    this.close = button('Close','close',()=>panel.close());
    this.expand=button('Expand gallery','full',()=>this.layout(!this.expanded));
    tapButton(this.expand);
    tapButton(this.close);
    q('header').append(this.expand,this.close);
    this.observer=new IntersectionObserver(entries=>{
      for (const {target,isIntersecting} of entries) if(isIntersecting && list.contains(target)){
        this.paintTile(target);
        this.observer.unobserve(target);
      }
    },{root:list,rootMargin:'140px'});
    search.oninput=()=>this.filter();
    range.oninput=()=>this.draw(range.valueAsNumber);
    panel.onkeydown=e=>{
      e.stopPropagation();
      if (e.key==='Enter' && [range,search].includes(e.target)) {e.preventDefault();this.place();}
      if(this.expanded && list.contains(e.target) && ['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();
        return this.cycle(e.target.closest('button'),e.key==='ArrowRight'?1:-1);
      }
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key) && e.target!==search && e.target!==range) {
        e.preventDefault();
        this.step(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1);
        list.querySelector('.selected')?.focus({preventScroll:true});
      }
    };
    list.onwheel=e=>{
      if(this.expanded)return;
      e.preventDefault();
      const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if(Math.abs(delta)>0 && performance.now()-(this.lastWheel??0)>70) {
        this.lastWheel=performance.now();
        this.step(Math.sign(delta));
      }
    };
    list.onpointerdown=e=>{
      if(e.button || this.drag)return;
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,tile:e.target.closest('button')};
      this.touch=e.pointerType==='touch';
      this.swiped=false;
    };
    list.onpointermove=e=>{
      if(e.pointerId!==this.drag?.id)return;
      const d=e.clientX-this.drag.x;
      if(!this.swiped && (Math.abs(d)<8 || Math.abs(e.clientY-this.drag.y)>Math.abs(d)))return;
      this.swiped=true;
      if(!list.hasPointerCapture(e.pointerId))list.setPointerCapture(e.pointerId);
      if(!this.expanded)list.style.setProperty('--swipe',Math.max(-85,Math.min(85,d*.72))+'px');
    };
    list.onpointerup=list.onpointercancel=list.onlostpointercapture=e=>{
      if(e.pointerId!==this.drag?.id)return;
      // A touch starts with implicit capture on a child of the tile.
      // Ignore that child's lost event when the list takes ownership.
      if(e.type==='lostpointercapture' && e.target!==list)return;
      const {tile,x,y}=this.drag;
      const delta=x-e.clientX;
      this.drag=null;
      list.style.removeProperty('--swipe');
      if (e.type!=='pointerup')return;
      if(this.swiped && Math.abs(delta)>=28){
        if(this.expanded)this.cycle(tile,Math.sign(delta));else this.step(Math.sign(delta));
      }
      else if(this.touch && !this.swiped && Math.hypot(delta,y-e.clientY)<9 &&
        tile?.contains(document.elementFromPoint(e.clientX,e.clientY))) {
        e.preventDefault();
        finishTouch();
        tile.click();
      }
    };
    panel.onpointerdown=e=>{
      const r=panel.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)panel.close();
    };
    panel.onclose=()=>{
      if(panel.open)return;
      this.observer.disconnect();
      this.clear();
      this.hit=this.drag=null;
      list.style.removeProperty('--swipe');
      if(tour.ui.menu.box.hidden)tour.canvas.focus({preventScroll:true});
    };
    globalThis.visualViewport?.addEventListener('resize',()=>this.align());
    addEventListener('resize',()=>this.align());
  }

  align() {
    if(!this.panel.open)return;
    const v=globalThis.visualViewport, w=v?.width??innerWidth,h=v?.height??innerHeight;
    const r=this.panel;
    r.style.maxHeight=Math.max(120,h-16)+'px';
    if(!this.tour.ui.mobile.active && this.tour.ui.menu.trigger)return this.tour.ui.menu.alignChild(r);
    r.style.left=((v?.offsetLeft??0)+(w<600?(w-r.offsetWidth)/2:this.x>w/2?18:w-r.offsetWidth-18))+'px';
    r.style.top=((v?.offsetTop??0)+(this.y>h*.55?8:Math.max(8,h-r.offsetHeight-16)))+'px';
  }

  focus() {
    (this.tour.ui.mobile.active ? this.close : this.search).focus({preventScroll:true});
  }

  show(hit,x,y,section) {
    this.raised=surfaceAt(this.tour,hit)?.raised;
    this.objects=(section ?? (this.raised?'Objects':'Furniture'))==='Objects';
    Object.assign(this,{hit,x,y});
    const title=this.objects?'Add Knickknacks':'Add Furniture';
    this.panel.querySelector('h2').textContent=title;
    this.panel.setAttribute('aria-label',title);
    this.search.setAttribute('aria-label',this.search.placeholder=this.objects?'Find knickknacks':'Find furniture');
    this.search.value='';
    this.catalog=[...kinds.values()].filter(k=>!k.packageGroup && isObject(k)===this.objects);
    this.categories.replaceChildren();
    for (const [tag,sign] of Object.entries({All:'floorGrid',...primary,Misc:'more'})) {
      if (!this.catalog.some(kind=>includes(kind,tag))) continue;
      const tab=button(tag,sign,()=>this.select(tag));
      tab.append(tag);
      this.categories.append(tab);
    }
    this.expanded=false;
    this.panel.classList.remove('gallery');
    this.range.hidden=false;
    this.expand.setAttribute('aria-expanded','false');
    this.expand.setAttribute('aria-label',this.expand.title='Expand gallery');
    this.expand.replaceChildren(icon('full'));
    this.select('All');
    if(this.tour.ui.mobile.active || !this.tour.ui.menu.trigger)this.panel.showModal();else this.panel.show();
    this.align();
    sound('open');
  }

  select(tag) {
    this.tag=tag;
    for (const tab of this.categories.children) {
      tab.setAttribute('aria-pressed',String(tab.title===tag));
      if(tab.title===tag && this.panel.open)tab.scrollIntoView({inline:'center',block:'nearest'});
    }
    if (tag==='All') this.categories.scrollLeft=0;
    this.filter();
  }

  filter() {
    const query=this.search.value;
    this.results=this.catalog.filter(k=>includes(k,this.tag) && matches(k,'All',query));
    this.results.sort((a,b)=>a.name.localeCompare(b.name));
    this.range.max=Math.max(0,this.results.length-1);
    this.range.disabled=this.results.length<2;
    this.index=-1;
    this.draw(this.results.length>2 && !this.search.value.trim() ? 1 : 0);
  }

  step(by) { this.draw(this.index+by); }

  layout(expanded) {
    const index=this.index;
    this.expanded=expanded;
    this.panel.classList.toggle('gallery',expanded);
    this.expand.setAttribute('aria-expanded',expanded);
    this.expand.setAttribute('aria-label',this.expand.title=expanded?'Show carousel':'Expand gallery');
    this.expand.replaceChildren(icon(expanded?'small':'full'));
    this.range.hidden=expanded;
    this.index=-1;
    this.draw(index);
    this.align();
    if (expanded) this.list.children[this.index]?.scrollIntoView({block:'center'});
  }

  gallery() {
    const {list,results}=this;
    this.observer.disconnect();
    list.replaceChildren();
    list.scrollTop=0;
    for (const [i,kind] of results.entries()) {
      const tile=button(kind.name,null,e=>{
        if(e.detail && (this.touch || this.swiped))return;
        if(this.index===i)this.place();else this.draw(i);
      });
      tile.dataset.index=i;
      const names=tags(kind);
      if (names.some(n=>['Sofas','Beds','Tables','Rugs'].includes(n))) tile.className='wide';
      else if(names.includes('Cabinets') || /clock|floor lamp|wardrobe/i.test(kind.name)) tile.className='tall';
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=192;
      const label=document.createElement('span');
      label.textContent=kind.name;
      tile.replaceChildren(canvas,label);
      if(Object.keys(kind.styles).length>1)tile.append(document.createElement('small'));
      list.append(tile);
      this.observer.observe(tile);
    }
  }

  paintTile(tile) {
    const kind=this.results[tile.dataset.index], {pack}=this.tour.ui;
    const value=pack.valueOf(kind);
    pack.thumbs.show(tile.querySelector('canvas'),value);
    const style=tile.querySelector('small');
    if(style)style.textContent='‹ '+value.style+' ›';
    tile.setAttribute('aria-label',(tile.classList.contains('selected')?'Place ':'Preview ')+kind.name+
      (style?', '+value.style+'. Swipe or use the left and right keys for styles.':''));
  }

  cycle(tile,by) {
    if(!tile)return;
    const index=Number(tile.dataset.index),kind=this.results[index];
    const styles=Object.keys(kind.styles);
    if(styles.length<2)return;
    const {pack}=this.tour.ui;
    const pos=styles.indexOf(pack.valueOf(kind).style);
    pack.styles.set(kind.id,styles[(pos+by+styles.length)%styles.length]);
    this.draw(index,true);
    sound('tap');
  }

  selectTile(index) {
    const old=this.list.querySelector('.selected');
    if(old) {
      old.classList.remove('selected');
      this.paintTile(old);
    }
    const tile=this.list.children[index];
    if(!tile)return;
    tile.classList.add('selected');
    this.paintTile(tile);
    const kind=this.results[index];
    this.preview(this.tour.ui.pack.valueOf(kind),kind);
  }

  draw(index,force=false) {
    const n=this.results.length;
    index=Math.max(0,Math.min(n-1,index));
    if(index===this.index && !force)return;
    if(this.index<0 && this.expanded)this.gallery();
    const direction=this.index<0 ? 0 : Math.sign(index-this.index);
    this.clear();
    this.index=index;
    this.range.value=index;
    this.count.textContent=n?(index+1)+' / '+n:'';
    this.status.textContent=n?'Loading preview…':'No matches. Try another name.';
    if(this.expanded)return this.selectTile(index);
    this.observer.disconnect();
    this.list.replaceChildren();
    if(!n)return;
    const {pack}=this.tour.ui;
    for(const offset of [-1,0,1]) {
      const kind=this.results[index+offset];
      if(!kind)continue;
      const value=pack.valueOf(kind);
      const b=button((offset?'Preview ':'Place ')+kind.name,null,e=>{
        if(e.detail && (this.touch || this.swiped))return;
        if(offset)this.step(offset);else this.place();
      });
      b.replaceChildren();
      b.style.gridColumn=offset+2;
      if(direction && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
        b.animate([{transform:'translateX('+direction*48+'px)'},{transform:'translateX(0)'}],{duration:190,easing:'ease-out'});
      }
      if(offset<0)b.classList.add('previous');
      b.classList.add(offset?'neighbor':'selected');
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=192;
      pack.thumbs.show(canvas,value);
      const label=document.createElement('span');
      label.textContent=kind.name;
      b.append(canvas,label);
      if(!offset)b.append(icon('check'));
      this.list.append(b);
      if(!offset) {
        this.range.setAttribute('aria-valuetext',kind.name);
        this.preview(value,kind);
      }
    }
  }

  redraw() {
    const items=this.tour.items;
    items.moves=(items.moves??0)+1;
  }

  clear() {
    this.request=(this.request??0)+1;
    this.plan=null;
    this.mask?.clear();
    this.ghost?.removeFromParent();
    this.ghost=null;
    this.status.className='';
    this.redraw();
  }

  async preview(value,kind) {
    const request=this.request;
    const {tour}=this;
    try {
      if(kind.model)await loadModels([kind.model.file]);
      if(request!==this.request)return;
      const shape=shapeOf(tour.materials,kind.id,value.style);
      const group=new Group(), item={kind,shape,group};
      const plan=isObject(kind) ? planPaste(tour,item,this.hit) : planDrop(tour,item,this.hit);
      this.plan=plan;
      this.value=value;
      this.status.className=!plan.good || plan.conflicts.length?'warning':'';
      if(!plan.good) {
        this.status.textContent=plan.message;
        return;
      }
      const count=affected(tour,plan.conflicts).size;
      this.status.textContent=count?'Tap to replace '+count+(count===1?' item':' items')+' · Undo available':
        plan.overlaps?.length?'Place with some overlap · Keep both':
        this.expanded?'Tap the highlighted item to place':plan.raised?'Place on top':this.raised?'Place on the floor':'Select the center item to place';
      for(const {geometry,material} of shape.meshes) {
        const mesh=new Mesh(geometry,material);
        mesh.receiveShadow=true;
        group.add(mesh);
      }
      this.ghost=group;
      group.position.copy(toWorld(...plan.at));
      group.rotation.y=plan.turn*Math.PI/180;
      group.updateMatrixWorld(true);
      tour.scene.add(group);
      if(count) {
        this.mask??=new Intersections();
        this.mask.attach(tour.scene,[item]);
        this.mask.preview(item,plan.conflicts.map(volume));
      }
      this.redraw();
    } catch(error) {
      if(request!==this.request)return;
      this.clear();
      this.status.textContent='Preview unavailable. Try another item.';
      console.warn(error);
    }
  }

  place() {
    if(!this.plan?.good || !this.panel.open)return;
    if(acceptDrop(this.tour,this.value,this.plan)) {
      this.clear();
      this.panel.close();
    }
  }
}
