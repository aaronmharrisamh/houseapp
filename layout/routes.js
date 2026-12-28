import { inside, prepareHouse, wallLine } from '../v001/house.js';
import { RADIUS, Walker } from '../v001/walk.js';
import { movingDoorPlan, addThresholds } from './door-sites.js';
import { addSillColliders } from './walls.js';

// A verification walk has a fixed set of obstacles. Cache the candidates near
// each six-foot cell, preserving their original order and the exact body test.
// The live tour uses Walker directly because a user can move its furniture.
class CheckWalker extends Walker {
  cells = new Map();
  references = 0;
  touch(x,y,z){
    const left=Math.floor(x/6)*6, front=Math.floor(y/6)*6;
    const key=left+','+front;
    let nearby=this.cells.get(key);
    if(!nearby){
      if(this.cells.size>=4096 || this.references>100000)return super.touch(x,y,z);
      nearby=this.colliders.filter(({a,b,r,off})=>{
        const pad=r+RADIUS;
        return !off && Math.max(a[0],b[0])+pad>=left && Math.min(a[0],b[0])-pad<=left+6 &&
          Math.max(a[1],b[1])+pad>=front && Math.min(a[1],b[1])-pad<=front+6;
      });
      this.references+=nearby.length;
      this.cells.set(key,nearby);
    }
    return super.touch(x,y,z,nearby);
  }
}

// Keep the wall spans identical to V001 structure.js without allocating a mesh.
// routes.mjs compares them with the spans the renderer actually produces.
export function makeWalker(data, furnished = true, { movingDoors = false } = {}) {
  const house = prepareHouse(data), blocks = [];
  const {levels, doorways} = movingDoors ? movingDoorPlan(house) : house;
  for (const level of levels) for (const wall of level.walls) {
    if (wall.passable) continue;
    const line = wallLine(wall);
    const [bottom, a, b = a] = wall.z ?? [level.z, wall.kind === 'rail' ? level.z + 3 : level.top];
    const span = (from, to, z0) => {
      if (to - from > .01) blocks.push({ a:line.at(from), b:line.at(to), z0, z1:Math.min(a,b), r:house.wallThickness / 2 });
    };
    let start = 0;
    for (const o of line.openings.sort((x,y) => x.from - y.from)) {
      if (o.k !== 'opening' && !(o.k === 'door' && (o.auto || o.open))) continue;
      span(start, o.from, bottom);
      span(o.from, o.to, level.z + o.head);
      start = o.to;
    }
    span(start, line.length, bottom);
  }
  addSillColliders({ ...house, levels }, blocks);
  for (const group of data.groups) {
    const furniture = group.kind === 'furniture' || group.kind === 'decoration';
    for (const b of group.blocks) blocks.push({ ...b, itemId:group.name, furniture, off:furniture && !furnished });
  }
  const walker = new CheckWalker(house, blocks);
  if (movingDoors) {
    for (const room of house.rooms) if (room.closed && room.closet)
      walker.floors.push({poly:room.poly, holes:room.floorHoles, z:room.level.z});
    addThresholds(walker, doorways);
  }
  return walker;
}

// Probe the failed position or entrances to the target with the same body as
// the walk. Bound the work and never retry the search once per furniture item.
function clearance(walker, room, point) {
  const probe = new Walker(walker.house, []);
  const near = (x,y,z) => {
    let depth=0, item;
    for (const block of walker.colliders) {
      if (!block.itemId || block.off) continue;
      probe.colliders[0]=block;
      const hit=probe.touch(x,y,z);
      if (hit && hit.deep > depth) { depth=hit.deep; item=block.itemId; }
    }
    return item ? ' Check clearance near '+item+'.' : '';
  };
  if (point) return near(...point);
  let remaining=12;
  for (const wall of room.level.walls) {
    if (!wall.open?.length || wall.passable) continue;
    const line=wallLine(wall), [dx,dy]=line.normal;
    for (const gap of line.openings) {
      if (!(gap.k==='opening' || gap.k==='door' && (gap.open || gap.auto)) || gap.sill>.84 || gap.head<5.6) continue;
      const [x,y]=line.at((gap.from+gap.to)/2);
      if (![.25,-.25].some(n=>inside(room.poly,x+dx*n,y+dy*n))) continue;
      for (const n of [0,-.85,.85]) {
        const hint=near(x+dx*n,y+dy*n,room.level.z);
        if (hint) return hint;
      }
      if (!--remaining) return '';
    }
  }
  return '';
}

function visit(data, furnished) {
  const walker = makeWalker(data, furnished), { house } = walker;
  const [x,y,z] = house.start, faults = [], visited = new Set();
  let distance = 0;
  if (!walker.free(x,y,z) || house.roomAt(house.levelAt(z), x, y)?.id !== house.entry)
    return { rooms:0, feet:0, faults:['The start in ' + house.entry + ' is blocked or outside the entrance room.'+clearance(walker,null,[x,y,z])] };
  visited.add(house.entry);
  const rooms = house.rooms.filter(r => !r.closed);
  const order = house.walkOrder ?? [...rooms.map(r => r.id), house.entry];
  for (const id of order) {
    const room = house.room(id);
    if (!room || room.closed) { faults.push(id + ': the route needs an open room.'); continue; }
    const center = room.poly.reduce(([a,b], [u,v]) => [a+u, b+v], [0,0]).map(n => n / room.poly.length);
    const place = walker.freeNear(...center, room.level.z, 12, room);
    if (!place) { faults.push(id + ': no clear place to stand.'+clearance(walker,room,[...center,room.level.z])); continue; }
    const from = [walker.x,walker.y,walker.z];
    const path = walker.route(from, place);
    if (!path) {
      const hint = clearance(walker,room);
      faults.push(id + ': no route.' + (hint || ' Check doors, stairs and obstacles.'));
      continue;
    }
    // The grid can propose a cut across a corner. Walk the route with the real body.
    // Follow A's steering loop. Re-aim after each step when the body slides at a corner.
    for (const [u,v] of path) for (let i=0;i<4000;i++) {
      const dx=u-walker.x, dy=v-walker.y, d=Math.hypot(dx,dy);
      if (d<=.1) break;
      const pace=Math.min(.12,d);
      const moved=walker.move(dx*pace/d,dy*pace/d);
      distance+=moved;
      if (moved<.002) break;
    }
    if (house.roomAt(house.levelAt(walker.z), walker.x, walker.y)?.id !== id ||
        Math.hypot(walker.x - place[0], walker.y - place[1], walker.z - place[2]) > .25) {
      faults.push(id + ': the walk stopped before the target.'+clearance(walker,room));
      walker.place(...from);
    } else visited.add(id);
  }
  for (const r of rooms) if (!order.includes(r.id)) faults.push(r.id + ': missing from the walk order.');
  return { rooms:visited.size, feet:Math.round(distance), faults };
}

export function walkHouse(data) {
  const furnished = visit(data, true), empty = visit(data, false);
  return { ok:!furnished.faults.length && !empty.faults.length, furnished, empty };
}
