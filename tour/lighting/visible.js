// Compile a room-to-room visibility table from the fixed, opaque picking
// tree. Open doorways and movable objects are absent from that tree.
import { Box3 } from 'three';
import { inside } from '../shared/house.js';
import { FOOT } from '../shared/kit.js';
import { walk } from '../navigation/pick.js';

const SUN_ONLY = 2;

// Pure worker code. Use half-foot cells for destinations and stratified
// origins in three-foot squares. Add both directions of each sight line.
export function roomGrid(rooms) {
  const bounds = rooms.map(({poly}) => [0,1].flatMap(k=>{
    const values = poly.map(p=>p[k]);
    return [Math.floor(Math.min(...values)),Math.ceil(Math.max(...values))];
  }));
  const levels = [...new Set(rooms.map(r=>r.z))].sort((a,b)=>b-a);
  const grids = levels.map(z=>({z,cells:new Map()}));
  const key = (x,y)=>Math.floor(x*2)*65536+Math.floor(y*2);
  const samples = [];
  let area = 0;
  for (const [i,{poly,z}] of rooms.entries()) {
    const grid = grids.find(level=>level.z===z);
    const [x0,x1,y0,y1] = bounds[i];
    area += (x1-x0)*(y1-y0);
    if (area>18000 || Math.max(-x0,x1,-y0,y1)>12000) return null;
    const tiles = new Map();
    for (let x=x0+.25;x<x1;x+=.5) for (let y=y0+.25;y<y1;y+=.5) {
      if (!inside(poly,x,y)) continue;
      const id = key(x,y);
      if (!grid.cells.has(id)) grid.cells.set(id,i);
      const tile = Math.floor((x-x0)/3)*65536+Math.floor((y-y0)/3);
      if (!tiles.has(tile)) tiles.set(tile,[]);
      tiles.get(tile).push([x,y]);
    }
    if (!tiles.size) return null;
    for (const points of tiles.values()) samples.push({i,z,points});
  }
  if (samples.length>1800) return null;
  const range = Math.hypot(Math.max(...bounds.map(b=>b[1]))-Math.min(...bounds.map(b=>b[0])),
    Math.max(...bounds.map(b=>b[3]))-Math.min(...bounds.map(b=>b[2])),levels[0]-levels.at(-1))+3;
  if (range>500) return null;
  return {grids,key,samples,range};
}

function roomTable({tree,rooms}) {
  const map=roomGrid(rooms);
  if (!map) return null;
  const {grids,key,samples,range}=map, views=rooms.map((_,i)=>new Set([i]));
  let rays = 0;
  for (const {i,z,points} of samples) {
    for (let j=0;j<6;j++) {
      const [x,y]=points[Math.floor((j+.5)*points.length/6)];
      const h=z+[3.1,5.35,6.8,2.4,5.35,4.6][j], origin=[x*FOOT,h*FOOT,-y*FOOT];
      for (let n=0;n<100;n++) {
        const angle=(n+j/6)*Math.PI/50, pitch=(((n*37+j*11)%101)/50-1);
        const dz=pitch**3*.85, horizontal=Math.sqrt(1-dz*dz);
        const dx=Math.cos(angle)*horizontal, dy=Math.sin(angle)*horizontal;
        const hit=walk(tree,origin,[dx,dz,-dy],range*FOOT);
        const end=hit?hit.t/FOOT:range;
        rays++;
        // Let the final cell include wall trim on the far edge, but stop
        // its height at the hit. Crossing the floor adds an entire story.
        for (let t=.25;t<end+.4;t+=.5) {
          const at=h+Math.min(t,Math.max(0,end-.02))*dz;
          let level=0;
          while (level<grids.length && grids[level].z>at) level++;
          const other=grids[level]?.cells.get(key(x+t*dx,y+t*dy));
          if (other!==undefined && other!==i) { views[i].add(other); views[other].add(i); }
        }
      }
    }
  }
  // A narrow view through a stairwell may miss the grid on the floor
  // above. Include the cross-floor views of visible rooms with openings.
  const lists=views.map((set,i)=>{
    const expanded=new Set(set);
    for (const j of set) if (rooms[j].z===rooms[i].z && (rooms[j].up || rooms[j].down)) {
      for (const k of views[j]) {
        if (rooms[j].up && rooms[k].z>rooms[i].z || rooms[j].down && rooms[k].z<rooms[i].z) expanded.add(k);
      }
    }
    return [...expanded];
  });
  return {lists,rays};
}

