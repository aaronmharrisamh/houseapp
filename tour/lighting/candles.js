// Coordinates for the walk are in feet. Draw small groups on the floor
// against a wall. Keep the full swing of every leaf clear.
import * as THREE from 'three';
import { length, smoothstep, uv } from 'three/tsl';
import { inside } from '../shared/house.js';
import { FOOT, toWorld } from '../shared/kit.js';
import { EYE_ONLY } from '../navigation/marker.js';

const LIMIT = 96;
export function candleSites({house, walker, doors}) {
  const spots = [];
  for (const room of house.rooms) {
    if (room.closed || room.closet) continue;
    const {poly,level:{z}} = room;
    const start = spots.length;
    for (let i=0; i<poly.length && spots.length<start+2; i++) {
      const [ax,ay]=poly[i], [bx,by]=poly[(i+1)%poly.length];
      const size=Math.hypot(bx-ax,by-ay);
      if (size < 2) continue;
      const dx=(bx-ax)/size, dy=(by-ay)/size;
      for (const offset of [1.35,size/2,size-1.35]) {
        let placed=false;
        for (const side of [-1,1]) {
          const x=ax+dx*offset-dy*side*1.15, y=ay+dy*offset+dx*side*1.15;
          if (!inside(poly,x,y) || walker.ground(x,y,z)!==z || walker.touch(x,y,z,false)) continue;
          if (spots.some(p=>p.z===z && Math.hypot(x-p.x,y-p.y)<9)) continue;
          if (doors.list.some(d=>Math.abs(d.z-z)<4 && d.leaves.some(l=>
            Math.hypot(x-l.pin[0],y-l.pin[1]) < l.width+.65))) continue;
          spots.push({x,y,z,room,point:toWorld(x,y,z+1)});
          if (spots.length===LIMIT) return spots;
          placed=true;
          break;
        }
        if (placed) break;
      }
    }
  }
  return spots;
}

// One draw per material, independent of the number of rooms. Only the
// three nearest groups need point lights. All flames remain visible.
export function candlelight(tour) {
  const group=new THREE.Group(), lamps=new THREE.Group(), dummy=new THREE.Object3D();
  lamps.name='Candle lamps';
  tour.scene.add(lamps);
  group.name='Candlelight';
  function layer(shape,color,options={}) {
    const material=new THREE.MeshBasicNodeMaterial({color,...options});
    material.userData.noShadow=true;
    const mesh=new THREE.InstancedMesh(shape,material,LIMIT*2);
    mesh.layers.set(EYE_ONLY);
    mesh.frustumCulled=false;
    mesh.count=0;
    group.add(mesh);
    return mesh;
  }
  // Wax scatters light near the wick. Keep a darker heel and a small
  // highlight on the round body even outside the three local lights.
  const body=new THREE.CylinderGeometry(.92,1,1,16,4);
  const tint=[], vertices=body.attributes.position;
  for (let i=0;i<vertices.count;i++) {
    const top=vertices.getY(i)+.5;
    const side=.78+.22*vertices.getX(i);
    tint.push(side*(.34+.94*top),side*(.12+.67*top*top),side*(.03+.35*top*top));
  }
  body.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  const wax=layer(body,0xffffff,{vertexColors:true});
  const base=layer(new THREE.CylinderGeometry(1,.84,1,16),0x815330);
  const wick=layer(new THREE.CylinderGeometry(1,1,1,6),0x442616);
  const drop=new THREE.LatheGeometry([[0,-1],[.72,-.86],[1,-.42],[.82,.04],[.45,.55],[0,1.3]]
    .map(([r,y])=>new THREE.Vector2(r,y)),10);
  const flame=layer(drop,new THREE.Color(5,2.6,.75));
  const halo=layer(new THREE.PlaneGeometry(),0xff912e,{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  halo.material.opacityNode=smoothstep(0,.5,length(uv().sub(.5))).oneMinus().pow(3).mul(.52);
  for (let i=0;i<3;i++) {
    const lamp=new THREE.PointLight(0xff9a3c,0,3.6,2);
    lamps.add(lamp);
  }
  function add(mesh,x,y,z,w,h,d=w) {
    dummy.position.copy(toWorld(x,y,z));
    dummy.scale.set(w*FOOT,h*FOOT,d*FOOT);
    if (mesh===halo) dummy.quaternion.copy(tour.camera.quaternion);
    else dummy.quaternion.identity();
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count++,dummy.matrix);
  }
  let revision, spots, time=0, tick=-1;
  return (dusk, seconds, reduced, enabled=true) => {
    // Keep a constant light count throughout an enabled game. Compiling
    // new room shaders in the middle of sunset can interrupt the walk.
    if (enabled && !lamps.parent) tour.scene.add(lamps);
    if (!enabled && lamps.parent) lamps.removeFromParent();
    const strength=THREE.MathUtils.smoothstep(dusk,.14,.48);
    if (!strength) {
      if (group.parent) {
        group.removeFromParent();
        for (const lamp of lamps.children) lamp.intensity=0;
        tick=-1;
      }
      return '';
    }
    const {scene,camera,walker}=tour;
    if (!group.parent) scene.add(group);
    if (!spots || revision!==walker.routeRevision) {
      revision=walker.routeRevision;
      spots=candleSites(tour);
    }
    if (!reduced) time+=seconds;
    const frame=reduced ? 0 : Math.floor(time*12);
    const eye=camera.position;
    const key=[frame,strength,revision,...eye,...camera.quaternion].join();
    if (tick===key) return frame;
    tick=key;
    for (const mesh of [wax,base,wick,flame,halo]) mesh.count=0;
    for (const spot of spots) {
      const {x,y,z,point}=spot;
      spot.distance=point.distanceToSquared(eye);
      spot.pulse=reduced ? 1 : 1+.045*Math.sin(frame*.72+x)+.03*Math.sin(frame*1.53+y);
      if (spot.distance>225) continue;
      add(base,x,y,z+.05,.38,.10);
      for (const [a,b,h,r] of [[-.10,.05,1.03,.145],[.16,-.07,.62,.105]]) {
        add(wax,x+a,y+b,z+.1+h/2,r,h);
        add(wick,x+a,y+b,z+h+.14,.014,.1);
        add(flame,x+a,y+b,z+h+.24,.049,.129*spot.pulse);
        add(halo,x+a,y+b,z+h+.24,1.9,1.9,1);
      }
    }
    for (const mesh of [wax,base,wick,flame,halo]) mesh.instanceMatrix.needsUpdate=true;
    const closest=spots.filter(p=>Math.abs(p.z-walker.z)<6).sort((a,b)=>a.distance-b.distance);
    lamps.children.forEach((lamp,i)=>{
      const spot=closest[i];
      lamp.intensity=spot ? strength*spot.pulse*.72 : 0;
      if (spot) lamp.position.copy(spot.point);
    });
    return frame;
  };
}
