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

// Fit the marks, not the whole view. Keep the strongest ink in each small
// cell so even a fine pen line survives reduction to a ribbon icon.
export function drawPreview(tile,entry){
  const canvas=element('canvas');
  canvas.width=144;
  canvas.height=96;
  const ctx=canvas.getContext('2d');
  const [w,h]=rasterSize(entry.view.viewport),side=192,ratio=(side-1)/Math.max(w,h);
  const cells=new Uint8Array(side*side);
  let left=side,right=0,top=side,bottom=0;
  function include(x,y){
    left=Math.min(x,left);right=Math.max(x,right);
    top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  decodeInk(entry,null,(offset,color,alpha)=>{
    const x=Math.round((offset%w)*ratio),y=Math.round(Math.floor(offset/w)*ratio);
    const i=y*side+x;
    include(x,y);
    if(alpha>=(cells[i]>>3))cells[i]=alpha*8+color;
  });
  const labels=entry.labels.map(({x,y,color})=>{
    const point=[x*w*ratio,y*h*ratio];
    include(...point);
    return [...point,color];
  });
  const scale=Math.min(116/Math.max(1,right-left),68/Math.max(1,bottom-top),5);
  const X=x=>72+(x-(left+right)/2)*scale,Y=y=>48+(y-(top+bottom)/2)*scale;
  const size=Math.max(4,scale+1);
  let black=labels.some(([,,color])=>color===7);
  for(let i=0;i<cells.length;i++)if(cells[i]){
    if((cells[i]&7)===7)black=true;
    ctx.fillStyle=inks[cells[i]&7];
    ctx.fillRect(X(i%side)-size/2,Y(Math.floor(i/side))-size/2,size,size);
  }
  ctx.font='bold 30px sans-serif';
  ctx.textAlign='center';
  for(const [x,y,color] of labels){
    ctx.fillStyle=inks[color];
    ctx.fillText('T',X(x),Y(y)+11);
  }
  if(black)tile.classList.add('fb-paper');
  tile.replaceChildren(canvas);
}

// A stroke changes only part of the ink stream. Compare bytes before base64
// encoding so an insertion does not change the encoding of the entire tail.
// Text runs use the same reversible splice. No history goes into the card.
const unpack=(key,value)=>key==='drawing'?atob(value):JSON.stringify(value);
const pack=(key,value)=>key==='drawing'?btoa(value):JSON.parse(value);
function difference(key,a,b){
  const left=unpack(key,a),right=unpack(key,b);
  if(left===right)return;
  const n=Math.min(left.length,right.length);
  let start=0,tail=0;
  while(start<n&&left[start]===right[start])start++;
  while(tail<n-start&&left[left.length-tail-1]===right[right.length-tail-1])tail++;
  // A sliced string can retain the whole raster in memory.
  const cut=s=>structuredClone(s.slice(start,s.length-tail));
  return {key,start,removed:cut(left),added:cut(right)};
}
export class Journal{
  constructor(entry,update,saved){
    this.current=entry;
    // Edits are immutable. A discarded branch must not splice the saved redo list.
    this.steps=saved?.steps.slice()??[];
    this.cursor=saved?.cursor??0;
    this.update=update;
  }
  checkpoint(color){
    return {steps:this.steps.slice(),cursor:this.cursor,current:this.current,color};
  }
  get canUndo(){return this.cursor>0;}
  get canRedo(){return this.cursor<this.steps.length;}
  matches(entry){
    const {drawing,notes,labels}=this.current;
    return drawing===entry.drawing&&JSON.stringify(notes)===JSON.stringify(entry.notes)&&
      JSON.stringify(labels)===JSON.stringify(entry.labels);
  }
  push(change,before,after=before){
    const edits=[];
    for(const [key,value] of Object.entries(change)){
      const old=this.current[key];
      if(old===value)continue;
      const edit=difference(key,old,value);
      if(edit)edits.push(edit);
    }
    if(!edits.length)return false;
    this.steps.splice(this.cursor,Infinity,{edits,before,after});
    this.cursor++;
    this.current={...this.current,...change};
    this.update(this.current,null,edits);
    return true;
  }
  go(by){
    if(by!==1&&by!==-1)return;
    const undo=by<0,step=this.steps[this.cursor-(undo?1:0)];
    if(!step)return;
    const next={...this.current};
    for(const {key,start,removed,added} of step.edits){
      const s=unpack(key,next[key]);
      const value=s.slice(0,start)+(undo?removed:added)+s.slice(start+(undo?added:removed).length);
      next[key]=pack(key,value);
    }
    this.current=next;
    this.cursor+=by;
    this.update(next,(undo?step.before:step.after)??{},step.edits);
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
    row.setAttribute('role','group');
    row.setAttribute('aria-label','Drawing tools');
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
    // Keep text focus and its selection when using a mouse.
    this.undo.onmousedown=this.redo.onmousedown=e=>e.preventDefault();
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
    this.colorButton.title='Ink color · '+colors[i];
    this.colorButton.setAttribute('aria-description',colors[i]);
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
    const drawing=encodeInk(this.ctx.getImageData(0,0,this.canvas.width,this.canvas.height).data);
    if(!this.actions.draw(drawing))this.restore();
  }
}
