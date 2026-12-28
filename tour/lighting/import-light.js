// Package lighting follows the extents of the selected house.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sky } from '../../v001/textures.js';
import { toWorld } from '../shared/kit.js';
import { Tracer } from './tracer.js';

// Capture the original settings once. The tour and SD preview share these
// lights, so returning to daylight never depends on the previous frame.
export function sunset(scene, sun) {
  const ambient = scene.children.filter(o => (o.isAmbientLight || o.isDirectionalLight) && o !== sun)
    .map(o => ({light:o, power:o.intensity, color:o.color.clone()}));
  const position = sun.position.clone(), color = sun.color.clone(), power = sun.intensity;
  const sky = scene.backgroundIntensity, environment = scene.environmentIntensity;
  const gold = new THREE.Color(0xff803d), dusk = new THREE.Color(0xffc499), blue = new THREE.Color(0x8daeff);
  const fade = THREE.MathUtils.smoothstep;
  let last = 0, elevation = 0;
  return fraction => {
    if (fraction === last) return;
    last = fraction;
    const evening = fade(fraction, 0, .42), night = fade(fraction, .25, .62);
    sun.color.copy(color).lerp(gold, evening);
    sun.intensity = power * (1 - .45 * evening) * (1 - night);
    // Update the shadow map in steps while the sun is still visible.
    const next = Math.round(evening * 24);
    if (elevation !== next) {
      elevation = next;
      sun.position.copy(position);
      sun.position.y -= (position.y - sun.target.position.y) * .94 * next / 24;
      sun.shadow.needsUpdate = true;
    }
    scene.backgroundIntensity = sky * (1 - .68 * evening) * (1 - .97 * night);
    scene.environmentIntensity = environment * (1 - .68 * evening) * (1 - .95 * night);
    for (const {light, power, color} of ambient) {
      light.color.copy(color).lerp(dusk, evening).lerp(blue, night);
      light.intensity = power * (1 - .55 * evening) * (1 - .855 * night);
    }
  };
}

export function roomEnvironment(renderer) {
  const room = new RoomEnvironment(), maker = new THREE.PMREMGenerator(renderer);
  const texture = maker.fromScene(room, .03).texture;
  room.dispose();
  maker.dispose();
  return texture;
}

export function packageLighting(renderer, scene, house, { fixed, furniture }) {
  scene.background = sky();
  scene.environment = roomEnvironment(renderer);
  scene.environmentIntensity = .38;
  scene.add(new THREE.AmbientLight(0xfffdfa, 1.34));
  for (const [x, y, z, power, color] of [[.3, 1, .35, .6, 0xf2f6ff], [-.8, -.5, .75, .42, 0xfffaf2]]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.copy(toWorld(x, y, z));
    scene.add(light);
  }
  const radius = house.shadowRadius ?? 18;
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
  const center = toWorld(...(house.sunCenter ?? house.start.slice(0, 3)));
  sun.position.copy(center).addScaledVector(toWorld(.5, .71, .5).normalize(), 2 * radius + 4);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 2, far: radius * 4 + 4 });
  Object.assign(sun.shadow, { bias: -.0004, normalBias: .012, radius: 2.4, autoUpdate: false, needsUpdate: true });
  scene.add(sun, sun.target);
  return { sun, tracer: new Tracer(fixed, furniture), windows: [] };
}
