// Joint targets stay in world space while the body passes the support.
import {Vector3,Quaternion,MathUtils} from 'three';
import {doorLine} from '../../layout/door-sites.js';
import {FOOT,toWorld} from '../shared/kit.js';
import {chain,hinge,segment} from './motion.js';

const {smoothstep,clamp}=MathUtils;
const up=new Vector3(0,1,0);
const position=node=>node.getWorldPosition(new Vector3());
const local=(node,world)=>node.worldToLocal(world.clone());
const world=(node,point)=>node.localToWorld(point.clone());

function cast(picker,from,direction,far) {
  if (!picker || far<.001) return null;
  return picker.cast(from,direction,{far,furniture:false});
}

export function doorway(body,doors) {
  let best=null;
  const yaw=body.root.rotation.y;
  for (const door of doors) {
    if (Math.abs(door.z-body.z)>1.3 || Math.hypot(body.x-door.middle[0],body.y-door.middle[1])>6) continue;
    const {m,u,n,half}=doorLine(door);
    const dx=body.x-m[0],dy=body.y-m[1];
    const across=dx*u[0]+dy*u[1], depth=dx*n[0]+dy*n[1];
    if (Math.abs(across)>half+.5 || Math.abs(depth)>3.6) continue;
    const distance=Math.hypot(depth,across*.8);
    if (best && distance>=best.distance) continue;
    const direction=n[0]*Math.sin(yaw)-n[1]*Math.cos(yaw);
    const sign=direction<0?-1:1;
    const normal=new Vector3(n[0],0,-n[1]).multiplyScalar(sign);
    const right=up.clone().cross(normal);
    best={door,distance,right,normal,half,across,depth:depth*sign,
      center:toWorld(...m,door.z),top:door.z+door.leaves[0].height+.02,
      amount:(1-smoothstep(Math.abs(depth),1.1,3.6))*(1-smoothstep(Math.abs(across),half-.1,half+.5))};
  }
  return best;
}

// Lower the pelvis and bend at the chest. Do not scale the root or shorten
// the bones. Use the lowest of the nearby header and the actual ceiling.
export function stoop(rig,body,tour) {
  const frame=body.low || body.ceiling ? null : doorway(body,tour?.doors?.list??[]);
  const {hips,chest,neck}=rig.posture;
  const weight=frame?.amount??0;
  const overhead=!body.low && !body.ceiling && cast(tour?.picker,
    toWorld(body.x,body.y,body.z+3),up,4.6*FOOT);
  const top=body.kind==='witch'?8.6:8.5;
  const room=overhead ? top-(3+overhead.t/FOOT-.12)/body.scale : 0;
  const clearance=frame ? top-(frame.top-body.z-.16)/body.scale : 0;
  const duck=clamp(Math.max(room,weight*Math.max(.54,clearance)),0,1.68);
  const narrow=frame ? 1-smoothstep(frame.half-Math.abs(frame.across),1.05,2.15) : 0;
  const squeeze=rig.squeeze=weight*narrow;
  hips.position.y-=duck;
  chest.rotation.x+=.34*duck;
  chest.rotation.y+=squeeze*(body.kind==='twins'?.69:.33);
  if (neck) neck.rotation.x-=duck*.21;
  if (rig.skirt) {
    rig.skirt.scale.y=1-duck/4;
    for (const leg of rig.legs) leg.thigh.position.y=3.4-duck;
  }
  for (const {fan,s} of rig.arms) if (fan) fan.rotation.y+=s*squeeze*1.16;
  hips.updateMatrix();
  return frame;
}

function support(frame,s) {
  if (!frame || frame.door.part<.46 || frame.depth>.8) return;
  // One hand catches the underside of the header. The other runs along
  // the opposite jamb, leaving the center of the opening unobstructed.
  const high=s>0 && frame.top-frame.center.y/FOOT<7.4;
  const p=frame.center.clone().addScaledVector(frame.right,s*(frame.half-(high?.34:.16))*FOOT);
  p.addScaledVector(frame.normal,-.19*FOOT);
  p.y=high ? (frame.top-.54)*FOOT : frame.center.y+Math.min(4.85*FOOT,frame.top*FOOT-frame.center.y-.72*FOOT);
  const direction=high ? frame.normal.clone().addScaledVector(up,.53) : up.clone().addScaledVector(frame.right,.13*s);
  return {p,direction:direction.normalize(),mode:high?'header':'jamb',
    weight:frame.amount*(1-smoothstep(frame.depth,-.1,.8))};
}

