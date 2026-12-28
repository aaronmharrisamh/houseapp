// The Trees panel. It changes the tree items of a script, or the tree groups of a compiled house.
import {feet} from '../layout/shell.js';
import {treeSeed,treeSize} from '../layout/outdoor.js';
import {FORMAT} from '../v001/package.js';
import {species,treeBlock,treeRecipe} from '../v001/trees.js';
import {editDraft} from './edit.js';
import {oldTrees,replaceOldTrees} from './old-trees.js';

const round=v=>Math.round(v*100)/100;
const usual=tree=>treeSize({...tree,kind:'tree'});

// The engine trees of a house, with sizes in feet. at is missing when a script puts the tree in a room.
export function listTrees(source) {
  if (source.format) return source.groups.filter(g=>g.tree).map(g=>{
    const [spread,depth]=[g.tree.spread,g.tree.spread].flat();
    return {id:g.name,leaves:1,season:'summer',...g.tree,spread,depth:Array.isArray(g.tree.spread)?depth:spread,at:g.at,turn:g.turn};
  });
  return [...source.items??[],...source.placements??[]].filter(i=>i.kind==='tree'&&i.species).map(i=>{
    const [spread,depth,height]=(i.size??usual(i)).map(feet);
    const {id,species:kind,trunk,leaves=1,season='summer',seed,finish}=i;
    return {id,species:kind,height,spread,depth,...trunk===undefined?{}:{trunk},leaves,season,...seed===undefined?{}:{seed},...finish?{finish}:{},
      ...i.at&&!i.room?{at:[...i.at.map(feet),0].slice(0,3)}:{},turn:i.turn??0};
  });
}

// The recipe for the drawing and for a compiled house.
export function recipeOf(tree) {
  const {species:kind,height,spread,depth=spread,trunk,leaves,season,seed=treeSeed(tree),finish}=tree;
  return treeRecipe(JSON.parse(JSON.stringify({species:kind,height,spread:depth===spread?spread:[spread,depth],trunk,leaves,season,seed,finish})));
}

export function changeTree(source,tree) {
  const {id,species:kind,height,spread,depth=spread,trunk,leaves,season,seed,finish,at,turn=0}=tree;
  if (source.format) {
    const {studio,...house}=structuredClone(source), recipe=recipeOf(tree);
    const group={name:id,kind:'outside',at,turn,parts:[],blocks:[treeBlock(recipe,at)],tree:recipe};
    const i=house.groups.findIndex(g=>g.name===id);
    if (i<0) house.groups.push(group); else house.groups[i]={...house.groups[i],...group};
    return house;
  }
  recipeOf(tree);
  const old=[...source.items??[],...source.placements??[]].find(i=>i.id===id);
  const value={kind:'tree',species:kind,size:[spread,depth,height].map(round),season,leaves};
  if (seed!==undefined) value.seed=seed;
  if (trunk!==undefined) value.trunk=round(trunk);
  if (finish) value.finish=finish;
  if (at && !(old&&(old.room||old.attach))) value.at=(at[2]?at:at.slice(0,2)).map(round);
  if (!old) return editDraft(source,[{add:'items',value:{id,...value,evidence:'estimated'}}]);
  const next=editDraft(source,[{id,set:value}]), item=[...next.items??[],...next.placements??[]].find(i=>i.id===id);
  // An empty setting goes back to the default of the engine.
  if (trunk===undefined) delete item.trunk;
  if (!finish) delete item.finish;
  return next;
}

export function removeTree(source,id) {
  if (!source.format) return editDraft(source,[{id,remove:true}]);
  const {studio,...house}=structuredClone(source);
  house.groups=house.groups.filter(g=>g.name!==id);
  return house;
}

export function newTree(source,data,kind='maple') {
  const used=new Set([...data.groups.map(g=>g.name),...data.model.levels.flatMap(l=>[l.id,...l.rooms.map(r=>r.id)]),
    ...(source.items??[]).map(i=>i.id),...(source.placements??[]).map(i=>i.id)]);
  let n=1;
  while (used.has('tree-'+n)) n++;
  const id='tree-'+n, [spread,depth,height]=usual({id,species:kind});
  // Start beside the front corner of the house. Leave room for the trees that are already there.
  const points=data.model.levels.flatMap(l=>l.rooms.flatMap(r=>r.poly)), low=k=>Math.min(...points.map(p=>p[k]));
  const taken=listTrees(source).filter(t=>t.at), z=data.model.start[2];
  const at=[round(low(0)-spread/2-3),round(low(1)-4),z];
  while (taken.some(t=>Math.hypot(t.at[0]-at[0],t.at[1]-at[1])<(t.spread+spread)*.4)) at[0]=round(at[0]-spread*.9);
  return {id,species:kind,height,spread,depth,leaves:1,season:'summer',seed:treeSeed({id}),at,turn:0};
}

// For example: 5 maple, 3 oak and 1 pine
export function countTrees(trees) {
  const counts=Object.keys(species).map(id=>[id,trees.filter(t=>t.species===id).length]).filter(c=>c[1]).map(([id,n])=>n+' '+id);
  return counts.length>1?counts.slice(0,-1).join(', ')+' and '+counts.at(-1):counts[0]??'';
}

