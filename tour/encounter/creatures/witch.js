// The Mourner. Her hands cover her face until she straightens and the
// broken comb in her hair unfolds into a crown of thorns. Units are feet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math, up = new THREE.Vector3(0, 1, 0);
const ball = (x, y, z, w, h, d, tilt = 0) => new THREE.SphereGeometry(1, 22, 17)
  .scale(w, h, d).rotateZ(tilt).translate(x, y, z);
const strand = (r, ...points) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 23, r, 8);
const bead = (x, y, z, w, h = w, d = w) => new THREE.SphereGeometry(1, 13, 9).scale(w, h, d).translate(x, y, z);
const thread = (r, ...points) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 14, r, 7);
const ease = (t, a, b) => {
  const f = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  return f * f * (3 - 2 * f);
};

// Radius, fullness and the depth of the pleats change along the length.
function cloth(rows) {
  const points = [], faces = [], n = 108;
  for (const [y, w, d, fold, torn = 0] of rows) {
    const start = points.length / 3;
    for (let i = 0; i < n; i++) {
      const a = 2 * PI * i / n, k = 1 + fold * (sin(a * 12 + y * 0.27) + 0.45 * cos(a * 5));
      points.push(w * k * sin(a), y + torn * (0.55 * cos(7 * a) + 0.45 * sin(13 * a)), d * k * cos(a));
      if (start) {
        const p = start + i, q = start + (i + 1) % n;
        faces.push(p - n, q - n, p, p, q - n, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function witch({ group, paint, rig }) {
  const shadow = '#100e18', ink = '#050409', bone = '#dcd6c3', ash = '#8e8282';
  function joint(parent, x = 0, y = 0, z = 0) {
    const part = new THREE.Group();
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  // Draw all the strands of hair (or teeth, or embroidery) of a color together.
  function draw(parent, color, ...pieces) {
    const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
    const mesh = new THREE.Mesh(geometry, paint(color));
    parent.add(mesh);
    return mesh;
  }
  const skirt = joint(group), chest = joint(group, 0, 4, 0), neck = joint(chest, 0, 2.38, 0);
  const head = joint(neck, 0, 0.87, 0.12);
  draw(skirt, shadow, cloth([[0.37, 1.2, 0.77, 0.09, 0.28], [2, 0.8, 0.58, 0.04], [4.12, 0.44, 0.37, 0.02]]));
  draw(skirt, '#283338', cloth([[0.83, 1.17, 0.77, 0.09, 0.29], [1.3, 1.09, 0.73, 0.09], [3, 0.69, 0.51, 0.06], [4.1, 0.46, 0.38, 0.01]]));
  draw(skirt, '#564a4e', cloth([[0.79, 1.18, 0.78, 0.09, 0.29], [0.88, 1.18, 0.78, 0.09, 0.29]]));
  // Second scalloped layer, with a narrow band of worn thread at the edge.
  draw(skirt, '#363842', cloth([[2.24, 0.94, 0.72, 0.073, 0.27], [2.46, 0.88, 0.67, 0.071, 0.17],
    [3.48, 0.66, 0.5, 0.052], [4.08, 0.48, 0.39, 0.025]]));
  draw(skirt, '#83726a', cloth([[2.22, 0.954, 0.73, 0.073, 0.27], [2.255, 0.954, 0.73, 0.073, 0.27]]),
    cloth([[1.01, 1.16, 0.77, 0.09, 0.2], [1.034, 1.16, 0.77, 0.09, 0.2]]));
  // Scalloped chain follows the actual pleats. Leave a break at the rear seam.
  const chains = [], drops = [];
  const edge = (a, sag) => {
    const k = 1 + 0.073 * (sin(a * 12 + 0.605) + 0.45 * cos(a * 5));
    return [0.966 * k * sin(a), 2.24 + 0.27 * (0.55 * cos(7 * a) + 0.45 * sin(13 * a)) - sag, 0.746 * k * cos(a)];
  };
  for (let i = -8; i < 8; i++) {
    const a = i * PI / 9;
    chains.push(strand(0.011, edge(a, 0), edge(a + PI / 18, 0.135), edge(a + PI / 9, 0)));
    const [x, y, z] = edge(a + PI / 18, 0.135);
    drops.push(bead(x, y - 0.029, z, 0.029, 0.074, 0.029));
  }
  draw(skirt, '#847069', ...chains);
  draw(skirt, '#853549', ...drops);
  draw(chest, '#1d242b', cloth([[-0.12, 0.52, 0.42, 0.03], [0.3, 0.43, 0.32, 0.02], [1.41, 0.67, 0.47, 0.02], [1.9, 0.8, 0.38, 0.01], [2.14, 0.26, 0.23, 0]]));
  draw(chest, shadow, ball(0, 0.25, 0, 0.52, 0.25, 0.41));
  draw(neck, ash, ball(0, 0.04, 0, 0.21, 0.61, 0.23));
  draw(chest, '#ada095', cloth([[1.64, 0.86, 0.55, 0.054, 0.075], [1.81, 0.79, 0.49, 0.04],
    [2.15, 0.35, 0.31, 0.02], [2.32, 0.25, 0.25, 0.08]]));
  draw(chest, '#605151', cloth([[1.643, 0.87, 0.561, 0.054, 0.075], [1.677, 0.87, 0.561, 0.054, 0.075]]));
  draw(chest, '#622a38', ball(0, 1.85, 0.53, 0.18, 0.2, 0.08));
  const embroidery = [ball(0, 1.86, 0.61, 0.066, 0.1, 0.04)];
  for (const s of [-1, 1]) {
    embroidery.push(thread(0.015, [s * 0.53, 1.61, 0.37], [s * 0.39, 1.12, 0.35], [s * 0.29, 0.42, 0.27]));
    for (let i = 0; i < 4; i++) {
      const y = 0.4 + i * 0.19, z = 0.309 + y * 0.12;
      embroidery.push(bead(s * 0.15, y, z, 0.031), thread(0.012, [s * 0.15, y, z], [0, y + 0.09, z + 0.037], [-s * 0.15, y + 0.18, z + 0.024]));
    }
  }
  draw(chest, '#b19872', ...embroidery);

  draw(head, '#191421', ball(0, 0.12, -0.26, 0.72, 0.81, 0.64));
  draw(head, bone, ball(0, 0.09, 0, 0.566, 0.62, 0.515), ball(0, -0.2, 0.09, 0.445, 0.4, 0.39),
    ...[-1, 1].map(s => ball(s * 0.31, -0.14, 0.32, 0.139, 0.119, 0.103, s * 0.33)));
  draw(head, '#b8aaa0', ball(0, -0.068, 0.51, 0.071, 0.157, 0.074), bead(0, -0.172, 0.565, 0.081, 0.055, 0.065));
  const gaze = joint(head), crown = joint(head, 0, 0.51, -0.12);
  const jaw = joint(head, 0, -0.27, 0.13), mouth = joint(head, 0, -0.39, 0.494);
  draw(jaw, '#c2b4a9', ball(0, -0.18, 0.132, 0.368, 0.24, 0.295));
  draw(mouth, '#572532', ball(0, 0, 0, 0.25, 0.29, 0.069));
  draw(mouth, ink, ball(0, 0, 0.027, 0.218, 0.265, 0.064));
  const teeth = [], sockets = [], irises = [], pupils = [], glints = [], tears = [];
  for (let i = -3; i <= 3; ++i) for (const sign of [-1, 1]) {
    const h = 0.074 + 0.036 * cos(i * 3 + sign);
    teeth.push(new THREE.ConeGeometry(0.026, h, 7).rotateZ(sign > 0 ? PI : 0)
      .translate(i * 0.05, sign * (0.215 - 0.008 * i * i), 0.082 - i * i * 0.002));
  }
  draw(mouth, '#c0ae96', ...teeth);
  rig.legs = [];
  const arms = [], spikes = [];
  for (const s of [-1, 1]) {
    sockets.push(ball(s * 0.232, 0, 0.456, 0.18, 0.126, 0.078, s * 0.19),
      thread(0.025, [s * 0.09, 0.101, 0.507], [s * 0.247, 0.185, 0.461], [s * 0.42, 0.157, 0.34]),
      thread(0.046, [s * 0.16, 0.65, 0.33], [s * 0.38, 0.47, 0.339], [s * 0.43, 0.22, 0.379]),
      strand(0.021, [s * 0.19, 0, 0.51], [s * 0.226, -0.16, 0.463], [s * 0.247, -0.41, 0.402]),
      strand(0.012, [s * 0.3, -0.04, 0.45], [s * 0.313, -0.21, 0.426], [s * 0.28, -0.31, 0.411]),
      bead(s * 0.041, -0.189, 0.61, 0.017, 0.011, 0.013));
    irises.push(ball(s * 0.23, 0, 0.525, 0.082, 0.072, 0.03));
    pupils.push(bead(s * 0.228, 0, 0.553, 0.027, 0.056, 0.013));
    glints.push(bead(s * 0.228 - 0.023, 0.028, 0.562, 0.016));
    tears.push(bead(s * 0.25, -0.38, 0.42, 0.014, 0.036, 0.013));
    draw(head, '#775055', thread(0.014, [s * 0.096, -0.077, 0.511], [s * 0.206, -0.147, 0.459], [s * 0.368, -0.094, 0.406]),
      thread(0.009, [s * 0.16, -0.215, 0.477], [s * 0.27, -0.278, 0.413], [s * 0.29, -0.373, 0.39]));
    // Fan the upper lashes along the eye socket and thread a tear into
    // the dark streak beneath each eye.
    for (let i=0;i<6;i++) {
      const x=.132+i*.041, y=.103-.009*(i-3)**2, z=.542-.021*i;
      sockets.push(thread(.009,[s*x,y,z],[s*(x+.028),y+.041,z+.021],[s*(x+.045),y+.09,z+.015]));
    }
    glints.push(bead(s*.267,-.029,.551,.012,.011,.009));
    tears.push(thread(.008,[s*.235,-.21,.477],[s*.256,-.31,.439],[s*.25,-.37,.425]));
    const hair = joint(head);
    const locks = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6, x = s * (0.54 + 0.17 * sin(t * PI)), end = -2.57 + 0.46 * sin(i * 5 + s);
      locks.push(strand(0.062 + 0.045 * t, [s * 0.08, 0.72, 0.34], [x * 0.8, 0.5, 0.47 - t * 0.7],
        [x, -0.33, 0.41 - t * 0.95], [x * 1.22, -1.34, 0.49 - t], [x * 1.39, end, 0.77 - t * 1.36]));
    }
    draw(hair, ink, ...locks);
    const wisps = joint(hair, s * 0.56, -0.32, 0.496);
    draw(hair, '#413342', strand(0.024, [s * 0.1, 0.75, 0.413], [s * 0.48, 0.42, 0.558], [s * 0.56, -0.32, 0.496]));
    draw(wisps, '#44374a', ...[0, 1, 2].map(i => strand(0.015, [0, 0, 0], [s * (0.13 * i - 0.13), -0.61, 0.05],
      [s * (0.12 + i * 0.07), -1.3, i * 0.09], [s * (0.08 + i * 0.065), -2.44 + 0.3 * i, 0.38])));
    const jewels = [];
    for (let i = 0; i < 4; ++i) {
      const angle = s * (0.25 + i * 0.21), x = s * (0.16 + 0.22 * i), y = 0.33 - i * 0.086;
      spikes.push(new THREE.ConeGeometry(0.116, 0.67, 6).rotateZ(-angle).translate(x, y, 0));
      jewels.push(thread(0.013, [x - 0.21 * sin(angle), y - 0.21 * cos(angle), 0.097], [x, y, 0.062],
        [x + 0.19 * sin(angle), y + 0.19 * cos(angle), 0.031]));
    }
    for (let i=0;i<5;i++) {
      const t=i/5;
      jewels.push(bead(s*(.094+.52*t),.156-.06*t,.544-.30*t*t,.043,.064,.054));
    }
    draw(crown, '#846659', ...jewels);
    draw(crown, '#8b2842',ball(.085*s,.185,.575,.083,.105,.053));
    // Embroidered leaves follow the fall of the two lower skirt panels.
    for (let i=0;i<6;i++) {
      const a=s*(.09+.165*i), x=Math.sin(a), z=Math.cos(a);
      const k=1+.09*(sin(a*12+.35)+.45*cos(a*5));
      draw(skirt, '#ab9176',thread(.013,[1.16*k*x,1.06,.767*k*z],[1.12*k*x,1.32,.76*k*z],
        [1.04*k*x,1.57,.722*k*z]), bead(1.115*k*x,1.35,.758*k*z,.036,.079,.038));
    }

    const ribbon = joint(chest, s * 0.068, 1.83, 0.561);
    draw(ribbon, '#722437', ball(0, -0.45, 0, 0.076, 0.49, 0.031));
    const shoulder = new THREE.Vector3(0.75 * s, 1.78, 0);
    draw(chest, '#333842', ball(shoulder.x, shoulder.y, 0, 0.3, 0.36, 0.36));
    const upper = joint(chest), fore = joint(chest), jointCap = joint(chest);
    draw(upper, '#252932', new THREE.CylinderGeometry(0.155, 0.268, 1, 12).translate(0, 0.5, 0));
    draw(upper, '#41424b', cloth([[0.01, 0.285, 0.285, 0.042], [0.24, 0.316, 0.316, 0.083], [0.46, 0.236, 0.236, 0.065]]));
    draw(upper, '#978475', cloth([[0.44, 0.254, 0.254, 0.065], [0.488, 0.243, 0.243, 0.065]]));
    const braid = [];
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      braid.push(thread(0.013, [0.273 * sin(a), 0.04, 0.273 * cos(a)], [0.343 * sin(a), 0.218, 0.343 * cos(a)],
        [0.251 * sin(a), 0.46, 0.251 * cos(a)]));
    }
    draw(upper, '#645962', ...braid);
    draw(fore, ash, new THREE.CylinderGeometry(0.085, 0.142, 1, 12).translate(0, 0.5, 0));
    draw(fore, '#625b60', ball(0, 0.245, 0, 0.149, 0.21, 0.144));
    draw(fore, '#2e2635', new THREE.CylinderGeometry(0.12, 0.12, 0.085, 12).translate(0, 0.9, 0));
    draw(fore, '#b19872', new THREE.TorusGeometry(0.12, 0.01, 5, 12).rotateX(PI / 2).translate(0, 0.925, 0));
    draw(jointCap, '#625b60', ball(0, 0, 0, 0.151, 0.161, 0.15));
    const hand = joint(chest), fingers = [];
    draw(hand, '#b9aba4', ball(0, 0.157, 0, 0.169, 0.253, 0.092), ball(-s * 0.16, 0.223, 0, 0.045, 0.146, 0.058, s * 0.42));
    for (let i = 0; i < 4; ++i) {
      const x = s * (i - 1.5) * 0.08, length = [0.19, 0.23, 0.208, 0.162][i];
      const finger = joint(hand, x, 0.274, 0), tip = joint(finger, 0, length, 0);
      draw(finger, '#cabba6', new THREE.CylinderGeometry(0.03, 0.039, length, 7).translate(0, length / 2, 0),
        bead(0, length, 0, 0.036));
      draw(tip, '#d6c4af', thread(0.029, [0, 0, 0], [0, length * 0.66, -0.014], [0, length, -0.05]));
      draw(tip, '#413342', new THREE.ConeGeometry(0.033, 0.115, 7).rotateX(-0.93).translate(0, length + 0.031, -0.089));
      draw(hand,ash,thread(.009,[0,.008,.069],[x*.74,.154,.091],[x,.272,.056]));
      draw(tip,ash,bead(0,length*.55,-.011,.033,.043,.036));
      fingers.push({ finger, tip, i });
    }
    // Stockings continue beneath the skirt. Each boot pivots at the ankle.
    const thigh = joint(group,.28*s,3.4,0), shin = joint(thigh,0,-1.7,0), foot = joint(shin,0,-1.7,0);
    draw(thigh,shadow,ball(0,-.8,0,.188,.98,.19));
    draw(shin,ink,ball(0,-.85,0,.15,.98,.164));
    draw(foot, ink, ball(0,-.126,.105,.148,.103,.32), bead(0,.09,0,.127,.29,.117));
    draw(foot, '#5f4041',ball(0,-.198,.13,.16,.042,.315));
    rig.legs.push({s,thigh,shin,ankle:foot,x:.28*s,sole:.24});
    arms.push({ s, shoulder, upper, fore, jointCap, hand, fingers, ribbon, hair, wisps });
  }
  draw(head, shadow, ...sockets);
  draw(head, '#fff5e2', ...tears);
  draw(gaze, '#ffe8b1', ...irises);
  draw(gaze, ink, ...pupils);
  draw(gaze, '#fff5e2', ...glints);
  draw(crown, '#362636', ...spikes);
  draw(crown, '#916852', ...[-1, 1].map(s => strand(0.032, [0, 0.19, 0.575], [s * 0.45, 0.14, 0.493], [s * 0.61, 0.07, 0.183])));

  rig.posture = {hips:chest,chest,neck};
  rig.heads = [{ head, eye:0 }];
  rig.arms = arms.map(({s,shoulder,upper,fore,jointCap,hand,fingers}) =>
    ({s,arm:upper,elbow:fore,wrist:hand,shoulder,jointCap,curls:fingers.map(f=>f.tip)}));
  rig.skirt = skirt;
  // Solve the elbow on the circle where the two fixed-length arm segments meet.
  const direction = new THREE.Vector3(), axis = new THREE.Vector3(), pole = new THREE.Vector3();
  function boneBetween(mesh, start, end) {
    mesh.position.copy(start);
    direction.subVectors(end, start);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  function bend(upper, fore, shoulder, elbow, wrist, s, r) {
    axis.subVectors(wrist, shoulder);
    const d = Math.min(axis.length(), 3.055);
    axis.normalize();
    wrist.copy(shoulder).addScaledVector(axis, d);
    const along = (d * d + 1.53 ** 2 - 1.55 ** 2) / (2 * d);
    pole.set(0.38 * s, -1, 0.35 - r * 1.3);
    pole.addScaledVector(axis, -axis.dot(pole)).normalize();
    elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(1.53 ** 2 - along ** 2));
    boneBetween(upper, shoulder, elbow);
    boneBetween(fore, elbow, wrist);
  }

  return (time, reveal, stride, phase = time * 4.2) => {
    const r = ease(reveal, 0, 1), sob = sin(12 * time) * (1 - r), breath = sin(2.6 * time);
    const sway = sin(phase) * stride, lift = sin(phase) ** 2 * stride;
    skirt.rotation.set(0.012 * stride, 0.08 * sway, 0.012 * sway);
    chest.rotation.set(0.47 * (1 - r) + 0.025 * sob + 0.012 * breath, -0.094 * sway, 0.028 * sway);
    chest.position.y = 4 + 0.022 * sob + 0.047 * lift + 0.011 * breath;
    neck.rotation.set(0.19 * (1 - r) + 0.06 * sin(PI * reveal), 0.034 * breath, 0.089 * r);
    head.rotation.set(-0.04 * r + 0.022 * sin(phase * 2) * stride, 0.086 * sway, r * (0.101 + 0.05 * sin(2.3 * time)));
    const unfold = ease(reveal, 0.35, 0.94);
    crown.scale.setScalar(0.01 + 0.99 * unfold);
    crown.visible = unfold > 0.02;
    gaze.scale.y = 0.01 + 0.99 * ease(reveal, 0.14, 0.43);
    const gape = ease(reveal, 0.21, 0.78) * (0.95 + 0.055 * sin(8 * time) + 0.022 * breath);
    jaw.rotation.x = 0.46 * gape;
    mouth.scale.y = 0.095 + 0.91 * gape;
    mouth.position.y = -0.34 - 0.105 * gape;
    for (const { s, shoulder, upper, fore, jointCap, hand, fingers, ribbon, hair, wisps } of arms) {
      const step = s * sway;
      hair.rotation.set(-0.29 * (1 - r) - 0.09 * sin(PI * reveal), 0.02 * breath, -head.rotation.z * 0.8 + 0.046 * sin(time * 2.4 + s));
      wisps.rotation.z = 0.054 * sin(2.2 * time + s) + 0.067 * sin(phase - 0.7) * stride;
      ribbon.rotation.set(-0.083 + 0.045 * sin(3 * time + s), 0, s * 0.21 + 0.056 * sway);
      const drop = ease(reveal, s > 0 ? 0.04 : 0.13, s > 0 ? 0.88 : 1), flare = sin(PI * drop);
      const wrist = hand.position.set(s * (0.24 + 0.92 * drop + 0.49 * flare),
        2.93 - 3.53 * drop + 0.07 * sob - 0.095 * step, 0.85 + 0.46 * drop + 1.33 * flare - 0.5 * step + 0.042 * breath);
      bend(upper, fore, shoulder, jointCap.position, wrist, s, drop);
      hand.rotation.set(-0.14 + 2.48 * drop + 0.2 * step, -s * 0.24, s * (0.15 - drop * 0.28));
      for (const { finger, tip, i } of fingers) {
        const curl = ease(drop, 0.35 + i * 0.09, 1);
        finger.rotation.z = -s * (i - 1.5) * (0.074 + 0.24 * flare + 0.125 * curl);
        finger.rotation.x = -0.19 * curl;
        tip.rotation.x = -0.14 - curl * (0.35 + 0.22 * sin(3.2 * time + i + s));
      }
    }
  };
}
