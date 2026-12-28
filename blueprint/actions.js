import {Matrix4,Vector3} from 'three';
import {FOOT,toWorld} from '../v001/kit.js';
import {resolvePack} from './pack.js';

// Keep interactive parts separate while the kit batches static boxes by material.
// All controls are created here. The input carries no code or property paths.
export async function actionBindings(data) {
  if(!data.furnishings?.pack)return;
  const {pack,placements}=data.furnishings;
  const records=await resolvePack(pack), actions=new Map();
  for(const p of placements) {
    const record=records.find(r=>r.hash===p.hash);
    for(const action of record.actions){
      const i=record.boxes.findIndex(b=>b.id===action.box);
      if(actions.size>=256) throw Error('Use at most 256 active controls in one house.');
      actions.set('pack-'+p.id+':'+i,{p,box:record.boxes[i],action});
    }
  }
  return (item,i,material)=>{
    const spec=actions.get(item.name+':'+i);
    if(!spec||!item.packItem)return material;
    const separate=material.clone();
    separate.userData.furnitureAction=spec;
    return separate;
  };
}

export function setPose(mesh,{p,box,action},on){
  if(action.type==='light'){
    mesh.material.emissive.setHex(on?0xffcc77:0);
    mesh.material.emissiveIntensity=on?2:0;
    return;
  }
  const angle=p.turn*Math.PI/180;
  const transform=new Matrix4();
  if(on&&action.type==='slide') {
    transform.makeTranslation(0,0,action.distance*FOOT);
    const offset=new Vector3().setFromMatrixPosition(transform).applyAxisAngle(new Vector3(0,1,0),angle);
    transform.makeTranslation(offset);
  } else if(on&&action.type==='hinge'){
    const sign=action.edge==='left'?-1:1;
    const origin=toWorld(...box.at);
    origin.x+=sign*box.size[0]*FOOT/2;
    origin.applyAxisAngle(new Vector3(0,1,0),angle).add(toWorld(...p.at));
    transform.makeTranslation(origin).multiply(new Matrix4().makeRotationY(sign*action.degrees*Math.PI/180))
      .multiply(new Matrix4().makeTranslation(origin.negate()));
  }
  transform.decompose(mesh.position,mesh.quaternion,mesh.scale);
  mesh.updateMatrixWorld(true);
}

export function furnitureControls(furniture) {
  const controls=[];
  for(const {group} of furniture??[])for(const mesh of group.children){
    const spec=mesh.material?.userData.furnitureAction;
    if(!spec)continue;
    const {p,box,action}=spec;
    let on=false;
    controls.push({mesh,get active(){return on;},label:p.id+' · '+box.id,type:action.type,toggle(){
      on=!on;
      setPose(mesh,spec,on);
      return on;
    }});
  }
  return controls;
}
