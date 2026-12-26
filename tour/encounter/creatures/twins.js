// The ushers. Two sets of shoulders emerge from the same torn waistcoat.
// The soles define the contact plane, so the same gait works overhead.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
const coat = '#18171d', lapel = '#36323a', voidColor = '#060609', ivory = '#ddcda6';
const skin = '#a89b86', ash = '#726961', seam = '#672f27', thread = '#ba955e';

export function twins({ group, paint }) {
  const limbs = [], men = [], batches = new Map();
  const joint = (parent, x = 0, y = 0, z = 0) => {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    parent.add(node);
    batches.set(node, new Map());
    return node;
  };
  // Batch details of one moving bone by finish, including fingers and stitches.
  function add(node, color, shape) {
    const colors = batches.get(node);
    if (!colors.has(color)) colors.set(color, []);
    colors.get(color).push(shape);
  }
  function oval(node, color, x, y, z, rx, ry, rz, tilt = 0) {
    const small = Math.max(rx, ry, rz) <= 0.21;
    add(node, color, new THREE.SphereGeometry(1, small ? 9 : 18, small ? 6 : 13).scale(rx, ry, rz).rotateZ(tilt).translate(x, y, z));
  }
  function taper(node, color, a, b, start, end = start) {
    const delta = V(...b).sub(V(...a)), middle = V(...a).lerp(V(...b), 0.5);
    const shape = new THREE.CylinderGeometry(end, start, delta.length(), 9);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    add(node, color, shape.translate(...middle));
  }

  const body = joint(group);
  oval(body, coat, 0, 0, -0.1, 1.01, 0.7, 1.04);
  taper(body, coat, [0, 0, 0], [0, 1.32, 0], 0.82, 0.76);
  for (let i = 0; i < 4; i++) oval(body, lapel, 0, 0.12 + i * 0.21, 0.04, 0.86 - i * 0.03, 0.08, 0.92 - i * 0.04);
  for (const s of [-1, 1]) {
    const pale = s < 0 ? skin : '#968c85';
    // The two torsos can breathe and twist independently above the lacing.
    const spine = joint(body, s * 0.33, 0.88, 0), chest = joint(spine, -s * 0.33, -0.88, 0);
    oval(chest, coat, 0.53 * s, 1.86, 0, 0.85, 1.38, 0.64, -s * 0.19);
    taper(chest, coat, [0.12 * s, 2.41, 0], [1.49 * s, 2.54, 0], 0.57, 0.40);
    taper(chest, ivory, [0.53 * s, 1.52, 0.58], [0.76 * s, 2.86, 0.38], 0.06, 0.35);
    taper(chest, seam, [0.48 * s, 1.32, 0.73], [0.74 * s, 2.72, 0.70], 0.12, 0.055);
    oval(chest, seam, 0.74 * s, 2.66, 0.70, 0.105, 0.12, 0.09);
    taper(chest, thread, [0.53 * s, 2.07, 0.84], [0.74 * s, 2.11, 0.84], 0.024);
    for (const edge of [-1, 1]) {
      taper(chest, lapel, [0.45 * s, 1.18, 0.68], [(0.72 + 0.5 * edge) * s, 2.78, 0.48], 0.045, 0.14);
      taper(chest, ivory, [(0.79 + 0.27 * edge) * s, 2.94, 0.34], [(0.74 + 0.16 * edge) * s, 2.54, 0.71], 0.164, 0.008);
      taper(chest, coat, [(0.71 + 0.53 * edge) * s, 2.69, 0.57], [(0.7 + 0.31 * edge) * s, 2.46, 0.68], 0.101, 0.01);
    }
    for (let i = 0; i < 8; i++) {
      const y = 0.5 + 0.22 * i, z = 0.94 - 0.04 * i;
      taper(body, thread, [s * 0.14, y, z], [0, y + 0.1, z], 0.017);
      taper(body, seam, [s * 0.14, y, z], [0, y - 0.12, z], 0.014);
      oval(body, lapel, s * 0.14, y, z - 0.035, 0.046, 0.05, 0.045);
    }
    const neck = joint(chest, 0.78 * s, 2.87, 0), head = joint(neck, 0.08 * s, 1.08, 0.15);
    taper(neck, pale, [0, 0, 0], [0.08 * s, 0.86, 0.11], 0.25, 0.32);
    taper(neck, ash, [0.23 * s, 0.04, 0.12], [-0.02 * s, 0.78, 0.4], 0.042, 0.07);
    const jaw = joint(head, 0, -0.26, 0.06), eyes = joint(head, 0, 0.03, 0.56);
    oval(head, pale, 0, 0.05, 0, 0.57, 0.79, 0.58);
    oval(jaw, pale, 0, -0.07, 0.08, 0.43, 0.46, 0.43);
    oval(jaw, pale, 0, -0.39, 0.29, 0.22, 0.12, 0.14);
    oval(head, ash, 0, -0.08, 0.54, 0.12, 0.19, 0.14);
    taper(head, pale, [0, 0.18, 0.51], [0, -0.15, 0.64], 0.051, 0.073);
    for (const e of [-1, 1]) {
      oval(head, pale, e * 0.55, -0.02, 0, 0.105, 0.21, 0.09);
      oval(head, ash, e * 0.56, -0.01, 0.064, 0.061, 0.14, 0.049);
      oval(head, voidColor, e * 0.072, -0.184, 0.631, 0.031, 0.019, 0.026);
      oval(head, pale, e * 0.33, -0.21, 0.37, 0.155, 0.108, 0.12, 0.41 * e);
      oval(head, ash, e * 0.23, 0.015, 0.46, 0.25, 0.21, 0.105, -e * 0.2);
      oval(head, voidColor, e * 0.23, 0.03, 0.50, 0.194, 0.135, 0.09, e * 0.17);
      oval(head, pale, e * 0.24, 0.225, 0.46, 0.231, 0.066, 0.091, e * (s < 0 ? -0.27 : 0.21));
      taper(head, lapel, [e * 0.065, 0.2 + 0.047 * s, 0.553], [e * 0.42, 0.19 - 0.064 * s, 0.45], 0.029, 0.011);
      oval(eyes, '#ffefbf', e * 0.22, 0, 0.03, 0.064, 0.076, 0.051);
      oval(eyes, voidColor, e * 0.212, 0.002, 0.078, 0.018, 0.042, 0.008);
      oval(eyes, ivory, e * 0.205 - 0.012, 0.027, 0.086, 0.012, 0.015, 0.008);
      taper(head, seam, [e * 0.25, -0.06, 0.54], [e * 0.29, -0.44, 0.43], 0.032, 0.002);
      taper(head, ash, [e * 0.12, -0.14, 0.54], [e * 0.43, -0.28, 0.33], 0.052, 0.012);
    }
    // One wears a painted smile. His bald brother's lips have been sewn shut.
    if (s < 0) {
      oval(head, voidColor, 0, 0.55, -0.095, 0.61, 0.39, 0.61);
      for (let i = -4; i <= 4; i++) {
        const x = i * 0.078, y = -0.43 + x * x * 1.4, z = 0.58 - x * x;
        oval(head, voidColor, x, y, z, 0.078, 0.165 - Math.abs(x) * 0.29, 0.05);
        oval(head, ivory, x, y + 0.048, z + 0.048, 0.032, 0.053, 0.019, x * 2);
        oval(jaw, voidColor, x, y + 0.19, z - 0.073, 0.078, 0.071, 0.049);
        taper(jaw, ivory, [x, y + 0.164, z - 0.021], [x * 0.98, y + 0.255, z - 0.014], 0.03, 0.013);
        taper(head, voidColor, [x + 0.14, 0.80, 0.34], [x - 0.12, 0.39 - i * 0.03, 0.55], 0.1, 0.01);
      }
    } else {
      oval(jaw, seam, 0, -0.15, 0.493, 0.291, 0.069, 0.05, 0.08);
      taper(jaw, voidColor, [-0.285, -0.173, 0.536], [0.279, -0.13, 0.536], 0.015);
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.096;
        taper(jaw, voidColor, [x - 0.025, -0.25, 0.547], [x + 0.025, -0.07, 0.544], 0.013);
        taper(jaw, thread, [x + 0.029, -0.255, 0.53], [x - 0.033, -0.053, 0.541], 0.011);
        taper(head, seam, [x - 0.16, 0.31 + i * 0.06, 0.51], [x - 0.07, 0.43 + i * 0.06, 0.48], 0.011);
      }
      taper(head, seam, [-0.34, 0.22, 0.48], [0.11, 0.62, 0.46], 0.028, 0.006);
    }
    // The dangling hands reach forward independently of the six walking legs.
    const shoulder = joint(chest, 1.43 * s, 2.47, 0), elbow = joint(shoulder, 0, -1.66, 0);
    const wrist = joint(elbow, 0, -1.37, 0), fingers = [];
    taper(shoulder, coat, [0, 0, 0], [0, -1.66, 0], 0.35, 0.18);
    oval(shoulder, coat, 0, 0, 0, 0.39, 0.38, 0.38);
    oval(elbow, coat, 0, 0, 0, 0.2, 0.21, 0.21);
    taper(elbow, coat, [0, 0, 0], [0, -1.27, 0], 0.23, 0.15);
    taper(elbow, ivory, [0, -1.21, 0], [0, -1.39, 0], 0.16);
    for (let i = 0; i < 3; i++) {
      oval(elbow, thread, s * 0.12, -1.14 + i * 0.1, 0.11, 0.031, 0.031, 0.031);
      oval(shoulder, lapel, 0, -1.5 + i * 0.103, 0, 0.212 + i * 0.01, 0.038, 0.21, s * (i - 1) * 0.21);
    }
    oval(wrist, pale, 0, -0.16, 0, 0.18, 0.26, 0.10);
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.071, y = -0.38 + i * i * 0.03;
      const finger = joint(wrist, x, i === -2 * s ? -0.14 : -0.28, 0);
      taper(finger, pale, [0, 0, 0], [0.65 * x, y, 0.07], 0.05, 0.032);
      oval(finger, pale, 0.65 * x, y, 0.07, 0.047, 0.056, 0.047);
      taper(finger, ash, [0.65 * x, y, 0.07], [0.6 * x, y - 0.13, 0.22], 0.038, 0.023);
      taper(finger, ivory, [0.6 * x, y - 0.13, 0.22], [0.57 * x, y - 0.14, 0.31], 0.024, 0);
      fingers.push(finger);
    }
    men.push({ s, spine, neck, head, eyes, jaw, shoulder, elbow, wrist, fingers });

    for (const row of [-1, 0, 1]) {
      const thigh = joint(group), shin = joint(group), ankle = joint(group), toes = joint(ankle, 0, -0.095, 0.135);
      // Unit bones are scaled along +Y by the solver.
      taper(thigh, coat, [0, 0, 0], [0, 1, 0], 0.29, 0.14);
      taper(thigh, lapel, [0, 0.7, 0], [0, 0.81, 0], 0.20, 0.18);
      taper(thigh, thread, [0, 0.797, 0], [0, 0.814, 0], 0.186, 0.183);
      // Brass fasteners sit on both ends of each knee pin. Two exposed
      // tendons run down the shin to a band above the heel.
      oval(shin, ash, 0, 0, 0, 0.17, 0.072, 0.17);
      taper(shin, voidColor, [0, 0, 0], [0, 1, 0], 0.146, 0.073);
      for (const side of [-1, 1]) {
        oval(shin, lapel, 0.14 * side, 0, 0, 0.063, 0.051, 0.13);
        oval(shin, thread, 0.194 * side, 0, 0, 0.027, 0.022, 0.057);
        taper(shin, ash, [0.085 * side, 0.08, 0.09], [0.074 * side, 0.87, 0.024], 0.058, 0.021);
      }
      taper(shin, lapel, [0, 0.84, 0], [0, 0.93, 0], 0.108, 0.119);
      taper(shin, thread, [0, 0.92, 0], [0, 0.94, 0], 0.122, 0.116);
      oval(ankle, ash, 0, 0, 0, 0.124, 0.139, 0.128);
      taper(ankle, ash, [0, 0, 0], [0, -0.095, 0.135], 0.094, 0.122);
      for (const toe of [-1, 0, 1]) {
        const claw = [toe * 0.18, -0.028, 0.21 - 0.06 * Math.abs(toe)];
        taper(toes, ash, [0, 0, 0], claw, 0.075, 0.048);
        oval(toes, ash, ...claw, 0.06, 0.058, 0.06);
        taper(toes, ivory, claw, [toe * 0.24, -0.135, claw[2] + 0.128], 0.052, 0);
      }
      limbs.push({ thigh, shin, ankle, toes, s, row, hip: V(0.67 * s, 0.08, row * 0.58) });
    }
  }
  for (const [bone, colors] of batches) for (const [color, shapes] of colors) {
    bone.add(new THREE.Mesh(mergeGeometries(shapes), paint(color)));
  }
  batches.clear();

  const direction = V(), hip = V(), knee = V(), reach = V();
  function align(mesh, from, to) {
    mesh.position.copy(from);
    mesh.scale.y = direction.subVectors(to, from).length();
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  return (time, reveal, stride, phase = time * 6.3) => {
    const breath = Math.sin(time * 2.3), hide = 1 - reveal;
    body.position.set(0.07 * stride * Math.sin(phase), 3.28 + 0.04 * breath - 0.47 * hide + 0.08 * stride * Math.cos(phase * 2), 0);
    body.rotation.set(hide * 0.43 + 0.025 * breath, 0.065 * stride * Math.sin(phase), 0.035 * stride * Math.cos(phase));
    body.updateMatrix();
    for (const { s, spine, neck, head, eyes, jaw, shoulder, elbow, wrist, fingers } of men) {
      const beat = stride * Math.sin(phase + s * 1.5), twitch = Math.pow(Math.max(0, Math.cos(time * 2.2 + s)), 18);
      const sway = Math.sin(2.7 * time + s), grip = Math.sin(time * 3.6 + s);
      spine.rotation.set(0.045 * sway + 0.061 * beat, -0.085 * beat, -s * (0.026 + hide * 0.038));
      neck.rotation.set(-0.17 * hide - 0.09 * beat, -s * 0.06 * sway, -0.04 * s * sway);
      head.rotation.set(0.12 + 0.08 * breath * s - 0.24 * twitch, -s * (0.12 + 0.18 * twitch), -s * 0.15 + 0.21 * twitch);
      eyes.scale.y = 1 - 0.96 * Math.pow(Math.max(0, Math.cos(1.83 * time + s)), 240);
      eyes.position.x = 0.019 * s * twitch;
      jaw.rotation.x = s < 0 ? 0.15 * reveal + 0.069 * sway + 0.12 * twitch : 0.026 * grip;
      shoulder.rotation.set(-0.33 - 0.36 * beat - 0.36 * hide, 0, s * (0.19 + 0.06 * breath));
      elbow.rotation.x = -0.48 - reveal * (s > 0 ? 0.87 : 0.21) - 0.17 * beat;
      wrist.rotation.set(0.11 + 0.19 * grip, 0.26 * s * sway, 0.1 * beat);
      fingers.forEach((finger, i) => {
        finger.rotation.x = -0.22 - 0.31 * Math.sin(time * 3.6 + s - i * 0.34) - 0.23 * hide;
        finger.rotation.z = (i - 2) * (0.052 + 0.043 * sway);
      });
    }
    // Alternating tripods. The planted foot slides back in local space as the
    // torso advances. Solve the knee on the circle between hip and ankle.
    for (const { thigh, shin, ankle, toes, s, row, hip: socket } of limbs) {
      const cycle = phase + (s === 1 ? Math.PI : 0) + row * Math.PI;
      const turns = cycle / (2 * Math.PI), t = turns - Math.floor(turns);
      // A cubic swing joins the constant-speed stance with equal velocity at both ends.
      const u = Math.min(t * 2, 1), reachZ = 3.6 * (u * u * (3 - 2 * u) - t - 0.25);
      const lift = stride * Math.sin(Math.PI * u) ** 2;
      const foot = ankle.position.set(s * (row ? 1.48 : 2.29), 0.23 + 0.51 * lift, 1.85 * row + stride * reachZ);
      ankle.rotation.set(0.28 * lift * Math.cos(u * Math.PI), s * (0.35 - row * 0.25), 0);
      toes.rotation.x = 0.32 * lift;
      hip.copy(socket).applyMatrix4(body.matrix);
      const distance = reach.subVectors(foot, hip).length();
      reach.normalize();
      const a = 1.63, b = 2.72, along = (a * a - b * b + distance * distance) / (2 * distance);
      knee.set(s * (row ? 0.78 : 0.54), 0, row || -0.95);
      knee.addScaledVector(reach, -knee.dot(reach)).normalize().multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)));
      knee.add(hip).addScaledVector(reach, along);
      align(thigh, hip, knee);
      align(shin, knee, foot);
    }
  };
}
