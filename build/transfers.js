import {library} from '../layout/items.js';
import {modelIndex,transfer} from './sets.js';
import {housePNG} from './house-card.js';
import {editDraft} from './edit.js';

const $=id=>document.getElementById(id);
const options=(id,pairs)=>$(id).replaceChildren(...pairs.map(([value,text])=>new Option(text,value)));

export function choices(source) {
  const built=Object.entries(library).map(([model,{group,name,styles}])=>({
    category:group,name,styles,placement:{kind:'library',model}
  }));
  const custom=Array.from(modelIndex(source.sets),([ref,{category,name,item}])=>({
    set:ref.split('/')[0],category,name,placement:{ref},styles:item.kind==='library'?library[item.model]?.styles:null,
    style:item.style
  }));
  return [...custom,...built];
}

export function place(source,choice,room,side,style) {
  const used=new Set([...source.items??[],...source.placements??[],
    ...source.levels.flatMap(l=>[l,...l.rooms,...l.openings??[]])].map(i=>i.id));
  let n=1;
  while (used.has('piece-'+n)) n++;
  const value={id:'piece-'+n,...choice.placement,room};
  if (side) value.side=side;
  if (style) value.style=style;
  return editDraft(source,[{add:'placements',value}]);
}

export function setupTransfers({task,download,load,status,snapshot,furnished}) {
  let models,visible,active;
  const selected=()=>visible[Number($('modelChoice').value)];
  function styles() {
    const choice=selected(), styles=choice?.styles??[];
    $('styleLabel').hidden=!styles.length;
    options('styleChoice',styles.map(s=>[s,s]));
    if (choice?.style) $('styleChoice').value=choice.style;
  }
  function filter() {
    const category=$('categoryFilter').value;
    visible=active.filter(m=>!category || m.category===category);
    $('modelCount').textContent='Model ('+visible.length+')';
    options('modelChoice',visible.map((m,i)=>[String(i),m.name+' · '+(m.placement.ref??m.placement.model)]));
    styles();
  }
  function categories() {
    const set=$('setFilter').value;
    active=models.filter(m=>!set || (m.set??'*')===set);
    const groups=[...new Set(active.map(m=>m.category))].sort();
    options('categoryFilter',[['','All categories'],...groups.map(c=>[c,c])]);
    filter();
  }
  $('setFilter').onchange=categories;
  $('categoryFilter').onchange=filter;
  $('modelChoice').onchange=styles;
  $('setsMenu').onclick=task(()=>{
    const source=snapshot();
    models=choices(source);
    options('setFilter',[['','All collections'],['*','Built in'],...(source.sets??[]).map(s=>[s.id,s.name])]);
    categories();
    options('placeRoom',source.levels.flatMap(l=>l.rooms.map(r=>[r.id,(l.name??l.id??'Floor')+' / '+(r.name??r.id)])));
    const {placements}=transfer(source);
    options('wherePlaced',placements.map(p=>[p.id,p.id+' · '+(p.ref??p.model??p.kind)]));
    $('removePlacement').disabled=!placements.length;
    $('setsBox').showModal();
  });
  $('addPlacement').onclick=task(async()=>{
    const next=place(snapshot(),selected(),$('placeRoom').value,$('placeSide').value,$('styleChoice').value);
    $('setsBox').close();
    await load(next,true);
  });
  $('removePlacement').onclick=task(async()=>{
    const next=editDraft(snapshot(),[{id:$('wherePlaced').value,remove:true}]);
    $('setsBox').close();
    await load(next,true);
  });

  const hints={
    complete:'One house with its tour, script when available, sets and positions. PuttyPNG omits reference images.',
    house:'Structure, surfaces and fixed fittings. Add furniture later.',
    furniture:'A separate arrangement for this house. Open its house script first.',
    sets:'Reusable models only. Open this set in another house and choose Sets to place the pieces.'
  };
  $('shareKind').onchange=()=>{ $('shareHint').textContent=hints[$('shareKind').value.split('/')[0]]; };
  $('shareScript').onclick=task(()=>{
    const source=snapshot(), sets=source.sets??[];
    $('includeChecks').hidden=!!source.format;
    const kinds=source.format?[['complete','Current tour']]:[['complete','Complete house'],['house','House only']];
    if (!source.format && transfer(source).placements.length) kinds.push(['furniture','Furniture and positions']);
    if (sets.length) kinds.push(['sets','All custom sets'],...sets.map(s=>['sets/'+s.id,'Set · '+s.name]));
    options('shareKind',kinds);
    $('shareKind').onchange();
    $('shareBox').showModal();
  });
  async function save(png) {
    const [mode,id]=$('shareKind').value.split('/');
    const source=snapshot(), value=mode==='complete'?source:transfer(source,mode,id);
    $('shareBox').close();
    const file=png?await housePNG(value,{report:$('sendChecks').checked,furnished:furnished()}):new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
    const name=(id??(mode==='sets'?'collection':source.id??'home'))+'.'+mode+(png?'.png':'.json');
    download(file,name);
    status('Saved '+name);
  }
  $('saveCard').onclick=task(()=>save(true));
  $('saveText').onclick=task(()=>save(false));
}
