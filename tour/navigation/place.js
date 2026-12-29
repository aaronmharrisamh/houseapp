import {Vector3} from 'three';
import {kinds} from '../shared/catalog.js';
import {FOOT} from '../shared/kit.js';
import {editable, restingBounds, showOriginal} from './installed.js';
import {canSupport, isObject, supports} from '../shared/placement.js';
import {apart, boxOf, strip} from './move.js';

const installed = new WeakMap();
export function footprint(item) {
  if (!item.source) return boxOf(item,item.at,item.turn);
  if (installed.has(item)) return installed.get(item);
  // A package stores world-space geometry. Its origin can be a corner.
  const bounds = restingBounds(item);
  const p = bounds.getCenter(new Vector3()).divideScalar(FOOT);
  const s = bounds.getSize(new Vector3()).divideScalar(FOOT);
  const rect = {x:p.x,y:-p.z,w:s.x/2,d:s.z/2,u:[1,0],low:p.y-s.y/2,high:p.y+s.y/2};
  installed.set(item,rect);
  return rect;
}

export function volume(item) {
  const rect = footprint(item);
  if (item.source) return rect;
  const [low,high] = item.shape.box.z.map(v=>v+item.at[2]);
  return {...rect,low,high};
}

function corners(r) {
  return [-1,1].flatMap(i=>[-1,1].map(j=>[r.x+i*r.w*r.u[0]-j*r.d*r.u[1],r.y+i*r.w*r.u[1]+j*r.d*r.u[0]]));
}
const blocked = message => ({message,good:false,conflicts:[]});

// A counter can be part of the fixed house mesh. Such a hit has no
// furniture id. Keep its real contact height separate from the floor.
export function surfaceAt(tour,hit) {
  if (!hit?.feet || hit.door) return null;
  const {walker}=tour, base=hit.item??hit.piece;
  const [x,y,z]=hit.feet;
  const level=walker.house.levelAt((base ? volume(base).low : z)-.1);
  const floor=walker.ground(x,y,level.z+.1);
  const raised=hit.normal?.y>.7 && (base ? canSupport(base.kind) : floor!==null && z>floor+.15);
  return {base,floor,raised};
}

// Mark the contact under a small object, even when the pointer hits
// its shade. The picker can skip both installed pieces and live edits.
export function contactHit(tour,hit) {
  const target=hit?.item??hit?.piece;
  if(!isObject(target?.kind))return hit;
  const {x,y,low}=volume(target);
  const under=tour.picker.below(x,y,low+.06,{skip:new Set([target]),far:.15*FOOT});
  return under?.normal?.y>.7 ? under : {feet:[x,y,low],normal:{y:1,x:0,z:0},item:target.parent};
}

