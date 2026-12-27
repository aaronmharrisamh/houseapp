import { shell, defaults, feet } from '../layout/shell.js';
import { inside } from '../v001/house.js';
import {analyzeHouse} from '../v001/geometry.js';
import { validateHouse, FORMAT } from '../v001/package.js';
import { checkMaterials } from '../v001/components.js';
import { applySurfaces } from './finish.js';
import { addItems } from '../layout/items.js';
import { makeWalker } from '../layout/routes.js';
import { checkProgress } from './checkpoint.js';
import { withFurniture } from './sets.js';

// Only materials that work with no artwork belong in the draft catalog.
export const finishes = ('wall ceiling trim door oak carpet stairCarpet tile wallTile ceilingPanel mustard siding stucco shingles stone lattice concrete asphalt grass mulch bark paleBark evergreen autumn autumn2 redLeaf hedge darkGlass garageDoor glass showerGlass frost mirror brass chrome steel darkSteel black blackGlass blackMetal knob granite brick marble porcelain white cabinet counterWhite wood cherry mahogany walnut fruitwood pine ivory espresso deck gilt silver plaid swirl sprig damask wicker needlepoint gold sheer drape blind blue paleBlue linen tan leather red blueTowel grayTowel shag scroll shade bulb panelLight leaf pink rose petal pineTree green teal navy crystal cream paper beige').split(' ');

function checkFinishKeys(p) {
  const stub={isMaterial:true}, keys=[...finishes,...Object.keys(p.model.palette??{}),'border','floral','paisley','stripe','towel','fire','mountain'];
  const M=Object.fromEntries(keys.map(k=>[k,stub]));
  for (const [k,names] of [['rug','living dining patio foyer'],['art','wave cabin sailboat ship blossoms bird1 bird2 iris garden tea heron snow park cottage barn roses poster']])
    M[k]=Object.fromEntries(names.split(' ').map(n=>[n,stub]));
  checkMaterials(p,M);
}

