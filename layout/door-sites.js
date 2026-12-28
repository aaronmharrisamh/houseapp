import { wallLine } from '../v001/house.js';

// Studio's scare preview and the tour need the same wall cuts. A regular
// V001 walk still checks the fixed panels in the original package.
export function movingDoorPlan(house) {
  // Remove only the fixed door panels from the drawing copy. Keep the
  // original openings for the plan, the walk, photos and subsequent saves.
  const doorways = [];
  function drawWall(level, wall) {
    if (wall.kind || !wall.open?.length) return wall;
    const line = wallLine(wall);
    const open = line.openings.map(o => {
      if (o.k !== 'door') return o;
      const into = o.into === '+y' || o.into === '-x' ? 1 : -1;
      const opening = { ...o, exterior: wall.ext, z0: level.z + o.sill, z1: level.z + o.head };
      doorways.push({ wall: wall.id, level, line, o: opening, into, t: house.wallThickness });
      // V001 generates a solid collider for a locked doorway.
      return { ...o, k: o.note ? 'locked' : 'opening', auto: false };
    });
    return { ...wall, open };
  }
  const levels = house.levels.map(level => ({ ...level, walls: level.walls.map(wall => drawWall(level, wall)) }));
  return { levels, doorways };
}

// A porch can start at the outer face of the wall while the room's floor
// ends on its centerline. Cover only the threshold so there is no gap.
function threshold({ line, o, t }) {
  const [nx, ny] = line.normal;
  const edge = (s, sign) => {
    const [x, y] = line.at(s), offset = sign * (t / 2 + 0.01);
    return [x + nx * offset, y + ny * offset];
  };
  return { z: o.z0, poly: [edge(o.from, 1), edge(o.to, 1), edge(o.to, -1), edge(o.from, -1)] };
}

export function addThresholds(walker, doorways) {
  for (const way of doorways) if (!way.o.note && !way.o.sill) walker.floors.push(threshold(way));
}

// The Studio plan and the live tour use the same floor coordinates in feet.
// A side is relative to the closed leaf. Changing the hinge reverses both axes.
export function doorLine(door) {
  const angle = door.leaves[0].closed * Math.PI / 180, x = Math.cos(angle), y = Math.sin(angle);
  return {m:door.middle, u:[x,y], n:[-y,x], half:door.leaves.reduce((s,l)=>s+l.width,0)/2};
}

export function crossesDoor([x,y,z], [endX,endY], door) {
  if (Math.abs(door.z-z)>1) return false;
  const {m,u,n,half}=doorLine(door);
  const a=(x-m[0])*n[0]+(y-m[1])*n[1], b=(endX-m[0])*n[0]+(endY-m[1])*n[1];
  if (a*b>0 || a===b) return false;
  const t=a/(a-b);
  return Math.abs((x+(endX-x)*t-m[0])*u[0]+(y+(endY-y)*t-m[1])*u[1]) < half+.2;
}

// A package can have several exterior doors, or an interior-only escape
// point. Prefer a marked entrance, then the entry room and the start position.
export function entranceDoor(doors, house) {
  const [x, y, z] = house.start ?? [0, 0, 0];
  const rank = d => [
    /(?:^|[-_ ])(?:front-door|main-entry|entrance|entry-door)(?:$|[-_ ])/i.test(d.openingId || d.id) ? 0 : 1,
    d.rooms?.includes(house.entry) ? 0 : 1,
    Math.abs(z - d.z), Math.hypot(x - d.middle[0], y - d.middle[1])
  ];
  const options = doors.filter(d => !d.locked && (d.exterior ?? d.outside));
  return options.sort((a, b) => {
    const left = rank(a), right = rank(b);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return left[i] - right[i];
    return 0;
  })[0];
}

// Exclude decorative doors with no approach on either side. Movable items
// do not permanently exclude a door. Check the actual furniture at reveal.
export function hasApproach(walker, door, connected) {
  const {m,n,u,half}=doorLine(door);
  const tried=new Set();
  for (const d of [1,-1,2,-2,3,-3]) for (const offset of [0,half/2,-half/2]) {
    const x=m[0]+d*n[0]+offset*u[0], y=m[1]+d*n[1]+offset*u[1];
    const z=walker.ground(x,y,door.z);
    if (z===null || Math.abs(z-door.z)>1 || walker.touch(x,y,z,true)) continue;
    if (!connected || door.rooms?.some(room=>connected.has(room))) return true;
    // Imported plans may omit room links. Test a walk from the start on
    // each side before excluding an apparently detached part of the plan.
    if (tried.has(Math.sign(d))) continue;
    tried.add(Math.sign(d));
    const start=walker.house.start.slice(0,3);
    if (walker.straight(start,[x,y,z],true) || walker.route(start,[x,y,z],60000,true)) return true;
  }
  return false;
}

// Keep the path from the opening clear, even when the visitor can walk
// through furniture. Never use a position past a second doorway.
function positionChecks(walker, doors, door, side) {
  const {m,n}=doorLine(door), start=[...m,door.z];
  const beyond=doors.filter(other=>other!==door && Math.abs(other.z-door.z)<=1);
  function site(x,y) {
    const dx=x-m[0], dy=y-m[1];
    if ((dx*n[0]+dy*n[1])*side < .4 || Math.hypot(dx,dy)>20) return null;
    const z=walker.ground(x,y,door.z+.3);
    if (z===null || Math.abs(z-door.z)>.2 || walker.touch(x,y,z)) return null;
    const point=[x,y,z];
    if (!walker.straight(start,point,false) || beyond.some(other=>crossesDoor(start,point,other))) return null;
    return point;
  }
  const at=depth=>site(m[0]+n[0]*side*depth,m[1]+n[1]*side*depth);
  return {site,at};
}

export function doorSites(walker, doors, door, side) {
  const {site,at}=positionChecks(walker,doors,door,side);
  const custom=(door.scarePoints??[]).map(([x,y])=>site(x,y));
  // Search toward the threshold. A narrow closet gets the same checks.
  let automatic=null;
  for (let depth=7.5;depth>=.5 && !automatic;depth-=.5) automatic=at(depth);
  return {custom,automatic,near:automatic && at(1.5)};
}

// Only check the two frame positions when the player faces a fallback.
// Test current obstacles, including furniture that the player can cross.
export function frameSite(walker, doors, door, approach) {
  const {at}=positionChecks(walker,doors,door,approach);
  return at(.75) ?? at(1.5);
}
