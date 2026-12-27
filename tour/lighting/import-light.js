// Package lighting follows the extents of the selected house.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sky } from '../../v001/textures.js';
import { toWorld } from '../shared/kit.js';
import { Tracer } from './tracer.js';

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