// The preview and the final edit use the same calculation. A hit never
// authorizes removal of a wall, a door or a fixed kitchen installation.
export function planDrop(tour, item, hit, turn=0, skip=new Set()) {
  const {walker,items,packageFurniture=[]} = tour;
  if (!hit?.feet || hit.door || items.hidden) return blocked('Choose a visible floor or a furniture top.');
  const [x,y,z] = hit.feet;
  const {base,floor,raised}=surfaceAt(tour,hit);
  if (floor === null) return blocked('Choose a level floor.');
  const mount = item.kind.on, box = item.shape.box;
  const top = raised && isObject(item.kind) && (!base || supports(base.kind,item.kind));
  if (mount==='table' && base && !top)
    return blocked('Choose a flat top or a clear floor.');
  if (mount==='wall' || mount==='ceiling') {
    if (base || !hit.normal || (mount==='wall' ? Math.abs(hit.normal.y)>.25 : hit.normal.y>-.7))
      return blocked('Choose a '+mount+' for this item.');
    if (mount==='wall') turn=Math.atan2(hit.normal.x,hit.normal.z)*180/Math.PI;
  }
  const surface = top ? z+.002 : floor;
  const at = [x,y,mount==='wall' ? z : (mount==='ceiling' ? z-box.z[1] : surface-box.z[0])];
  const rect = boxOf(item,at,turn);
  if (mount!=='wall') {
    at[0]+=x-rect.x; at[1]+=y-rect.y;
    rect.x=x; rect.y=y;
  }
  const low=at[2]+box.z[0],high=at[2]+box.z[1];
  if (low < floor-.02) return blocked('Choose a higher spot.');
  if (mount==='floor' && base) {
    // A cabinet often backs onto a wall. Keep the bed on this side.
    for(const c of walker.colliders) {
      if(!c.wall || c.off || c.item || c.z1<=low+.02 || c.z0>=high-.02)continue;
      const push=apart(rect,strip(c.a,c.b,c.r,true));
      if(!push || Math.hypot(...push)>Math.max(rect.w,rect.d))continue;
      at[0]+=push[0]; at[1]+=push[1];
      rect.x+=push[0]; rect.y+=push[1];
    }
  }
  if (!top && mount!=='wall' && corners(rect).some(([a,b])=>{
    const f=walker.ground(a,b,floor+.1);
    return f===null || Math.abs(f-floor)>.12;
  })) return blocked('The edges need a level floor.');
  if (top && base) {
    const r=footprint(base);
    // The lamp shade may overhang. Keep its foot on the support.
    if (corners({...rect,w:rect.w*.42,d:rect.d*.42}).some(([a,b])=>
      Math.abs((a-r.x)*r.u[0]+(b-r.y)*r.u[1])>r.w+.01 ||
      Math.abs((b-r.y)*r.u[0]-(a-r.x)*r.u[1])>r.d+.01)) return blocked('Move closer to the center of the top.');
  }
  for (const c of walker.colliders) {
    if (c.off || c.item || c.z1<=low+.02 || c.z0>=high-.02) continue;
    // Walk blockers for fixed cabinetry can extend above the visible top.
    // The wall list from buildStructure has no furniture field.
    if(top && c.furniture===false && c.z0<low && c.z1<=low+.35 &&
        apart({...rect,w:.01,d:.01},strip(c.a,c.b,c.r)))continue;
    const push=apart(rect,strip(c.a,c.b,c.r,c.wall));
    if (push && !(mount==='wall' && c.wall && Math.hypot(...push)<.12))
      return blocked('Keep clear of walls and doors.');
  }
  const conflicts=[];
  for (const other of [...items.list,...packageFurniture]) {
    if (other.removed || other.preview || skip.has(other) || (top && base===other) ||
        other.kind.free || item.kind.free) continue;
    const r=volume(other);
    if (r.high<=low+.015 || r.low>=high-.015 || !apart(rect,r)) continue;
    if (other.source?.attachment || other.source?.door || other.source?.status==='missing')
      return blocked('Keep clear of the fixed item.');
    conflicts.push(other);
    if(conflicts.length>8)return blocked('Too many overlaps. Choose a clearer spot.');
  }
  if(items.family && affected(tour,conflicts).size>8)
    return blocked('Too many overlaps. Choose a clearer spot.');
  return {good:true,at,turn,conflicts,raised:!!top,support:top && base ? base : null};
}

// Paste can share a little space with another movable piece. It never
// uses the replacement list. Keep the best partial fit for a crowded site.
function pasteFit(plan,item) {
  const rect=boxOf(item,plan.at,plan.turn);
  let score=0;
  for (const other of plan.conflicts) {
    const r=volume(other), push=apart(rect,r);
    if(!push)continue;
    const depth=Math.hypot(...push);
    const [nx,ny]=push.map(d=>d/depth);
    const width=b=>2*(Math.abs(nx*b.u[0]+ny*b.u[1])*b.w+Math.abs(ny*b.u[0]-nx*b.u[1])*b.d);
    const fraction=depth/Math.max(.001,Math.min(width(rect),width(r)));
    if (fraction>.55)return Infinity;
    score+=fraction;
  }
  return score;
}

function clearPath(walker,from,to,low,high) {
  if (Math.hypot(from[0]-to[0],from[1]-to[1])<.01)return true;
  const path=strip(from,to,.01,true);
  return !walker.colliders.some(c=>!c.off && !c.item && c.furniture!==false &&
    c.z0<high-.01 && c.z1>low+.02 && apart(path,strip(c.a,c.b,c.r,c.wall)));
}

