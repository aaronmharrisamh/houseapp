import * as THREE from 'three';
import {Kit, toWorld} from './engine/kit.js';
import {kinds, loadModels, modelsOf, shapeOf} from './engine/catalog.js';
import './engine/items/original.js';
import './engine/items/suite.js';
import './engine/items/nursery.js';
import './engine/items/living.js';
import './engine/items/office.js';
import './engine/items/outdoor.js';

// Only installed definitions can request files. Unknown designs keep their V001 geometry.
function known(item) {
  const spec=item.design, kind=kinds.get(spec?.model);
  return kind && item.kind==='furniture' && Array.isArray(item.at) && item.at.length===3 &&
    item.at.every(n=>Number.isFinite(n) && Math.abs(n)<=10000) && Number.isFinite(item.turn)
    && Object.hasOwn(kind.styles,spec.style) ? kind : null;
}
export async function libraryScene(items,materials,house) {
  const wanted=items.filter(known);
  await loadModels(modelsOf(wanted.map(i=>({kind:i.design.model}))));
  return item=>{
    const kind=known(item);
    if(!kind)return null;
    const shape=shapeOf(materials,kind.id,item.design.style);
    const group=new THREE.Group();
    group.name=item.name;
    group.position.copy(toWorld(...item.at));
    const angle=group.rotation.y=item.turn*Math.PI/180;
    for(const {geometry,material} of shape.meshes){
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=material.name;
      mesh.castShadow=!material.transparent && !material.userData.noShadow;
      mesh.receiveShadow=true;
      group.add(mesh);
    }
    if(kind.mirror) {
      const {at:[x,y,z],size,shape}=kind.mirror,c=Math.cos(angle),s=Math.sin(angle);
      (house.mirrors??=[]).push({at:[item.at[0]+x*c-y*s,item.at[1]+x*s+y*c,item.at[2]+z],turn:item.turn,size,shape,furniture:true});
    }
    return {group,lamps:shape.lamps,key:'library:'+shape.key};
  };
}

// For ordinary V001 lamps read the same local transform as the drawing command.
// A glowing mesh alone would leave adjacent walls and furniture dark.
export function emitters(item) {
  const kit=new Kit();
  for(const [op,mat,args,matrix] of item.parts) {
    if (mat!=='bulb' && mat!=='panelLight')continue;
    kit.with(matrix?new THREE.Matrix4().fromArray(matrix):new THREE.Matrix4(),()=>{
      if(op==='ball')kit.lamp(args.slice(0,3),[1.35,1.14,.89],{r:.17});
      if(op==='box'){
        const [x,y,z]=args;
        kit.lamp([(x[0]+x[1])/2,(y[0]+y[1])/2,z[0]-.05],[1.8,1.69,1.54],{half:[(x[1]-x[0])/2,(y[1]-y[0])/2]});
      }
    });
  }
  return kit.lamps;
}
