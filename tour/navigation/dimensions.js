import { inside } from '../shared/house.js';

// Room boundaries use wall centers. Shorten each span only where it
// actually ends on a wall, including when that wall runs at an angle.
function inset(room,thickness,x,y,axis) {
  for (const {a,b,kind} of room.level.walls) {
    if (kind) continue;
    const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx,dy);
    if (Math.abs((x-a[0])*dy-(y-a[1])*dx) > l*.001) continue;
    const along = (x-a[0])*dx+(y-a[1])*dy;
    if (along<0 || along>l*l) continue;
    const normal = Math.abs(axis ? dx : dy);
    if (normal>.001) return thickness*l/(2*normal);
  }
  return 0;
}

// Test a line in each band between corners. Pair the edge crossings so
// that a dimension never bridges the outside of an L-shaped room.
function span(room,t,axis) {
  const across = 1-axis, {poly} = room;
  const levels = [...new Set(poly.map(p=>p[across]))].sort((a,b)=>a-b);
  const target = levels[0]+(levels.at(-1)-levels[0])*(axis ? .42 : .68);
  let best;
  for (let i=1; i<levels.length; i++) {
    const mid = (levels[i-1]+levels[i])/2;
    const k = target>levels[i-1]+t && target<levels[i]-t ? target : mid;
    const point = u => axis ? [k,u] : [u,k];
    const cuts = [];
    for (let j=0; j<poly.length; j++) {
      const a = poly[j], b = poly[(j+1)%poly.length];
      if (a[across]>k !== b[across]>k)
        cuts.push(a[axis]+(k-a[across])*(b[axis]-a[axis])/(b[across]-a[across]));
    }
    cuts.sort((a,b)=>a-b);
    for (let j=1; j<cuts.length; j+=2) {
      const a = cuts[j-1]+inset(room,t,...point(cuts[j-1]),axis);
      const b = cuts[j]-inset(room,t,...point(cuts[j]),axis);
      const length = b-a, offset = Math.abs(k-target);
      if (length>0 && (!best || length>best.length+.001 ||
        Math.abs(length-best.length)<.001 && offset<best.offset))
        best = {a:point(a),b:point(b),length,offset};
    }
  }
  return best;
}

export function dimensions(room,t=0) {
  const width = span(room,t,0), depth = span(room,t,1);
  if (!width || !depth) return;
  const {z,ceiling} = room.level;
  const base = room.ceilingHeight ?? ceiling;
  const near = [width,depth].flatMap(({a,b}) => [.62,.4,.8,.2].map(f=>a.map((v,i)=>v+(b[i]-v)*f)))
    .find(p => ![...room.floorHoles ?? [],...room.ceilingHoles ?? []].some(poly=>inside(poly,...p)));
  let height = base;
  if (near) {
    const [x,y] = near, slope = room.ceilSlope;
    if (slope && x>=slope.x[0] && x<=slope.x[1] && y>=slope.y[0] && y<=slope.y[1] && slope.y[1]>slope.y[0])
      height = slope.z[0]+(slope.z[1]-slope.z[0])*(y-slope.y[0])/(slope.y[1]-slope.y[0])-z;
    for (const part of room.ceilMore ?? []) if (inside(part.poly,x,y)) height = part.height;
  }
  const lines = [
    ['Width', [...width.a,z+height*.42],[...width.b,z+height*.42]],
    ['Depth', [...depth.a,z+height*.28],[...depth.b,z+height*.28]]
  ];
  if (!room.noCeiling && near) lines.push(['Height',[...near,z],[...near,z+height]]);
  return {width:width.length,depth:depth.length,height:room.noCeiling || !near ? null : height,lines};
}

function area(poly) {
  return Math.abs(poly.reduce((sum,[x,y],i) => {
    const [u,v] = poly[(i+1)%poly.length];
    return sum + x*v-y*u;
  },0))/2;
}

// The floor includes partial squares along the edges. Do not estimate the
// area by counting the printed numbers. Floor holes can have either winding.
export function footprint(room) {
  const xs = room.poly.map(p=>p[0]), ys = room.poly.map(p=>p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(...xs)-x, h = Math.max(...ys)-y;
  const holes = room.floorHoles ?? [];
  return {x,y,w,h,area:Math.max(0,area(room.poly)-holes.reduce((a,p)=>a+area(p),0)),
    contains:(x,y)=>inside(room.poly,x,y) && !holes.some(p=>inside(p,x,y))};
}
