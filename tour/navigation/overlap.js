// Draw a translucent red copy only at fragments inside a nearby obstacle.
// The walker's oriented wall strips and furniture footprints are in feet.
import * as THREE from 'three';
import { uniform, positionWorld, vec3 } from 'three/tsl';
import { FOOT } from '../shared/kit.js';
import { apart, boxOf, strip } from './move.js';

export class Intersections {
  constructor() {
    const material = this.material = new THREE.MeshBasicNodeMaterial({
      depthWrite:false, depthTest:false, transparent:true, opacity:.78, side:THREE.DoubleSide
    });
    const p = positionWorld.div(FOOT);
    let mask;
    this.volumes = Array.from({length:8}, () => {
      const plane = uniform(new THREE.Vector4()), size = uniform(new THREE.Vector4());
      const x = p.x.sub(plane.x), y = p.z.negate().sub(plane.y);
      const along = x.mul(plane.z).add(y.mul(plane.w)).abs();
      const cross = y.mul(plane.z).sub(x.mul(plane.w)).abs();
      const inside = along.lessThan(size.x).and(cross.lessThan(size.y))
        .and(p.y.greaterThan(size.z)).and(p.y.lessThan(size.w));
      mask = mask ? mask.or(inside) : inside;
      return {plane:plane.value, size:size.value};
    });
    material.colorNode = vec3(1,.032,.017);
    material.maskNode = mask;
    this.group = new THREE.Group();
  }

  attach(scene, family) {
    this.parts = [];
    for (const item of family) {
      const root = new THREE.Group();
      this.parts.push({item,root});
      for (const part of item.group.children) {
        const mesh = new THREE.Mesh(part.geometry,this.material);
        mesh.renderOrder = 999;
        root.add(mesh);
      }
      this.group.add(root);
    }
    scene.add(this.group);
  }

  update(hold, walker, lift) {
    const found = new Set();
    for (const {item,root} of this.parts) {
      root.position.copy(item.group.position);
      root.rotation.copy(item.group.rotation);
      const me = boxOf(item,item.at,item.turn);
      const [low, high] = item.shape.box.z.map(z => z+item.at[2]);
      for (const c of walker.colliders) {
        if (c.off || hold.family.has(c.item) || c.z1 <= low || c.z0 >= high) continue;
        const rect = strip(c.a,c.b,c.r,c.wall);
        if (apart(me,rect)) found.add(c);
      }
      const floor = walker.house.levelAt(hold.from.at[2]).z;
      if (low < floor-.001) found.add({a:[me.x-50,me.y],b:[me.x+50,me.y],r:50,z0:low-1,z1:floor});
    }
    let n = 0;
    for (const c of found) {
      const rect = strip(c.a,c.b,c.r,c.wall);
      const {plane,size} = this.volumes[n++];
      plane.set(rect.x,rect.y,...rect.u);
      size.set(rect.w,rect.d,c.z0+lift,c.z1+lift);
      if (n === this.volumes.length) break;
    }
    for (let i=n; i<this.volumes.length; i++) this.volumes[i].size.set(-1,-1,0,0);
    this.group.visible = n > 0;
  }

  preview(item,rectangles) {
    const {root}=this.parts[0];
    root.position.copy(item.group.position);
    root.rotation.copy(item.group.rotation);
    this.volumes.forEach(({plane,size},i)=>{
      const r=rectangles[i];
      if(!r)return size.set(-1,-1,0,0);
      plane.set(r.x,r.y,...r.u);
      size.set(r.w,r.d,r.low,r.high);
    });
    this.group.visible=!!rectangles.length;
  }

  clear() {
    this.group.removeFromParent();
    this.group.clear();
    this.parts = [];
  }
}