const pairs = poly=>poly.map((p,i)=>[p,poly[(i+1)%poly.length]]);
const side = ([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
const cross = ([a,b],[c,d])=>side(a,b,c)*side(a,b,d)<-1e-9 && side(c,d,a)*side(c,d,b)<-1e-9;
function overlaps(a,b) {
  const edges=pairs(b);
  return pairs(a).some(([x,y])=>{
    if(edges.some(e=>cross([x,y],e))) return true;
    const m=[(x[0]+y[0])/2,(x[1]+y[1])/2];
    if(edges.some(([p,q])=>Math.abs(side(p,q,m))<1e-7 && m.every((v,i)=>v>=Math.min(p[i],q[i]) && v<=Math.max(p[i],q[i])))) return false;
    return inside(b,...m);
  });
}

// This is a screening check. Light can also reach the room through an adjacent space.
// Use the same two shapes as engine/library.js. The recorder stores column-major matrices in feet.
function checkLighting(d,p,warn) {
  const rooms=p.model.levels.flatMap(l=>l.rooms.filter(r=>!r.closed).map(r=>({r,z:l.z,top:l.z+(r.ceilingHeight??l.ceiling)})));
  const lit=new Set();
  for (const level of d.levels) {
    for (const pair of level.open??[]) for (const id of pair) lit.add(id);
    for (const o of level.openings??[]) {
      if (o.k==='opening' || (o.k==='window' && o.between.includes('out'))) for(const id of o.between) lit.add(id);
    }
  }
  for (const [i,g] of p.groups.entries()) {
    if(g.kind==='outside'||g.kind==='decoration'||g.kind==='furniture')continue;
    let glow=false,emits=false;
    for(const [op,mat,args,m] of g.parts){
      if(mat!=='bulb' && mat!=='panelLight')continue;
      glow=true;
      if(op!=='ball' && op!=='box')continue;
      emits=true;
      const [x,y,z]=op==='ball'?args:args.map(([a,b])=>(a+b)/2);
      const [a,b,c]=m?[0,1,2].map(j=>m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12]):[x,y,z];
      for(const room of rooms)if(!lit.has(room.r.id) && c>=room.z && c<=room.top && inside(room.r.poly,a,b))lit.add(room.r.id);
    }
    if(glow && !emits && d.items[i].kind==='custom')
      warn(g.name,'This shape glows without lighting the room. Use a ball or box with bulb or panelLight.');
  }
  for(const {r} of rooms)if(!lit.has(r.id))
    warn(r.id,'No window, open wall or fixed light detected. Inspect this room in Final with furniture off.');
}

function inspectDraft(d,p,r) {
  const {levels,entry,links,wallThickness}=p.model;
  const fault=(id,message)=>r.errors.push({id,message});
  const warn=(id,message)=>r.warnings.push({id,message});
  const used=(id,field,value)=>r.defaults.push({id,field,value});
  if (d.wall==null) used(p.id,'wall',defaults.wall);
  if (!d.start) used(p.id,'start',p.model.start);
  const reachable=new Set([entry]);
  for (const id of reachable) for (const [a,b] of links) {
    if (a===id) reachable.add(b);
    if (b===id) reachable.add(a);
  }
  const evidence = ['printed','measured','estimated','assumed'];
  for (const [i,l] of levels.entries()) {
    const src=d.levels[i];
    if (src.ceiling==null) used(l.id,'ceiling',l.ceiling);
    if (src.z==null) used(l.id,'z',l.z);
    if (levels.some(o=>o!==l && o.z===l.z)) fault(l.id,'Give each level a different floor elevation.');
    for(const [j,o] of (src.openings??[]).entries()) {
      const id=o.id??l.id+'.openings['+j+']';
      const props={wide:o.k==='door'?3:4,head:o.k==='window'?7:o.k==='door'?6+8/12:8,sill:o.k==='window'?2:0};
      if(o.k==='door') Object.assign(props,{style:'six',hinge:'lo',auto:o.open==null?92:0});
      for(const [k,v] of Object.entries(props)) if(o[k]==null) used(id,k,v);
    }
    for(const [j,room] of l.rooms.entries()) {
      const {id,poly,printed,check}=room;
      if(src.rooms[j].floor==null) used(id,'floor',room.floor);
      const source=room.evidence??(room.estimated?'estimated':printed?'printed':'assumed');
      if (!evidence.includes(source)) fault(id,'Use measured, printed, estimated or assumed.');
      r.evidence.push({id,source});
      if(!room.closed && !reachable.has(id)) fault(id,'No way in from '+entry+'. Add an opening, open edge or stair.');
      const tall=src.rooms[j].doubleHeight;
      if(tall!==undefined && typeof tall!=='boolean') fault(id,'Use true or false for doubleHeight.');
      if(tall && !(room.ceilingHeight>l.top-l.z)) fault(id,'Set ceilingHeight above the next floor for a double-height room.');
      if(!tall && (room.ceilingHeight??l.ceiling)>l.top-l.z) warn(id,'Check the ceiling above this level.');
      const edges=pairs(poly);
      if(edges.some(e=>edges.some(other=>cross(e,other)))) fault(id,'The room outline crosses itself. Order the corners around the room.');
      for(const other of l.rooms.slice(0,j))
        if(overlaps(poly,other.poly)||overlaps(other.poly,poly)) fault(id,'The floor overlaps '+other.id+'. Use the same center line on both sides.');
      if (printed) for(let k=0;k<2;k++) {
        const actual=check[k*2+1]-check[k*2]-wallThickness;
        const target=feet(printed[k]),delta=(actual-target)*12;
        (r.spans??=[]).push({id,axis:k?'depth':'width',target,actual:+actual.toFixed(3),delta:+delta.toFixed(1)});
        if(Math.abs(delta)>2+1e-6) fault(id,(k?'Depth':'Width')+' differs by '+delta.toFixed(1)+' inches. Set the center span to '+(feet(printed[k])+wallThickness).toFixed(3)+' ft or check the plan label.');
      }
    }
  }
  for(const s of p.model.stairs) {
    if(s.rise*12>7.75 || s.parts.some(part=>part.tread*12<10)) warn(s.id,'Check the step sizes against the reference.');
  }
  for(const [i,item] of (d.items??[]).entries()) {
    if (item.evidence && !evidence.includes(item.evidence)) fault(item.id||i,'Unknown evidence label.');
    if (item.evidence) r.evidence.push({id:item.id,source:item.evidence});
  }
  // Generated positions can move to a clear spot. Never move a position the author specified.
  if(r.errors.length) return;
  checkLighting(d,p,warn);
  const walker=makeWalker(p), house=walker.house;
  const acceptable=(at,room)=>walker.free(...at) && inside(room.poly,at[0],at[1]) && Math.abs(at[2]-room.level.z)<.01;
  const start=p.model.start, room=house.room(entry);
  if(!acceptable(start.slice(0,3),room)) {
    const better=walker.freeNear(...start.slice(0,3),32,room);
    if (d.start || !better) fault(entry,'Start is blocked or outside the entry.'+(better?' Try '+better.join(', ')+'.':''));
    else { start.splice(0,3,...better); if(!d.tour) p.tour[0].at=better; }
  }
  for(const stop of p.tour) {
    const [x,y,z]=stop.at;
    if(walker.free(x,y,z)) continue;
    const room=house.roomAt(house.levelAt(z),x,y);
    const near=room && walker.freeNear(x,y,z,32,room);
    if(!d.tour && near) stop.at=near;
    else fault(stop.title,'Tour stop is blocked. Move the camera to a free floor position.');
  }
}

// The browser and the CLI receive the same diagnostics and compiled data.
export function review(input) {
  const report={errors:[],warnings:[],defaults:[],evidence:[]};
  let data;
  try {
    const ready=input?.format===FORMAT;
    if (!ready) {
      checkProgress(input??{});
      input=withFurniture(input,report.warnings);
    }
    data=ready?input:shell(input);
    if(!ready) {
      applySurfaces(input,data);
      addItems(data,input.items);
    }
    validateHouse(data);
    checkFinishKeys(data);
    if(data.property)for(const message of analyzeHouse(data).warnings)report.warnings.push({id:'property',message});
    if(!ready) inspectDraft(input,data,report);
  } catch(e) {
    const id=e.message.split(':')[0];
    report.errors.push({id:id.length<70 && id!==e.message?id:input?.id??'house',message:e.message+
      (/^Unknown material /.test(e.message)?'. Check the finish name or add the missing color to the house palette, for example "palette":{"sage":"#708476"}.':'')});
  }
  report.ok=report.errors.length===0;
  return {data:report.ok?data:null,report};
}
export const check=input=>review(input).report;
export function compile(input) {
  const {data,report}=review(input);
  if(!report.ok) throw Error(report.errors.map(e=>e.id+' — '+e.message).join('\n'));
  return data;
}
