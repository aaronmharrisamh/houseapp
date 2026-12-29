import * as THREE from 'three';
import { abs, fract, fwidth, max, mix, normalWorldGeometry, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import { EYE_ONLY } from '../navigation/marker.js';
import { FOOT } from '../shared/kit.js';
import { footprint, fiveFootMarks } from '../navigation/dimensions.js';

function roomShape(room,x=0,y=0) {
  const ring = poly => poly.map(([u,v])=>new THREE.Vector2(u-x,v-y));
  const shape = new THREE.Shape(ring(room.poly));
  shape.holes = (room.floorHoles ?? []).map(poly=>new THREE.Path(ring(poly)));
  return new THREE.ShapeGeometry(shape);
}

function floorMesh(room,floor) {
  const {x,y,w,h} = floor;
  // One texture per active room. Bound both the image and the label work.
  const canvas = document.createElement('canvas');
  const pixels = Math.min(64,1536/Math.max(w,h));
  canvas.width = Math.max(1,Math.ceil(w*pixels));
  canvas.height = Math.max(1,Math.ceil(h*pixels));
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width/w,canvas.height/h);
  ctx.fillStyle = '#01bdd03d';
  ctx.fillRect(0,0,w,h);
  ctx.beginPath();
  for (let i=0;i<=w;i++) { ctx.moveTo(i,0); ctx.lineTo(i,h); }
  for (let i=0;i<=h;i++) { ctx.moveTo(0,h-i); ctx.lineTo(w,h-i); }
  ctx.lineWidth = .036;
  ctx.shadowColor = '#09eaff';
  ctx.shadowBlur = 4;
  ctx.strokeStyle = '#bbffffe6';
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Register both scales at the room corner. A dark outline keeps the
  // five-foot lines legible on light tiles and against the minor grid.
  ctx.beginPath();
  for (const i of fiveFootMarks(w)) { ctx.moveTo(i,0); ctx.lineTo(i,h); }
  for (const j of fiveFootMarks(h)) { ctx.moveTo(0,h-j); ctx.lineTo(w,h-j); }
  ctx.strokeStyle='#523904cc';
  ctx.lineWidth=.125;
  ctx.stroke();
  ctx.strokeStyle='#ffda64';
  ctx.lineWidth=.081;
  ctx.stroke();
  ctx.fillStyle = '#efffffbe';
  ctx.strokeStyle = '#00375288';
  ctx.lineWidth = .032;
  ctx.font = '500 .18px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let cell = 0;
  if (pixels>=14) for (let j=.5;j<h;j++) for (let i=.5;i<w;i++) {
    if (!floor.contains(x+i,y+j)) continue;
    const text = String(++cell);
    ctx.strokeText(text,i,h-j,.85);
    ctx.fillText(text,i,h-j,.85);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geometry = roomShape(room,x,y);
  const uv = geometry.attributes.uv;
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)/w,uv.getY(i)/h);
  const material = new THREE.MeshBasicNodeMaterial({map,transparent:true,depthWrite:false,opacity:0});
  const mesh = new THREE.Mesh(geometry,material);
  mesh.rotation.x = -Math.PI/2;
  mesh.scale.setScalar(FOOT);
  mesh.position.set(x*FOOT,(room.level.z+.045)*FOOT,-y*FOOT);
  mesh.userData.cells = cell;
  mesh.name = 'One foot floor grid';
  return mesh;
}

function miniature(canvas,room,floor,height) {
  const ctx = canvas.getContext('2d');
  const {x,y,w,h} = floor;
  const scale = Math.min(144/(w+h),102/((w+h)*.38+height));
  const point = ([u,v],z) => {
    const dx = u-x-w/2, dy = v-y-h/2;
    return [78+(dx+dy)*scale,56+((dx-dy)*.38+height/2-z)*scale];
  };
  const path = (poly,z) => {
    poly.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...point(p,z)));
    ctx.closePath();
  };
  ctx.clearRect(0,0,156,112);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#058687';
  ctx.beginPath();
  path(room.poly,0);
  for (const hole of room.floorHoles ?? []) path(hole,0);
  ctx.fillStyle = '#00b6bd66';
  ctx.fill('evenodd');
  ctx.stroke();
  if (!height) return;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const p of room.poly) { ctx.moveTo(...point(p,0)); ctx.lineTo(...point(p,height)); }
  ctx.stroke();
  ctx.beginPath();
  path(room.poly,height);
  ctx.stroke();
}

