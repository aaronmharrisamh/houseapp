import {inks} from '../../blueprint/ink.js';
import {element,button} from './paint.js';

const styles=['bold','italic','underline'];
function runs(node){
  const result=[];
  function add(s,flags){
    if(!s)return;
    const last=result.at(-1);
    if(last?.[1]===flags)last[0]+=s;
    else result.push([s,flags]);
  }
  function walk(n,mask){
    if(n.nodeType===3)return add(n.data,mask);
    if(n.tagName==='BR')return add('\n',mask);
    if(['P','DIV'].includes(n.tagName)&&result.length)add('\n',mask);
    const flags=mask|({B:1,STRONG:1,I:2,EM:2,U:4}[n.tagName]??0);
    for(const child of n.childNodes)walk(child,flags);
  }
  for(const n of node.childNodes)walk(n,0);
  return result;
}
export function renderText(node,values){
  node.replaceChildren();
  for(const [text,flags] of values){
    let n=document.createTextNode(text);
    for(const [i,tag] of ['b','i','u'].entries())if(flags&(1<<i))n=element(tag,'',n);
    node.append(n);
  }
}
function place(node,x,y){
  node.style.left=x*100+'%';
  node.style.top=y*100+'%';
  node.style.transform='translate('+(-100*x)+'%,'+(-100*y)+'%)';
}
const unit=x=>Math.max(0,Math.min(1,x));

export class FeedbackText{
  index=-1;
  constructor(frame,bar,actions){
    this.actions=actions;
    this.frame=frame;
    const field=this.field=element('div','fb-field');
    field.contentEditable='true';
    field.setAttribute('role','textbox');
    field.setAttribute('aria-multiline','true');
    field.onpaste=e=>{
      e.preventDefault();
      document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
    };
    field.ondrop=e=>e.preventDefault();
    field.oninput=()=>{
      const value=runs(field);
      if(value.length>1024||field.textContent.length>(this.index<0?16000:1024)){
        this.select(this.index);
        return actions.message('Text limit reached. Start another note.');
      }
      if(this.index<0)actions.change({notes:value});
      else this.patch({text:value});
      this.reflect();
    };
    field.onbeforeinput=e=>{
      if(['historyUndo','historyRedo'].includes(e.inputType)){
        e.preventDefault();
        actions.history(e.inputType==='historyUndo'?-1:1);
      }
    };
    field.onkeyup=field.onpointerup=field.onfocus=()=>this.reflect();
    const row=element('div','fb-type');
    this.styleButtons=styles.map((name,i)=>{
      const b=button(name[0].toUpperCase()+name.slice(1),null,()=>{
        field.focus();
        document.execCommand(name);
        this.reflect();
      },'BIU'[i]);
      b.onmousedown=e=>e.preventDefault();
      row.append(b);
      return b;
    });
    this.mic=button('Voice to text','voice',()=>this.listen());
    this.remove=button('Delete label','trash',()=>{
      const labels=this.record.labels.filter((_,i)=>i!==this.index);
      this.index=-1;
      actions.change({labels});
      this.select(-1);
    });
    this.back=button('Finish label','check',()=>this.select(-1),'Done');
    row.append(this.mic,this.remove,this.back);
    bar.append(field,row);
    this.row=row;
  }
  reflect(){
    this.styleButtons.forEach((b,i)=>b.setAttribute('aria-pressed',document.activeElement===this.field&&document.queryCommandState(styles[i])));
  }
  get record(){return this.actions.entry();}
  patch(change){
    const labels=this.record.labels.slice();
    labels[this.index]={...labels[this.index],...change};
    this.actions.change({labels});
  }
  select(index,focus=false){
    this.stop();
    const label=this.record.labels[index];
    this.index=label?index:-1;
    this.remove.hidden=this.back.hidden=!label;
    const title=label?'Label text':'Feedback notes';
    this.field.setAttribute('aria-label',title);
    this.field.dataset.hint=label?'Type a label…':'What should change?';
    renderText(this.field,label?.text??this.record.notes);
    if(label)this.actions.setColor(label.color);
    this.paint();
    if(focus)this.field.focus();
    this.reflect();
  }
  add(x,y,color){
    if(this.record.labels.length>=100)return this.actions.message('This view has 100 labels.');
    const labels=[...this.record.labels,{x:unit(x),y:unit(y),color,text:[]}];
    this.actions.change({labels});
    this.select(labels.length-1,true);
  }
  paint(){
    const {frame}=this;
    frame.querySelectorAll('.fb-label').forEach(n=>n.remove());
    this.record.labels.forEach(({x,y,color,text},i)=>{
      const node=element('div','fb-label');
      node.style.color=inks[color];
      if(color===7)node.classList.add('fb-dark');
      place(node,x,y);
      renderText(node,text);
      if(i===this.index)node.classList.add('selected');
      node.tabIndex=0;
      node.setAttribute('role','button');
      node.setAttribute('aria-label','Edit label '+(i+1));
      let drag;
      node.onkeydown=e=>{if(e.key==='Enter')this.select(i,true);};
      node.onpointerdown=e=>{
        if(drag||e.button!==0)return;
        const box=node.getBoundingClientRect();
        node.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,grabX:e.clientX-box.left,grabY:e.clientY-box.top};
      };
      node.onpointermove=e=>{
        if(e.pointerId!==drag?.id)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(Math.hypot(dx,dy)<3&&!drag.next)return;
        // place() positions the label within its available travel on each axis.
        const bounds=frame.getBoundingClientRect(),box=node.getBoundingClientRect();
        drag.next={
          x:unit((e.clientX-bounds.left-drag.grabX)/Math.max(1,bounds.width-box.width)),
          y:unit((e.clientY-bounds.top-drag.grabY)/Math.max(1,bounds.height-box.height))
        };
        place(node,drag.next.x,drag.next.y);
      };
      node.onpointercancel=node.onlostpointercapture=e=>{
        if(e.pointerId===drag?.id){drag=null;place(node,x,y);}
      };
      node.onpointerup=e=>{
        if(e.pointerId!==drag?.id)return;
        const {next}=drag;
        drag=null;
        if(next){
          const labels=this.record.labels.slice();
          labels[i]={...labels[i],...next};
          this.actions.change({labels});
        }else this.select(i,true);
      };
      frame.append(node);
    });
  }
  stop(){
    const mic=this.recognition;
    this.recognition=null;
    mic?.abort();
    this.mic.setAttribute('aria-pressed',false);
  }
  listen(){
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech)return this.actions.message('Use your keyboard microphone. This browser has no dictation shortcut.');
    if(this.recognition){this.recognition.stop();return;}
    try{
      const mic=this.recognition=new Speech();
      mic.lang=navigator.language;
      mic.onresult=e=>{
        if(mic!==this.recognition)return;
        this.field.focus();
        const selection=getSelection();
        selection.selectAllChildren(this.field);
        selection.collapseToEnd();
        document.execCommand('insertText',false,(this.field.textContent?' ':'')+e.results[0][0].transcript);
      };
      mic.onerror=()=>{if(this.recognition===mic)this.actions.message('Dictation stopped. Check microphone access or type your note.');};
      mic.onend=()=>{if(this.recognition===mic)this.stop();};
      mic.start();
      this.mic.setAttribute('aria-pressed',true);
    }catch{this.stop();this.actions.message('Dictation is unavailable. Type your note.');}
  }
}