function compute(tree,rooms) {
  const text = `const FOOT=${FOOT}, FAR=1e9, inside=${inside};
    ${walk}
    walk.ints = new WeakMap();
    ${roomGrid}
    ${roomTable}
    onmessage = e => postMessage(roomTable(e.data));`;
  const url = URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
  let worker;
  try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
  return new Promise((resolve,reject)=>{
    worker.onmessage = e=>resolve(e.data);
    worker.onerror = e=>{ e.preventDefault(); reject(Error(e.message)); };
    worker.onmessageerror = reject;
    worker.postMessage({tree,rooms});
  }).finally(()=>worker.terminate());
}

const roomData = zones => zones.map(r=>({poly:r.poly,z:r.level.z,up:!!r.ceilingHoles?.length,down:!!r.floorHoles?.length}));

// Returns a function that gives the indices of the rooms that a mesh touches. An outdoor mesh
// or a mesh that is partly outside gives null. It must always draw.
export function roomFinder(house) {
  const box=new Box3();
  const bounds=roomData(house.zones).map(({poly,z})=>{
    const x=poly.map(p=>p[0]), y=poly.map(p=>p[1]);
    const top=Math.min(...house.levels.filter(l=>l.z>z).map(l=>l.z),z+16);
    return [Math.min(...x),Math.max(...x),Math.min(...y),Math.max(...y),z,top];
  });
  const extents=[0,1,2,3].map(i=>(i%2?Math.max:Math.min)(...bounds.map(b=>b[i])));
  // Intersect the entire world box, including long pieces across a doorway.
  return mesh=>{
    const g=mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld);
    const a=box.min,b=box.max,indices=[];
    if (a.x/FOOT<extents[0]-.5 || b.x/FOOT>extents[1]+.5 ||
        -b.z/FOOT<extents[2]-.5 || -a.z/FOOT>extents[3]+.5) return null;
    // A porch or a planter can lie inside the floor's bounding rectangle
    // but outside the rooms. Keep any such exposed piece visible.
    const level=house.levelAt((a.y+b.y)/2/FOOT);
    for (const x of [a.x,b.x]) for (const y of [-a.z,-b.z]) {
      if (!house.roomAt(level,x/FOOT,y/FOOT)) return null;
    }
    for (const [i,[x0,x1,y0,y1,z0,z1]] of bounds.entries()) {
      if (a.x/FOOT<=x1+.3 && b.x/FOOT>=x0-.3 && -b.z/FOOT<=y1+.3 && -a.z/FOOT>=y0-.3 &&
          a.y/FOOT<z1-.01 && b.y/FOOT>z0+.01) indices.push(i);
    }
    return indices.length?indices:null;
  };
}

