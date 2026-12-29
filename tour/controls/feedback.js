import {identify,readFeedback,batchLimit} from '../../blueprint/feedback.js';
import {shareOptions,importOption,cardButton,reviewCopy} from './feedback-share.js';
import {copyKeys,keepCopy,readSaved,writeSaved} from './feedback-store.js';
import {holdView} from './feedback-view.js';
import {Paint,Journal,element,button,ribbon,drawPreview} from './paint.js';
import {FeedbackText} from './feedback-text.js';
import {icon} from '../shared/icons.js';

const memoryWarning='In memory only. Save a Feedback Card before leaving this page.';
const content=runs=>runs.some(([s])=>s.trim());
const empty=entry=>!entry.drawing&&!entry.labels.some(l=>content(l.text))&&!content(entry.notes);
const primary=b=>{b.classList.add('fb-primary');return b;};

const excerpt=runs=>runs.map(([text])=>text).join('').trim().replace(/\s+/g,' ').slice(0,100);

// A batch may have 500 views. Only rasterize thumbnails that scroll into view.
function viewButtons(row,entries,select,compact){
  const observer=new IntersectionObserver(items=>{
    for(const {target,isIntersecting} of items)if(isIntersecting&&target.isConnected){
      observer.unobserve(target);
      drawPreview(target,entries[target.dataset.index]);
    }
  });
  row.replaceChildren();
  entries.forEach((entry,i)=>{
    const {labels,drawing,notes,view}=entry, title=(i+1)+' · '+view.room;
    const note=excerpt(notes),sample=note||labels.map(l=>excerpt(l.text)).find(Boolean)||'';
    const types=[];
    if(drawing)types.push(['pen','Drawing']);
    if(labels.length)types.push(['label','Label']);
    if(note)types.push(['note','Note']);
    const tile=element('span','fb-mini');
    if(drawing||labels.length){
      tile.dataset.index=i;
      observer.observe(tile);
    }else tile.append(icon('note'));
    const pick=button(compact?'Edit view '+title:title,null,()=>select(i));
    pick.setAttribute('aria-description',[types.map(t=>t[1]).join(', '),sample].filter(Boolean).join('. '));
    pick.title=sample?title+' — '+sample:title;
    pick.append(tile);
    if(!compact){
      const caption=element('div','fb-caption',element('strong','',title),element('small','',sample||'Drawing'));
      pick.append(caption,element('span','fb-kinds',...types.map(([name])=>icon(name))));
    }
    row.append(pick);
  });
  return observer;
}