export class FloorGrid {
  constructor(tour) {
    this.tour = tour;
    this.card = document.createElement('button');
    this.card.type = 'button';
    this.card.className = 'room-card glass';
    this.card.hidden = true;
    this.card.setAttribute('aria-expanded','true');
    this.card.onclick = () => this.card.setAttribute('aria-expanded',this.card.getAttribute('aria-expanded') !== 'true');
    this.sketch = Object.assign(document.createElement('canvas'),{width:156,height:112});
    this.name = document.createElement('strong');
    this.area = document.createElement('b');
    this.lengths = document.createElement('small');
    this.legend=document.createElement('small');
    this.legend.className='grid-key';
    this.legend.textContent='5 ft';
    this.card.append(this.sketch,this.name,this.area,this.lengths);
    document.body.append(this.card);
  }

  update(room,size,modes,format) {
    const grid = modes.area;
    if (room === this.room && grid === this.grid) return;
    this.room = room;
    this.grid = grid;
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      this.mesh.material.map.dispose();
      this.mesh.material.dispose();
      this.mesh = null;
    }
    this.card.hidden = !size;
    if (!size) return;
    const floor = this.floor = footprint(room);
    this.name.textContent = room.name;
    this.area.textContent = +floor.area.toFixed(1)+' sq ft';
    if(grid)this.area.append(this.legend);
    this.lengths.textContent = [size.width,size.depth,size.height].filter(Boolean).map(format).join(' × ');
    miniature(this.sketch,room,floor,size.height ?? 0);
    if (grid && floor.area>0) {
      this.mesh = floorMesh(room,floor);
      this.tour.scene.add(this.mesh);
      this.start = performance.now();
    }
  }

  step() {
    if (!this.mesh) return 0;
    const material = this.mesh.material;
    if (material.opacity<1) material.opacity = Math.min(1,(performance.now()-this.start)/270);
    return material.opacity;
  }
}

// A world-space, one-foot grid for a single placement. Keep the grid on the
// floor polygon or on the top faces of the support below a small object.
export class PlacementGrid {
  constructor(tour) {
    this.tour = tour;
    this.root = new THREE.Group();
    this.root.name = 'Placement surface';
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.time = uniform(0);
    this.center = uniform(new THREE.Vector3());
    const material = this.material = new THREE.MeshBasicNodeMaterial({
      transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
    });
    material.userData.noShadow = true;
    const p = positionWorld.div(FOOT);
    const cell = p.xz;
    const line = axis => {
      const width = fwidth(axis).max(.004);
      const distance = abs(fract(axis.add(.5)).sub(.5));
      return smoothstep(.014,width.add(.018),distance).oneMinus();
    };
    const lines = max(line(cell.x),line(cell.y));
    const wave = axis => smoothstep(.0,.22,abs(fract(axis.mul(.18).sub(this.time)).sub(.5))).oneMinus();
    const pulse = max(wave(cell.x),wave(cell.y));
    const fade = smoothstep(6,14,cell.sub(this.center.xz).length()).oneMinus();
    material.colorNode = mix(vec3(.025,.39,.96),vec3(.44,1,1),lines).div(tour.light.gain);
    material.opacityNode = lines.mul(.46).add(.065).mul(pulse.mul(.75).add(.78)).mul(fade);
    material.maskNode = normalWorldGeometry.y.greaterThan(.72).and(abs(p.y.sub(this.center.y)).lessThan(.16));
  }

  show(hold) {
    const { item, family } = hold, { house, picker, scene, walker } = this.tour;
    const [x,y,z] = item.at, { on } = item.kind;
    if (on === 'wall' || on === 'ceiling') return this.clear();
    const level = house.levelAt(walker.z);
    const hit = on === 'table' && picker.below(x,y,z+.06,{skip:family,far:.08});
    const support = hit?.item ?? hit?.piece;
    const room = house.roomAt(level,x,y) ?? house.roomAt(level,walker.x,walker.y);
    const surface = support ?? room;
    if (!surface) return this.clear();
    this.center.value.set(x,support ? z : level.z,-y);
    if (this.surface === surface) return;
    this.clear();
    this.surface = surface;
    const add = geometry => {
      const mesh = new THREE.Mesh(geometry,this.material);
      mesh.layers.set(EYE_ONLY);
      mesh.renderOrder = 4;
      this.root.add(mesh);
      return mesh;
    };
    if (support) {
      // Reuse the geometry. Discard the sides and all other shelves in the shader.
      support.group.traverse(part => {
        if (!part.isMesh) return;
        const mesh = add(part.geometry);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(part.matrixWorld);
      });
    } else {
      const mesh = add(this.floor = roomShape(room));
      mesh.rotation.x = -Math.PI/2;
      mesh.scale.setScalar(FOOT);
      mesh.position.y = (level.z+.045)*FOOT;
    }
    scene.add(this.root);
  }

  step() {
    if (!this.surface) return 0;
    this.time.value = this.calm.matches ? 0 : (performance.now()%3500)/3500;
    return 1+this.time.value;
  }

  clear() {
    this.root.removeFromParent();
    this.root.clear();
    this.floor?.dispose();
    this.floor = this.surface = null;
  }
}
