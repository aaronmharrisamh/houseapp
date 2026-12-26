import { inside } from '../v001/house.js';

const sides = ['front','right','back','left'];
const eps = 1e-7;
const cross = ([x,y],[u,v],[a,b]) => (u-x)*(b-y) - (v-y)*(a-x);
const next = (poly,i) => poly[(i+1)%poly.length];

// Include touching edges. Each hole must be distinct and strictly inside its room.
function touches(a,b,c,d) {
  for (const k of [0,1]) if (Math.max(a[k],b[k]) < Math.min(c[k],d[k])-eps ||
    Math.max(c[k],d[k]) < Math.min(a[k],b[k])-eps) return false;
  return cross(a,b,c)*cross(a,b,d) <= 0 && cross(c,d,a)*cross(c,d,b) <= 0;
}
const meet = (p,q) => p.some((a,i) => q.some((b,j) => touches(a,next(p,i),b,next(q,j))));

function stairVoid(points,cut,lip,feet,fail) {
  if (points === undefined) return cut;
  if (!Array.isArray(points) || points.length<3 || points.length>256) fail('Use 3 to 256 corners for void.');
  const poly = points.map(p => {
    if (!Array.isArray(p) || p.length!==2) fail('Use [x,y] corners for void.');
    return p.map(feet);
  });
  for (const [i,a] of poly.entries()) {
    const b=next(poly,i), c=next(poly,i+1);
    if (Math.hypot(a[0]-b[0],a[1]-b[1]) < eps ||
      (Math.abs(cross(a,b,c))<eps && (a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>0))
      fail('Remove duplicate or reversed edges in void.');
    for (let j=i+2;j<poly.length;j++) {
      if (i===0 && j===poly.length-1) continue;
      if (touches(a,b,poly[j],next(poly,j))) fail('Order the void corners without crossing edges.');
    }
  }
  // A larger opening may share edges with the flight. Check just inside it so a
  // notch crossing the treads fails even if all four corners appear to fit.
  const inner = cut.map(([x,y],i) => [x+(i===0||i===3 ? eps : -eps),y+(i<2 ? eps : -eps)]);
  if (!inside(poly,...inner[0]) || meet(poly,inner)) fail('Include the full stair flight in void.');
  const axis=lip%2, other=1-axis, edge=cut[lip][other];
  const from=cut[0][axis], to=cut[2][axis];
  let flush=0;
  for (const [i,a] of poly.entries()) {
    const b=next(poly,i);
    if (Math.abs(a[other]-edge)<eps && Math.abs(b[other]-edge)<eps)
      flush+=Math.max(0,Math.min(to,Math.max(a[axis],b[axis]))-Math.max(from,Math.min(a[axis],b[axis])));
  }
  if (flush<to-from-eps) fail('End void flush with the '+sides[lip]+' landing edge.');
  return poly;
}

function guardOptions(guards={},lip,feet,fail) {
  if (!guards || typeof guards!=='object' || Array.isArray(guards)) fail('Use a guards object keyed by side.');
  const options = {};
  for (const [key,guard] of Object.entries(guards)) {
    if (!sides.includes(key)) fail('Use front, right, back or left in guards.');
    if (key===sides[lip]) fail('Leave the '+key+' landing edge open.');
    if (!guard || typeof guard!=='object' || Array.isArray(guard) ||
      Object.keys(guard).some(k=>k!=='kind' && k!=='z') ||
      (guard.kind!==undefined && !['rail','wall'].includes(guard.kind)))
      fail('Use kind rail or wall and optional z on the '+key+' guard.');
    // V001 draws walls without a kind. A rail is a collision boundary for a separately modeled railing.
    const option = options[key] = guard.kind==='rail' ? {kind:'rail'} : {};
    if (guard.z===undefined) continue;
    if (!Array.isArray(guard.z) || ![2,3].includes(guard.z.length))
      fail('Use [bottom,top] or [bottom,topA,topB] on the '+key+' guard.');
    option.z=guard.z.map(feet);
    if (option.z.slice(1).some(top=>top<=option.z[0])) fail('Keep the '+key+' guard top above its bottom.');
  }
  return options;
}

// "at" is the middle of the first riser. The upper floor supplies the last tread.
export function addStairs(model, specs = [], feet) {
  if (!Array.isArray(specs) || specs.length > 64) throw new Error('Use a list of up to 64 stairs.');
  const rooms = new Map(model.levels.flatMap(level => level.rooms.map(room => [room.id, { level, room }])));
  for (const [i, spec] of specs.entries()) {
    const { id = 'stairs-' + (i + 1), between, at, dir, width = 3.5, tread = 0.85 } = spec ?? {};
    const fail = message => { throw new Error('Stair ' + id + ': ' + message); };
    const length = value => {
      try { return feet(value); } catch (error) { fail(error.message); }
    };
    if (typeof id !== 'string' || !id.trim() || model.stairs.some(s => s.id === id)) fail('Give each stair a unique ID.');
    if (!Array.isArray(between) || between.length !== 2) fail('Give the lower and upper room IDs in between.');
    const [low, high] = between.map(key => rooms.get(key));
    if (!low || !high || low.room.closed || high.room.closed || low.level.z >= high.level.z)
      fail('Use two open rooms, lower room first.');
    if (!Array.isArray(at) || at.length !== 2 || !['+x', '-x', '+y', '-y'].includes(dir))
      fail('Give at as [x, y] and dir as +x, -x, +y or -y.');
    const height = high.level.z - low.level.z;
    const risers = spec.risers ?? Math.ceil(height / 0.625);
    const w = length(width), step = length(tread);
    if (!Number.isInteger(risers) || risers < 2 || risers > 79 || !(w > 0) || !(step > 0))
      fail('Use 2 to 79 risers and positive width and tread.');
    const alongX = dir[1] === 'x', from = length(at[alongX ? 0 : 1]), center = length(at[alongX ? 1 : 0]);
    const end = from + (dir[0] === '+' ? 1 : -1) * (risers - 1) * step;
    const run = [Math.min(from, end), Math.max(from, end)], span = [center - w / 2, center + w / 2];
    const [[x0, x1], [y0, y1]] = alongX ? [run, span] : [span, run];
    const cut = [[x0,y0], [x1,y0], [x1,y1], [x0,y1]];
    const lip = alongX ? (dir === '+x' ? 1 : 3) : (dir === '+y' ? 2 : 0);
    const opening = stairVoid(spec.void,cut,lip,length,fail);
    const guards = guardOptions(spec.guards,lip,length,fail);
    for (const [room, key] of [[low.room, 'ceilingHoles'], [high.room, 'floorHoles']]) {
      const boundary = key === 'ceilingHoles' ? room.ceilPoly ?? room.poly : room.poly;
      if (!inside(boundary, ...opening[0]) || meet(boundary, opening))
        fail('Keep the full opening inside room ' + room.id + '.');
      if (room[key]?.some(hole => meet(hole,opening) || inside(hole,...opening[0]) || inside(opening,...hole[0])))
        fail('The opening overlaps another opening in ' + room.id + '.');
    }
    (low.room.ceilingHoles ??= []).push(opening);
    (high.room.floorHoles ??= []).push(opening);
    // Guard the three closed edges. Otherwise a route can enter the flight sideways.
    const base = Math.min(high.level.z, low.level.z + (low.room.ceilingHeight ?? low.level.ceiling));
    for (let side = 0; side < 4; side++) {
      if (side === lip) continue;
      const [a,b] = side < 2 ? [cut[side],cut[side+1]] : [cut[(side+1)%4],cut[side]];
      high.level.walls.push({ id: 'guard-' + (i+1) + '-' + side, a, b, z: [base,high.level.z+3], ...guards[sides[side]] });
    }
    const part = { z: low.level.z, dir, from, [alongX ? 'y' : 'x']: span, risers, tread: step };
    model.stairs.push({ id, rise: height / risers, parts: [part] });
    model.links.push([...between]);
  }
}
