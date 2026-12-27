import {inside} from './house.js';
import {polygonArea} from './property.js';

// Cut at vertices and at crossings. Between cuts all boundary heights are
// linear, so the occupied length at the midpoint gives the exact strip area.
// Each hole belongs to one polygon. A floor in a different room can fill it.
export function unionArea(rooms) {
  const edges=[],cuts=new Set();
  for(const room of rooms)for(const ring of [room.poly,...room.floorHoles??[]]){
    const key={};
    for(let i=0;i<ring.length;i++){
      const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length];
      if(u===x)continue;
      const slope=(v-y)/(u-x);
      edges.push({left:Math.min(x,u),right:Math.max(x,u),slope,b:y-slope*x,key,hole:ring!==room.poly,room});
      cuts.add(x);
      if(edges.length>5000)return null;
    }
  }
  edges.sort((a,b)=>a.left-b.left);
  for(let i=0;i<edges.length;i++){
    const a=edges[i];
    for(let j=i+1;j<edges.length&&edges[j].left<a.right;j++){
      const b=edges[j];
      if(a.slope===b.slope)continue;
      const x=(b.b-a.b)/(a.slope-b.slope);
      if(x>b.left && x<Math.min(a.right,b.right))cuts.add(x);
      if(cuts.size*edges.length>5000000)return null;
    }
  }
  const xs=[...cuts].sort((a,b)=>a-b);
  let area=0;
  for(let i=1;i<xs.length;i++){
    const width=xs[i]-xs[i-1],mid=xs[i-1]+width/2;
    const events=[];
    for(const e of edges)if(e.left<mid&&mid<e.right)events.push({y:e.slope*mid+e.b,...e});
    events.sort((a,b)=>a.y-b.y);
    const rings=new Set(),outers=new Set(),holes=new Map(),occupied=new Set();
    let last=0;
    for(const {y,key,hole,room} of events){
      if(occupied.size)area+=(y-last)*width;
      last=y;
      const enter=!rings.has(key);
      if(enter)rings.add(key);else rings.delete(key);
      if(hole)holes.set(room,(holes.get(room)??0)+(enter?1:-1));
      else if(enter)outers.add(room);else outers.delete(room);
      if(outers.has(room)&&!holes.get(room))occupied.add(room);else occupied.delete(room);
    }
  }
  return Number.isFinite(area)?area:null;
}

export function roomUse(room,property) {
  if(room.floor===false||room.void||room.openToBelow)return 'void';
  if(property?.uses&&Object.hasOwn(property.uses,room.id))return property.uses[room.id];
  const name=(room.id+' '+room.name).replace(/[-_]/g,' ');
  if(/\bgarage\b/i.test(name))return 'garage';
  if(/\b(seasons?|porch|deck|terrace|balcony)\b/i.test(name))return 'seasonal';
  return 'living';
}
const estimated=a=>!!a&&(!!a.estimated||['model','estimate'].includes(a.source));
const positive=n=>Number.isFinite(n)&&n>0;
const squareFeet=43560;
function siteInfo(house,footprint,warnings){
  const p=house.property?.parcel;
  const raw=house.blueprint?.acres??house.model.acres;
  const supplied=p?.acres??(positive(raw)?raw:undefined);
  const boundary=p?.boundary,dimensions=p?.dimensions;
  const measured=boundary?polygonArea(boundary):dimensions?dimensions[0]*dimensions[1]:undefined;
  const acres=supplied??(measured&&measured/squareFeet);
  if(!positive(acres))return;
  const conflict=measured&&supplied&&Math.abs(measured/squareFeet-supplied)>Math.max(.005,.04*supplied);
  if(conflict)warnings.push('Lot measurements disagree. Check the boundary and acreage.');
  const area=unionArea(footprint.map(poly=>({poly})));
  const fits=positive(area)&&area<=acres*squareFeet;
  if(!fits)warnings.push('Check the ground footprint against the lot.');
  let placed=p?.placed===true && !conflict && fits;
  if(placed){
    const combined=unionArea([boundary,...footprint].map(poly=>({poly})));
    if(combined==null||combined>measured+.01){
      placed=false;
      warnings.push('The house extends outside the parcel. Check the origin and rotation.');
    }
  }
  return {acres,estimated:estimated(p)||!supplied,source:p?.source??'listing',date:p?.date,
    placementEstimated:!placed||estimated(p),
    footprintSqft:area,coverage:fits&&!conflict?100*area/(acres*squareFeet):undefined,
    boundary:conflict?undefined:boundary,dimensions:conflict?undefined:dimensions,placed,footprint};
}

