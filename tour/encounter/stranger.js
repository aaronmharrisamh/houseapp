// All four rigs use feet, Y up and +Z forward. Keep the figures on the
// eye-only layer and use the room exposure for their light and shade.
import * as THREE from 'three';
import { attribute, float, hash, length, normalViewGeometry, positionView, screenCoordinate, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stoop, reach } from './reach.js';
import { STRIDE, followEyes, plantFeet } from './motion.js';
import { stranger } from './creatures/stranger.js';
import { alien } from './creatures/alien.js';
import { twins } from './creatures/twins.js';
import { witch } from './creatures/witch.js';
import { FOOT, toWorld } from '../shared/kit.js';
import { EYE_ONLY } from '../navigation/marker.js';

export const TALL = 8.4;

// Transfer each paint color to its vertices. A bone draws all its fixed
// details together, even if the face or clothes have many different colors.
function batch(group, material) {
  const fixed = [];
  for (const node of group.children) {
    if (node.isGroup) { batch(node, material); continue; }
    const g = node.geometry;
    g.deleteAttribute('uv');
    const data = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) node.material.color.toArray(data, i);
    g.setAttribute('tint', new THREE.BufferAttribute(data, 3));
    node.material = material;
    fixed.push(node);
  }
  if (fixed.length < 2) return;
  const geometry = mergeGeometries(fixed.map(mesh => {
    mesh.updateMatrix();
    return mesh.geometry.applyMatrix4(mesh.matrix);
  }));
  group.remove(...fixed);
  group.add(new THREE.Mesh(geometry, material));
}