export function planPaste(tour,item,original,turn=0,prefer=null) {
  if(!original?.feet || original.door || tour.items.hidden)return blocked('Choose a visible surface.');
  const hit=contactHit(tour,original);
  const surface=surfaceAt(tour,hit);
  if(!surface)return blocked('Choose a visible surface.');
  const {base,raised,floor}=surface;
  const [x,y,z]=hit.feet, {walker,picker}=tour;
  if(floor===null)return blocked('Choose a spot above a floor.');
  if(['wall','ceiling'].includes(item.kind.on)) {
    const plan=planDrop(tour,item,hit,turn);
    return plan.conflicts.length ? blocked('Choose a clear mounting spot.') : plan;
  }
  const object=isObject(item.kind);
  const top=object && raised && (!base || supports(base.kind,item.kind));
  const [bottom,high]=item.shape.box.z;
  // A small adjustment is better than moving to the opposite end of a room.
  const steps=object ? [0,.12,.28,.5,.7,.95,1.25,1.8,2.5] : [0,.25,.55,1,1.6,2.4,3.3,4.5];
  // Try the exact point first. For equal distances, start on the
  // visible side of the pointer and work outwards in 30 degree steps.
  const first=prefer ? Math.round(Math.atan2(prefer[1],prefer[0])*6/Math.PI) : 0;
  for(const onTop of top ? [true,false] : [false]) {
    let best,least=Infinity;
    const height=onTop ? z : floor;
    for(const radius of steps) {
      const count=radius ? 12 : 1;
      for(let i=0;i<count;i++) {
        const offset=i%2 ? (i+1)/2 : -i/2;
        const angle=(first+offset)*Math.PI/6;
        const u=x+radius*Math.cos(angle),v=y+radius*Math.sin(angle);
        if (!clearPath(walker,[x,y],[u,v],height,height+high-bottom))continue;
        let site={feet:[u,v,floor],normal:{y:1}};
        if(onTop) {
          // Probe the same top, not air past its edge or another shelf.
          site=radius ? picker.below(u,v,z+.10,{far:.20*FOOT}) : hit;
          if(!site || site.door || !(site.normal?.y>.7) || Math.abs(site.feet[2]-z)>.09 ||
              (site.item??site.piece)!==base)continue;
        }
        const plan=planDrop(tour,item,site,turn);
        if(!plan.good || plan.raised!==onTop || Math.abs(plan.at[2]+bottom-height)>.12)continue;
        const fit=pasteFit(plan,item);
        if(!Number.isFinite(fit))continue;
        const candidate={...plan,overlaps:plan.conflicts,conflicts:[]};
        if(!plan.conflicts.length)return candidate;
        const score=fit+radius*.035;
        if(score<least){least=score;best=candidate;}
      }
    }
    if(best)return best;
  }
  return blocked('Choose a spot with more room or a wider top.');
}

export function duplicateSpot(tour,item,source,turn) {
  const r=volume(source), box=boxOf(item,[0,0,0],turn);
  if (['wall','ceiling'].includes(item.kind.on)) return null;
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const u=dx*(r.w+box.w+.12),v=dy*(r.d+box.d+.12);
    const x=r.x+u*r.u[0]-v*r.u[1],y=r.y+u*r.u[1]+v*r.u[0];
    const hit=tour.picker.below(x,y,r.low+.08);
    if (!hit || Math.abs(hit.z-r.low)>.15) continue;
    const plan=planDrop(tour,item,hit,turn);
    if (!plan.good || plan.conflicts.length || Math.abs(plan.at[2]+item.shape.box.z[0]-r.low)>.15) continue;
    // Reject a jump across a thin wall even if the destination is clear.
    const path=strip([r.x,r.y],[x,y],.02,true);
    if (!tour.walker.colliders.some(c=>!c.item && !c.off && c.z0<r.high && c.z1>r.low+.01 &&
        apart(path,strip(c.a,c.b,c.r,c.wall)))) return plan;
  }
  return null;
}

// Convert the installed support only on acceptance. A preview never
// changes the package, the pick tree or the list used for export.
export function activate(tour, piece) {
  if (!piece.source) return piece;
  const spec=editable(tour,piece);
  if (!spec) throw Error('This piece has no editable shape.');
  const item=tour.items.add(spec,true);
  tour.items.free(item);
  showOriginal(piece,true,true);
  tour.items.linkParents();
  return item;
}

export function affected(tour, conflicts) {
  const all=new Set();
  for (const item of conflicts) {
    if (item.source) all.add(item);
    else for (const part of tour.items.family(item)) all.add(part);
  }
  return all;
}

export function erase(tour, victims) {
  for (const item of victims) {
    tour.effects?.remove(item);
    if (item.source) showOriginal(item,true,true);
    else tour.items.remove(item,true);
  }
  tour.ui.choose(null);
  tour.ui.clearAction();
  tour.items.changed();
}

export function acceptDrop(tour,spec,plan) {
  const {items,history}=tour;
  if (!plan?.good || history.busy || items.hidden || tour.mover.hold) return;
  const victims=affected(tour,plan.conflicts);
  const placement=kinds.get(spec.kind)?.placement;
  if(placement) {
    const original=tour.packageFurniture.find(piece=>piece.placement===placement);
    const pack=[...tour.packageFurniture,...items.list].filter(p=>
      (p.placement || p.kind.placement) && !p.removed && !p.preview && !victims.has(p));
    const count=p=>tour.furnitureActions?.get(p.group)?.length??0;
    const actions=pack.reduce((n,p)=>n+count(p),count(original));
    if(pack.length>=256 || actions>256) {
      tour.ui.message('A house can have up to 256 custom pieces and 256 actions.',true);
      return;
    }
  }
  // A support in the package must move with its new children.
  if (plan.support?.source) activate(tour,plan.support);
  const added=items.add({...spec,at:plan.at,turn:plan.turn});
  if (!added) return;
  if (victims.size) erase(tour,victims);
  items.linkParents();
  tour.ui.choose(added);
  history.record();
  tour.effects?.drop(added);
  return added;
}
