// The visitor wears a mourning suit. The head hangs to one side until
// the instant he sees you. All dimensions are in feet, with Y up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const ink = '#100e16', wool = '#20212a', satin = '#383743', chalk = '#e1dfd2', skin = '#a9a79d', shadow = '#65575c';
const oval = (x, y, z, w, h, d, roll = 0, n = 14) =>
  new THREE.SphereGeometry(1, n, Math.max(6, n * .7 | 0)).scale(w,h,d).rotateZ(roll).translate(x,y,z);
const line = (radius, ...points) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), points.length * 3, radius, 6);
function joint(parent, name, x, y, z) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Sections run from hem to collar. The last two values move the center
// of a section so the cheeks, chin, shoulders and cuffs can taper.
function loft(rows, fold = 0) {
  const points = [], indices = [], n = 36;
  for (const [y, rx, rz, z = 0, x = 0] of rows) {
    const start = points.length / 3;
    for (let i = 0; i < n; ++i) {
      const a = i * 2 * PI / n, k = 1 + fold * cos(a * 9 + y);
      points.push(x + k * rx * sin(a), y, z + k * rz * cos(a));
      const p = start + i, q = start + (i + 1) % n;
      if (start) indices.push(p-n, q-n, p, q-n, q, p);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function stranger({ group, paint }) {
  // Batch fixed shapes by material at each joint.
  const batches = new Map();
  function add(node, tint, ...shapes) {
    if (!batches.has(node)) batches.set(node, new Map());
    const colors = batches.get(node);
    if (!colors.has(tint)) colors.set(tint, []);
    colors.get(tint).push(...shapes);
  }
  const pelvis = joint(group, 'hips', 0, 3.55, 0);
  const spine = joint(pelvis, 'spine', 0, .45, 0);
  const neck = joint(spine, 'neck', 0, 2.18, 0);
  const head = joint(neck, 'head', 0, .47, .08);
  const jaw = joint(head, 'jaw', 0, .56, .12);
  add(pelvis, wool, loft([[-.52,.8,.49],[-.3,.78,.46],[.45,.64,.37],[.7,.63,.35]],.032));
  add(spine, wool, loft([[-.1,.66,.39],[.32,.62,.38],[1.21,.74,.43],[1.78,.97,.48],[1.98,.93,.4],[2.2,.37,.28],[2.22,.08,.06]],.016));
  add(spine, chalk, loft([[.7,.01,.01,.43],[1.76,.3,.08,.46],[2.12,.37,.15,.29],[2.19,.2,.08,.22]]));
  add(spine, ink, loft([[.77,.02,.02,.47],[1.14,.087,.03,.52],[1.81,.052,.04,.55],[1.94,.11,.08,.54],[2.02,.07,.05,.48]]));
  for (let i=0; i<4; i++) add(spine, '#9f9175', oval(.05, .13+i*.18, .398+i*.012,.046,.046,.03,0,10));
  add(neck, shadow, loft([[-.09,.25,.22],[.24,.19,.19],[.74,.24,.2,.09]]));
  add(head, skin, loft([[.28,.24,.2,.13],[.45,.42,.36,.03],[.69,.56,.48],[1.05,.61,.51],[1.3,.53,.47],[1.49,.38,.34],[1.57,.08,.12]]));
  add(head, ink, oval(0,1.05,-.16,.685,.68,.64), oval(0,.4,.445,.36,.21,.09));
  add(head, chalk, loft([[.52,.085,.055,.56],[.59,.097,.093,.56],[.93,.045,.05,.48]]));
  add(jaw, skin, loft([[-.56,0,0,.18],[-.49,.25,.22,.18],[-.38,.37,.27,.14],[-.2,.44,.22,.12],[.15,.43,.19]]));
  add(jaw, ink, oval(0,-.245,.31,.32,.156,.09));
  for (let i=-5; i<=5; ++i) {
    const x = i*.051, y = x*x*1.65, z = .534 - x*x*.32;
    add(head, chalk, oval(x,.42+y,z,.021,.055+.013*sin(i*5),.02,-x,8));
    add(jaw, skin, oval(x,-.31+y,z-.14,.021,.052,.02,x,8));
  }
  const limbs = [];
  for (const side of [-1,1]) {
    const s = side;
    add(spine, satin, loft([[.56,.01,.01,.4,.04*s],[1.36,.135,.046,.45,.31*s],
      [1.8,.17,.055,.42,.48*s],[1.84,.075,.04,.42,.41*s],[1.99,.13,.057,.38,.46*s],[2.16,.04,.03,.28,.33*s]]));
    add(head, shadow, oval(s*.26,.858,.449,.244,.221,.085,s*.2), oval(s*.58,.64,-.04,.105,.22,.1));
    add(head, ink, oval(s*.26,.847,.489,.202,.166,.092,s*.22),
      line(.024,[s*.125,.79,.55],[s*.27,.65,.48],[s*.31,.52,.4]),
      line(.034,[s*.23,.485,.51],[s*.367,.565,.43],[s*.45,.64,.33]),
      oval(s*.055,.542,.618,.032,.024,.016));
    add(head, '#f5ffff',oval(s*.257,.857,.582,.039,.057,.029));
    add(head, chalk, oval(s*.255,1.043,.47,.274,.052,.071,s*.21));
    // Individual lank locks over the temples. A second cluster follows the head turn.
    const hair = joint(head,'temple',s*.47,1.32,.06);
    for (let j=0; j<12; ++j) {
      const d = j/11, x = s*(.16+.09*sin(j*7)), z = .29-.7*d;
      const r = .027+.032*cos(j)**2, end = -.88+.26*cos(j*4);
      add(hair, j%4 ? ink : wool, loft([
        [end-.13,.001,.001,z+.17*sin(j),x*1.54+s*.09*sin(j)],
        [end+.09,r*.65,r*.5,z+.11*sin(j),x*1.39],
        [-.48,r,r,z+.1,x],[-.18,r,r,z+.08,x*.91],
        [.04,r,r,z,s*.09],[.2,r,r,z*.6,-s*.15]]));
    }
    for (let i=0; i<6; ++i) {
      const x = s*(.04+i*.085);
      add(head,ink,line(.046,[x*.2,1.64,.1],[x,1.44,.44],[x+.105,1.27,.52],[x+.12,1.2-.19*sin(i*3.5),.54-.33*x*x]));
    }
    const thigh = joint(pelvis,'hip',s*.36,0,0);
    const shin = joint(thigh,'knee',0,-1.66,0);
    const shoe = joint(shin,'ankle',0,-1.59,0);
    add(thigh, ink, loft([[-1.82,.19,.19],[-1.5,.236,.23],[-.3,.328,.32],[.13,.27,.29]],.032));
    add(shin, ink, loft([[-1.67,.196,.24],[-1.42,.17,.2],[-.57,.238,.25],[0,.21,.2],[.15,.18,.17]],.04));
    add(shoe, wool, oval(0,-.11,.17,.218,.185,.49),oval(0,-.22,.15,.225,.075,.52));
    const arm = joint(spine,'shoulder',s*.887,1.8,0);
    const elbow = joint(arm,'elbow',0,-1.53,0);
    const wrist = joint(elbow,'wrist',0,-1.55,.04);
    add(arm,wool,loft([[-1.72,.175,.19],[-1.41,.21,.23],[-.35,.282,.29],[.04,.27,.26],[.21,.15,.15],[.23,.01,.01]],.035));
    add(elbow,wool,loft([[-1.5,.155,.17],[-1,.157,.19],[-.23,.206,.226],[.1,.18,.18]],.04));
    add(elbow,chalk,loft([[-1.62,.137,.14],[-1.47,.137,.14]]));
    add(wrist,chalk,oval(0,-.245,0,.182,.286,.105));
    const fingers = [];
    for (let i=0; i<5; ++i) {
      const x = s*(i-2)*.079, len = [.38,.68,.78,.74,.55][i];
      const digit = joint(wrist, 'finger', x, i ? -.395 : -.23, 0);
      digit.rotation.z = (i ? x*1.38 : -.75*s);
      add(digit, chalk, oval(0,-len*.24,0,.034,len*.3,.039,0,9), oval(0,-len*.51,0,.042,.049,.044,0,9));
      const tip = joint(digit, 'knuckle', 0,-len*.5,0);
      add(tip, chalk, line(.026,[0,0,0],[0,-len*.24,.015],[0,-len*.49,.08]));
      fingers.push([digit,tip]);
    }
    limbs.push({ s, thigh, shin, shoe, arm, elbow, wrist, fingers, hair });
  }
  for (const [node, colors] of batches) for (const [tint, shapes] of colors) {
    for (const shape of shapes) shape.deleteAttribute('uv');
    node.add(new THREE.Mesh(shapes.length === 1 ? shapes[0] : mergeGeometries(shapes), paint(tint)));
  }

  return (time, reveal, stride, phase, flinch = 0) => {
    const breath = sin(time*2.1), sway = sin(phase)*stride;
    pelvis.position.y = 3.54 - .136*stride*sin(phase)**2;
    pelvis.rotation.y = -.115*sway;
    spine.rotation.set(.053+.019*breath+.07*stride,.23*sway,.034*sway);
    neck.rotation.x = .36*(1-reveal) - .11 + .04*breath;
    head.rotation.set(.06*cos(time*1.8)-.09*flinch, -.104*sway+.057*sin(time), -.31+.103*sin(time*1.48)+flinch*.18);
    jaw.rotation.x = -.065-.38*reveal-.056*breath-.11*flinch;
    for (const { s, thigh, shin, shoe, arm, elbow, wrist, fingers, hair } of limbs) {
      // Aim the shin at a planted ankle for half the cycle, then lift the foot.
      const lift = stride*Math.max(0,s*cos(phase))**2;
      const reach = s*.9*stride*Math.asin(.996*sin(phase))/Math.asin(.996);
      const down = pelvis.position.y - .3 - .34*lift;
      const bend = Math.acos(Math.min(1, (down*down+reach*reach-1.66**2-1.59**2)/(2*1.66*1.59)));
      thigh.rotation.x = -Math.atan2(reach,down) - Math.atan2(1.59*sin(bend),1.66+1.59*cos(bend));
      shin.rotation.x = bend;
      shoe.rotation.x = -thigh.rotation.x-bend-.09*lift;
      hair.rotation.z = .095*s*cos(time*2.1)+.057*sway;
      arm.rotation.set(.26*s*sway-.12-.12*reveal,0,s*(.084+.024*breath+.06*flinch));
      elbow.rotation.x = -.14-.1*stride*(1-s*sin(phase-.55))-.27*flinch;
      wrist.rotation.set(.19+.09*sin(time*2.6+s),s*.24,s*.11);
      for (const [i,[digit,tip]] of fingers.entries()) {
        digit.rotation.x = -.12-.09*sin(time*2+i*.8+s)-.18*flinch;
        tip.rotation.x = -.21-.13*sin(time*2+i*.8+s-.8)-.33*flinch;
      }
    }
  };
}