export class Stranger {
  constructor(scene, gain) {
    this.level = uniform(1);
    this.gone = uniform(0);
    this.shade = uniform(1);
    const shade = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    shade.userData.noShadow = true;
    shade.colorNode = vec3(0);
    shade.opacityNode = smoothstep(float(0.5), float(0.05), length(uv().sub(0.5))).mul(0.62).mul(this.shade).mul(this.gone.oneMinus());
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(3.4 * FOOT, 3.4 * FOOT).rotateX(-Math.PI / 2), shade);
    this.dark.layers.set(EYE_ONLY);
    this.dark.renderOrder = 5;
    // The six feet share one extra draw. Each shadow sits on the level
    // sampled by the gait, so a lifted foot cannot drag its shadow uphill.
    this.contacts = new THREE.InstancedMesh(this.dark.geometry,shade,6);
    this.contacts.layers.set(EYE_ONLY);
    this.contacts.frustumCulled = false;
    this.contacts.renderOrder = 5;
    this.contacts.count = 0;
    this.dark.add(this.contacts);
    scene.add(this.dark);
    this.all = [this.dark];
    this.forms = new Map();
    const normal = normalViewGeometry;
    const key = normal.dot(vec3(-0.5, 0.65, 0.55)).max(0).mul(0.82).add(0.27);
    const rim = normal.z.abs().oneMinus().pow(3).mul(vec3(0.064, 0.102, 0.123));
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    material.colorNode = attribute('tint', 'vec3').mul(key).add(rim).mul(this.level).div(gain);
    material.maskNode = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4096))).greaterThanEqual(this.gone);
    material.userData.noShadow = true;
    // A screen-door fade preserves depth ordering between overlapping
    // fingers. Keep the eyes clear even if the camera turns into an arm.
    const sleeve = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    sleeve.colorNode = material.colorNode;
    sleeve.userData.noShadow = true;
    const depth = positionView.length().div(FOOT);
    const outside = smoothstep(.105,.265,positionView.xy.length().div(positionView.z.abs().max(.001)));
    const coverage = smoothstep(.24,1.52,depth).mul(outside.max(smoothstep(2.3,4.1,depth)));
    sleeve.maskNode = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4096))).lessThan(coverage.mul(this.gone.oneMinus()));
    const paint = tint => ({ color: new THREE.Color(tint) });
    for (const [name, makeRig] of Object.entries({ stranger, witch, twins, alien })) {
      const group = new THREE.Group();
      group.name = name;
      const rig = {group};
      const animate = makeRig({ group, paint, rig });
      batch(group, material);
      for (const limb of rig.arms) {
        for (const node of [limb.arm,limb.elbow,limb.wrist,limb.jointCap]) {
          node?.traverse(child => { if (child.isMesh) child.material=sleeve; });
        }
      }
      animate(0, 0, 0, 0);
      group.traverse(node => node.layers.set(EYE_ONLY));
      scene.add(group);
      this.forms.set(name, { ...rig, animate });
      this.all.push(group);
    }
    this.choose('stranger');
  }
  get root() { return this.forms.get(this.kind).group; }
  get shown() { return !!this.present; }
  choose(kind) {
    this.hide();
    this.kind = kind;
    this.pose();
    this.age = this.phase = this.stride = 0;
    this.contacts.count = 0;
    this.last = this.eyeHeight = null;
    const rig = this.forms.get(kind);
    for (const face of rig.heads) face.yaw = face.pitch = null;
    for (const arm of rig.arms) { arm.anchor=null; arm.grip=0; arm.mode='idle'; }
    for (const leg of rig.legs) leg.planted = leg.floor = null;
    this.play('stand');
  }

  // Low poses fit under the sight line. The twins enter feet first from above.
  pose(reveal = 1, low = 0, ceiling = 0) {
    Object.assign(this, { reveal, low, ceiling, roll: ceiling ? Math.PI * (1 - reveal) : 0 });
  }
  get height() { return this.scale * (1 - this.low * 0.67); }
  get baseZ() {
    if (!this.ceiling) return this.z;
    const half = TALL * this.height / 2;
    return this.z + half * (1 - Math.cos(this.roll)) + (this.ceiling - 2 * half) * (1 - this.reveal);
  }
  get faceZ() {
    if (this.eyeHeight != null && !this.low && !this.ceiling) return this.z + this.eyeHeight;
    return this.baseZ + Math.cos(this.roll) * this.height * (this.kind === 'witch' ? 6.52 + this.reveal * 0.73 : 7.25); }

  // Puts it at a place in feet. scale 1 is 8.4 feet tall.
  put(x, y, z, scale = 0.8) {
    Object.assign(this, { x, y, z, scale });
    const body = this.root;
    body.position.copy(toWorld(x, y, this.baseZ));
    const breadth = scale * FOOT * (1 - this.low * 0.34);
    body.scale.set(breadth, this.height * FOOT, breadth);
    body.rotation.z = this.roll;
    this.dark.position.copy(toWorld(x, y, z + 0.03));
    this.dark.scale.setScalar(scale);
    this.dark.visible = !this.ceiling;
    this.present = body.visible = true;
  }
  hide() { this.present = false; for (const mesh of this.all) mesh.visible = false; this.gone.value = 0; }

  play(name) { this.move = name; }

  step(seconds, camera, tour) {
    if (!this.shown) return '';
    // At full dissolve, also exclude the rig from auxiliary depth passes.
    this.root.visible = this.gone.value < 1;
    this.dark.visible = this.root.visible && !this.ceiling;
    const rig = this.forms.get(this.kind), p = rig.group.position, c = camera.position;
    const walk = this.move === 'walk' || this.move === 'run';
    const dx = this.last && walk ? this.x - this.last[0] : 0;
    const dy = this.last && walk ? this.y - this.last[1] : 0;
    const distance = this.last && walk ? Math.hypot(dx,dy,this.z-this.last[2]) : 0;
    const yaw = Math.hypot(dx,dy) > .001 && distance < 1 ? Math.atan2(dx,-dy) : Math.atan2(c.x-p.x,c.z-p.z);
    const previous = rig.group.rotation.y;
    const angle = Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous));
    rig.group.rotation.y = !this.last || !seconds ? yaw : previous + angle * (1 - Math.exp(-seconds * 4.6));
    this.age += seconds;
    this.last = [this.x, this.y, this.z];
    if (distance < 1) this.phase += distance * 2 * Math.PI / (STRIDE * this.scale);
    const target = walk && seconds > 0 ? Math.min(1, distance / (seconds * 1.9)) : 0;
    this.stride += (target - this.stride) * (1 - Math.exp(-seconds * 9));
    const flinch = this.move === 'twitch' ? Math.sin(Math.PI * this.reveal) * Math.sin(this.reveal * 10) : 0;
    rig.animate(this.age, this.reveal, this.stride, this.phase, flinch);
    const frame=stoop(rig,this,tour);
    plantFeet(rig,this,tour?.walker,seconds);
    this.contacts.count=0;
    if (!this.ceiling && !this.low) {
      const matrix=new THREE.Matrix4(), point=new THREE.Vector3();
      for (const leg of rig.legs) {
        if (!leg.support) continue;
        this.dark.worldToLocal(point.copy(leg.support));
        const size=.33-.14*leg.lift;
        matrix.makeScale(size,1,size*1.16).setPosition(point.x,point.y+.022*FOOT,point.z);
        this.contacts.setMatrixAt(this.contacts.count++,matrix);
      }
      this.contacts.instanceMatrix.needsUpdate=true;
    }
    reach(rig,this,camera,tour,frame,seconds);
    const eye = followEyes(rig,camera,seconds,this.reveal);
    this.eyeHeight = this.low || this.ceiling ? null : eye-this.z;
    return `${this.kind} ${this.age.toFixed(3)} ${p.x.toFixed(2)} ${p.z.toFixed(2)} ${this.gone.value.toFixed(2)} ${this.level.value.toFixed(2)} ${this.scale}`;
  }
}
