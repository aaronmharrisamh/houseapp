// The ring on the floor. A thin ring shows where a click goes, and a second ring shows the goal until the person is there.
// It is a part of the house, so furniture and walls hide it. Only the eye of the person sees it: it is on a layer of its
// own, so it is not in the reflections.
import * as THREE from 'three';
import { abs, float, fract, fwidth, length, max, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { FOOT, toWorld } from '../shared/kit.js';

export const EYE_ONLY = 1;                    // the layer
const WIDE = 1.9;                              // feet: the square around the ring

export class Marker {
  // gain is the exposure. The ring divides by it, so it is white in each room.
  constructor(scene, camera, gain, picker) {
    this.picker = picker;
    camera.layers.enable(EYE_ONLY);
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), far = length(uv().sub(0.5)).mul(2), soft = fwidth(far).mul(1.2).max(0.004);
    const line = (at, thick) => smoothstep(float(thick).add(soft), float(thick), abs(far.sub(at))), disk = at => smoothstep(float(at).add(soft), float(at), far);
    const make = (name, shape) => {
      const strength = uniform(0), material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
      material.name = `marker ${name}`;
      material.userData.noShadow = true;
      material.colorNode = vec3(1).div(gain);
      material.opacityNode = shape.mul(strength).clamp();
      const mesh = new THREE.Mesh(plane, material);
      mesh.name = `marker ${name}`;
      mesh.scale.setScalar(WIDE * FOOT);
      mesh.layers.set(EYE_ONLY);
      mesh.renderOrder = 5;
      scene.add(mesh);
      return { mesh, strength, want: 0, to: new THREE.Vector3(), fresh: true };
    };
    this.time = uniform(0);
    // Below the pointer: a ring and a very light surface in it. The goal: a point, and a ring that grows and fades.
    this.hover = make('hover', max(line(0.6, 0.022).mul(0.92), disk(0.6).mul(0.13)));
    const phase = fract(this.time.mul(0.85));
    this.goal = make('goal', max(disk(0.13).mul(0.95), max(line(0.42, 0.022).mul(0.85), line(phase.mul(0.55).add(0.42), 0.016).mul(phase.oneMinus().mul(0.7)))));
    this.all = [this.hover, this.goal];
  }

  // The height of the rug or the floor at a free place.
  put(one, place) {
    one.want = place ? 1 : 0;
    if (!place) return;
    const [x, y, z] = place, top = this.picker.below(x, y, z + 0.5, { far: 0.6 }), high = top && Math.abs(top.z - z) < 0.4 ? top.z : z;
    one.to.copy(toWorld(x, y, high + 0.022));
    if (one.mesh.position.distanceTo(one.to) > 1.2 || one.strength.value < 0.02) one.mesh.position.copy(one.to);
  }

  // Returns a text that changes while something moves, so that the page draws a new picture.
  step(seconds, place, goal) {
    this.put(this.hover, place);
    if (goal !== this.goalNow) { this.goalNow = goal; this.time.value = 0; this.put(this.goal, goal); }
    this.time.value += seconds;
    for (const one of this.all) {
      const { strength, mesh, want, to } = one;
      strength.value += (want - strength.value) * (1 - Math.exp(-seconds * 15));
      if (Math.abs(want - strength.value) < 0.01) strength.value = want;
      mesh.position.lerp(to, 1 - Math.exp(-seconds * 30));
      if (mesh.position.distanceToSquared(to) < 1e-7) mesh.position.copy(to);
      mesh.visible = strength.value > 0;
    }
    return this.all.map(o => (o.mesh.visible ? `${o.strength.value.toFixed(2)}${o.mesh.position.toArray().map(v => v.toFixed(3))}` : '')).join() + (goal ? this.time.value.toFixed(2) : '');
  }
  // Without the rings, for a photo.
  hide() { for (const one of this.all) { one.strength.value = one.want = 0; one.mesh.visible = false; } this.goalNow = null; }
}
