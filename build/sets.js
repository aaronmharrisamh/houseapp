import {catalog,library} from '../layout/items.js';
import {validId} from '../layout/shell.js';

const label=value=>typeof value==='string' && value.trim() && value.length<=100;
const positionKeys=['room','at','side','attach','turn','offset'];
const overrides=['id','ref','style','finish','size','fallback','evidence',...positionKeys];
const movable=kind=>kind==='custom' || (Object.hasOwn(catalog,kind) && catalog[kind].kind==='furniture');
const requireValid=(condition,message)=>{if (!condition) throw Error(message);};

export function modelIndex(sets=[]) {
  requireValid(Array.isArray(sets) && sets.length<=64,'Use an array of up to 64 furniture sets.');
  const models=new Map(), ids=new Set();
  for (const set of sets) {
    requireValid(validId(set?.id) && !ids.has(set.id) && label(set.name),'Give each set a unique id and a name.');
    ids.add(set.id);
    requireValid(Array.isArray(set.models) && set.models.length,'Give '+set.id+' a models array.');
    for (const model of set.models) {
      const key=set.id+'/'+model?.id;
      requireValid(validId(model?.id) && !models.has(key) && label(model.name) && label(model.category),
        'Check the model id, name and category for '+key+'.');
      const item=model.item;
      requireValid(movable(item?.kind) && !['id','ref',...positionKeys].some(k=>Object.hasOwn(item,k)),
        key+': give a furniture item without an id or position.');
      if (item.kind==='custom') requireValid(Array.isArray(item.parts) && item.parts.length && item.parts.length<=60000,
        key+': supply the local custom parts.');
      if (item.kind==='library') requireValid(validId(item.model),key+': supply a built-in model ID.');
      models.set(key,model);
      requireValid(models.size<=1024,'Use up to 1024 furniture designs.');
    }
  }
  return models;
}

function resolvePlacement(p,models,warnings) {
  requireValid(validId(p?.id),'Each placement needs an id.');
  let item=p;
  if (Object.hasOwn(p,'ref')) {
    requireValid(typeof p.ref==='string' && p.ref.split('/').length===2 && p.ref.split('/').every(validId),
      p.id+': use a reference such as north/chair.');
    for (const key of Object.keys(p)) requireValid(overrides.includes(key),p.id+': invalid placement override '+key+'.');
    item={...models.get(p.ref)?.item,...p};
  }
  const missing=item.kind==='library' ? !Object.hasOwn(library,item.model) : p.ref && !models.has(p.ref);
  if (missing) {
    const {fallback}=p;
    requireValid(!fallback || (movable(fallback) && !['custom','library'].includes(fallback)),
      p.id+': use a simple fallback such as chair.');
    const model=p.ref??String(p.model);
    warnings.push({id:p.id,missing:model,message:'Missing '+model+'. Showing '+(fallback??'a red marker')+'.'});
    const position=Object.fromEntries(['id','evidence',...positionKeys].filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]]));
    item=fallback ? {...position,kind:fallback} : {...position,kind:'custom',
      parts:[['box','red',[[-.35,.35],[-.35,.35],[0,1]]]]};
  }
  requireValid(movable(item.kind),p.id+': put fixed parts in items. Check the furniture kind.');
  return item.kind==='custom' ? {...item,movable:true} : item;
}

// Expand only for the compiler. The editable draft keeps the references, even if a set is missing.
export function withFurniture(draft,warnings) {
  if (draft?.sets===undefined && draft?.placements===undefined) return draft;
  const {items=[],placements=[],sets}=draft;
  requireValid(Array.isArray(items) && Array.isArray(placements) && items.length+placements.length<=512,
    'Use arrays of up to 512 items and placements in total.');
  const models=modelIndex(sets);
  return {...draft,items:[...items,...placements.map(p=>resolvePlacement(p,models,warnings))]};
}


// Carry the named finishes the furniture uses, without copying unrelated house colors.
function furnitureFile(source,sets,positions) {
  const file={furniture:1,sets};
  if (positions) Object.assign(file,{house:source.id??'new-house',placements:positions});
  const colors=new Set();
  for (const item of [...sets.flatMap(s=>s.models.map(m=>m.item)),...positions??[]]) {
    colors.add(item.finish);
    if (item.kind==='custom') for (const part of item.parts) colors.add(part[1]);
  }
  for (const key of ['palette','surfaces']) {
    const entries=Object.entries(source[key]??{}).filter(([id])=>colors.has(id));
    if (entries.length) file[key]=Object.fromEntries(entries);
  }
  return file;
}

// Keep fixed fittings in the house, including in drafts from before the sets feature.
export function transfer(source,mode='complete',setId) {
  if (source?.format) throw Error('Open the editable JSON to separate furniture.');
  const {items=[],sets=[],placements=[],...house}=source;
  const loose=i=>i.kind==='custom'?i.movable:catalog[i.kind]?.kind==='furniture';
  const fixed=items.filter(i=>!loose(i));
  const positions=[...items.filter(loose),...placements];
  if (mode==='sets') return furnitureFile(source,setId?sets.filter(s=>s.id===setId):sets);
  if (mode==='furniture') return furnitureFile(source,sets,positions);
  if (mode==='house') return {...house,items:fixed};
  if (mode!=='complete') throw Error('Choose complete, house, furniture or sets.');
  return {...house,items:fixed,sets,placements:positions};
}

export function mergeFurniture(source,input) {
  if (!source?.levels || source.format) throw Error('Open an editable house script before adding furniture.');
  const {sets=[],placements=[],house}=input;
  requireValid(input.furniture===1 && Array.isArray(placements) && Array.isArray(sets) &&
    Object.keys(input).every(k=>['furniture','house','sets','placements','palette','surfaces'].includes(k)),'Check the furniture transfer fields.');
  requireValid(sets.length || placements.length,'The furniture transfer is empty.');
  if (placements.length) requireValid(house===(source.id??'new-house'),'These positions belong to '+house+'. Use a set without positions for another house.');
  modelIndex(sets);
  const next=structuredClone(source);
  for (const key of ['palette','surfaces']) {
    if (input[key]===undefined) continue;
    requireValid(input[key] && typeof input[key]==='object' && !Array.isArray(input[key]),'Check the furniture '+key+'.');
    for (const [id,value] of Object.entries(input[key])) {
      requireValid(/^[A-Za-z][\w-]{0,63}$/.test(id) && !['constructor','prototype'].includes(id),'Invalid finish key.');
      requireValid(!Object.hasOwn(next[key]??{},id) || JSON.stringify(next[key][id])===JSON.stringify(value),
        'Finish '+id+' already exists. Rename the conflicting finish in the set.');
    }
    next[key]={...next[key],...structuredClone(input[key])};
  }
  next.sets??=[];
  for (const set of sets) {
    const old=next.sets.find(s=>s.id===set.id);
    if (!old) next.sets.push(structuredClone(set));
    else requireValid(JSON.stringify(old)===JSON.stringify(set),'Set '+set.id+' already exists with different models. Give the new set another ID.');
  }
  next.placements=[...next.placements??[],...structuredClone(placements)];
  return next;
}
