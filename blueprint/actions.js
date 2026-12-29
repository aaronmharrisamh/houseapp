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
  const t=Number(on);
  if(action.type==='light'){
    mesh.material.emissive.setHex(t?0xffcc77:0);
    mesh.material.emissiveIntensity=2*t;
    return;
  }
  const angle=p.turn*Math.PI/180, vertical=new Vector3(0,1,0);
  const transform=new Matrix4();
  if(t && action.type==='slide'){
    const dirs={front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],up:[0,1,0],down:[0,-1,0]};
    const delta=new Vector3(...dirs[action.direction??'front']).multiplyScalar(t*action.distance*FOOT);
    transform.makeTranslation(delta.applyAxisAngle(vertical,angle));
  } else if(t && action.type==='hinge'){
    const fold=['top','bottom'].includes(action.edge);
    const sign=['left','bottom'].includes(action.edge)?-1:1;
    const origin=toWorld(...box.at);
    if(fold)origin.y+=sign*box.size[2]*FOOT/2;
    else origin.x+=sign*box.size[0]*FOOT/2;
    origin.applyAxisAngle(vertical,angle).add(toWorld(...p.at));
    const axis=fold?new Vector3(-1,0,0).applyAxisAngle(vertical,angle):vertical;
    transform.makeTranslation(origin).multiply(new Matrix4().makeRotationAxis(axis,t*sign*action.degrees*Math.PI/180))
      .multiply(new Matrix4().makeTranslation(origin.negate()));
  }
  transform.decompose(mesh.position,mesh.quaternion,mesh.scale);
  mesh.updateMatrixWorld(true);
}

export function furnitureControls(furniture, redraw) {
  const controls=[];
  for(const {group} of furniture??[])for(const mesh of group.children){
    const spec=mesh.material?.userData.furnitureAction;
    if(!spec)continue;
    const {p,box,action}=spec;
    let on=false, position=0, frame;
    const pose=t=>{position=t;setPose(mesh,spec,t);redraw?.();};
    controls.push({mesh,get active(){return on;},label:action.label??box.id.replaceAll('-',' '),type:action.type,toggle(){
      on=!on;
      const to=Number(on), from=position;
      if(frame)cancelAnimationFrame(frame);
      if(!redraw || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)pose(to);
      else {
        const start=performance.now(), duration=action.ms??360;
        const tick=now=>{
          const f=Math.min(1,Math.max(0,(now-start)/duration));
          pose(from+(to-from)*f*f*(3-2*f));
          if(f<1)frame=requestAnimationFrame(tick);
        };
        frame=requestAnimationFrame(tick);
      }
      return on;
    }});
  }
  return controls;
}