function target(body,camera,tour,frame,limb,shoulder,right) {
  const {s}=limb;
  const brace=support(frame,s);
  if (brace?.weight>.02) return brace;
  const side=right.clone().multiplyScalar(s);
  const wall=cast(tour?.picker,shoulder,side,1.32*FOOT);
  const range=shoulder.distanceTo(camera.position)/FOOT;
  if (wall && Math.abs(wall.normal.y)<.42 && (range>3.2 || wall.t<.36*FOOT)) {
    // Slide the palm forward along the wall. Folding directly back onto
    // the shoulder puts long forearms beyond their minimum bend radius.
    const along=right.clone().cross(up);
    along.addScaledVector(wall.normal,-along.dot(wall.normal)).normalize();
    const p=wall.point.clone().addScaledVector(wall.normal,.21*FOOT).addScaledVector(along,1.12*FOOT);
    p.y-=.37*FOOT;
    return {p,direction:up,
      mode:'wall',weight:1-smoothstep(wall.t/FOOT,.98,1.32)};
  }
  const screenRight=new Vector3(1,0,0).applyQuaternion(camera.quaternion);
  const toBody=body.root.position.clone().sub(camera.position);
  toBody.y=0;
  if (toBody.lengthSq()<.0001 || toBody.normalize().dot(new Vector3(0,0,1).applyQuaternion(body.root.quaternion))>-.15) return;
  const sign=screenRight.dot(side)<0?-1:1;
  const still=tour?.scare?.reduced?.matches;
  const beat=still ? 0 : Math.sin(body.age*2.7+s*1.8);
  // Curl up beside the temples. Keep some knuckle motion in a narrow
  // field of view, even when the tips have already passed the near plane.
  const portrait=1-smoothstep(camera.aspect,.46,1.22);
  const offset=.93-.37*portrait+.055*beat;
  const p=camera.position.clone().addScaledVector(screenRight,sign*offset*FOOT)
    .addScaledVector(toBody,(1.21+.32*portrait+.085*beat)*FOOT);
  p.y+=(-.37+.12*s+.078*beat)*FOOT;
  const direction=toBody.clone().multiplyScalar(-.55).addScaledVector(up,.79)
    .addScaledVector(screenRight,-.14*sign).normalize();
  const reach=1-smoothstep(range,3.15,5.9+.42*s+.11*beat);
  return {p,direction,mode:'reach',weight:reach};
}

function obstacle(picker,from,to,pad) {
  const delta=to.clone().sub(from), distance=delta.length();
  if (distance<.001) return null;
  const hit=cast(picker,from,delta.normalize(),distance+pad*FOOT);
  return hit && from.clone().addScaledVector(delta,Math.max(0,hit.t-pad*FOOT));
}

// The Witch uses independent +Y sleeve meshes. The other rigs have nested
// shoulder, elbow and wrist pivots. Both use the same elbow circle.
function solve(limb,end,pole) {
  const {arm,elbow,wrist,shoulder,jointCap}=limb;
  if (!shoulder) return chain(arm,elbow,wrist,end,pole);
  const joint=hinge(shoulder,end,1.53,1.55,pole);
  jointCap.position.copy(joint);
  segment(arm,shoulder,joint);
  segment(elbow,joint,end);
  wrist.position.copy(end);
  return new Quaternion();
}

export function reach(rig,body,camera,tour,frame,dt) {
  const right=new Vector3(1,0,0).applyQuaternion(rig.group.quaternion);
  const ready=body.low || body.ceiling ? 0 : smoothstep(body.reveal,.23,.91);
  for (const limb of rig.arms) {
    const {s,arm,elbow,wrist}=limb, parent=arm.parent;
    const shoulder=position(arm), rest=position(wrist);
    const goal=ready ? target(body,camera,tour,frame,limb,shoulder,right) : null;
    limb.mode=goal?.weight ? goal.mode : 'idle';
    const blend=1-Math.exp(-dt*(s>0 ? 10 : 8));
    const amount=ready*(goal?.weight??0);
    limb.grip=(limb.grip??0)*(1-blend)+amount*blend;
    if (amount>0) {
      if (!limb.anchor || limb.anchor.distanceTo(goal.p)>3*FOOT) limb.anchor=goal.p.clone();
      else limb.anchor.lerp(goal.p,blend);
      limb.direction=goal.direction;
    }
    if (!ready || !limb.anchor || limb.grip<.003) continue;
    const goalPoint=rest.lerp(limb.anchor,limb.grip);
    const picker=tour?.picker;
    const block=obstacle(picker,shoulder,goalPoint,.23);
    if (block) goalPoint.copy(block);
    const start=wrist.quaternion.clone();
    // Carry the resting elbow into the solution so a new target does
    // not flip the sleeve to the opposite side of the shoulder.
    const natural=local(parent,position(elbow)).sub(arm.position).normalize();
    const pole=natural.lerp(new Vector3(s*(.68-.83*rig.squeeze),-1,-.25),limb.grip);
    let rotation=solve(limb,local(parent,goalPoint),pole);
    let joint=position(elbow);
    if (obstacle(picker,shoulder,joint,.17)) {
      rotation=solve(limb,local(parent,goalPoint),new Vector3(-s*.61,-1,.16));
      joint=position(elbow);
    }
    const limit=obstacle(picker,joint,position(wrist),.19);
    if (limit) rotation=solve(limb,local(parent,limit),new Vector3(-s*.4,-1,.3));
    const axis=limb.direction.clone().applyQuaternion(parent.getWorldQuaternion(new Quaternion()).invert());
    const hand=new Quaternion().setFromUnitVectors(new Vector3(0,limb.shoulder?1:-1,0),axis);
    wrist.quaternion.copy(start).slerp(rotation.invert().multiply(hand),limb.grip);
    const still=tour?.scare?.reduced?.matches;
    for (const [i,tip] of limb.curls.entries()) {
      const curl=limb.mode==='reach' ? .29+(still ? 0 : .16*Math.sin(body.age*4+s-i*.63)) : .52;
      tip.rotation.x-=limb.grip*curl;
    }
  }
}
