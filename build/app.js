import colonial from './examples/colonial.json' with {type:'json'};
import parlor from './examples/parlor.json' with {type:'json'};
import stacked from './examples/stacked.json' with {type:'json'};
import cedar from './examples/cedar.json' with {type:'json'};
import studio from './examples/studio.json' with {type:'json'};
import courtyard from './examples/courtyard.json' with {type:'json'};
import {createScene} from './scene.js';
import {exposeBlueprint} from '../blueprint/agent.js';
import {makeAgent} from './agent.js';
import {references} from './reference.js';
import {editDoorPoints} from './door-points.js';
import {drawPlan} from './plan.js';
import {diagnosis,diagnosticReport} from './diagnostics.js';
import {pasteMenu,transferFile} from '../blueprint/clipboard.js';
import {editorInput} from './imports.js';
import {editable} from './house-card.js';
import {review} from './check.js';
import {walkHouse} from '../layout/routes.js';
import {measure} from './measure.js';
import {pack} from './share.js';
import {resolveScript} from './script.js';
import {phases} from './checkpoint.js';
import {setupTransfers} from './transfers.js';
import {setupTrees} from './tree-panel.js';
import {setupChat,finished,finalNotes,copyFrom} from './chat.js';
import {glbParts} from './glb.js';
import {EYE} from '../v001/walk.js';

