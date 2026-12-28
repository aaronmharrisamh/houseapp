// Ordinary clues suggest unchecked doors. A missed reveal can send the
// player back to a checked door. Neither path changes the random draw.
import { RouteSearch } from '../navigation/walk.js';
import { doorLine, doorSites, frameSite, crossesDoor } from '../../layout/door-sites.js';

const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const threshold = door => [...door.middle,door.z];

export function destinations(house, search, previous = null) {
  const entry = search.entrance ? threshold(search.entrance) : house.start;
  const options = [];
  for (const door of search.unvisited) {
    if (door.locked || door===search.entrance || door===previous) continue;
    const level = house.levelAt(door.z);
    const labels = [level.id,level.name,door.openingId,...door.rooms.map(id=>house.room(id)?.name)].join(' ');
    if (previous) {
      const above = door.z > previous.z+4;
      const closet = door.closet || /\b(closet|wardrobe)\b/i.test(labels.replaceAll('_',' '));
      const priority = (above ? 2 : 0) + (closet ? 1 : 0);
      const kind = closet ? (above ? 'upperCloset' : 'closet') : above ? 'above' : 'return';
      options.push({door,kind,priority,range:distance(threshold(previous),threshold(door))});
      continue;
    }
    const basement = /\b(basement|cellar|lower level)\b/i.test(labels.replaceAll('_',' '));
    const below = door.z < entry[2]-4;
    const priority = basement ? 2 : below ? 1 : 0;
    const kind = basement ? 'basement' : below ? 'below' : 'far';
    options.push({door,kind,priority,range:distance(entry,threshold(door))});
  }
  return options.sort((a,b)=>b.priority-a.priority || b.range-a.range);
}

// Try all reachable far-side sites before using a doorway on the player's
// side. Check the nearest choices first and stop computing sites on success.
export function* recoveryChoices(walker, doors, search) {
  const from=[walker.x,walker.y,walker.z];
  const candidates=[...search.eligible.keys()].filter(d=>!d.locked);
  candidates.sort((a,b)=>distance(from,threshold(a))-distance(from,threshold(b)));
  for (const kind of ['retry','frame']) for (const door of candidates) {
    const {m,n}=doorLine(door);
    const side=(from[0]-m[0])*n[0]+(from[1]-m[1])*n[1]>=0 ? 1 : -1;
    for (const approach of [side,-side]) {
      if (kind==='retry') {
        if (search.misses.get(door)?.has(-approach)) continue;
        const sites=doorSites(walker,doors,door,-approach);
        if (!sites.automatic && !sites.custom.some(Boolean)) continue;
      } else {
        if (search.blockedFrames.get(door)?.has(approach)) continue;
        if (!frameSite(walker,doors,door,approach)) continue;
      }
      yield {door,kind,approach};
    }
  }
}

// Use a separate route worker. A hint must never cancel a walk that the
// player requested. Try both sides, starting on the side nearest the player.
export async function findClue(walker, routes, choices, current) {
  const from = [walker.x,walker.y,walker.z];
  for (const choice of choices) {
    const {door} = choice, {m,n,u,half} = doorLine(door);
    const side = (from[0]-m[0])*n[0]+(from[1]-m[1])*n[1] >= 0 ? 1 : -1;
    for (const sign of choice.approach ? [choice.approach] : [side,-side]) {
      let goal;
      for (const depth of choice.kind==='frame' ? [3.5,3,2.5,2] : [1.6,1,2.5]) {
        for (const offset of [0,half/2,-half/2]) {
          const x=m[0]+sign*depth*n[0]+u[0]*offset, y=m[1]+sign*depth*n[1]+u[1]*offset;
          const z=walker.ground(x,y,door.z);
          if (z===null || Math.abs(z-door.z)>1 || walker.touch(x,y,z,walker.ghost)) continue;
          if (!walker.straight([x,y,z],threshold(door))) continue;
          goal=[x,y,z];
          break;
        }
        if (goal) break;
      }
      if (!goal) continue;
      const path = walker.straight(from,goal) ? [from,goal] : (await routes.search(walker,from,goal))?.path;
      if (!current()) return null;
      if (path?.length) {
        // Keep the final approach on its tested side of a recovery door.
        const steps=path.slice(1);
        if (!choice.approach) steps.push(threshold(door));
        return {...choice, path:steps, anchor:from};
      }
    }
  }
  return null;
}

