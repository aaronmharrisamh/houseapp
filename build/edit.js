import { validId } from '../layout/shell.js';
import { FORMAT } from '../v001/package.js';

const metadata = new Set(['id','name','units','wall','start','entry','palette','surfaces','tour','stairs','outside','extraFloors','mirrors','sunCenter','shadowRadius','sets','placements']);
metadata.add('property');
metadata.add('label');
const object = v => v !== null && typeof v === 'object' && [Object.prototype,null].includes(Object.getPrototypeOf(v));
const requireEdit = (ok, message) => { if (!ok) throw Error(message); };

// Copy JSON values separately. A later edit to an added object must not change the request.
function copy(value, parents = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return value;
  requireEdit(!parents.has(value), 'Use JSON without circular references.');
  parents.add(value);
  const array = Array.isArray(value);
  requireEdit(array || object(value), 'Use plain JSON values.');
  const result = array ? [] : {};
  for (const key of Object.keys(value)) {
    requireEdit(!['__proto__','prototype','constructor'].includes(key), 'Unsafe edit key ' + key);
    if (array) requireEdit(String(result.length) === key, 'Use a dense JSON array.');
    result[key] = copy(value[key], parents);
  }
  if (array) requireEdit(value.length === result.length, 'Use a dense JSON array.');
  parents.delete(value);
  return result;
}

// Re-resolve after each operation so later edits see additions, removals and renamed IDs.
function targets(draft,id) {
  const found=[];
  const scan = (kind,list) => {
    for (const value of list??[]) if (value.id === id) found.push({kind,list,value});
  };
  scan('items',draft.items);
  scan('placements',draft.placements);
  scan('levels',draft.levels);
  for (const level of draft.levels) {
    scan('rooms',level.rooms);
    scan('openings',level.openings);
  }
  return found;
}

function available(draft,kind,id) {
  requireEdit(validId(id) && !(kind==='rooms' && id==='out'), 'Give a valid ID for ' + kind + '.');
  requireEdit(!targets(draft,id).length, 'Duplicate ID ' + id);
}

function rename(draft,kind,old,id) {
  available(draft,kind,id);
  const facts=draft.property;
  if (facts && kind==='levels') {
    if (facts.ground===old) facts.ground=id;
    if (facts.basements) facts.basements=facts.basements.map(v=>v===old?id:v);
    for (const a of facts.areas??[]) if (a.level===old) a.level=id;
  }
  if (kind==='rooms' && facts?.uses && Object.hasOwn(facts.uses,old)) {
    facts.uses[id]=facts.uses[old];
    delete facts.uses[old];
  }
  const items=[...draft.items??[],...draft.placements??[]];
  if (kind==='items' || kind==='placements') {
    for (const item of items) if (item.attach===old) item.attach=id;
  }
  if (kind==='rooms') {
    if (draft.entry===old) draft.entry=id;
    const replace = pair => pair.map(room=>room===old?id:room);
    for (const item of items) if (item.room===old) item.room=id;
    for (const stair of draft.stairs??[]) stair.between=replace(stair.between);
    for (const level of draft.levels) {
      if (level.open) level.open=level.open.map(replace);
      for (const opening of level.openings??[]) opening.between=replace(opening.between);
    }
  }
}

function apply(draft,edit) {
  requireEdit(object(edit), 'Give an edit object.');
  const exact = (...keys) => requireEdit(Object.keys(edit).length===keys.length && keys.every(k=>Object.hasOwn(edit,k)),
    'Use exactly one edit action. Expected ' + keys.join(', ') + '.');
  const {add,value,level,id,set}=edit;
  if (Object.hasOwn(edit,'add')) {
    requireEdit(['items','rooms','openings','placements'].includes(add), 'Unknown collection ' + add);
    let parent=draft;
    if (add==='items'||add==='placements') exact('add','value');
    else {
      exact('add','level','value');
      const found=draft.levels.filter(l=>l.id===level);
      requireEdit(validId(level) && found.length===1,'Give a unique level ID. Check '+level+'.');
      parent=found[0];
    }
    requireEdit(object(value) && Object.keys(value).length, 'Supply an object in value.');
    if (add!=='openings' || Object.hasOwn(value,'id')) available(draft,add,value.id);
    (parent[add]??=[]).push(value);
    return;
  }

  requireEdit(id==='$' || validId(id), 'Supply the ID to change or use $ for the draft.');
  const found=id==='$' ? [{kind:'draft',value:draft}] : targets(draft,id);
  requireEdit(found.length,'Unknown ID '+id+'. Use an explicit ID.');
  requireEdit(found.length===1,'Ambiguous ID '+id+'. Give each object a distinct ID.');
  const target=found[0];
  if (edit.remove===true) {
    exact('id','remove');
    requireEdit(id!=='$', 'Cannot remove the whole draft.');
    target.list.splice(target.list.indexOf(target.value),1);
    return;
  }
  exact('id','set');
  requireEdit(object(set) && Object.keys(set).length,'Supply fields in set.');
  if (id==='$') {
    for (const key of Object.keys(set)) requireEdit(metadata.has(key),'Unknown or reserved draft field '+key);
  } else if (Object.hasOwn(set,'id') && set.id!==id) rename(draft,target.kind,id,set.id);
  Object.assign(target.value,set);
}

// This function only edits the source. The loader checks the completed batch and assigns its revision.
export function editDraft(source,edits) {
  requireEdit(source?.format!==FORMAT, 'A V001 house is compiled. Open its JSON draft to edit by ID.');
  requireEdit(object(source) && Array.isArray(source.levels), 'Open a house draft first.');
  requireEdit(Array.isArray(edits) && edits.length, 'Give a nonempty array of edits.');
  const draft=structuredClone(source);
  for (let i=0;i<edits.length;i++) {
    try { apply(draft,copy(edits[i])); }
    catch (error) { throw Error('Edit '+(i+1)+': '+error.message); }
  }
  return draft;
}
