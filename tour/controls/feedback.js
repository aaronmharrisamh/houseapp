import {identify,readFeedback,batchLimit} from '../../blueprint/feedback.js';
import {shareOptions,importOption,cardButton,reviewCopy} from './feedback-share.js';
import {copyKeys,keepCopy,readSaved,writeSaved} from './feedback-store.js';
import {holdView} from './feedback-view.js';
import {Paint,Journal,element,button,ribbon} from './paint.js';
import {FeedbackText} from './feedback-text.js';

const memoryWarning='In memory only. Save a Feedback Card before leaving this page.';
const content=runs=>runs.some(([s])=>s.trim());
const empty=entry=>!entry.drawing&&!entry.labels.some(l=>content(l.text))&&!content(entry.notes);
const primary=b=>{b.classList.add('fb-primary');return b;};

export class Feedback {
  constructor(tour,data){
    this.tour=tour;
    this.data=data;
    const root=this.root=element('dialog');
    root.id='feedback';
    root.setAttribute('aria-label','AI Feedback');
    root.oncancel=e=>{e.preventDefault();if(this.replaying)this.close();else this.exit();};
    root.onkeydown=e=>{
      e.stopPropagation();
      if(this.panel.open||this.replaying)return;
      if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
        e.preventDefault();
        this.history(e.shiftKey||e.code==='KeyY'?1:-1);
      }
    };
    root.onkeyup=root.onpaste=e=>e.stopPropagation();
    root.ondrop=e=>{e.preventDefault();e.stopPropagation();};
    this.frame=element('div','fb-frame');
    this.status=element('div','fb-status glass');
    this.status.hidden=true;
    this.status.setAttribute('role','status');
    this.panel=element('dialog','fb-panel glass');
    this.panel.oncancel=e=>e.stopPropagation();
    root.append(this.frame,this.status,this.panel);
    const bar=this.bar=ribbon(root);
    const actions={
      history:by=>this.history(by),entry:()=>this.journal.current,
      setColor:i=>this.paint.setColor(i),change:fields=>this.journal.push(fields),
      message:s=>this.message(s),blur:()=>this.text.field.blur(),
      draw:drawing=>{if(drawing!==this.journal.current.drawing)this.journal.push({drawing});},
      tool:key=>{
        this.text.select(-1);
        if(key==='label')this.message('Tap the view to place a label. Drag to move it.');
      },
      color:color=>{if(this.text.index>=0)this.text.patch({color});},
      label:(x,y)=>{this.status.hidden=true;this.text.add(x,y,this.paint.color);}
    };
    this.paint=new Paint(this.frame,bar,actions);
    this.text=new FeedbackText(this.frame,bar,actions);
    this.saveButton=primary(button('Save and continue','check',()=>this.save(),'Save'));
    this.text.row.append(this.saveButton);
    this.title=button('Feedback menu',null,()=>this.menu());
    this.prev=button('Previous view','left',()=>this.leave(()=>this.load(this.index-1)));
    this.next=button('Next view','right',()=>this.leave(()=>this.load(this.index+1)));
    this.exitButton=button('Exit feedback','close',()=>this.exit());
    this.head=element('div','fb-head glass',this.prev,this.title,this.next,button('Feedback options','more',()=>this.menu()),this.exitButton);
    root.append(this.head);
    const exit=button('Exit feedback','close',()=>this.exit());
    exit.className='fb-exit';
    bar.append(exit);
    document.body.append(root);
    window.HouseFeedback=Object.freeze({
      read:readFeedback,
      identify:()=>identify(this.data),
      show:(source,index=0,marked=true)=>this.replay(source,index,marked),
      close:()=>{if(this.replaying)this.close();}
    });
  }

  async replay(source,index,marked){
    const batch=await readFeedback(source);
    const house=await identify(this.data);
    if(batch.house.fingerprint!==house.fingerprint)
      throw Error('House fingerprint mismatch. Warn the user and wait for a decision.');
    if(!Number.isInteger(index)||!batch.entries[index])throw Error('Select a feedback view from zero to '+(batch.entries.length-1)+'.');
    if(!this.replaying&&(this.root.open||this.opening||this.tour.hold||this.tour.controls.locked))
      throw Error('Finish editing and return to the walkthrough first.');
    if(!this.replaying){
      this.held=holdView(this.tour,this.frame);
      this.replaying=true;
      this.root.classList.add('fb-replay');
      this.root.showModal();
    }
    try{
      const entry=batch.entries[index];
      this.held.show(entry.view);
      this.journal={current:entry};
      this.paint.load(entry);
      this.text.index=-1;
      this.text.paint();
      this.frame.classList.toggle('fb-clean',!marked);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const {x,y,width,height}=this.frame.getBoundingClientRect();
      return {index,total:batch.entries.length,clip:{x,y,width,height},room:entry.view.room,notes:entry.notes,labels:entry.labels};
    }catch(e){this.close();throw e;}
  }
  async ready(){
    if(this.pending)return;
    this.reading??=this.refresh().finally(()=>{this.reading=null;});
    return this.reading;
  }
  async refresh(){
    this.house??=await identify(this.data);
    const saved=await readSaved(this.house);
    this.copies=await copyKeys(this.house).catch(()=>[]);
    // Never throw away the last readable batch when storage becomes unavailable.
    if(saved.offline&&this.base?.bytes){
      this.base.offline=true;
      return;
    }
    this.accept(saved);
  }
  accept(saved){
    if(this.base&&this.base.series!==saved.series)this.extra='';
    this.pending=false;
    this.base=saved;
    this.batch=saved.batch;
    this.bytes=saved.bytes;
    this.badge();
  }
  badge(){
    const n=this.batch.entries.length;
    for(const b of [this.tour.toolbox.buttons.get('feedback').b,this.tour.ui.mobile.fan.querySelector('[data-tool="feedback"]')]){
      if(n||this.copies.length)b.dataset.feedbackCount=(this.pending||this.copies.length?'! ':'')+n;
      else delete b.dataset.feedbackCount;
      b.title=this.pending?memoryWarning:this.copies.length?'AI Feedback · Review a saved copy':'AI Feedback';
    }
  }
  async open(){
    const t=this.tour;
    if(this.opening||this.root.open)return;
    if(t.hold||t.changing||t.controls.locked||t.ui.welcoming||t.mover.hold||t.library.shown||t.ui.pack.open)
      return t.ui.message('Return to the walkthrough to add feedback.');
    this.opening=true;
    try{
      t.ui.mobile?.reset();
      t.ui.top.closeList();
      this.held=holdView(t,this.frame);
      this.root.showModal();
      this.root.inert=true;
      await this.ready();
      this.root.inert=false;
      this.load(this.batch.entries.length);
      if(this.base.unreadable)this.message('Cannot read saved feedback. Save new work as a Feedback Card.');
      else if(this.pending||this.base.offline)this.message(memoryWarning);
      else if(this.copies.length)this.message('A saved copy needs review. Open the feedback menu.');
    }catch(e){
      this.root.inert=false;
      this.close();
      t.ui.message(e.message,true);
    }finally{this.opening=false;}
  }
  load(index){
    const {entries}=this.batch;
    this.index=Math.max(0,Math.min(index,entries.length));
    const original=this.original=entries[this.index]??{view:this.held.original,notes:[],labels:[],drawing:''};
    this.held.show(original.view);
    this.journal=new Journal(original,(entry,restore)=>{
      if(restore)this.paint.load(entry);
      if(restore)this.text.select(this.text.index);
      else this.text.paint();
      this.sync();
    });
    this.paint.load(original);
    this.text.index=-1;
    this.paint.choose('pen');
    this.bar.classList.remove('fb-folded');
    const fold=this.bar.querySelector('.fb-handle button:last-child');
    fold.setAttribute('aria-label',fold.title='Collapse ribbon');
    fold.setAttribute('aria-expanded','true');
    this.sync();
    this.title.focus({preventScroll:true});
  }
  sync(){
    const {entries}=this.batch,n=entries.length,fresh=this.index===n;
    this.title.textContent=fresh?'AI Feedback · '+n:'Edit '+(this.index+1)+' of '+n;
    if(this.pending||this.copies.length)this.title.textContent+=' !';
    this.title.title=this.journal.current.view.room;
    this.prev.disabled=!this.index;
    this.next.disabled=fresh;
    this.next.title=this.index===n-1?'New feedback':'Next view';
    this.paint.undo.disabled=this.journal.cursor===0;
    this.paint.redo.disabled=this.journal.cursor===this.journal.steps.length-1;
    this.saveButton.disabled=empty(this.journal.current);
    this.saveButton.title=fresh?'Save and continue':'Save changes and continue';
  }
  history(by){if(!this.paint.drag)this.journal.go(by);}
  message(s){
    clearTimeout(this.timer);
    this.status.textContent=s;
    this.status.hidden=false;
    this.timer=setTimeout(()=>this.status.hidden=true,4200);
  }
  sheet(title,...nodes){
    this.text.stop();
    this.paint.pop.hidden=true;
    const head=element('header','',element('strong','',title),button('Close menu','close',()=>this.panel.close()));
    this.panel.replaceChildren(head,...nodes);
    if(!this.panel.open)this.panel.showModal();
  }
  action(label,sign,callback){
    return button(label,sign,()=>{this.panel.close();callback();},label);
  }
  confirm(title,action,callback){
    this.sheet(title,this.action(action,'trash',callback),this.action('Cancel',null,()=>{}));
  }
  menu(){
    const {entries}=this.batch;
    const nodes=[element('small','',this.journal.current.view.room+' · '+entries.length+' saved')];
    if(this.pending){
      nodes.push(element('span','',memoryWarning),this.action('Retry save','save',async()=>{
        if(await this.store(entries,'retry')){this.sync();this.message('Feedback saved.');}
      }));
    }
    this.copies.forEach((key,i)=>{
      const label='Review saved copy'+(this.copies.length>1?' '+(i+1):'');
      nodes.push(this.action(label,'folder',()=>reviewCopy(this,key)));
    });
    if(entries.length){
      nodes.push(this.action('Share saved feedback','share',()=>shareOptions(this)));
      if(this.bytes.length>batchLimit*.85)nodes.push(element('small','','Nearly full. Save a card soon.'));
      const list=element('div','fb-list');
      entries.forEach((e,i)=>list.append(this.action((i+1)+' · '+e.view.room,'pen',()=>this.leave(()=>this.load(i)))));
      nodes.push(list);
      if(entries[this.index])nodes.push(this.action('Delete view','trash',()=>this.confirm('Delete this view?','Delete',async()=>{
        if(await this.store(entries.filter((_,i)=>i!==this.index),'delete'))
          this.load(Math.min(this.index,this.batch.entries.length));
      })));
      nodes.push(this.action('Start new batch','store',()=>this.confirm('Clear saved views and current edits?','Clear and start new',async()=>{
        if(await this.store([],'clear'))this.load(0);
      })));
    }
    nodes.push(importOption(this));
    this.sheet('AI Feedback',...nodes);
  }
  async store(entries,kind='save'){
    if(this.saving||this.paint.drag)return false;
    this.saving=true;
    this.root.inert=true;
    this.text.stop();
    try{
      const replace=kind==='import'||!entries.length;
      const append=kind==='save'&&!this.pending&&this.index===this.batch.entries.length;
      const result=await writeSaved(this.base,{...this.batch,entries},{append,replace});
      if(result.saved){
        this.accept(result.saved);
        return true;
      }
      const {proposed,latest}=result;
      if(result.offline){
        if(kind==='save'){
          this.pending=true;
          this.batch=proposed.batch;
          this.bytes=proposed.bytes;
          this.badge();
          this.tour.ui.message(memoryWarning,true);
          this.message(memoryWarning);
          return true;
        }
        this.sheet('Could not save changes',element('span','','Your batch is unchanged. Check storage or save a Feedback Card.'));
        return false;
      }
      if(kind!=='save'&&kind!=='retry'){
        // A stale delete, reset or import must never be retried against a different index.
        this.sheet('Saved views changed',element('span','','Another tab updated this house. Your request was cancelled.'),
          this.pending?this.action('Retry save','save',()=>this.store(this.batch.entries,'retry')):
            this.action('Reload saved views','folder',()=>this.leave(()=>this.reload())),
          this.action('Cancel',null,()=>{}));
        return false;
      }
      // Preserve the complete proposed batch before switching the editor to the winning revision.
      const index=kind==='save'&&!this.pending?this.index:null;
      let key;
      try{key=await keepCopy(this.house,proposed.bytes,index);}
      catch{
        const notice=element('small','','Your edit is still here. Save your copy before leaving.');
        this.sheet('Saved views changed',notice,
          cardButton(proposed.batch,notice),this.action('Keep editing',null,()=>{}));
        return false;
      }
      this.copies.push(key);
      this.accept(latest);
      this.load(this.batch.entries.length);
      reviewCopy(this,key,{...proposed,index});
      return false;
    }catch(e){this.message(e.message);return false;}
    finally{this.saving=false;this.root.inert=false;}
  }
  async reload(){
    this.root.inert=true;
    try{
      await this.ready();
      this.load(this.batch.entries.length);
    }finally{this.root.inert=false;}
  }
  async save(next=()=>this.close()){
    const current=this.journal.current;
    if(empty(current))return this.message('Draw, add a label or type a note first.');
    const entries=this.batch.entries.slice();
    entries[this.index]={...current,labels:current.labels.filter(l=>content(l.text))};
    if(await this.store(entries))next();
  }
  leave(next){
    if(this.opening||this.saving)return;
    if(this.journal.current===this.original||(!this.batch.entries[this.index]&&empty(this.journal.current)))return next();
    this.sheet('Save changes?',element('span','','Keep this view in your feedback batch?'),
      primary(this.action('Save changes','check',()=>this.save(next))),
      this.action('Discard changes','trash',next),this.action('Cancel',null,()=>{}));
  }
  exit(){this.leave(()=>this.close());}
  close(){
    this.text.stop();
    this.panel.close();
    this.root.close();
    this.replaying=false;
    this.root.classList.remove('fb-replay');
    this.frame.classList.remove('fb-clean');
    this.held?.close();
    this.held=null;
    this.status.hidden=true;
    this.journal=null;
  }
}
