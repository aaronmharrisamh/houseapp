import * as THREE from 'three';
import { frame } from './reference.js';
import { FOOT, toWorld } from '../v001/kit.js';
import { wallLine } from '../v001/house.js';
import { drawStairSection } from './stair-section.js';

// Keep a group's color stable across edits, even if its position in the draft changes.
function idColor(id, used) {
  let n = 2166136261;
  for (let i=0; i<id.length; i++) n = Math.imul(n ^ id.charCodeAt(i),16777619);
  n &= 0xffffff;
  while (n<0x202020 || used.has(n)) n = (n+0x9e3779) & 0xffffff;
  used.add(n);
  return n;
}

function ids(stage,legend) {
  const {scene,renderer} = stage, {background,environment} = scene;
  const tone = renderer.toneMapping;
  const originals = new Map(), materials = new Map(), used = new Set();
  try {
    scene.background = new THREE.Color(0);
    scene.environment = null;
    renderer.toneMapping = THREE.NoToneMapping;
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      // Decorations can be nested under a moving door.
      let parent = mesh.parent;
      while (parent && !parent.userData.id) parent = parent.parent;
      if (!parent) return;
      const id = parent.userData.id;
      if (!materials.has(id)) {
        const color = idColor(id,used);
        legend[id] = '#'+color.toString(16).padStart(6,'0');
        materials.set(id,new THREE.MeshBasicMaterial({color,toneMapped:false,side:THREE.DoubleSide}));
      }
      originals.set(mesh,mesh.material);
      mesh.material = materials.get(id);
    });
    renderer.render(scene,stage.camera);
  } finally {
    for (const [mesh,original] of originals) mesh.material = original;
    for (const material of materials.values()) material.dispose();
    scene.background = background;
    scene.environment = environment;
    renderer.toneMapping = tone;
  }
}

function structure(stage) {
  const hidden = [], shadows = [];
  stage.scene.traverse(o => {
    if (o.visible && o.userData.kind && o.userData.kind!=='structure') hidden.push(o);
    if (o.isLight && o.castShadow) shadows.push(o.shadow);
  });
  try {
    for (const o of hidden) o.visible = false;
    for (const shadow of shadows) shadow.needsUpdate = true;
    stage.draw();
  } finally {
    for (const o of hidden) o.visible = true;
    // frame() redraws the live view as soon as it has copied the temporary pass.
    for (const shadow of shadows) shadow.needsUpdate = true;
  }
}

function overhead(stage,mode,width,height,levelId,roomId,cut) {
  const {house,walker,scene,renderer} = stage;
  const room = roomId == null ? null : house.room(roomId);
  if (roomId!=null && !room) throw Error('Unknown room '+roomId);
  const level = levelId==null ? room?.level ?? house.levelAt(walker.z) : house.levels.find(l=>l.id===levelId);
  if (!level) throw Error('Unknown level '+levelId);
  if (room && room.level!==level) throw Error(roomId+' is not on '+level.id);
  const rooms = room ? [room] : level.rooms;
  const ceiling = Math.min(level.top-level.z,...rooms.map(r=>r.ceilingHeight??level.ceiling));
  const elevation = cut ?? (mode==='section' ? Math.min(4,ceiling*.95) : ceiling*.97);
  if (!Number.isFinite(elevation) || elevation<=0 || elevation>level.top-level.z)
    throw Error('Set cut in feet above '+level.id+' between 0 and '+(level.top-level.z)+'.');

  let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity;
  for (const r of rooms) for (const [x,y] of r.poly) {
    x0=Math.min(x0,x); x1=Math.max(x1,x);
    y0=Math.min(y0,y); y1=Math.max(y1,y);
  }
  const cx=(x0+x1)/2, cy=(y0+y1)/2, margin=house.wallThickness+0.8;
  const scale=Math.min(width/(x1-x0+2*margin),height/(y1-y0+2*margin));
  const w=width*FOOT/(2*scale), h=height*FOOT/(2*scale);
  // The near plane cuts through the walls. Keep +y at the top, as on the floor plan.
  const camera = new THREE.OrthographicCamera(-w,w,h,-h,FOOT,(1+elevation+.15)*FOOT);
  camera.position.copy(toWorld(cx,cy,level.z+elevation+1));
  camera.rotation.x = -Math.PI/2;
  const canvas=frame(stage,width,height,()=>renderer.render(scene,camera));

  // Cut boxes have no top face. Cap the wall cross sections, leaving openings clear.
  const ctx=canvas.getContext('2d');
  ctx.strokeStyle='#33403e';
  ctx.lineWidth=house.wallThickness*scale;
  ctx.lineCap='square';
  for (const wall of level.walls) {
    if (wall.kind) continue;
    const [bottom,top,end=top]=wall.z??[level.z,level.top];
    const z=level.z+elevation;
    if (bottom>z || Math.max(top,end)<z) continue;
    const {length,at,openings}=wallLine(wall);
    const clip = top===end ? 0 : length*(z-top)/(end-top);
    const last = end<z ? clip : length;
    let start = top<z ? clip : 0;
    const stroke = stop => {
      if (stop<=start) return;
      const [x,y]=at(start), [u,v]=at(stop);
      ctx.beginPath();
      ctx.moveTo(width/2+(x-cx)*scale,height/2-(y-cy)*scale);
      ctx.lineTo(width/2+(u-cx)*scale,height/2-(v-cy)*scale);
      ctx.stroke();
    };
    for (const o of openings.sort((a,b)=>a.from-b.from)) {
      if (o.head<=elevation || o.sill>elevation) continue;
      stroke(Math.min(last,o.from));
      start=Math.max(start,o.to);
    }
    stroke(last);
  }
  return canvas;
}

export function renderView(stage,{mode='color',camera,width=960,height=640,level,room,cut,stair,flight}={}) {
  if (!stage.house) throw Error('Load a house before rendering a view.');
  if (![width,height].every(n=>Number.isInteger(n) && n>0 && n<=4096) || width*height>12000000)
    throw Error('Use whole pixel dimensions up to 4096 per side and 12 megapixels in total.');
  if (mode==='stair') return drawStairSection(stage.house,stair,flight,width,height);
  if (mode==='overview' || mode==='section') {
    const canvas=overhead(stage,mode,width,height,level,room,cut);
    return {image:canvas.toDataURL('image/png')};
  }
  if (!['color','structure','ids'].includes(mode)) throw Error('Unknown view mode '+mode);
  if (camera!=null) stage.look(camera);
  const legend=Object.create(null);
  const draw = mode==='ids' ? ()=>ids(stage,legend) : mode==='structure' ? ()=>structure(stage) : stage.draw;
  const image=frame(stage,width,height,draw).toDataURL('image/png');
  return mode==='ids' ? {image,legend} : {image};
}