export function setupTrees({task,load,status,snapshot,stage,busy,revision}) {
  const $=id=>document.getElementById(id), kinds=Object.entries(species);
  $('treeKind').replaceChildren(...kinds.map(([id,{name}])=>new Option(name,id)));
  let trees=[], tree=null, old=[], undo=null;
  const trunk=t=>t.trunk??round(species[t.species].trunk*t.height);
  function draw() {
    $('treeForm').disabled=!tree;
    $('removeTree').disabled=!tree;
    $('treeList').disabled=!trees.length;
    $('treeList').replaceChildren(...trees.length?trees.map(t=>new Option(t.id+' · '+species[t.species].name,t.id)):[new Option('No trees yet','')]);
    if (!tree) return;
    $('treeList').value=tree.id;
    $('treeKind').value=tree.species;
    $('treeSeason').value=tree.season;
    for (const [id,value,text] of [['treeHeight',tree.height,round(tree.height)+' ft'],['treeSpread',tree.spread,round(tree.spread)+' ft'],
      ['treeTrunk',trunk(tree),Math.round(trunk(tree)*12)+' in'],['treeLeaves',tree.leaves,Math.round(tree.leaves*100)+'%']]) {
      $(id).value=value;
      $(id+'Value').textContent=text;
    }
    $('treeSeed').value=treeSeed(tree);
    for (const [i,id] of ['treeX','treeY'].entries()) { $(id).disabled=!tree.at; $(id).value=tree.at?round(tree.at[i]):''; }
    $('treeHere').disabled=!tree.at;
  }
  // The panel follows each new revision of the house.
  function sync() {
    let source;
    try { source=snapshot(); } catch { return; }
    old=oldTrees(source);
    // Another change ends the undo of the replacement.
    if (undo && undo.at!==revision()) undo=null;
    offer();
    trees=listTrees(source);
    tree=trees.find(t=>t.id===tree?.id)??trees[0]??null;
    draw();
  }
  function offer() {
    $('oldTrees').hidden=!old.length&&!undo;
    $('renewTrees').hidden=!old.length;
    $('undoTrees').hidden=!undo;
    $('oldTreesText').textContent=undo?'Replaced '+undo.count+(undo.count===1?' old tree.':' old trees.'):
      'This house has '+old.length+(old.length===1?' old tree. ':' old trees. ')+'The new trees keep the place, the height and the spread: '+countTrees(old)+'.';
  }
  $('renewTrees').onclick=task(async()=>{
    const source=snapshot(), count=old.length;
    if (!count) return;
    await load(replaceOldTrees(source,old),true);
    undo={source,count,at:revision()};
    offer();
    status('Replaced '+count+(count===1?' tree':' trees'));
  });
  $('undoTrees').onclick=task(async()=>{
    if (!undo) return;
    await load(undo.source,true,true);
    status('Old trees restored');
  });
  function read(target) {
    const n=v=>Number($(v).value), old=tree;
    tree={...tree,season:$('treeSeason').value,leaves:n('treeLeaves'),seed:Math.min(9999,Math.max(1,Math.round(n('treeSeed'))||1))};
    if (target==='treeHeight') tree.height=n('treeHeight');
    if (target==='treeSpread') Object.assign(tree,{depth:n('treeSpread')*old.depth/old.spread,spread:n('treeSpread')});
    if (target==='treeTrunk') tree.trunk=n('treeTrunk');
    if (target==='treeKind') {
      const kind=$('treeKind').value;
      tree.species=kind;
      delete tree.trunk;
      // Use the form of the new species when the old size was the usual size.
      if (old.height===usual(old)[2]) { const [spread,depth,height]=usual(tree); Object.assign(tree,{spread,depth,height}); }
    }
    if (tree.at && (target==='treeX'||target==='treeY')) tree.at=[n('treeX'),n('treeY'),tree.at[2]];
    draw();
  }
  const save=task(async()=>{
    if (!tree) return;
    await load(changeTree(snapshot(),tree),true);
    status('Saved '+tree.id);
  });
  $('treeForm').oninput=e=>{
    if (!tree||busy()) return;
    read(e.target.id);
    if (tree.at) stage.showTree({name:tree.id,kind:'outside',at:tree.at,turn:tree.turn,tree:recipeOf(tree)});
  };
  // A slider sends one change when the person lets it go.
  $('treeForm').onchange=save;
  $('treeList').onchange=()=>{
    tree=trees.find(t=>t.id===$('treeList').value)??null;
    draw();
  };
  $('newForm').onclick=()=>{
    if (!tree||busy()) return;
    tree={...tree,seed:treeSeed(tree)%9999+1};
    draw();
    return save();
  };
  $('addTree').onclick=task(async()=>{
    const source=snapshot(), added=newTree(source,stage.data(),tree?.species);
    if (tree) Object.assign(added,{season:tree.season});
    await load(changeTree(source,added),true);
    tree=added;
    sync();
    status('Added '+added.id);
  });
  $('removeTree').onclick=task(async()=>{
    const {id}=tree;
    await load(removeTree(snapshot(),id),true);
    status('Removed '+id);
  });
  $('treeHere').onclick=()=>{
    if (!tree?.at||busy()) return;
    const {walker:{x,y,z},controls:{yaw}}=stage, a=yaw*Math.PI/180, far=tree.spread/2+6;
    tree={...tree,at:[round(x+Math.sin(a)*far),round(y+Math.cos(a)*far),round(z)]};
    draw();
    return save();
  };
  return {sync};
}