const $=id=>document.getElementById(id), page=document.documentElement;
const examples={colonial,studio,courtyard,parlor,stacked,cedar};
let stage, trees, source, data, report, activeRoom, revision=0, busy=false, dirty=false, furniture=true;
const requested=new URLSearchParams(location.search).get('quality');
let preferred=['draft','preview','final'].includes(requested)?requested:'preview';
let qualityTask=0, timer, pending;
function setQuality(name){
  if(!['draft','preview','final'].includes(name))return Promise.reject(Error('Use draft, preview or final.'));
  if(pending && preferred===name)return pending;
  const job=applyQuality(name);
  pending=job;
  const done=()=>{if(pending===job)pending=null;};
  job.then(done,done);
  return job;
}
async function waitForQuality(){
  if(timer)await setQuality(preferred);
  else if(pending)await pending;
  return stage.settled();
}
function queueQuality(delay){
  page.dataset.refining='true';
  page.dataset.settled='false';
  timer=setTimeout(restoreQuality,delay);
}
async function applyQuality(name){
  const button=$('quality'), key=++qualityTask;
  clearTimeout(timer);
  timer=null;
  page.dataset.settled='false';
  preferred=button.value=name;
  page.dataset.refining='true';
  $('detail').textContent=name==='final'?'Calculating light…':'Preparing view…';
  try {
    const result=await stage.quality(name);
    if(key!==qualityTask)throw Error('Superseded view.');
    const actual=result.quality;
    const fallback=actual!==name;
    page.dataset.quality=button.value=actual;
    $('detail').textContent=fallback?'WebGL · Preview':actual==='final'?'Refining light · '+result.samples+' samples':actual==='draft'?'Fast geometry':'Detailed materials';
    if(actual==='final'){
      page.dataset.settled='false';
      void stage.settled().then(stats=>{
        if(key!==qualityTask)return;
        page.dataset.settled='true';
        $('detail').textContent='Indirect light · '+stats.samples+' samples';
      },e=>{if(key===qualityTask)status(e.message,true);});
    }else page.dataset.settled='true';
    if(fallback)preferred=actual;
    return result;
  } finally {
    if(key===qualityTask)page.dataset.refining='false';
  }
}
function restoreQuality(){
  return setQuality(preferred).catch(error=>{
    if(error.message==='Superseded view.')return;
    $('quality').value=page.dataset.quality=stage.fidelity().quality;
    $('detail').textContent='Light unavailable';
    status(error.message,true);
    console.error(error);
  });
}
function status(text,error=false) {
  $('status').textContent=text;
  $('status').dataset.error=error;
}
function problem(e) {
  status('Check the input',true);
  const msg=e.diagnostic??diagnosis({id:'script',message:e.message});
  $('problem').textContent=msg+'\n'+e.message;
  $('issueReport').hidden=false;
  $('issueReport').onclick=()=>{ $('issue').close(); showReport(msg); };
  $('issue').showModal();
}
function task(fn) {return async (...args)=>{try{return await fn(...args);} catch(e){problem(e);}};}
function tab(name) {
  for(const b of document.querySelectorAll('[data-tab]')) {
    const active=b.dataset.tab===name;
    b.setAttribute('aria-pressed',active);
    $(b.dataset.tab).hidden=!active;
  }
  plan();
}
function plan() {
  if(data && !$('rooms').hidden) drawPlan($('plan'),data,$('levels').value,activeRoom,go);
}
function go(id) {
  if(stage.go(id)) $('view').focus();
  else status('No clear floor in this room',true);
}
function roomList() {
  if(!data)return;
  const level=data.model.levels.find(l=>l.id===$('levels').value);
  $('roomList').replaceChildren(...level.rooms.map(room=>{
    const b=document.createElement('button'), dim=measure(data,room.id);
    b.textContent=room.name;
    b.disabled=!!room.closed;
    const size=document.createElement('span');
    size.textContent=room.closed?'Closed':dim.width.toFixed(1)+' × '+dim.depth.toFixed(1)+' ft';
    b.append(size);
    b.setAttribute('aria-current',room.id===activeRoom);
    b.onclick=()=>go(room.id);
    return b;
  }));
  plan();
}
function moved() {
  if(!data || busy || !stage?.walker)return;
  const {house,walker:{x,y,z}}=stage;
  const level=house.levelAt(z), room=house.roomAt(level,x,y);
  $('location').textContent=room?.name??level.name;
  if(activeRoom===room?.id)return;
  activeRoom=room?.id;
  $('levels').value=level.id;
  roomList();
}
function showReport(text) {
  $('reportText').value=text;
  $('reportNotice').textContent='';
  $('reportBox').showModal();
}
function results(r,routes) {
  const title=document.createElement('h2'), text=document.createElement('pre');
  title.textContent=!r.ok?'Check the draft':routes?(routes.ok?'Both walks passed':'Walk incomplete'):'Draft checked';
  text.textContent=JSON.stringify(routes??r,null,2);
  $('results').replaceChildren(title,text);
}
function download(blob,name) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function showFurniture(show) {
  furniture=show;
  stage.furniture(show);
  $('furniture').setAttribute('aria-pressed',show);
}
function entrance() {
  const [x,y,z,yaw]=data.model.start;
  stage.look([x,y,z+EYE,yaw,-8]);
}
function current() {
  if(!data || busy || dirty)throw Error('Apply the draft and wait for the preview before continuing.');
  return data;
}
function syncEditor() {
  $('editor').value=JSON.stringify(source,null,data.assets && Object.keys(data.assets).length?0:2);
  $('revert').hidden=true;
  dirty=false;
}
function progress() {
  $('feedback').hidden=!finished(source);
  const build=source.format?null:source.build;
  $('progress').hidden=!build;
  if (build) {
    const {phase,step,complete}=build;
    $('phaseName').textContent='Phase '+phase+' of 4 · '+phases[phase-1];
    $('step').textContent='Step '+step;
    $('phaseMarks').replaceChildren(...phases.map((name,i)=>{
      const mark=document.createElement('span');
      mark.title=name;
      mark.className=(complete || i<phase-1)?'done':i===phase-1?'active':'';
      return mark;
    }));
    $('buildState').textContent=complete?'Build complete · Review the final checks':
      'Under construction · Paste the next update from your AI.';
  }
  const missing=report.warnings.filter(w=>w.missing);
  $('missing').hidden=!missing.length;
  $('missing').textContent=missing.length?'Missing furniture ('+missing.length+'). '+missing[0].message+
    (missing.length>1?' See Checks for the full list.':''):'';
}
// restore puts back an earlier revision without a change.
async function load(input,edit=false,restore=false) {
  if(busy) throw Error('Wait for the current revision.');
  const furnished=input?.settings?.furnished;
  input=editable(input);
  const incremental=input && (Object.hasOwn(input,'update') || Object.hasOwn(input,'furniture'));
  const next=structuredClone(resolveScript(input,source));
  edit=edit || incremental;
  if(edit&&!restore)next.revision=(data?.revision??0)+1;
  const checked=review(next);
  if(!checked.report.ok) {
    results(checked.report);
    const error=Error(checked.report.errors.map(e=>e.id+' — '+e.message).join('\n'));
    error.diagnostic=diagnosticReport(next,checked).text;
    throw error;
  }
  if(typeof furnished==='boolean')checked.data.settings={...checked.data.settings,furnished};
  busy=true;
  $('editor').readOnly=true;
  $('export').disabled=true;
  $('shareScript').disabled=$('setsMenu').disabled=true;
  status('Drawing…');
  try {
    ++qualityTask;
    clearTimeout(timer);
    timer=pending=null;
    await stage.load(checked.data,edit);
    source=next;
    data=checked.data;
    report=checked.report;
    revision++;
    dirty=false;
    activeRoom=null;
    $('title').textContent=data.name;
    const n=data.model.levels.length;
    $('meta').textContent=n+' floor'+(n>1?'s':'')+'  ·  '+stage.house.rooms.length+' rooms  ·  '+data.groups.length+' items';
    syncEditor();
    progress();
    $('levels').replaceChildren(...data.model.levels.map(l=>new Option(l.name,l.id)));
    furniture=data.settings?.furnished??true;
    $('furniture').setAttribute('aria-pressed',furniture);
    results(report);
    $('revision').textContent='Rev '+revision;
    status(data.views.length||Object.keys(data.assets).length?'Contains embedded images':'Preview ready');
    page.dataset.quality='draft';
    page.dataset.refining='false';
    if(edit && preferred!=='draft'){
      $('detail').textContent='Draft · Updating…';
      queueQuality(600);
    } else if(preferred==='final'){
      await setQuality('preview');
      preferred=$('quality').value='final';
      queueQuality(700);
    } else await restoreQuality();
    page.dataset.revision=revision;
    page.dataset.ready='yes';
  } finally {
    busy=false;
    $('editor').readOnly=false;
    $('export').disabled=!data || dirty;
    $('shareScript').disabled=!data||dirty;
    $('setsMenu').disabled=!data||dirty||!!source?.format;
    moved();
    trees.sync();
  }
  return {revision,id:data.id,report};
}
let reading=false;
async function open(file,paste=false) {
  if (busy || reading) throw Error('Wait for the current script to load.');
  if (dirty) throw Error('Apply or revert your edits before opening another script.');
  reading=true;
  const version=revision;
  try {
    const mesh=/\.glb$/i.test(file.name);
    let input;
    if (mesh) {
      current();
      if(source.format) throw Error('Open a short draft before adding a GLB.');
      const parts=glbParts(await file.arrayBuffer());
      const added={id:'mesh-'+revision,kind:'custom',at:[stage.walker.x,stage.walker.y,stage.walker.z],parts};
      input={...source,items:[...source.items??[],added]};
    } else {
      input=await editorInput(file,data,load,status);
      if(input===undefined)return;
    }
    if (version!==revision || dirty) throw Error('The current script changed. Try the import again.');
    await load(input,mesh);
    tab(paste || mesh || input?.build || input?.furniture || input?.update?'draft':'rooms');
    clearInput();
  } finally { reading=false; }
}
function clearInput() {
  $('incoming').value='';
  $('retry').hidden=true;
}
function pasteScript(e) {
  const target=e.target, clip=e.clipboardData;
  if (!clip) return;
  const file=transferFile(clip);
  if (!file&&document.querySelector('dialog[open]')) return;
  const text=clip.getData('text/plain').trim();
  const whole=target===$('editor') && target.selectionStart===0 && target.selectionEnd===target.value.length;
  if (!file && target!==$('incoming') && !whole) {
    if (target.matches?.('textarea,input,select,[contenteditable]')) return;
    if (!file && !/^(?:\{|```|HARRISXR-)/.test(text)) return;
  }
  if (!file && !text) return;
  e.preventDefault();
  if(file)document.querySelector('dialog[open]')?.close();
  if (busy || reading) return problem(Error('Wait for the current script to load.'));
  tab('draft');
  if (!file) {
    $('incoming').value=text;
    $('retry').hidden=false;
  }
  return open(file??new Blob([text]),true);
}
async function saveHouse() {
  const version=revision;
  const result=await pack({...current(),settings:{...data.settings,furnished:furniture}},source);
  if(version!==revision || busy || dirty) throw Error('The draft changed. Export the current revision.');
  download(result.file,result.name);
  status('Saved '+result.name);
}
export async function init(initial) {
  stage=await createScene($('view'),moved,({quality,samples,settled})=>{
    if(quality!=='final' || page.dataset.refining==='true')return;
    page.dataset.settled=String(settled);
    $('detail').textContent=(settled?'Indirect light · ':'Refining light · ')+samples+' samples';
  },()=>{
    // A preview still compiling on the lost device cannot serve this request.
    pending=null;
    restoreQuality();
  });
  for (const b of document.querySelectorAll('[data-tab]')) b.onclick=()=>tab(b.dataset.tab);
  setupTransfers({task,download,load,status,furnished:()=>furniture,snapshot:()=>{current();return source;}});
  trees=setupTrees({task,load,status,stage,revision:()=>revision,busy:()=>busy||dirty,snapshot:()=>{current();return source;}});
  setupChat(download);
  $('aiReport').onclick=task(()=>{current();showReport(diagnosticReport(source,{data,report}).text);});
  $('copyReport').onclick=()=>copyFrom($('reportText'),$('reportNotice'));
  $('feedback').onclick=task(()=>{
    const walk=walkHouse(current());
    $('notes').value=finalNotes(source,report,walk);
    $('noteNotice').textContent='';
    $('notesBox').showModal();
    $('notes').focus();
    $('notes').setSelectionRange($('notes').value.length,$('notes').value.length);
  });
  $('copyNotes').onclick=()=>copyFrom($('notes'),$('noteNotice'));
  $('levels').onchange=roomList;
  $('scareEditor').onclick=task(()=>{
    const house=current(), version=revision;
    editDoorPoints(house,source,$('levels').value,furniture,async draft=>{
      if (current()!==house || revision!==version) throw Error('The house changed. Reopen Jump scare points.');
      await load(draft,true);
    });
  });
  document.addEventListener('paste',task(pasteScript));
  pasteMenu(file=>open(file,true),text=>problem(Error(text)));
  $('discard').onclick=clearInput;
  $('tryAgain').onclick=task(()=>open(new Blob([$('incoming').value]),true));
  $('incoming').oninput=()=>{ $('retry').hidden=!$('incoming').value; };
  $('revert').onclick=()=>{
    syncEditor();
    $('export').disabled=false;
    $('shareScript').disabled=false;
    $('setsMenu').disabled=!!source?.format;
    status('Edits reverted');
  };
  $('apply').onclick=task(()=>load(JSON.parse($('editor').value),true));
  $('editor').oninput=()=>{
    dirty=true;
    $('revert').hidden=false;
    $('shareScript').disabled=$('setsMenu').disabled=true;
    $('export').disabled=true;
    status('Unapplied changes');
  };
  $('editor').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('apply').click();}};
  $('examples').onchange=task(async e=>{
    const key=e.target.value;
    e.target.value='';
    if(key){await load(examples[key]);tab('rooms');}
  });
  $('open').onchange=task(async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(file)await open(file);
  });
  document.addEventListener('dragover',e=>e.preventDefault());
  document.addEventListener('drop',task(async e=>{
    e.preventDefault(); const file=transferFile(e.dataTransfer); if(file)await open(file);
  }));
  $('save').onclick=()=>download(new Blob([$('editor').value],{type:'application/json'}),data.id+'.json');
  $('export').onclick=task(saveHouse);
  $('walk').onclick=task(()=>results(report,walkHouse(current())));
  $('home').onclick=()=>{entrance();$('view').focus();};
  $('furniture').onclick=()=>showFurniture(!furniture);
  $('capture').onclick=()=>{
    stage.draw();
    $('view').toBlob(blob=>download(blob,data.id+'-'+revision+'.png'));
  };
  references(stage,task,draft=>{
    $('editor').value=JSON.stringify(draft,null,2);
    $('editor').dispatchEvent(new Event('input'));
    tab('draft');
  });
  new ResizeObserver(plan).observe($('plan'));
  const state=()=>({data,source,report,revision,busy,dirty,furniture,refining:page.dataset.refining==='true'});
  $('quality').value=preferred;
  $('quality').onchange=task(e=>{current();return setQuality(e.target.value);});
  exposeBlueprint();
  window.HouseBuilder=makeAgent({state,stage,load,download,setQuality,waitForQuality});
  $('picture').onclick=task(()=>{
    const v=window.HouseBuilder.render({mode:$('mode').value,level:$('levels').value,room:$('mode').value==='overview'?activeRoom:undefined});
    $('pictureView').src=v.image;
    $('legend').textContent=v.legend?JSON.stringify(v.legend,null,2):'';
    $('pictureBox').showModal();
  });
  const sample=new URLSearchParams(location.search).get('example');
  await load(initial ?? (Object.hasOwn(examples,sample)?examples[sample]:colonial));
  $('loading').hidden=true;
}
