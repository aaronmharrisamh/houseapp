import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The listener. Its two fans unfold before it opens the jaws. Shapes with
// the same finish on a rigid part share a draw call, including all the teeth.
export function alien({ group, paint, rig }) {
  const black = '#080711', skin = '#242335', shell = '#425461', rim = '#8aa69e';
  const ivory = '#ded9bb', throat = '#663747', iris = '#ecb058';
  const batches = new Map();
  function joint(parent, x, y, z) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    parent.add(pivot);
    batches.set(pivot, new Map());
    return pivot;
  }
  function add(pivot, color, geometry) {
    const byColor = batches.get(pivot);
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color).push(geometry);
  }
  function oval(pivot, color, x, y, z, w, h, d, turn = 0) {
    add(pivot, color, new THREE.SphereGeometry(1, 22, 14).scale(w, h, d).rotateZ(turn).translate(x, y, z));
  }
  // Taper a horn or tendon along a curve. The last radius is often just a point.
  function spine(pivot, color, radius, tip, ...path) {
    const curve = new THREE.CatmullRomCurve3(path.map(v => new THREE.Vector3(...v)));
    const steps = 6 * path.length, sides = 10;
    const tube = new THREE.TubeGeometry(curve, steps, radius, sides);
    const p = tube.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const center = curve.getPointAt(i / steps), scale = 1 + (tip / radius - 1) * i / steps;
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        v.fromBufferAttribute(p, k).sub(center).multiplyScalar(scale).add(center);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
    tube.computeVertexNormals();
    add(pivot, color, tube);
  }

  const hips = joint(group, 0, 3.58, 0), chest = joint(hips, 0, 1.56, 0);
  const neck = joint(chest, 0, 0.7, 0), head = joint(neck, 0, 1.41, 0.32);
  oval(hips, skin, 0, 0.09, 0, 0.56, 0.42, 0.37);
  oval(hips, black, 0, 0.91, 0, 0.35, 1.02, 0.29);
  for (let i = 0; i < 5; i++) oval(hips, shell, 0, 0.25 + i * 0.19, 0.04, 0.29 + 0.013 * i, 0.126, 0.29);
  oval(chest, black, 0, 0.07, 0, 0.71, 0.93, 0.42);
  spine(neck, skin, 0.27, 0.2, [0, -0.22, 0], [0, 0.74, -0.24], [0, 1.17, 0.28]);
  for (let i = 0; i < 6; i++) {
    oval(neck, shell, 0, 0.16 + i * 0.14, -0.13 + 0.013 * i * i, 0.237, 0.069, 0.238);
    spine(neck, shell, 0.101, 0.003, [0, i * 0.15, -0.21], [0, i * 0.15 + 0.06, -0.49], [0, i * 0.15 + 0.2, -0.62]);
  }
  oval(chest, throat, 0, 0.1, 0.39, 0.119, 0.52, 0.073);
  oval(chest, iris, 0, 0.24, 0.46, 0.025, 0.21, 0.018);
  oval(head, skin, 0, 0.12, -0.1, 0.61, 0.72, 0.55);
  oval(head, shell, 0, 0.48, -0.12, 0.5, 0.61, 0.48);
  oval(head, throat, 0, -0.37, 0.32, 0.31, 0.46, 0.16);
  oval(head, black, 0, -0.38, 0.377, 0.24, 0.39, 0.143);
  // A second mouth extends between the two outer rows of teeth.
  const palate = joint(head, 0, -0.49, 0.48);
  oval(palate, throat, 0, -0.08, 0, 0.151, 0.19, 0.118);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.055;
    spine(palate, ivory, 0.026, 0.001, [x, -0.085, 0.07], [x, 0, 0.14], [x * 0.61, 0.09 + 0.028 * (i % 2), 0.142]);
    spine(head, ivory, 0.031, 0.001, [x, -0.124, 0.456], [x, -0.172, 0.541], [x * 1.3, -0.231 - Math.abs(x) * 0.5, 0.547]);
  }
  const sides = [-1, 1].map(s => {
    // Double-row eyes set into the crescent shell of the skull.
    const eye = joint(head, s * 0.255, 0.02, 0.41);
    for (let i = 0; i < 2; i++) {
      const x = s * (0.255 + 0.12 * i), y = 0.02 + 0.27 * i, k = 1 - 0.46 * i, z = 0.41 - i * 0.075;
      oval(head, black, x, y, z, 0.237 * k, 0.16 * k, 0.092, s * 0.48);
      const lens = i ? head : eye, cx = i ? x : 0, cy = i ? y : 0, cz = i ? z : 0;
      oval(lens, iris, cx, cy, cz + 0.074, 0.09 * k, 0.099 * k, 0.034);
      add(lens,'#fff3b9',new THREE.TorusGeometry(.078*k,.008*k,7,24).scale(1,1.15,1).translate(cx,cy,cz+.091));
      oval(lens, black, cx, cy, cz + 0.105, 0.019 * k, 0.1 * k, 0.007);
      oval(lens, ivory, cx - 0.033 * k, cy + 0.04 * k, cz + 0.108, 0.015, 0.019, 0.012);
      spine(head, rim, 0.028 * k, 0.002, [x - 0.18 * k * s, y + 0.043 * k, z + 0.05], [x, y + 0.164 * k, z + 0.025], [x + 0.25 * k * s, y + 0.224 * k, z - 0.074]);
    }
    spine(head, rim, 0.046, 0.004, [0.03 * s, 0.1, 0.49], [0.24 * s, 0.59, 0.365], [0.14 * s, 0.93, 0.165], [0.07 * s, 1.1, -0.11]);
    // A line of recessed sensory pits follows each brow down to the nose.
    oval(head, shell, s * 0.039, -0.041, 0.46, 0.064, 0.117, 0.054, s * 0.42);
    oval(head, black, s * 0.041, -0.065, 0.509, 0.023, 0.052, 0.015, s * 0.42);
    for (let i = 0; i < 3; i++) {
      const x = s * (0.072 + 0.034 * i), y = 0.233 + 0.089 * i, z = 0.436 - i * 0.027;
      oval(head, black, x, y, z, 0.044, 0.05, 0.024);
      oval(head, iris, x, y, z + 0.02, 0.026 - i * 0.005, 0.028 - i * 0.005, 0.012);
    }
    for (let i = 0; i < 4; i++) {
      const at = 0.41 + i * 0.126;
      spine(head, skin, 0.051, 0.003, [s * 0.116, at, 0.343 - i * 0.019], [s * (0.41 - i * 0.042), at + 0.1, 0.2 - i * 0.035], [s * 0.45, at + 0.24, -0.254]);
    }
    // Overlapping cheek scutes. The luminous edge continues along each
    // of the carapace ridges to the base of the fan.
    for(let i=0;i<4;i++) {
      const x=.45-.048*i,y=-.056-.079*i;
      oval(head,shell,s*x,y,.284,.102,.098,.118,s*.28);
      spine(head,rim,.018,.004,[s*(x-.08),y-.05,.355],[s*x,y,.407],[s*(x+.084),y+.046,.346]);
    }
    const fan = joint(head, 0.48 * s, 0.14, -0.14), frill = joint(fan, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const lobe = i < 4 ? fan : frill;
      const y = 0.73 - i * 0.213, reach = 0.98 - 0.017 * (i - 2) ** 2;
      spine(lobe, shell, 0.126, 0.005, [0, -i * 0.037, 0], [0.41 * s, y * 0.26, -0.15], [s * reach, y, -0.44]);
      spine(lobe, rim, 0.026, 0.004, [0, -i * 0.037, 0.126], [0.41 * s, y * 0.26, -0.076], [s * reach, y, -0.44]);
      if (i < 6) {
        spine(lobe, throat, 0.112, 0.008, [0.24 * s, y * 0.12 - 0.06, -0.12], [0.51 * s, y * 0.44 - 0.058, -0.216], [s * reach * 0.86, y * 0.84 - 0.104, -0.36]);
        spine(lobe, iris, 0.018, 0.003, [0.34 * s, y * 0.21 - 0.05, -0.06], [0.55 * s, y * 0.46 - 0.049, -0.165], [s * reach * 0.78, y * 0.71 - 0.084, -0.31]);
      }
    }
    const jaw = joint(head, s * 0.39, -0.13, 0.3);
    spine(jaw, shell, 0.18, 0.026, [0, 0, 0], [0.014 * s, -0.36, 0.13], [-0.19 * s, -0.72, 0.32], [-0.34 * s, -0.78, 0.39]);
    spine(jaw, rim, 0.039, 0.002, [0.13 * s, 0.07, 0.04], [0.11 * s, -0.36, 0.176], [-0.138 * s, -0.72, 0.34], [-0.32 * s, -0.79, 0.414]);
    const tusk = joint(jaw, -s * 0.259, -0.759, 0.363);
    spine(tusk, ivory, 0.067, 0.002, [0, 0, 0], [-s * 0.094, 0.019, 0.111], [-s * 0.163, 0.171, 0.174]);
    for (let i = 0; i < 7; i++) {
      const y = -0.07 - i * 0.087, z = 0.09 + i * 0.039;
      spine(jaw, ivory, 0.046, 0.002, [-0.11 * s, y, z], [-0.21 * s, y - 0.05, z + 0.08], [-(0.29 + (i % 2) * 0.062) * s, y - 0.03, z + 0.15]);
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.69 - i * 0.21, x = s * (0.88 - i * 0.079);
      spine(chest, skin, 0.105, 0.065, [x, y, -0.12], [x * 0.72, y - 0.15, -0.32], [0, y + 0.03, -0.41]);
      spine(hips, skin, 0.077, 0.018, [s * 0.26, 0.24 + i * 0.189, 0.117], [s * 0.43, 0.34 + i * 0.189, -0.09], [s * 0.32, 0.55 + i * 0.189, -0.25]);
      spine(chest, shell, 0.12, 0.016, [x, y, -0.12], [x * 0.77, y - 0.15, 0.31], [s * 0.05, y - 0.37, 0.47]);
      spine(chest, rim, 0.032, 0.004, [x, y + 0.1, 0], [x * 0.72, y - 0.093, 0.39], [s * 0.09, y - 0.36, 0.497]);
    }

    const arm = joint(chest, 0.9 * s, 0.59, 0);
    oval(arm, shell, 0, 0, 0, 0.305, 0.26, 0.32);
    for (let i = 0; i < 3; i++) {
      const y = 0.14 - i * 0.144;
      spine(arm, shell, 0.153, 0.005, [s * 0.13, y, 0.013], [s * 0.321, y + 0.068, -0.05], [s * (0.52 - i * 0.049), y + 0.236, -0.148]);
      spine(arm, rim, 0.033, 0.002, [-0.18 * s, y, 0.207], [s * 0.234, y + 0.012, 0.215], [s * (0.52 - i * 0.049), y + 0.236, -0.148]);
    }
    spine(arm, skin, 0.191, 0.119, [0, 0, 0], [s * 0.34, -0.92, -0.22], [s * 0.48, -1.91, 0]);
    spine(arm, rim, 0.051, 0.006, [s * 0.02, 0.2, 0.24], [s * 0.51, -0.8, -0.19], [s * 0.58, -1.91, 0]);
    const elbow = joint(arm, s * 0.48, -1.91, 0), hand = joint(elbow, -s * 0.18, -1.9, 0.11);
    oval(elbow, black, 0, 0, 0, 0.185, 0.19, 0.19);
    spine(elbow, shell, 0.15, 0.09, [0, 0, 0], [s * 0.14, -0.54, 0.02], [-s * 0.18, -1.9, 0.11]);
    spine(elbow, skin, 0.13, 0.034, [0, 0, 0], [-s * 0.13, -0.61, 0.01], [-s * 0.18, -1.9, 0.11]);
    spine(elbow, shell, 0.119, 0.004, [s * 0.069, -0.56, 0], [s * 0.175, -0.01, -0.1], [s * 0.215, 0.28, -0.45]);
    spine(elbow, rim, 0.043, 0.015, [0, 0, 0.16], [s * 0.09, -0.56, 0.147], [-s * 0.18, -1.89, 0.186]);
    oval(hand, skin, 0, 0, 0, 0.19, 0.27, 0.12);
    const fingers = [-1, 0, 1].map(i => {
      const digit = joint(hand, i * 0.11, -0.13, 0);
      const length = 0.48 - 0.18 * Math.abs(i);
      const hook = joint(digit, i * 0.13, -0.39, 0.025);
      spine(hand, shell, 0.063, 0.045, [i * 0.05, 0.17, 0.039], [i * 0.11, 0.01, 0.087], [i * 0.11, -0.134, 0]);
      spine(digit, shell, 0.061, 0.04, [0, 0.03, 0], [i * 0.09, -0.21, -0.025], [i * 0.13, -0.41, 0.033]);
      oval(hook, shell, 0, 0, 0, 0.055, 0.071, 0.059);
      spine(hook, shell, 0.043, 0.033, [0, 0, 0], [0, -length * 0.5, 0.035], [-i * 0.01, -length, 0.145]);
      spine(hook, ivory, 0.038, 0.002, [-i * 0.01, -length, 0.145], [-i * 0.03, -length - 0.15, 0.215], [-i * 0.06, -length - 0.24, 0.385]);
      oval(digit,throat,i*.07,-.186,.024,.046,.088,.052);
      oval(hook,iris,-i*.01,-length,.154,.039,.031,.044);
      return { i, digit, hook };
    });
    const thumb = joint(hand, -0.14 * s, 0, 0.02);
    spine(thumb, shell, 0.071, 0.039, [0, 0, 0], [-0.17 * s, -0.17, 0.101], [-0.23 * s, -0.37, 0.26]);
    spine(thumb, ivory, 0.043, 0.002, [-0.23 * s, -0.37, 0.26], [-0.221 * s, -0.518, 0.376], [-0.106 * s, -0.65, 0.405]);

    const thigh = joint(hips, s * 0.34, 0, 0), knee = joint(thigh, 0, -1.78, 0), ankle = joint(knee, 0, -1.78, 0);
    oval(thigh, shell, 0, -0.42, 0, 0.24, 0.72, 0.26);
    for (let i = 0; i < 3; i++) {
      const y = -0.19 - i * 0.229;
      spine(thigh, skin, 0.077, 0.014, [s * 0.211, y, -0.007], [s * 0.151, y - 0.18, 0.22], [-s * 0.106, y - 0.267, 0.19]);
    }
    spine(thigh, skin, 0.17, 0.102, [0, -0.53, 0], [s * 0.09, -1.23, -0.08], [0, -1.78, 0]);
    oval(knee, rim, 0, 0, 0.07, 0.15, 0.22, 0.16);
    spine(knee, skin, 0.126, 0.09, [0, 0, 0], [0, -0.86, -0.24], [0, -1.78, 0]);
    spine(knee, shell, 0.093, 0.031, [0, 0, 0], [0, -0.86, -0.05], [0, -1.78, 0]);
    spine(knee, rim, 0.047, 0.002, [s * 0.136, 0, 0.061], [s * 0.078, -0.816, -0.019], [0, -1.78, 0.063]);
    spine(knee, shell, 0.121, 0.002, [0, -0.67, -0.219], [s * 0.09, -0.54, -0.36], [s * 0.104, -0.357, -0.62]);
    oval(ankle, skin, 0, -0.1, 0, 0.15, 0.22, 0.23);
    for (let i = -1; i <= 1; i++) spine(ankle, shell, 0.103, 0.01, [0, -0.14, 0], [i * 0.16, -0.218, 0.38], [i * 0.25, -0.319, 0.75 - Math.abs(i) * 0.175]);
    return { s, eye, fan, frill, jaw, tusk, arm, elbow, hand, thumb, fingers, thigh, knee, ankle };
  });
  for (const [pivot, colors] of batches) {
    for (const [color, shapes] of colors) pivot.add(new THREE.Mesh(mergeGeometries(shapes), paint(color)));
  }

  rig.posture = {hips,chest,neck};
  rig.heads = [{ head, eye:.04 }];
  rig.arms = sides.map(({s,arm,elbow,hand,fan,fingers}) => ({s,arm,elbow,wrist:hand,fan,curls:fingers.map(f=>f.hook)}));
  rig.legs = sides.map(({s,thigh,knee,ankle}) => ({s,thigh,shin:knee,ankle,x:s*.34,sole:.33}));
  const ease = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  return (time, reveal, stride, cycle = time * 4.9) => {
    const breath = Math.sin(time * 2.25), listen = Math.tanh(3 * Math.sin(time * 1.13));
    const flare = ease(reveal * 1.67), bite = ease((reveal - 0.32) * 1.7);
    const snarl = bite * (0.78 + 0.15 * Math.sin(5.4 * time) + 0.07 * Math.sin(9.2 * time));
    hips.position.y = 3.58 + 0.028 * breath + 0.08 * stride * Math.cos(cycle * 2);
    hips.position.x = 0.052 * stride * Math.cos(cycle);
    chest.rotation.set(0.036 * breath + 0.08 * stride, -0.11 * stride * Math.sin(cycle), 0.036 * stride * Math.cos(cycle - 0.31));
    neck.rotation.set(-0.028 * breath - 0.055 * stride, 0.064 * Math.sin(time * 1.23), 0.049 * listen);
    head.rotation.set(0.36 * (1 - reveal) - 0.075 + 0.032 * snarl, 0.07 * Math.sin(time * 1.4) + stride * 0.093 * Math.sin(cycle - 0.11), 0.15 * listen);
    palate.position.z = 0.405 + 0.224 * snarl;
    palate.rotation.x = 0.24 * Math.sin(time * 7.3) * bite;
    for (const { s, eye, fan, frill, jaw, tusk, arm, elbow, hand, thumb, fingers } of sides) {
      const phase = cycle + (s < 0 ? Math.PI : 0), swing = stride * Math.sin(phase);
      eye.rotation.y = -0.15 * s + 0.117 * Math.tanh(6 * Math.sin(time * 2.1));
      eye.scale.y = 0.43 + 0.57 * flare - 0.34 * Math.pow(Math.max(0, Math.cos(time * 1.49)), 150);
      fan.rotation.y = s * (1.03 * (1 - flare) + 0.08 * breath);
      frill.rotation.set(0.11 * Math.sin(time * 3.3 + s), s * (0.44 * (1 - bite) + 0.1 * breath), -s * 0.067 * snarl);
      jaw.rotation.set(-0.12 * snarl, 0.075 * s * snarl, s * (0.07 + 0.421 * snarl));
      tusk.rotation.z = -s * (0.15 + 0.53 * Math.sin(time * 5.4 - 0.74) * bite);
      arm.rotation.set(0.18 + 0.35 * swing, 0, s * (0.045 + 0.036 * breath));
      elbow.rotation.set(-0.32 - reveal * (0.68 + 0.24 * stride * Math.sin(phase - 0.34)),0,0);
      hand.rotation.set(0.18 * Math.sin(3 * time + s) + 0.13 * stride * Math.sin(phase - 0.56), 0.26 * s, 0.17 * s * breath);
      thumb.rotation.y = -s * (0.16 + 0.23 * Math.cos(3 * time + s));
      for (const { i, digit, hook } of fingers) {
        const curl = 0.5 + 0.5 * Math.sin(3 * time + s + i * 0.48);
        digit.rotation.set(-0.24 * curl + 0.11 * bite, 0, i * (0.12 - 0.19 * curl));
        hook.rotation.x = -0.63 * curl - 0.11 * swing;
      }
    }
  };
}
