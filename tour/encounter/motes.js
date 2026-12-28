// A small volume of suspended dust, in world meters. Wrap each mote at the
// edge of the volume so the player walks through it as the camera moves.
import * as THREE from 'three';
import { length, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { EYE_ONLY } from '../navigation/marker.js';

const RANGE = 3.6, COUNT = 860;
const wrap = (v, center) => v - 2 * RANGE * Math.round((v - center) / (2 * RANGE));

export function makeMotes(scene, gain) {
  const amount = uniform(0);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.userData.noShadow = true;
  material.colorNode = vec3(0.74, 0.76, 0.77).div(gain);
  material.opacityNode = smoothstep(0.05, 0.5, length(uv().sub(0.5))).oneMinus().mul(amount);
  const dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, COUNT);
  dust.name = 'suspended dust';
  dust.layers.set(EYE_ONLY);
  dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dust.frustumCulled = false;
  dust.visible = false;
  dust.renderOrder = 7;
  scene.add(dust);

  let seed = 3185, time = 0;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const motes = Array.from({ length: COUNT }, () => ({
    x: random() * 2 * RANGE, y: random() * 2 * RANGE, z: random() * 2 * RANGE,
    phase: random() * Math.PI * 2, fall: 0.015 + random() * 0.052, size: 0.005 + random() ** 2 * 0.014,
  }));
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3(), scale = new THREE.Vector3();
  return (seconds, camera, strength) => {
    dust.visible = strength > 0;
    if (!dust.visible) return;
    time += seconds;
    amount.value = strength * 0.42;
    const eye = camera.position;
    let drawn = 0;
    for (const mote of motes) {
      const phase = mote.phase + time * (0.4 + mote.fall * 8);
      point.set(wrap(mote.x + 0.12 * Math.sin(phase), eye.x),
        wrap(mote.y - time * mote.fall + 0.036 * Math.sin(phase * 1.7), eye.y),
        wrap(mote.z + 0.09 * Math.cos(phase), eye.z));
      const d = point.distanceTo(eye);
      if (d > RANGE || d < 0.3) continue;
      const fade = THREE.MathUtils.smoothstep(d, 0.3, 0.85) * (1 - THREE.MathUtils.smoothstep(d, 2.6, RANGE));
      scale.setScalar(mote.size * fade * (0.85 + 0.15 * Math.sin(phase * 2)));
      dust.setMatrixAt(drawn++, matrix.compose(point, camera.quaternion, scale));
    }
    dust.count = drawn;
    dust.instanceMatrix.needsUpdate = true;
  };
}

// A stationary core and a few drifting sparks mark the next turn. Scene
// depth hides them behind walls. They cannot appear in a mirror or a map.
export function makeGuideLight({scene,camera,toWorld}) {
  const radius=length(uv().sub(.5)).mul(2);
  const material=new THREE.MeshBasicNodeMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  });
  material.colorNode=vec3(1.6,1.02,.38);
  material.opacityNode=smoothstep(0,1,radius).oneMinus().pow(4).mul(.48)
    .add(smoothstep(.012,.065,radius).oneMinus());
  material.userData.noShadow=true;
  const glow=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,6);
  glow.name='Door clue';
  glow.layers.set(EYE_ONLY);
  glow.frustumCulled=false;
  glow.visible=false;
  glow.renderOrder=7;
  scene.add(glow);
  const matrix=new THREE.Matrix4(), scale=new THREE.Vector3();
  let time=0;
  return (cue,dt,reduced)=>{
    glow.visible=!!cue;
    if (!cue) return '';
    if (!reduced) time+=dt;
    const tick=reduced ? 0 : Math.floor(time*20);
    const [x,y,z]=cue.point;
    for (let i=0;i<glow.count;i++) {
      const phase=i*2.4+tick*.067, radius=i ? .18+.045*i : 0;
      const at=toWorld(x+Math.sin(phase)*radius,y+Math.cos(phase)*radius,
        z+(cue.near ? 3.5 : 2.6)+Math.sin(phase*1.7)*(i ? .35 : .085));
      scale.setScalar(i ? .13 : .95+.04*Math.sin(phase));
      glow.setMatrixAt(i,matrix.compose(at,camera.quaternion,scale));
    }
    glow.instanceMatrix.needsUpdate=true;
    return 'clue'+tick+cue.point.join();
  };
}
