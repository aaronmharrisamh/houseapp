// One rendering path for the editor, public viewer and headless PNG tool.
// The V001 scene owns walk physics. Visible doors copy its hinge positions.
import * as THREE from 'three';
import {prepareHouse} from '../v001/house.js';
import {buildStructure} from '../v001/structure.js';
import {buildComponents} from '../v001/components.js';
import {detailTrees,treesIn} from '../v001/tree-mesh.js';
import {addZones} from './engine/zones.js';
import {filesReady} from './engine/assets.js';
import {highMaterials} from './engine/palette.js';
import {makeLight,makeMirrors} from './engine/light.js';
import {emitters,libraryScene} from './library.js';
import {hearth} from './engine/hearth.js';
import {FOOT} from './engine/kit.js';

function surfaces(group){
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry;
    // A negative UV selects the light probes until a static surface gets a chart.
    if(!g.attributes.uv1)g.setAttribute('uv1',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2).fill(-1),2));
  });
}

export async function createWorld(renderer,camera,data,quality,shown,doorState,cancelled,onLighting=()=>{}){
  const scene=new THREE.Scene(),house=prepareHouse(data),palette=await highMaterials(data);
  const materials=palette.materials;
  const fixed=[],more=[],objects=[],movable=[],lamps=[],fires=[];
  let mirrors,light,furniture=shown;
  const dispose=()=>{
    mirrors?.dispose();
    light?.dispose();
    const geometry=new Set();
    scene.traverse(m=>{if(m.isMesh)geometry.add(m.geometry);});
    for(const g of geometry)g.dispose();
    for(const fire of fires)fire.dispose();
    palette.dispose();
    scene.clear();
  };
  try {
    addZones(house);
    const {groups,doors}=buildStructure(house,materials);
    const leaves=new Set(doors.map(d=>d.group));
    const library=await libraryScene(data.groups,palette.native,house);
    for(const group of groups){
      Object.assign(group.userData,{kind:'structure',id:group.name});
      if(leaves.has(group))objects.push({key:'door:'+group.name,root:group});
      else fixed.push(group);
      scene.add(group);
    }
    for(const item of data.groups){
      const design=library(item);
      let group;
      if(design)group=design.group;
      else {
        const made=buildComponents({model:{levels:[]},assets:data.assets,groups:[item]},materials,doors,[]);
        group=made.groups[0]??made.furniture[0]?.group;
      }
      if(!group)continue;
      group.userData={kind:item.kind,id:item.name};
      const lights=design?.lamps??emitters(item);
      const fire=hearth(item);
      if(fire){
        group.add(fire.group);
        fires.push(fire);
        lights.push(...fire.lamps);
      }
      if(item.kind!=='decoration')scene.add(group);
      if(item.kind==='furniture'||item.kind==='decoration'){
        movable.push(group);
        group.visible=furniture;
        if(item.kind==='furniture')objects.push({key:design?.key??'part:'+item.name,root:group,lamps:lights});
      }else{
        (item.kind==='outside'?more:fixed).push(group);
        lamps.push(...lights);
      }
    }
    const syncDoors=()=>{
      let changed=false;
      for(let i=0;i<doors.length;i++){
        const d=doors[i],t=doorState[i]?.part??0;
        if(d.part!==t){d.part=t;d.set(t*t*(3-2*t));d.group.updateMatrixWorld(true);changed=true;}
      }
      return changed;
    };
    syncDoors();
    surfaces(scene);
    scene.updateMatrixWorld(true);
    const visibleObjects=()=>objects.filter(o=>o.root.visible);
    if(cancelled()){dispose();return null;}
    light=await makeLight(renderer,scene,camera,house,{fixed,more,lamps,quality,visible:()=>{}});
    mirrors=makeMirrors(scene,house);
    await filesReady();
    if(cancelled()){dispose();return null;}
    const meter=async()=>{
      await light.meter();
      if(!cancelled())light.reflections?.captureAll();
    };
    if(!light.preview){
      light.tracer.setObjects(visibleObjects());
      await light.tracer.prepare();
      if(cancelled()){dispose();return null;}
      // Match Main's first usable frame. Complete the remaining samples while idle.
      for (let n=4;n<=24 && !cancelled();n+=4)await light.tracer.run(n);
      if(cancelled()){dispose();return null;}
      await meter();
    }
    if(cancelled()){dispose();return null;}
    const stats={settled:light.preview,quality:light.preview?'preview':'final',mirrors:mirrors.list().length,
      lamps:lamps.length+objects.reduce((n,o)=>n+(o.lamps?.length??0),0),
      samples:light.tracer?.samples??0,probes:light.tracer?.probeCount??0};
    let trees=treesIn(more.concat(fixed));
    let changedAt=0, refresh=!light.preview, disposed=false, running=false, failure=null;
    const waiters=[];
    const notify=error=>{for(const fn of waiters.splice(0))fn(error);};
    function settled(){
      if(failure)return Promise.reject(failure);
      if(light.preview || !refresh && !changedAt && !running)return Promise.resolve(stats);
      return new Promise((ok,fail)=>waiters.push(e=>e?fail(e):ok(stats)));
    }
    function changed(){
      light.shadows();
      if(light.preview)return;
      changedAt=performance.now();
      if(stats.settled){
        stats.settled=false;
        onLighting(stats);
      }
    }
    function draw(){
      if(disposed)return;
      if(syncDoors())changed();
      const {x,y,z}=camera.position;
      const eye=[x/FOOT,-z/FOOT,y/FOOT];
      mirrors.update(...eye,undefined,furniture,camera);
      detailTrees(trees,camera);
      light.expose(...eye,Infinity);
      light.fitContact(renderer.domElement.width*renderer.domElement.height);
      light.draw();
    }
    // Wait until a door stops before updating the tracer's acceleration structure.
    function step(){
      if(disposed||light.preview||running||failure||(!refresh&&!changedAt))return;
      if(changedAt && performance.now()-changedAt<220)return;
      running=true;
      void (async()=>{
        const t=light.tracer;
        if(changedAt){t.setObjects(visibleObjects());changedAt=0;refresh=true;}
        if(!t.done)await t.run(t.samples+4);
        if(disposed)return;
        stats.samples=t.samples;
        if(t.done && !changedAt){
          await light.meter();
          if(disposed)return;
          light.reflections.captureAll();
          refresh=false;
        }
        if(t.done || t.samples%16===0)draw();
        stats.settled=!refresh && !changedAt;
        onLighting(stats);
        if(stats.settled)notify();
      })().catch(e=>{if(!disposed){failure=e;notify(e);console.error(e);}}).finally(()=>{
        running=false;
        if(disposed)dispose();
      });
    }
    function show(on,initial=false){
      if(initial && on===furniture)return;
      furniture=on;
      for(const g of movable)g.visible=on;
      changed();
    }
    // The editor put a changed tree in the scene.
    function replant(){
      trees=treesIn(scene.children);
      light.shadows();
    }
    return {scene,light,draw,step,show,replant,stats,settled,dispose:()=>{
      disposed=true;
      notify(Error('Superseded view.'));
      if(!running)dispose();
    }};
  }catch(error){dispose();throw error;}
}
