import * as THREE from 'three';
import { prepareHouse } from '../v001/house.js';
import { validateHouse } from '../v001/package.js';
import { FOOT, toWorld } from '../v001/kit.js';
import { makeMaterials, applyPalette, picturesReady } from '../v001/materials.js';
import { sky } from '../v001/textures.js';
import { buildStructure, moveDoors } from '../v001/structure.js';
import { addSillColliders } from '../layout/walls.js';
import { buildComponents } from '../v001/components.js';
import { detailTrees, treeMesh, treesIn } from '../v001/tree-mesh.js';
import { EYE, Walker } from '../v001/walk.js';
import {createWorld} from './world.js';
import {createDisplay} from './renderer.js';

const rad = Math.PI / 180;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

// The sky and lights stay in the scene across draft revisions.
function lighting(scene) {
  scene.background = scene.environment = sky();
  scene.environmentIntensity = .4;
  scene.add(new THREE.HemisphereLight(0xfffdf9,0xead6ba,1.45));
  for (const [x,y,z,color,intensity] of [[1,.2,.85,0xfff3e4,.82],[-1,-.4,.5,0xd7e6ff,.62],[.35,.9,-.15,0xfff5df,.4]]) {
    const fill = new THREE.DirectionalLight(color,intensity);
    fill.position.copy(toWorld(x,y,z));
    scene.add(fill);
  }
  const sun = new THREE.DirectionalLight(0xffedcd,3.3);
  scene.add(sun,sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow,{bias:-.00035, normalBias:.012, radius:2, autoUpdate:false});
  return sun;
}

function aimSun(sun,house) {
  const box = new THREE.Box3();
  for (const level of house.levels) for (const room of level.rooms) for (const [x,y] of room.poly) {
    box.expandByPoint(toWorld(x,y,level.z));
    box.expandByPoint(toWorld(x,y,level.top));
  }
  const r = house.shadowRadius ?? (box.getSize(new THREE.Vector3()).length()*.55 + 2);
  sun.target.position.copy(house.sunCenter ? toWorld(...house.sunCenter) : box.getCenter(new THREE.Vector3()));
  sun.position.copy(sun.target.position).addScaledVector(toWorld(.58,.77,.7).normalize(),r*2+2);
  Object.assign(sun.shadow.camera,{left:-r,right:r,bottom:-r,top:r,near:.25,far:r*4+6});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
}

function disposeBase(materials) {
  const maps = new Set();
  for (const value of Object.values(materials)) {
    for (const m of value.isMaterial ? [value] : Object.values(value)) {
      for (const texture of Object.values(m)) if (texture?.isTexture) maps.add(texture);
      m.dispose();
    }
  }
  for (const t of maps) t.dispose();
}

// Each record owns a disjoint set of root groups. Decorations are children of
// the moving doors, so build and release them with the shell, never separately.
function release(discard,keep) {
  if (!discard) return;
  for (const [id,record] of discard.records) {
    if (keep?.records.get(id) === record) continue;
    for (const group of record.groups) group.traverse(o => o.geometry?.dispose());
  }
  if (discard.palette && discard.palette!==keep?.palette) {
    for (const [key,m] of Object.entries(discard.palette)) if (m!==discard.base[key]) m.dispose();
  }
  if (discard.base!==keep?.base) disposeBase(discard.base);
}

function buildShell(data,house,palette,decorations) {
  const shell = buildStructure(house,palette);
  addSillColliders(house,shell.colliders);
  for (const g of shell.groups) Object.assign(g.userData,{kind:'structure',id:g.name});
  const {furniture} = buildComponents({...data,groups:decorations},palette,shell.doors,shell.colliders);
  for (const {group} of furniture) Object.assign(group.userData,{kind:'decoration',id:group.name});
  return {...shell,furniture};
}

