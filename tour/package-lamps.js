import { Color, Matrix4, PointLight, Vector3 } from 'three';
import { hearth } from '../build/engine/hearth.js';
import { emitters } from '../build/library.js';
import { toWorld } from '../build/engine/kit.js';

// The native package picker keeps the furniture root at identity. Apply the
// library placement to a copy of each local lamp, just as for the meshes.
export function packageLamps(data, scene, furniture) {
  const objects = new Map(furniture.map(item => [item.source, item]));
  const fixed = new Map(scene.children.map(group => [group.name, group]));
  const lamps = [], fires = [];
  function add(owner, lights, placement) {
    for (const { at, light } of lights) {
      const power = Math.max(...light);
      if (!(power > 0)) continue;
      const point = at.clone();
      if (placement) point.applyMatrix4(placement);
      lamps.push({
        owner, point, position: new Vector3(), hidden: false, strength: 0, score: 0,
        color: new Color(...light).multiplyScalar(1 / power),
        power: Math.min(1.15, power * .36),
        range: Math.min(3.6, 1.6 + power * .6)
      });
    }
  }
  for (const item of data.groups) {
    const object = objects.get(item);
    const owner = object?.group ?? fixed.get(item.name) ?? scene;
    if (object?.lamps) {
      const placement = new Matrix4().makeRotationY(item.turn * Math.PI / 180);
      placement.setPosition(toWorld(...item.at));
      add(owner, object.lamps, placement);
    } else add(owner, emitters(item));
    const fire = hearth(item);
    if (fire) {
      owner.add(fire.group);
      fires.push(fire.group);
      add(fire.group, fire.lamps);
    }
  }
  // Preserve the original lampshade, bulb and screen settings, including
  // the shared finish vectors used by the SD copies.
  const emittersInUse = new Map();
  let lastPower = 1;
  function fadeFixtures(power) {
    if (power === lastPower) return;
    if (lastPower === 1) scene.traverse(({material:m}) => {
      if (m?.userData?.def?.glow && m.fg) emittersInUse.set(m.fg, m.fg.w);
      else if (m?.emissive?.getHex()) emittersInUse.set(m, m.emissiveIntensity);
    });
    for (const [part, strength] of emittersInUse) {
      if (part.isVector4) part.w = strength * power;
      else part.emissiveIntensity = strength * power;
    }
    for (const fire of fires) {
      fire.visible = power > 0;
      fire.traverse(mesh => { if (mesh.material) mesh.material.opacity = power; });
    }
    if (power === 1) emittersInUse.clear();
    lastPower = power;
  }

  // Keep the shader's light count constant. Preference for the current pair
  // avoids switching back and forth at the midpoint between two fixtures.
  const slots = [];
  for (let i = 0; i < Math.min(2, lamps.length); i++) {
    const light = new PointLight(0xffffff, 0, 1, 1.6);
    scene.add(light);
    slots.push({ light, current: null, fade: 0 });
  }
  const forward = new Vector3(), delta = new Vector3();
  let previous = 0;
  return (camera, dusk = 0) => {
    const power = 1 - Math.min(1, Math.max(0, (dusk - .28) / .25));
    fadeFixtures(power);
    if (!slots.length) return;
    const now = performance.now();
    // The tour pauses after eight unchanged draws. Finish both halves of a
    // crossfade in that window, even on a high refresh rate display.
    const step = previous ? Math.max(.25, Math.min(.5, (now - previous) / 80)) : 1;
    previous = now;
    camera.getWorldDirection(forward);
    let first = null, second = null, lastOwner = null, hidden = false;
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      if (lamp.owner !== lastOwner) {
        lastOwner = lamp.owner;
        let parent = lastOwner;
        while (parent && parent.visible && parent !== scene) parent = parent.parent;
        hidden = parent !== scene;
        if (!hidden) lastOwner.updateWorldMatrix(true, false);
      }
      lamp.hidden = hidden;
      if (hidden) continue;
      lamp.position.copy(lamp.point).applyMatrix4(lamp.owner.matrixWorld);
      delta.subVectors(lamp.position, camera.position);
      const d2 = delta.lengthSq();
      if (d2 >= 49) continue;
      const retained = slots[0].current === lamp || slots[1]?.current === lamp;
      const facing = delta.dot(forward) / Math.sqrt(.01 + d2);
      lamp.strength = lamp.power * Math.min(1, (49 - d2) / 24);
      lamp.score = lamp.strength * (1 + .45 * facing) * (retained ? 1.25 : 1) / (1 + d2);
      if (!first || lamp.score > first.score) {
        second = first;
        first = lamp;
      } else if (!second || lamp.score > second.score) second = lamp;
    }
    // Keep retained lights in their original slots even if their ranking flips.
    if (second && (slots[0].current === second || slots[1].current === first)) {
      const swap = first;
      first = second;
      second = swap;
    } else if (!second && first && slots[1]?.current === first) {
      second = first;
      first = null;
    }
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i], light = slot.light, target = i ? second : first;
      if (slot.current !== target) {
        // Fade at the old position before reassigning the light. A hidden
        // furnishing must stop contributing immediately.
        slot.fade = slot.current?.hidden ? 0 : Math.max(0, slot.fade - step);
        light.intensity = slot.fade ? slot.current.strength * slot.fade * power : 0;
        if (slot.fade) continue;
        slot.current = target;
        if (!target) continue;
        light.color.copy(target.color);
        light.distance = target.range;
      }
      if (target) {
        light.position.copy(target.position);
        slot.fade = Math.min(1, slot.fade + step);
        light.intensity = target.strength * slot.fade * power;
      }
    }
  };
}