// This report uses only JSON data. It also works in an offline agent without a GPU.
export function analyzeHouse(house){
  const {model,property={}}=house, warnings=[];
  const levels=[...model.levels].sort((a,b)=>a.z-b.z);
  const entry=levels.find(l=>l.rooms.some(r=>r.id===model.entry));
  const ground=levels.find(l=>property.ground!==undefined&&l.id===property.ground)??
    levels.find(l=>/^(main|ground|entry|first)(\b|-)/i.test(l.id))??entry??levels[0];
  const facts=property.areas??[];
  const find=(scope,level)=>facts.find(f=>f.level===level&&f.scope===scope);
  const floors=levels.map(level=>{
    const {id,name,z}=level;
    const basement=property.basements?property.basements.includes(id):
      /\b(basement|cellar)\b/i.test(id+' '+name)||z<ground.z-4;
    const rooms=level.rooms.filter(r=>roomUse(r,property)!=='void');
    const net=unionArea(rooms);
    const ofUse=use=>unionArea(rooms.filter(r=>roomUse(r,property)===use));
    const garage=ofUse('garage'), living=ofUse('living');
    if(net===null)warnings.push('Too many edges to measure '+id+'.');
    const measured=positive(model.areas?.[id])?{scope:'floor',sqft:model.areas[id],source:'plan',estimated:true}:undefined;
    const reported=find('floor',id)??find('living',id)??measured;
    const finished=find('finished',id),unfinished=find('unfinished',id);
    if(reported?.scope==='floor'&&(finished?.sqft??0)+(unfinished?.sqft??0)>reported.sqft)
      warnings.push('Finished and unfinished areas exceed the floor area on '+id+'.');
    const comparable=reported?.scope==='floor'?net:living;
    if(reported&&comparable!==null&&Math.abs(reported.sqft-comparable)>Math.max(10,.15*reported.sqft))
      warnings.push('Check the model and supplied '+reported.scope+' area on '+id+'.');
    return {id,name,z,ground:level===ground,basement,net,garage,living,
      reported,finished,unfinished,garageFact:find('garage',id),
      sqft:reported?.sqft??living,estimated:!reported||estimated(reported)};
  });
  const footprint=ground.rooms.filter(r=>roomUse(r,property)!=='void').map(r=>r.poly);
  const site=siteInfo(house,footprint,warnings);
  const official=house.blueprint?.officialSqft??model.officialSqft;
  const total=find('aboveGrade')??find('living')??(positive(official)?{scope:'listed',sqft:official,source:'listing'}:undefined);
  const sum=key=>floors.some(f=>f[key]==null)?null:floors.reduce((n,f)=>n+f[key],0);
  return {ground:ground.id,floors,site,net:sum('net'),garage:sum('garage'),garageFact:find('garage'),areas:facts,
    total:total&&{...total,estimated:estimated(total)},warnings};
}

function stairPart(stair,part){
    const {x,y,z,risers,tread,dir,from}=part,rise=stair.rise;
    if(part.landing)return {z,end:z,poly:[[x[0],y[0]],[x[1],y[0]],[x[1],y[1]],[x[0],y[1]]]};
    const [a,b]=x??y,sign=dir[0]==='-'?-1:1;
    const at=(i,t)=>{const v=from+sign*i*tread,u=a+t*(b-a);return x?[u,v]:[v,u];};
    const n=risers-1;
    return {z,end:z+risers*rise,n,at,poly:[at(0,0),at(0,1),at(n,1),at(n,0)]};
}
export function stairShapes(model){
  return (model.stairs??[]).flatMap(stair=>{
    const parts=stair.parts.map(part=>stairPart(stair,part));
    const a=parts[0].z,b=parts.at(-1).end;
    return parts.map(p=>({...p,low:Math.min(a,b),high:Math.max(a,b)}));
  });
}

// Keep the agent response small. Parcel coordinates stay in the local file.
export function geometryReport(house){
  const report=analyzeHouse(house);
  if(report.site){
    const {boundary,footprint,...site}=report.site;
    report.site={...site,boundaryPoints:boundary?.length??0};
  }
  return structuredClone(report);
}

// Use feet and floor openings. Keep the last floor in the middle of a flight.
export function locateFloor(model,stairs,x,y,z,previous){
  let level,room,score=Infinity;
  for(const l of model.levels){
    const gap=Math.abs(l.z-z);
    if(gap>score+.5)continue;
    const r=l.rooms.find(r=>inside(r.poly,x,y)&&!r.floorHoles?.some(h=>inside(h,x,y))&&!r.openToBelow&&!r.void);
    const cost=gap+(r?0:.5);
    if(cost<score){level=l;room=r;score=cost;}
  }
  const stair=stairs.find(s=>z>=Math.min(s.z,s.end)-.05&&z<=Math.max(s.z,s.end)+.05&&inside(s.poly,x,y));
  if(stair&&Math.abs(level.z-z)>.12){
    if(previous&&Math.abs(previous.z-z)<Math.abs(level.z-z)+.65)level=previous;
    return {level,stair};
  }
  return {level,room};
}
