import {icon} from '../shared/icons.js';
import {inks,encodeInk,decodeInk,rasterSize} from '../../blueprint/ink.js';

export function element(tag,className='',...children){
  const el=document.createElement(tag);
  el.className=className;
  el.append(...children);
  return el;
}
export function button(title,sign,action,label=''){
  const b=element('button','',...sign?[icon(sign)]:[],label);
  b.type='button';
  b.title=title;
  b.setAttribute('aria-label',title);
  b.onclick=action;
  return b;
}

// The snapshots share immutable ink strings. Text changes do not copy the canvas.
export class Journal{
  constructor(entry,update){
    this.steps=[entry];
    this.cursor=0;
    this.update=update;
  }
  get current(){return this.steps[this.cursor];}
  push(change){
    const next={...this.current,...change};
    this.steps.splice(++this.cursor,Infinity,next);
    if(this.steps.length>50){this.steps.shift();this.cursor--;}
    this.update(this.current,false);
  }
  go(by){
    if(this.steps[this.cursor+by]){
      this.cursor+=by;
      this.update(this.current,true);
    }
  }
}

const tools={pen:'Pen',line:'Line',ellipse:'Circle',rectangle:'Rectangle',label:'Label',eraser:'Eraser'};
const colors=['Red','Green','Blue','Purple','Gold','Cyan','White','Black'];
const sizes=['Fine','Medium','Thick'];

export function ribbon(root){
  const bar=element('div','fb-ribbon glass');
  const dock=button('Move ribbon','dock',()=>root.classList.toggle('fb-top'));
  const fold=button('Collapse ribbon','down',()=>{
    const folded=bar.classList.toggle('fb-folded');
    if(folded)bar.querySelector('.fb-pop').hidden=true;
    fold.setAttribute('aria-label',fold.title=folded?'Show ribbon':'Collapse ribbon');
    fold.setAttribute('aria-expanded',!folded);
  });
  bar.append(element('div','fb-handle',dock,fold));
  root.append(bar);
  return bar;
}

export class Paint{
  color=0;
  width=1;
  eraser=1;
  tool='pen';
  constructor(frame,bar,actions){
    this.actions=actions;
    const canvas=this.canvas=element('canvas','fb-ink');
    this.ctx=canvas.getContext('2d',{willReadFrequently:true});
    this.back=element('canvas');
    frame.append(canvas);
    const row=element('div','fb-tools'),pop=this.pop=element('div','fb-pop glass');
    pop.hidden=true;
    this.buttons={};
    for(const [key,title] of Object.entries(tools)){
      const b=this.buttons[key]=button(title,key,()=>{
        this.choose(key);
        if(key==='eraser')this.sizeMenu(true);
      });
      row.append(b);
    }
    this.colorButton=button('Ink color',null,()=>this.fly(colors.map((name,i)=>{
      const b=button(name,null,()=>{
        this.setColor(i);
        actions.color(i);
        pop.hidden=true;
      });
      b.style.setProperty('--ink',inks[i]);
      b.className='fb-swatch';
      b.setAttribute('aria-pressed',this.color===i);
      return b;
    })));
    this.colorButton.className='fb-swatch';
    this.setColor(0);
    this.undo=button('Undo','undo',()=>actions.history(-1));
    this.redo=button('Redo','redo',()=>actions.history(1));
    row.append(this.colorButton,button('Thickness','width',()=>this.sizeMenu(this.tool==='eraser')),
      element('div','fb-history',this.undo,this.redo));
    bar.append(row,pop);
    this.buttons.pen.setAttribute('aria-pressed','true');
    canvas.onpointerdown=e=>this.start(e);
    canvas.onpointermove=e=>this.move(e);
    canvas.onpointerup=e=>this.finish(e);
    canvas.onpointercancel=canvas.onlostpointercapture=e=>this.cancel(e);
    canvas.oncontextmenu=e=>e.preventDefault();
  }
  choose(tool){
    this.pop.hidden=true;
    this.tool=tool;
    for(const [k,b] of Object.entries(this.buttons))b.setAttribute('aria-pressed',k===tool);
    this.actions.tool(tool);
  }
  setColor(i){
    this.color=i;
    this.colorButton.style.setProperty('--ink',inks[i]);
  }
  fly(children){
    this.pop.replaceChildren(...children);
    this.pop.hidden=false;
  }
  sizeMenu(erase){
    const key=erase?'eraser':'width';
    this.fly(sizes.map((name,i)=>{
      const b=button((erase?'Eraser ':'Stroke ')+name,null,()=>{this[key]=i;this.pop.hidden=true;});
      const dot=element('i');
      dot.style.width=dot.style.height=[5,10,17][i]+'px';
      b.append(dot);
      b.setAttribute('aria-pressed',this[key]===i);
      return b;
    }));
  }
  load(entry){
    const [w,h]=rasterSize(entry.view.viewport);
    this.canvas.width=this.back.width=w;
    this.canvas.height=this.back.height=h;
    const image=this.ctx.createImageData(w,h);
    decodeInk(entry,image.data);
    this.ctx.putImageData(image,0,0);
    this.drag=null;
  }
  point(e){
    const rect=this.canvas.getBoundingClientRect();
    return [(e.clientX-rect.left)*this.canvas.width/rect.width,(e.clientY-rect.top)*this.canvas.height/rect.height];
  }
  start(e){
    if(e.button!==0||this.drag)return;
    if(!this.pop.hidden){this.pop.hidden=true;return;}
    const [x,y]=this.point(e),{canvas,ctx,tool}=this;
    if(tool==='label')return this.actions.label(x/canvas.width,y/canvas.height);
    this.actions.blur();
    const copy=this.back.getContext('2d');
    copy.clearRect(0,0,canvas.width,canvas.height);
    copy.drawImage(canvas,0,0);
    this.drag={id:e.pointerId,x,y,tool};
    canvas.setPointerCapture(e.pointerId);
    ctx.lineWidth=(tool==='eraser'?[10,24,48][this.eraser]:[2,4,8][this.width])*canvas.width/canvas.clientWidth;
    ctx.lineCap=ctx.lineJoin='round';
    ctx.strokeStyle=inks[this.color];
    ctx.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';
    this.move(e);
  }
  restore(){
    this.ctx.save();
    this.ctx.globalCompositeOperation='copy';
    this.ctx.drawImage(this.back,0,0);
    this.ctx.restore();
  }
  move(e){
    if(this.drag?.id!==e.pointerId)return;
    const {x,y,tool}=this.drag,[u,v]=this.point(e),c=this.ctx;
    const free=tool==='pen'||tool==='eraser';
    if(!free)this.restore();
    c.beginPath();
    if(tool==='ellipse')c.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,Math.PI*2);
    else if(tool==='rectangle')c.rect(x,y,u-x,v-y);
    else {c.moveTo(x,y);c.lineTo(u===x&&v===y?u+.01:u,v);}
    c.stroke();
    if(free)Object.assign(this.drag,{x:u,y:v});
  }
  cancel(e){
    if(this.drag?.id===e.pointerId){this.restore();this.drag=null;}
  }
  finish(e){
    if(this.drag?.id!==e.pointerId)return;
    this.move(e);
    this.drag=null;
    this.actions.draw(encodeInk(this.ctx.getImageData(0,0,this.canvas.width,this.canvas.height).data));
  }
}