export class Feedback {
  constructor(tour,data){
    this.tour=tour;
    this.data=data;
    // Live only for this tour. Saved entries stay valid V001 objects.
    this.histories=new WeakMap();
    this.copyHistories=new Map();
    const root=this.root=element('dialog');
    root.id='feedback';
    root.setAttribute('aria-label','AI Feedback');
    root.oncancel=e=>{e.preventDefault();if(this.replaying)this.close();else this.exit();};
    root.onkeydown=e=>{
      e.stopPropagation();
      if(this.panel.open||this.replaying)return;
      const key=e.key.toLowerCase();
      if(!e.isComposing&&!e.altKey&&(e.ctrlKey||e.metaKey)&&(key==='z'||key==='y'||e.code==='KeyZ'||e.code==='KeyY')){
        e.preventDefault();
        this.history(e.shiftKey||key==='y'||e.code==='KeyY'?1:-1);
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
    const requestExit=()=>{
      if(this.root.open&&!this.panel.open&&!this.paint.drag&&!this.text.dragging&&!this.replaying)this.exit();
    };
    // Only a click or tap contained in the margin should exit. Use pointer
    // events for both so a drag along an edge cannot trigger a mouse click.
    let press;
    const grid=button('Exit annotation mode',null,e=>{
      if(!e.detail)requestExit(); // Keyboard or assistive activation.
    });
    grid.onpointerdown=e=>{
      press=e.isPrimary&&e.button===0?e:null;
      if(press)grid.setPointerCapture(e.pointerId);
    };
    const moved=e=>Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)>10;
    grid.onpointermove=e=>{
      if(e.pointerId===press?.pointerId&&moved(e))press=null;
    };
    grid.onpointercancel=grid.onlostpointercapture=()=>{press=null;};
    grid.onpointerup=e=>{
      if(e.pointerId!==press?.pointerId)return;
      const inside=!moved(e)&&grid.contains(document.elementFromPoint(e.clientX,e.clientY));
      press=null;
      if(inside)requestExit();
    };
    grid.className='fb-grid';
    grid.tabIndex=-1;
    grid.replaceChildren(...['left','right','top','bottom'].map(side=>element('i',side)));
    root.append(grid,this.frame,this.status,this.panel);
    const bar=this.bar=ribbon(root);
    const actions={
      history:by=>this.history(by),entry:()=>this.journal.current,
      setColor:i=>this.paint.setColor(i),
      change:(fields,before,after)=>this.journal.push(fields,before,after),
      message:s=>this.message(s),blur:()=>this.text.field.blur(),
      draw:drawing=>this.journal.push({drawing},{index:-1,color:this.paint.color}),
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
    this.title=button('Feedback menu','feedback',()=>this.menu());
    this.title.className='fb-title';
    this.counter=element('span');
    this.title.append(this.counter);
    this.strip=element('div','fb-strip');
    this.strip.setAttribute('role','group');
    this.strip.setAttribute('aria-label','Saved views');
    this.add=button('New feedback','addView',()=>this.pick(this.batch.entries.length));
    this.add.className='fb-new';
    this.panel.onclose=()=>{if(!this.panel.open)this.listObserver?.disconnect();};
    this.prev=button('Previous view','left',()=>this.leave(()=>this.load(this.index-1)));
    this.next=button('Next view','right',()=>this.leave(()=>this.load(this.index+1)));
    this.prev.className=this.next.className='fb-step';
    this.exitButton=button('Exit feedback','close',()=>this.exit());
    this.head=element('div','fb-head glass',this.title,this.prev,this.strip,this.next,this.add,button('Feedback options','more',()=>this.menu()),this.exitButton);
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
  accept(saved,kind='refresh'){
    if(this.base&&this.base.series!==saved.series){
      this.extra='';
      this.histories=new WeakMap();
    }else if(this.base&&(kind==='refresh'||kind==='save')){
      // Storage reads and concurrent appends decode new entry objects.
      // Only reuse a matching saved view. A local delete keeps the surviving
      // objects themselves, even if two views have exactly the same content.
      const prior=this.base.batch.entries;
      saved.batch.entries.forEach((entry,i)=>{
        const old=prior[i],history=this.histories.get(old);
        if(history&&entry!==old&&JSON.stringify(entry)===JSON.stringify(old))
          this.histories.set(entry,history);
      });
    }
    this.pending=false;
    this.base=saved;
    this.batch=saved.batch;
    this.bytes=saved.bytes;
    this.badge();
  }
  badge(){
    const n=this.batch.entries.length;
    const b=this.tour.ui.corner.feedback;
    if(n||this.copies.length)b.dataset.feedbackCount=(this.pending||this.copies.length?'! ':'')+n;
    else delete b.dataset.feedbackCount;
    b.title=this.pending?memoryWarning:this.copies.length?'AI Feedback · Review a saved copy':'AI Feedback';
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
      this.held=holdView(t,this.frame,true);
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
    const saved=this.histories.get(entries[this.index]);
    const original=this.original=saved?.current??entries[this.index]??{view:this.held.original,notes:[],labels:[],drawing:''};
    this.held.show(original.view);
    this.journal=new Journal(original,(entry,restore,edits)=>{
      // Use the same palette pixels for the next stroke, redo and export.
      if(edits.some(e=>e.key==='drawing'))this.paint.load(entry);
      if(restore){
        this.paint.pop.hidden=true;
        if(restore.color!=null)this.paint.setColor(restore.color);
        this.text.select(restore.index??-1,false,restore.selection);
      }else if(edits.some(e=>e.key==='labels'))this.text.paint();
      this.sync();
    },saved);
    this.paint.load(original);
    if(saved)this.paint.setColor(saved.color);
    this.text.index=-1;
    this.paint.choose('pen');
    this.bar.classList.remove('fb-folded');
    const fold=this.bar.querySelector('.fb-handle button:last-child');
    fold.setAttribute('aria-label',fold.title='Collapse ribbon');
    fold.setAttribute('aria-expanded','true');
    this.showViews();
    this.sync();
    this.title.focus({preventScroll:true});
  }
  pick(i){
    if(this.paint.drag||this.text.dragging)return;
    this.panel.close();
    if(i!==this.index)this.leave(()=>this.load(i));
  }
  showViews(){
    const {entries}=this.batch;
    if(this.shownEntries!==entries){
      this.stripObserver?.disconnect();
      this.stripObserver=viewButtons(this.strip,entries,i=>this.pick(i),true);
      this.shownEntries=entries;
    }
    for(const b of [this.prev,this.next,this.strip,this.add])b.hidden=!entries.length;
    this.strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const selected=this.strip.children[this.index];
    if(selected){
      selected.setAttribute('aria-current','true');
      this.strip.scrollLeft=selected.offsetLeft+(selected.offsetWidth-this.strip.clientWidth)/2;
    }else this.strip.scrollLeft=this.strip.scrollWidth;
    this.add.disabled=!selected;
  }
  sync(){
    const {entries}=this.batch,n=entries.length,fresh=this.index===n;
    this.counter.textContent=fresh?'AI Feedback'+(n?' · '+n:''):'Edit '+(this.index+1)+' of '+n;
    if(this.pending||this.copies.length)this.counter.textContent+=' !';
    this.title.title=this.journal.current.view.room;
    this.prev.disabled=!this.index;
    this.next.disabled=fresh;
    this.next.title=this.index===n-1?'New feedback':'Next view';
    this.paint.undo.disabled=!this.journal.canUndo;
    this.paint.redo.disabled=!this.journal.canRedo;
    this.saveButton.disabled=empty(this.journal.current);
    this.saveButton.title=fresh?'Save and continue':'Save changes and continue';
  }
  history(by){if(!this.paint.drag&&!this.text.dragging&&!this.saving&&!this.panel.open&&!this.replaying)this.journal?.go(by);}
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
    this.panel.setAttribute('aria-label',title);
    this.panel.scrollTop=0;
    this.listObserver?.disconnect();
    this.panel.replaceChildren(head,...nodes);
    if(!this.panel.open)this.panel.showModal();
  }
  action(label,sign,callback,text=label){
    return button(label,sign,()=>{this.panel.close();callback();},text);
  }
  confirm(title,action,callback){
    this.sheet(title,this.action(action,'trash',callback),this.action('Cancel',null,()=>{}));
  }
  menu(){
    const {entries}=this.batch;
    const nodes=[];
    const current=entries[this.index],dirty=!this.journal.matches(this.original);
    if(dirty&&!empty(this.journal.current)){
      const save=this.action('Save this view','check',()=>this.save(()=>{
        this.load(current?this.index:this.batch.entries.length-1);
        this.menu();
      }));
      save.className='fb-keep';
      nodes.push(element('div','fb-unsaved',element('small','','Unsaved edits'),save));
    }
    if(this.pending){
      nodes.push(element('span','',memoryWarning),this.action('Retry save','save',async()=>{
        if(await this.store(entries,'retry')){this.sync();this.message('Feedback saved.');}
      }));
    }
    this.copies.forEach((key,i)=>{
      const label='Review saved copy'+(this.copies.length>1?' '+(i+1):'');
      nodes.push(this.action(label,'folder',()=>reviewCopy(this,key)));
    });
    const manage=element('div','fb-manage',importOption(this));
    if(entries.length){
      nodes.push(shareOptions(this));
      if(this.bytes.length>batchLimit*.85)nodes.push(element('small','','Nearly full. Save a card soon.'));
      const list=element('div','fb-list');
      nodes.push(element('h3','','Saved views'),list);
      const reset=this.action('Start new batch','store',()=>this.confirm('Clear saved views and current edits?','Clear and start new',async()=>{
        if(await this.store([],'clear'))this.load(0);
      }),'New batch');
      manage.append(reset);
      if(current)manage.append(button('Delete view','trash',()=>this.confirm('Delete this view?','Delete',async()=>{
        if(await this.store(entries.filter((_,i)=>i!==this.index),'delete'))
          this.load(Math.min(this.index,this.batch.entries.length));
      })));
    }else{
      nodes.push(element('div','fb-empty',icon('pen'),element('strong','','No saved views yet'),
        element('small','','Save a drawing or note to copy a prompt or make a PuttyPNG.')));
    }
    this.sheet('AI Feedback',...nodes,manage);
    const list=this.panel.querySelector('.fb-list');
    if(list){
      this.listObserver=viewButtons(list,entries,i=>this.pick(i),false);
      const selected=list.children[this.index];
      if(selected){
        selected.setAttribute('aria-current','true');
        list.scrollTop=selected.offsetTop+(selected.offsetHeight-list.clientHeight)/2;
      }
    }
    const head=this.panel.querySelector('header');
    head.prepend(icon('feedback'));
    head.querySelector('strong').append(element('small','',entries.length===1?'1 saved view':entries.length+' saved views'));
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
        this.accept(result.saved,kind);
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
      // A retry sends the older, in-memory batch. A newer active edit is
      // absent from that batch. Switching to the other tab would lose it.
      if(kind==='retry'&&!this.journal.matches(this.original)){
        const notice=element('small');
        this.sheet('Saved views changed',
          element('span','','Another tab saved changes. Your current edit is still open. This copy contains the earlier views.'),
          cardButton(proposed.batch,notice,this,'Save earlier views'),notice,
          this.action('Keep editing',null,()=>{}));
        return false;
      }
      // Preserve the complete proposed batch before switching the editor to the winning revision.
      const index=kind==='save'&&!this.pending?this.index:null;
      let key;
      try{key=await keepCopy(this.house,proposed.bytes,index);}
      catch{
        const notice=element('small','','Your edit is still here. Save your copy before leaving.');
        this.sheet('Saved views changed',notice,
          cardButton(proposed.batch,notice,this),this.action('Keep editing',null,()=>{}));
        return false;
      }
      if(index!==null)this.copyHistories.set(key[1],this.journal.checkpoint(this.paint.color));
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
    const saved=entries[this.index];
    const history=this.journal.checkpoint(this.paint.color);
    if(await this.store(entries)){
      this.histories.set(saved,history);
      next();
    }
  }
  leave(next){
    if(this.opening||this.saving)return;
    const entry=this.batch.entries[this.index];
    if(this.journal.matches(this.original)){
      // An edit followed by Undo can leave the saved content unchanged
      // while adding a useful Redo step.
      if(entry)this.histories.set(entry,this.journal.checkpoint(this.paint.color));
      return next();
    }
    const blank=empty(this.journal.current);
    if(!entry&&blank)return next();
    this.sheet(blank?'Discard changes?':'Save changes?',
      element('span','',blank?'This view is empty. Discard changes to keep the saved version.':'Keep this view in your feedback batch?'),
      ...blank?[]:[primary(this.action('Save changes','check',()=>this.save(next)))],
      this.action('Discard changes','trash',next),this.action('Cancel',null,()=>{}));
  }
  exit(){this.leave(()=>this.close());}
  close(){
    this.text.stop();
    this.panel.close();
    this.root.close();
    this.stripObserver?.disconnect();
    this.listObserver?.disconnect();
    this.shownEntries=null;
    this.strip.replaceChildren();
    this.panel.replaceChildren();
    this.replaying=false;
    this.root.classList.remove('fb-replay');
    this.frame.classList.remove('fb-clean');
    this.held?.close();
    this.held=null;
    this.status.hidden=true;
    this.journal=null;
  }
}
