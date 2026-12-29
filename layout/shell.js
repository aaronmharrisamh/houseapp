// A draft contains room edges in plan coordinates. The viewer always gets ordinary V001.
import { FORMAT, VERSION, validateHouse } from '../v001/package.js';
import { inside } from '../v001/house.js';
import { buildWalls } from './walls.js';
import { addStairs } from './stairs.js';

export const defaults = Object.freeze({wall:0.36, ceiling:9, slab:1, floor:'oak', yaw:0});
export const labelLength = 48;
export const validId = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(s);
export const label = id => id.replaceAll('-', ' ').replace(/\b[a-z]/g, s => s.toUpperCase());

export function feet(value) {
  if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 10000) return value;
  if (typeof value === 'string') {
    const m = value.trim().match(/^(-)?(?:(\d+)\s*['′]\s*)?(?:(\d+(?:\.\d+)?)\s*["″])?$/);
    if (m && (m[2] || m[3]) && (!m[2] || !m[3] || +m[3] < 12)) {
      return feet((m[1] ? -1 : 1) * (Number(m[2] || 0) + Number(m[3] || 0) / 12));
    }
  }
  throw Error('Use a number in feet or a size such as 3\'6". Received ' + String(value).slice(0,60));
}

export function bounds(poly) {
  const x=poly.map(p=>p[0]), y=poly.map(p=>p[1]);
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
}

function polygon(points,id) {
  if (!Array.isArray(points) || points.length<3 || points.length>256) throw Error(id+' needs 3 to 256 corners.');
  return points.map(p=>{
    if (!Array.isArray(p) || p.length!==2) throw Error(id+' needs [x,y] corners.');
    return p.map(v=>Math.round(feet(v)*1000)/1000);
  });
}

function makeRoom(r,used) {
  if (!validId(r.id) || r.id==='out' || used.has(r.id)) throw Error('Invalid or duplicate room ID ' + r.id);
  used.add(r.id);
  let points = r.poly;
  if (r.rect) {
    const [x,y,w,d]=r.rect.map(feet);
    if (points || !(w>0 && d>0) || r.rect.length!==4) throw Error(r.id+' needs rect [x,y,width,depth] with positive sizes or a polygon.');
    points=[[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
  }
  const room={id:r.id, name:r.name??label(r.id), poly:polygon(points,r.id), floor:r.floor??defaults.floor};
  for (const k of ['wallMaterial','ceilingMaterial','crown','closed','noCeiling','estimated','evidence','ceilSlope']) {
    if (r[k]!==undefined) room[k]=structuredClone(r[k]);
  }
  if (r.ceilingHeight!==undefined) room.ceilingHeight=feet(r.ceilingHeight);
  for (const k of ['ceilingHoles','floorHoles']) if (r[k]) room[k]=r[k].map(p=>polygon(p,r.id));
  if (r.printed) {
    const [x,y,x2,y2]=bounds(room.poly);
    room.check=r.check?.map(feet)??[x,x2,y,y2];
    if(room.check.length!==4) throw Error(r.id+' needs [x0,x1,y0,y1] for check.');
  }
  if (r.printed) room.printed=r.printed.map(v=>{
    const inches=Math.round(feet(v)*12);
    return Math.floor(inches/12)+"'"+inches%12+'"';
  });
  return room;
}

// A concave room can have its center outside the polygon or in a stair opening.
export function interior(room) {
  const [left,front,right,back]=bounds(room.poly);
  const contains=p=>inside(room.poly,...p) && !room.floorHoles?.some(h=>inside(h,...p));
  const mid=[(left+right)/2,(front+back)/2];
  if (contains(mid)) return mid;
  for (let n=4;n<=32;n*=2) for (let y=1;y<n;y++) for (let x=1;x<n;x++) {
    const p=[left+(right-left)*x/n, front+(back-front)*y/n];
    if (contains(p)) return p;
  }
  throw Error(room.id+' has no floor for a tour stop.');
}

export function shell(draft) {
  const d=draft;
  if (!d || !Array.isArray(d.levels) || !d.levels.length || d.levels.length>32) throw Error('Supply 1 to 32 levels.');
  if (d.units!=null && d.units!=='feet') throw Error('Use feet for coordinates.');
  const roomIds=new Set(), links=[];
  let next=0;
  const levels=d.levels.map((src,i)=>{
    const id=src.id??'level-'+(i+1), z=feet(src.z??next), ceiling=feet(src.ceiling??defaults.ceiling);
    if (!validId(id) || !Array.isArray(src.rooms) || !src.rooms.length || src.rooms.length>256)
      throw Error('Check the ID and rooms of level '+id);
    const rooms=src.rooms.map(r=>makeRoom(r,roomIds));
    if (rooms.reduce((n,r)=>n+r.poly.length,0)>2000) throw Error(id+' has too many corners. Simplify the plan.');
    const level={id,name:src.name??label(id),z,ceiling,top:feet(src.top??z+ceiling+defaults.slab),rooms};
    next=level.top;
    level.walls=buildWalls(level,src,links,feet);
    return level;
  });
  const open=levels.flatMap(l=>l.rooms.filter(r=>!r.closed).map(r=>[l,r]));
  const entry=d.entry??open[0]?.[1].id, startRoom=open.find(([,r])=>r.id===entry);
  if (!startRoom) throw Error('Select an open room for entry. Check '+entry);
  const model={name:d.name??'New house',units:'feet',wallThickness:feet(d.wall??defaults.wall),
    levels,entry,links,stairs:[],outside:structuredClone(d.outside??[]),palette:{}};
  for (const k of ['extraFloors','mirrors','sunCenter','shadowRadius']) if (d[k]!=null) model[k]=structuredClone(d[k]);
  for (const [key,color] of Object.entries(d.palette??{})) {
    if (typeof color==='string' && !/^#[a-f0-9]{6}$/i.test(color)) throw Error('Use #rrggbb for '+key);
    if (!/^[a-zA-Z][\w-]{0,63}$/.test(key)) throw Error('Invalid color name '+key);
    model.palette[key]=typeof color==='string'?parseInt(color.slice(1),16):color;
  }
  const [x,y,u,v]=bounds(levels.flatMap(l=>l.rooms.flatMap(r=>r.poly)));
  const z0=Math.min(...levels.map(l=>l.z)), z1=Math.max(...levels.map(l=>l.top));
  model.sunCenter??=[(x+u)/2,(y+v)/2,(z0+z1)/2];
  // The shadow camera uses the three.js world unit (meters).
  model.shadowRadius??=Math.max(8,Math.hypot(u-x,v-y,z1-z0)*0.18);
  addStairs(model,d.stairs??[],feet);
  model.start=d.start?.map(feet)??[...interior(startRoom[1]),startRoom[0].z,defaults.yaw];
  const stops = [startRoom,...open.filter(v=>v!==startRoom)];
  const tour=d.tour?structuredClone(d.tour):stops.map(([l,r],i)=>({
    title:r.name,text:l.name,at:i?[...interior(r),l.z]:model.start.slice(0,3),yaw:i?0:model.start[3]
  }));
  const pkg={format:FORMAT,schemaVersion:VERSION,id:d.id??'new-house',name:model.name,revision:d.revision??1,
    model,tour,groups:[],views:[],assets:{},settings:{furnished:true}};
  if (d.property !== undefined) pkg.property=structuredClone(d.property);
  if (d.label !== undefined) {
    if (typeof d.label!=='string' || !d.label.trim() || d.label.length>labelLength) throw Error('Use a label of 1 to '+labelLength+' characters.');
    pkg.blueprint={label:d.label.trim()};
  }
  if(d.card!==undefined){
    const {address='',author='',modified=''}=d.card??{};
    if(![address,author,modified].every(value=>typeof value==='string') ||
      address.length>160 || author.length>55 || modified && !/^\d{4}-\d\d-\d\d$/.test(modified))
      throw Error('Check the card address, author and date.');
    pkg.blueprint={...pkg.blueprint,title:pkg.name,address,author,modified};
  }
  return validateHouse(pkg);
}
