// The rigs use feet, +Y up, +Z forward. The floor and camera are in world
// meters. Solve in the parent joint's space so the bone lengths stay fixed.
import { Vector3, Quaternion, MathUtils } from 'three';
import { FOOT } from '../shared/kit.js';

const up=new Vector3(0,1,0), turn=Math.PI*2;
export const STRIDE=3.6;
const {clamp}=MathUtils;

// Intersect two spheres. The pole chooses the side on which the joint
// bends. Keep a slight bend even at full extension to avoid a joint flip.
export function hinge(start, end, a, b, pole) {
  const axis=end.clone().sub(start);
  const d=clamp(axis.length(),Math.abs(a-b)+.002,a+b-.002);
  if (axis.lengthSq()<1e-9) axis.set(0,-1,0);
  axis.normalize();
  end.copy(start).addScaledVector(axis,d);
  const along=(a*a-b*b+d*d)/(2*d);
  if (pole.lengthSq()<1e-6 || Math.abs(pole.clone().normalize().dot(axis))>.999) {
    if (Math.abs(axis.x)<.8) pole.set(1,0,0);
    else pole.set(0,0,1);
  }
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  return start.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
}

export function segment(mesh,start,end) {
  const axis=end.clone().sub(start);
  mesh.position.copy(start);
  mesh.scale.y=axis.length();
  mesh.quaternion.setFromUnitVectors(up,axis.normalize());
}

export function chain(upper,lower,tip,end,pole) {
  const start=upper.position;
  const middle=hinge(start,end,lower.position.length(),tip.position.length(),pole);
  upper.quaternion.setFromUnitVectors(lower.position.clone().normalize(),middle.clone().sub(start).normalize());
  const direction=end.clone().sub(middle).normalize().applyQuaternion(upper.quaternion.clone().invert());
  lower.quaternion.setFromUnitVectors(tip.position.clone().normalize(),direction);
  return upper.quaternion.clone().multiply(lower.quaternion);
}

export function followEyes(rig,camera,dt,weight) {
  let height=0;
  for (const face of rig.heads) {
    const {head,eye}=face, parent=head.parent;
    const p=parent.worldToLocal(camera.position.clone()).sub(head.position);
    const yaw=clamp(Math.atan2(p.x,p.z),-.89,.89);
    const pitch=clamp(Math.atan2(eye-p.y,Math.hypot(p.x,p.z)),-.48,.62);
    const k=1-Math.exp(-dt*11);
    face.yaw=(face.yaw??yaw)*(1-k)+yaw*k;
    face.pitch=(face.pitch??pitch)*(1-k)+pitch*k;
    // Keep the original flinch, tilt and the two brothers' different tells.
    head.rotation.y+=(face.yaw-head.rotation.y*.76)*weight;
    head.rotation.x+=(face.pitch-head.rotation.x*.65)*weight;
    height+=head.localToWorld(new Vector3(0,eye,.4)).y/FOOT;
  }
  return height/rig.heads.length;
}

export function plantFeet(rig,body,walker,dt) {
  const root=rig.group, {stride,phase}=body;
  const upright=!body.ceiling && !body.low;
  for (const leg of rig.legs) {
    const {s,thigh,shin,ankle,sole,row=0}=leg;
    // The two bipeds and the Witch alternate feet. The Twins use alternating
    // tripods. A cubic swing joins a stance that travels at the walk speed.
    const cycle=(phase/turn+.25+(s<0?.5:0)+row*.5);
    const t=cycle-Math.floor(cycle), u=Math.min(t*2,1);
    const lift=stride*Math.sin(Math.PI*u)**2;
    const forward=STRIDE*stride*(u*u*(3-2*u)-t-.25);
    const spread=rig.squeeze??0;
    const x=leg.toes ? leg.x*(1-.54*spread) : leg.x;
    const local=new Vector3(x,0,1.85*row+forward);
    const point=root.localToWorld(local.clone());
    let supported=upright;
    if (upright && walker) {
      const floor=walker.ground(point.x/FOOT,-point.z/FOOT,body.z);
      supported=floor!==null && Math.abs(floor-body.z)<1.35;
      if (supported) point.y=floor*FOOT;
    }
    // Keep the support foot fixed through small turns. Release it on a
    // step, a teleport or a stop. Only the moving foot lifts.
    if (t<.5 || stride<.8 || !upright) leg.planted=null;
    else if (!leg.planted || point.distanceTo(leg.planted)>.52*FOOT) leg.planted=point.clone();
    if (leg.planted) point.copy(leg.planted);
    leg.lift=lift;
    leg.support=supported ? point.clone() : null;
    root.worldToLocal(point);
    const rate=1-Math.exp(-dt*21);
    leg.floor=(leg.floor??point.y)*(1-rate)+point.y*rate;
    point.y=sole+leg.floor+lift*(leg.toes?.51:.36);
    if (leg.toes) {
      const hip=leg.hip.clone().applyMatrix4(leg.body.matrix);
      const knee=hinge(hip,point,1.63,2.72,new Vector3(s*(row?.78:.54),0,row||-.95));
      if (spread) {
        // Fold each tripod parallel to the door instead of swinging it
        // through the jamb. Rotate the pole about the hip-to-foot axis.
        const axis=point.clone().sub(hip).normalize();
        const tucked=hinge(hip,point,1.63,2.72,new Vector3(.025*s,0,row||-1));
        const a=knee.clone().sub(hip), b=tucked.sub(hip);
        const angle=Math.atan2(axis.dot(a.clone().cross(b)),a.dot(b)-a.dot(axis)*b.dot(axis));
        knee.copy(hip).add(a.applyAxisAngle(axis,angle*spread));
      }
      segment(thigh,hip,knee);
      segment(shin,knee,point);
      ankle.position.copy(point);
      ankle.rotation.set(.28*lift*Math.cos(u*Math.PI),s*(.35-row*.25),0);
      leg.toes.rotation.x=.32*lift;
    } else {
      const parent=thigh.parent;
      parent.worldToLocal(root.localToWorld(point));
      const rotation=chain(thigh,shin,ankle,point,new Vector3(.09*s,0,1));
      const base=parent===root ? new Quaternion() : parent.quaternion;
      ankle.quaternion.copy(rotation.premultiply(base)).invert();
      ankle.rotateX(.24*lift*Math.cos(u*Math.PI));
    }
  }
}