// Reuse the route until the visitor takes a different path. End the glow
// on the near side of a closed leaf, including doors on the way to a clue.
export function guidance(walker, clue, doors) {
  const from=[walker.x,walker.y,walker.z], {path}=clue;
  while (path.length>1 && (distance(from,path[0])<.4 || walker.straight(from,path[1]))) path.shift();
  if (!path.length || !walker.straight(from,path[0])) return null;
  const final=path.length===1 && !!clue.approach && distance(from,path[0])<1.25;
  const to=final ? threshold(clue.door) : path[0], span=distance(from,to);
  if (span<.08) return null;
  let stop=1;
  for (const door of doors) {
    if (door.part>.65 || !crossesDoor(from,to,door)) continue;
    const {m,n}=doorLine(door);
    const t=((m[0]-from[0])*n[0]+(m[1]-from[1])*n[1]) /
      ((to[0]-from[0])*n[0]+(to[1]-from[1])*n[1]);
    if (t>.001) stop=Math.min(stop,t);
  }
  const at=Math.max(0,Math.min(7,span*stop-.48))/span;
  const point=from.map((v,i)=>v+(to[i]-v)*at);
  const yaw=Math.atan2(to[0]-from[0],to[1]-from[1])*180/Math.PI;
  return {point,yaw,near:clue.approach ? final : distance(from,threshold(clue.door))<4 && path.length===1};
}

const messages = {
  basement:'A door shut in the basement.',
  below:'A door shut downstairs.',
  far:'A door shut across the house.',
  upperCloset:'The upstairs closet is rattling.',
  closet:'Something is in the closet.',
  above:'A handle turned upstairs.',
  return:'Another handle just turned.',
  help:'Follow the light to an unchecked door.',
  retry:'Follow the light to another doorway.',
  frame:'Follow the light to the doorway.'
};

export class Clues {
  constructor(routes = new RouteSearch()) {
    this.routes = routes;
  }
  stage = 0;
  idle = 0;
  wait = 0;
  age = 0;

  cancel() {
    this.pending = this.clue = this.cue = null;
    this.exhausted=false;
    this.routes.cancel();
  }
  async choose(tour, search, help) {
    const {walker,house} = tour;
    const choices = search.retry ? recoveryChoices(walker,tour.doors.list,search) :
      destinations(house,search,this.previous);
    if (help && !search.retry) {
      const from = [walker.x,walker.y,walker.z];
      for (const option of choices) {
        option.kind='help';
        option.range=distance(from,threshold(option.door));
      }
      choices.sort((a,b)=>a.range-b.range);
    }
    this.revision=walker.routeRevision;
    this.ghost=walker.ghost;
    const request=this.pending={};
    const current=()=>request===this.pending;
    const result=await findClue(walker,this.routes,choices,current);
    if (!current()) return;
    this.pending=null;
    this.clue=result;
    this.exhausted=search.retry && !result;
    this.wait=result ? 0 : 5;
    this.age=0;
  }
  step(dt, tour, search, dusk, music) {
    const {walker,doors}=tour;
    this.wait=Math.max(0,this.wait-dt);
    this.idle+=dt;
    this.age+=dt;
    if (search.checked!==this.checked) {
      this.checked=search.checked;
      this.idle=0;
      if (this.pending) this.cancel();
    }
    if (this.clue && !search.retry && !search.unvisited.has(this.clue.door)) {
      if (this.clue.kind!=='help') {
        this.previous=this.clue.door;
        this.stage++;
        this.wait=1.4;
      }
      this.cancel();
    }
    if (!search.unvisited.size && !search.retry) return;
    const help=!search.retry && (this.stage>=2 || dusk<.15);
    if (this.ghost!==walker.ghost || this.revision!==walker.routeRevision ||
      (this.clue?.kind==='help' && !help)) this.cancel();
    if (!this.clue) {
      if (!this.pending && !this.wait && (!help || this.idle>=12)) this.choose(tour,search,help);
      return;
    }
    if (!this.cue || this.age>=.16 || this.version!==doors.version) {
      this.age=0;
      this.version=doors.version;
      this.cue=guidance(walker,this.clue,doors.list);
      if (!this.cue) {
        this.cancel();
        this.wait=.6;
        return;
      }
    }
    if (!search.retry && !help && this.sounded!==this.stage) {
      this.sounded=this.stage;
      music.sound(this.stage ? 'door/handle-3' : 'door/close-2',.16);
    }
    if (this.cue.near && this.clue.kind==='frame') {
      const {door}=this.clue;
      return {...this.cue,message:door.want ? 'Step back and face the doorway.' : 'Open this door.'};
    }
    const message=this.cue.near ? (this.clue.door.want ? 'Walk through the door.' : 'Open this door.') :
      messages[this.clue.kind];
    return {...this.cue,message};
  }
}
