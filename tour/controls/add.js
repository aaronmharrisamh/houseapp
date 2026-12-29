import {Group,Mesh} from 'three';
import {toWorld} from '../shared/kit.js';
import {acceptDrop,affected,planDrop,planPaste,surfaceAt,volume} from '../navigation/place.js';
import {Intersections} from '../navigation/overlap.js';
import {kinds,loadModels,shapeOf} from '../shared/catalog.js';
import {filters,isObject,matches} from '../shared/placement.js';
import {icon} from '../shared/icons.js';
import {sound} from '../shared/sound.js';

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
      <div class="find"><label><input type="search" placeholder="Find furniture" aria-label="Find furniture" autocomplete="off" maxlength="64"></label></div>
      <div class="categories" hidden></div>
      <div class="reel"><div class="results"></div>
        <input type="range" min="0" step="1" aria-label="Browse furniture" orient="vertical">
      </div>
      <footer><output aria-live="polite"></output><small></small></footer>`;
    document.body.append(panel);
    const q=s=>panel.querySelector(s);
    const search=this.search=q('[type=search]'), range=this.range=q('[type=range]');
    const list=this.list=q('.results'), categories=this.categories=q('.categories');
    this.status=q('output');
    this.count=q('small');
    const category=this.category=button('Categories',null,()=>this.flyout(categories.hidden));
    category.textContent='All';
    category.setAttribute('aria-expanded','false');
    q('.find label').prepend(icon('search'));
    q('.find').append(category,button('Close','close',()=>panel.close()));
    for (const tag of filters) categories.append(button(tag,null,()=>{
      this.select(tag);
      this.flyout(false);
    }));
    search.oninput=()=>this.filter();
    range.oninput=()=>this.draw(range.valueAsNumber);
    panel.onkeydown=e=>{
      e.stopPropagation();
      if (e.key==='Escape' && !categories.hidden) { e.preventDefault(); this.flyout(false); }
      if (e.key==='Enter' && [range,search].includes(e.target)) {e.preventDefault();this.place();}
      if (['ArrowUp','ArrowDown'].includes(e.key)) {e.preventDefault();this.step(e.key==='ArrowUp'?-1:1);}
    };
    list.onwheel=e=>{
      e.preventDefault();
      if(Math.abs(e.deltaY)>0 && performance.now()-(this.lastWheel??0)>70) {
        this.lastWheel=performance.now();
        this.step(Math.sign(e.deltaY));
      }
    };
    list.onpointerdown=e=>{
      if(e.button)return;
      this.drag={id:e.pointerId,y:e.clientY,start:this.index};
      this.swiped=false;
    };
    list.onpointermove=e=>{
      if(e.pointerId!==this.drag?.id)return;
      const d=this.drag.y-e.clientY;
      if(!this.swiped && Math.abs(d)<8)return;
      this.swiped=true;
      if(!list.hasPointerCapture(e.pointerId))list.setPointerCapture(e.pointerId);
      this.draw(this.drag.start+Math.round(d/42));
    };
    list.onpointerup=list.onpointercancel=list.onlostpointercapture=()=>{this.drag=null;};
    panel.onpointerdown=e=>{
      const r=panel.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)panel.close();
    };
    panel.onclose=()=>{
      if(panel.open)return;
      this.clear();
      this.hit=null;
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
    if(!this.tour.ui.mobile.active)return this.tour.ui.menu.alignChild(r);
    r.style.left=((v?.offsetLeft??0)+(w<600?(w-r.offsetWidth)/2:this.x>w/2?18:w-r.offsetWidth-18))+'px';
    r.style.top=((v?.offsetTop??0)+(this.y>h*.55?8:Math.max(8,h-r.offsetHeight-16)))+'px';
  }

  show(hit,x,y) {
    Object.assign(this,{hit,x,y});
    this.search.value='';
    this.flyout(false);
    this.raised=surfaceAt(this.tour,hit)?.raised;
    this.select(this.raised?'Objects':'All',true);
    if(this.tour.ui.mobile.active)this.panel.showModal();else this.panel.show();
    this.align();
    sound('open');
  }

  flyout(on) {
    this.categories.hidden=!on;
    this.category.setAttribute('aria-expanded',String(on));
  }

  select(tag,automatic=false) {
    this.autoObjects=automatic && this.raised;
    this.setCategory(tag);
    this.search.value='';
    this.filter();
  }

  setCategory(tag) {
    this.category.textContent=tag;
    this.search.placeholder=tag==='Objects'?'Find objects':'Find furniture';
    for (const b of this.categories.children)b.setAttribute('aria-pressed',String(b.textContent===tag));
  }

  filter() {
    this.flyout(false);
    const catalog=[...kinds.values()].filter(k=>!k.packageGroup);
    const query=this.search.value;
    // An explicit filter stays put. A search started on a counter can
    // still find a bed or chair for the floor below it.
    if(this.autoObjects)this.setCategory(catalog.some(k=>matches(k,'Objects',query))?'Objects':'All');
    this.results=catalog.filter(k=>matches(k,this.category.textContent,query));
    this.results.sort((a,b)=>a.name.localeCompare(b.name));
    this.range.max=Math.max(0,this.results.length-1);
    this.range.disabled=this.results.length<2;
    this.index=-1;
    this.draw(this.results.length>2 && !this.search.value.trim() ? 1 : 0);
  }

  step(by) { this.draw(this.index+by); }

  draw(index) {
    const n=this.results.length;
    index=Math.max(0,Math.min(n-1,index));
    if(index===this.index)return;
    this.clear();
    this.index=index;
    this.range.value=index;
    this.count.textContent=n?(index+1)+' / '+n:'';
    this.list.replaceChildren();
    this.status.textContent=n?'Loading preview…':'No matches. Try another name.';
    if(!n)return;
    const {pack}=this.tour.ui;
    for(const offset of [-1,0,1]) {
      const kind=this.results[index+offset];
      if(!kind)continue;
      const value=pack.valueOf(kind);
      const b=button((offset?'Preview ':'Place ')+kind.name,null,e=>{
        if(e.detail && this.swiped)return;
        if(offset)this.step(offset);else this.place();
      });
      b.replaceChildren();
      b.style.gridRow=offset+2;
      if(offset<0)b.classList.add('previous');
      b.classList.add(offset?'neighbor':'selected');
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=96;
      pack.thumbs.show(canvas,value);
      const label=document.createElement('span');
      label.textContent=kind.name;
      b.append(canvas,label,icon(offset?'down':'check'));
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
        plan.raised?'Place on top':this.raised?'Place on the floor':'Select the center item to place';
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