export function makeVisibility({house,light,structure,furniture,items,doors,rooms,copies=[],roomsOf=roomFinder(house)}) {
  const zones=house.zones, ids=new Map(zones.map((r,i)=>[r.id,i]));
  const groups=[], live=[];
  let lists, previous, revision=0;
  const state={active:false,hidden:0,update,refresh,join,leave,version:0};
  light.sun.shadow.camera.layers.enable(SUN_ONLY);
  const data=roomData(zones);
  if (zones.length<2 || zones.length>128 || !light.tracer.fixed || ids.size!==zones.length) {
    state.ready=Promise.resolve();
    return state;
  }
  const nextFrame=()=>new Promise(requestAnimationFrame);
  const started=performance.now();
  state.ready=nextFrame().then(()=>compute(light.tracer.fixed,data)).then(async result=>{
    if (!result) return;
    lists=result.lists;
    const at=performance.now();
    let slice=at, indexMs=0;
    const yieldIfBusy=()=>{
      const now=performance.now();
      if (now-slice<3) return;
      indexMs+=now-slice;
      return nextFrame().then(()=>{ slice=performance.now(); });
    };
    const named=new Map(rooms.places.map(p=>[p.mesh,p.room]));
    for (const [i,root] of structure.entries()) {
      root.traverse(mesh=>{
        if (named.has(mesh)) add(groups,mesh,[ids.get(named.get(mesh))]);
        else if (i>=house.levels.length) index(groups,mesh);
      });
      const wait=yieldIfBusy();
      if (wait) await wait;
    }
    for (const {group} of furniture) if(group.parent?.isScene) {
      group.updateWorldMatrix(true,true);
      group.traverse(mesh=>index(groups,mesh));
      const wait=yieldIfBusy();
      if (wait) await wait;
    }
    for (const {mesh,rooms} of copies) if (rooms) add(groups,mesh,rooms);
    for (const d of doors.list) {
      const sides=d.rooms.map(id=>ids.get(id));
      for (const leaf of d.leaves) leaf.group.traverse(mesh=>add(groups,mesh,sides));
    }
    state.active=true;
    refresh();
    state.stats={rays:result.rays,meanRooms:lists.reduce((sum,a)=>sum+a.length,0)/lists.length,
      indexed:groups.length,indexMs:indexMs+performance.now()-slice,readyMs:performance.now()-started};
  }).catch(error=>console.warn('Room visibility unavailable. Drawing all rooms.',error));
  return state;

  function add(list,mesh,indices) {
    if (!mesh.isMesh || mesh.layers.mask!==1 || !indices.length || indices.includes(undefined)) return;
    list.push({mesh,indices});
  }

  // Keep unclassified and outdoor parts in the normal layer. A mesh that a copy replaces
  // does not draw, so it needs no index.
  function index(list,mesh) {
    if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh || !mesh.visible) return;
    const indices=roomsOf(mesh);
    if (indices) add(list,mesh,indices);
  }

  // Adds a joined mesh. The next picture gives it the correct layer.
  function join(mesh,indices) {
    if (!state.active || !indices) return;
    add(groups,mesh,indices);
    previous=undefined;
  }
  function leave(meshes) {
    const kept=groups.filter(g=>!meshes.has(g.mesh));
    groups.length=0;
    for (const g of kept) groups.push(g);
    previous=undefined;
  }

  function refresh() {
    if (!state.active) return;
    for (const {mesh} of live) mesh.layers.set(0);
    live.length=0;
    for (const {group} of items.rooms.values()) {
      group.updateWorldMatrix(true,true);
      group.traverse(mesh=>index(live,mesh));
    }
    state.version=++revision;
    previous=undefined;
  }

  function update(x,y,z,mirror,all=false) {
    if (!state.active) return;
    const level=house.levelAt(z-5.35), h=z-level.z;
    const here=ids.get(house.roomAt(level,x,y)?.id);
    let key='all', sources;
    if (!all && here!==undefined && h>=2.4 && h<=6.8 && (mirror==null || ids.has(mirror))) {
      sources=new Set([here]);
      if (mirror!=null) sources.add(ids.get(mirror));
      for (const dx of [-1.5,0,1.5]) for (const dy of [-1.5,0,1.5]) {
        if (!dx && !dy) continue;
        const other=ids.get(house.roomAt(level,x+dx,y+dy)?.id);
        if (other!==undefined) sources.add(other);
      }
      key=[...sources].sort((a,b)=>a-b).join(',');
    }
    if (previous===key) return;
    previous=key;
    const visible=new Set();
    if (sources) for (const i of sources) for (const seen of lists[i]) visible.add(seen);
    state.hidden=0;
    for (const list of [groups,live]) for (const {mesh,indices} of list) {
      const hide=sources && !indices.some(i=>visible.has(i));
      mesh.layers.set(hide?SUN_ONLY:0);
      if (hide) state.hidden++;
    }
  }
}