function buildItem(data,item,palette) {
  const colliders = [];
  // The shell already checked the level materials. Only check this item here.
  const subset = {model:{levels:[]},assets:data.assets,groups:[item]};
  const parts = buildComponents(subset,palette,[],colliders);
  Object.assign(parts.groups[0].userData,{kind:item.kind,id:item.name});
  return {...parts,colliders};
}

export async function createScene(canvas,onMove = () => {},onLighting = () => {},onRestore = () => {}) {
  const display = await createDisplay(canvas);
  function configure(renderer) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  let renderer = display.renderer;
  configure(renderer);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62,1,.035,500);
  const sun = lighting(scene);
  const controls = {yaw:0,pitch:0,eye:EYE,fov:62};
  let house, walker, doors=[], groups=[], movable=[], active, shown=true;
  let stats = {built:0,reused:0};
  let world, version=0, loaded, waiting=Promise.resolve(), trees=[];
  const draw = () => {
    if (display.lost) return;
    if (world) world.draw();
    else {
      detailTrees(trees,camera);
      renderer.render(scene,camera);
    }
  };
  // Show a changed tree while a control moves. The next load makes the same tree part of the house.
  function showTree(item) {
    const finish=item.tree.finish && active.palette[item.tree.finish];
    for (const root of [scene,world?.scene]) {
      const group=root?.children.find(g=>g.userData.id===item.name && g.userData.kind==='outside');
      const old=group?.children.find(o=>o.userData.tree);
      if (!old) continue;
      group.remove(old);
      group.add(treeMesh(item,finish));
      group.updateMatrixWorld(true);
    }
    trees=treesIn(groups);
    world?.replant();
    sun.shadow.needsUpdate=true;
    draw();
  }
  const fidelity = () => world?.stats??{quality:'draft',samples:0,settled:true};
  function cancel(){
    version++;
    if(world)world.dispose();
    world=null;
  }
  function quality(name){
    if(!['draft','preview','final'].includes(name))throw Error('Use draft, preview or final.');
    const current=++version, cancelled=()=>version!==current;
    if(name==='draft'){
      if(world){world.dispose();world=null;draw();}
      return Promise.resolve(fidelity());
    }
    if(fidelity().quality===name || (world && name==='final'&&!renderer.backend.isWebGPUBackend))
      return Promise.resolve(fidelity());
    // Serialise high detail builds. An edit supersedes the pending revision.
    const create=async()=>{
      if(cancelled())throw Error('Superseded view.');
      const next=await createWorld(renderer,camera,loaded,name,shown,doors,cancelled,onLighting);
      if(!next || cancelled()){next?.dispose();throw Error('Superseded view.');}
      const old=world;
      world=next;
      try { world.show(shown,true);draw(); }
      catch(error){world=old; next.dispose();draw();throw error;}
      old?.dispose();
      return fidelity();
    };
    const job=waiting.then(create);
    waiting=job.catch(()=>{});
    return job;
  }
  const settled=()=>world?.settled()??Promise.resolve(fidelity());
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(5200000/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    if (house) draw();
  }
  resize();

  function pose() {
    camera.position.copy(toWorld(walker.x,walker.y,controls.eye));
    camera.rotation.set(controls.pitch*rad,-controls.yaw*rad,0,'YXZ');
    draw();
    onMove();
  }
  let route = [];
  function look([x,y,z,yaw,pitch=0,fov=62]) {
    if (![x,y,z,yaw,pitch,fov].every(Number.isFinite) || fov<=0 || fov>=180)
      throw Error('Use [x, y, eye height, yaw, pitch, field of view] with finite numbers.');
    route = [];
    walker.place(x,y,z-EYE);
    Object.assign(controls,{yaw,pitch,eye:z,fov});
    camera.clearViewOffset();
    camera.fov = fov;
    camera.updateProjectionMatrix();
    if (moveDoors(doors,walker,1)) sun.shadow.needsUpdate = true;
    pose();
  }
  function go(id) {
    const room = house.room(id);
    if (!room || room.closed) return false;
    const [x,y] = room.poly.reduce(([a,b],[u,v]) => [a+u/room.poly.length,b+v/room.poly.length],[0,0]);
    const place = walker.freeNear(x,y,room.level.z,12,room);
    if (!place) return false;
    look([place[0],place[1],place[2]+EYE, controls.yaw,-8]);
    return true;
  }
  function setFurniture(show) {
    shown = show;
    for (const {group,blocks} of movable) {
      group.visible = show;
      for (const block of blocks) block.off = !show;
    }
    sun.shadow.needsUpdate = true;
  }
  function furniture(show) {
    setFurniture(show);
    world?.show(show);
    if (show && walker.touch(walker.x,walker.y,walker.z)) {
      const point = walker.freeNear(walker.x,walker.y,walker.z);
      if (point) walker.place(...point);
    }
    pose();
  }

  async function load(data,edit = false) {
    const next = prepareHouse(validateHouse(data));
    const art = Object.keys(data.assets).filter(key => key.startsWith('art/'));
    const reuse = active && Object.keys(active.images).length===art.length &&
      art.every(key => active.images[key]===data.assets[key]);
    const images = reuse ? active.images : Object.fromEntries(art.map(key => [key,data.assets[key]]));
    const base = reuse ? active.base : makeMaterials(images);
    const finishKey = JSON.stringify([next.palette,next.surfaceSettings]);
    const same = reuse && finishKey===active.finishKey;
    const palette = same ? active.palette : applyPalette(base,next.palette,next.surfaceSettings);
    const pending = {base,images,palette,finishKey,records:new Map()};
    const counts = {built:0,reused:0};
    function assemble(id,spec,build) {
      const key = JSON.stringify(spec);
      const previous = same && active.records.get(id);
      const hit = previous && previous.key===key;
      const record = hit ? previous : {...build(),key};
      pending.records.set(id,record);
      counts[hit?'reused':'built'] += record.groups.length;
      return record;
    }
    // The old scene remains live while the replacement loads. Use source data
    // for keys because prepareHouse puts circular references in its room data.
    try {
      const decorations = data.groups.filter(g=>g.kind==='decoration');
      const {levels,stairs,wallThickness} = data.model;
      // The null key cannot collide with an item name.
      assemble(null,[levels,stairs,wallThickness,decorations],()=>buildShell(data,next,palette,decorations));
      for (const item of data.groups) if (item.kind!=='decoration')
        assemble(item.name,item,()=>buildItem(data,item,palette));
      await picturesReady();
    } catch (error) {
      release(pending,active);
      throw error;
    }
    const records = [...pending.records.values()];
    const before = {house,walker,doors,movable,groups,shown,route,camera:camera.clone(),controls:{...controls}};
    try {
      for (const g of groups) scene.remove(g);
      house = next;
      doors = pending.records.get(null).doors;
      walker = new Walker(next,records.flatMap(r=>r.colliders));
      movable = records.flatMap(r=>r.furniture);
      groups = records.flatMap(r=>r.groups);
      trees = treesIn(groups);
      scene.add(...groups);
      aimSun(sun,house);
      setFurniture(data.settings?.furnished ?? true);
      if (edit && before.walker && walker.free(before.walker.x,before.walker.y,before.walker.z)) {
        route = [];
        walker.place(before.walker.x,before.walker.y,before.walker.z);
        if (doors!==before.doors) moveDoors(doors,walker,1);
        draw();
        onMove();
      } else {
        const [x,y,z,yaw] = house.start;
        look([x,y,z+EYE,yaw,-8]);
      }
    } catch (error) {
      for (const g of groups) scene.remove(g);
      ({house,walker,doors,movable,groups,route} = before);
      trees = treesIn(groups);
      camera.copy(before.camera);
      Object.assign(controls,before.controls);
      release(pending,active);
      if (house) {
        scene.add(...groups);
        aimSun(sun,house);
        setFurniture(before.shown);
        draw();
      }
      throw error;
    }
    cancel();
    loaded=data;
    draw();
    release(active,pending);
    active = pending;
    stats = counts;
  }

  // Listen on the canvas so that keyboard shortcuts in the editor remain local.
  canvas.tabIndex = 0;
  canvas.style.touchAction = 'none';
  const keys = new Set(), held = key => Number(keys.has(key));
  let drag = null;
  canvas.addEventListener('keydown',e => {
    if (e.altKey || e.metaKey || e.ctrlKey || !/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) return;
    e.preventDefault();
    route = [];
    keys.add(e.code);
  });
  canvas.addEventListener('keyup',e => keys.delete(e.code));
  canvas.addEventListener('blur',() => keys.clear());
  canvas.addEventListener('pointerdown',e => {
    if (!house || e.button || !e.isPrimary) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    drag = {x:e.clientX,y:e.clientY,moved:0};
  });
  canvas.addEventListener('pointermove',e => {
    if (!drag || !e.isPrimary) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y, scale=controls.fov/canvas.clientHeight;
    drag.x=e.clientX; drag.y=e.clientY; drag.moved+=Math.hypot(dx,dy);
    controls.yaw -= dx*scale;
    controls.pitch = clamp(controls.pitch+dy*scale,-89,89);
    pose();
  });
  canvas.addEventListener('pointercancel',() => { drag=null; });
  canvas.addEventListener('pointerup',e => {
    if (!drag || !e.isPrimary) return;
    const click = drag.moved<5;
    drag=null;
    if (!click) return;
    const box=canvas.getBoundingClientRect(), ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height),camera);
    const hit = ray.intersectObjects(groups.filter(o=>o.visible),true).find(h=>h.object.visible && !h.object.material.transparent);
    if (!hit) return;
    const p = hit.point, z = house.levelAt(p.y/FOOT-.5).z;
    const target = walker.freeNear(p.x/FOOT,-p.z/FOOT,z,4);
    route = target ? walker.route([walker.x,walker.y,walker.z],target)?.slice(1) ?? [] : [];
  });
  let previous = performance.now();
  function frame(now) {
    const dt = clamp((now-previous)*.001,0,.08);
    previous = now;
    if (!walker) return;
    world?.step();
    const turn = held('ArrowRight')-held('ArrowLeft');
    const forward = held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown');
    const right = held('KeyD')-held('KeyA');
    controls.yaw += turn*95*dt;
    const pace = dt*(held('ShiftLeft') || held('ShiftRight') ? 9 : 5);
    if (route.length) {
      const dx = route[0][0]-walker.x, dy = route[0][1]-walker.y, d = Math.hypot(dx,dy);
      if (d<.08) route.shift();
      else if (!walker.move(dx*Math.min(1,pace/d),dy*Math.min(1,pace/d))) route=[];
    } else if (forward || right) {
      const a=controls.yaw*rad, speed=pace/Math.hypot(forward,right);
      walker.move((forward*Math.sin(a)+right*Math.cos(a))*speed,(forward*Math.cos(a)-right*Math.sin(a))*speed);
    }
    const moving = moveDoors(doors,walker,dt);
    if (moving) sun.shadow.needsUpdate = true;
    if (turn || forward || right || route.length || moving) {
      controls.eye = walker.z+EYE;
      pose();
    }
  }
  display.start({
    frame,
    resume(now) { previous = now; resize(); },
    restore(next) {
      // Keep the editable draft, camera and undo history. Only the detailed
      // preview and its lighting probes have to be built again.
      cancel();
      renderer = next;
      configure(next);
      sun.shadow.map = null;
      sun.shadow.needsUpdate = true;
      if (loaded) onRestore();
    }
  });
  return {load,draw,showTree,data:()=>loaded,look,go,furniture,quality,fidelity,settled,get scene(){return world?.scene??scene;},camera,get renderer(){return renderer;},controls,get stats(){return stats;},get house(){return house;},get walker(){return walker;}};
}
