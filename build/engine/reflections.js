// The reflections. Each room has one picture of itself in all directions, sharp and in four steps of blur, all in
// one sheet. A glossy surface looks up the picture of its room. The walls of the room correct the direction, so a
// window reflects at the correct place on the floor.
import * as THREE from 'three';
import { Fn, If, Loop, abs, clamp, cos, cross, cubeTexture, dot, faceDirection, float, floor, fract, int, luminance, max, min, mix, normalWorldGeometry, normalize, positionWorld, screenCoordinate, select, sign, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { toWorld } from './kit.js';
import { inside } from './house.js';

const CELL = 512, HIGH = 256, COLUMNS = 4, RAYS = 48;      // a room has a cell of 512 x 256: the sharp picture at the left and the blurred ones at the right
const ROUGH = [0, 0.18, 0.38, 0.65, 1];

// A direction as a place on a square, and back.
const toSquare = Fn(([d]) => {
  const p = d.xz.div(abs(d.x).add(abs(d.y)).add(abs(d.z))).toVar(), folded = abs(p.yx).oneMinus().mul(select(p.greaterThanEqual(vec2(0)), vec2(1), vec2(-1)));
  return select(d.y.greaterThanEqual(0), p, folded).mul(0.5).add(0.5);
});
const fromSquare = Fn(([at]) => {
  // A little outside the square, the direction comes from the other side of the edge.
  const p = at.mul(2).sub(1).toVar();
  If(abs(p.x).greaterThan(1), () => { p.assign(vec2(sign(p.x).mul(2).sub(p.x), p.y.negate())); });
  If(abs(p.y).greaterThan(1), () => { p.assign(vec2(p.x.negate(), sign(p.y).mul(2).sub(p.y))); });
  const y = float(1).sub(abs(p.x)).sub(abs(p.y)).toVar(), q = select(y.greaterThanEqual(0), p, abs(p.yx).oneMinus().mul(select(p.greaterThanEqual(vec2(0)), vec2(1), vec2(-1))));
  return normalize(vec3(q.x, y, q.y));
});

function eyeFor(room,x,y) {
  const center = [(x[0]+x[1])/2,(y[0]+y[1])/2];
  // An L-shaped room can have its center in the hall. Try the widest clear
  // horizontal span between two successive vertex heights, including floor holes.
  const paths = [room.poly,...room.floorHoles??[]];
  if (inside(room.poly,...center) && !room.floorHoles?.some(h=>inside(h,...center))) return center;
  const ys = [...new Set(paths.flatMap(path=>path.map(p=>p[1])))].sort((a,b)=>a-b);
  let best=center, clearance=0;
  for (let i=1; i<ys.length; i++) {
    const mid=(ys[i]+ys[i-1])/2, cuts=[];
    for (const poly of paths) for (let j=0; j<poly.length; j++) {
      const [a,b]=poly[j], [c,d]=poly[(j+1)%poly.length];
      if ((b>mid)!==(d>mid)) cuts.push(a+(mid-b)*(c-a)/(d-b));
    }
    cuts.sort((a,b)=>a-b);
    for (let j=1; j<cuts.length; j+=2) {
      const score=Math.min(ys[i]-ys[i-1],cuts[j]-cuts[j-1]);
      const at=[(cuts[j]+cuts[j-1])/2,mid];
      if (score>clearance && inside(room.poly,...at) && !room.floorHoles?.some(h=>inside(h,...at))) {
        best=at;
        clearance=score;
      }
    }
  }
  return best;
}

export class Reflections {
  constructor(renderer, scene, house, visible) {
    // A closet uses the picture of its room.
    Object.assign(this, { renderer, scene, house, visible, rooms: house.zones.filter(z => !z.closet) });
    if (!this.rooms.length) throw Error('Reflections need at least one open room.');
    this.columns = this.rooms.length > 128 ? 8 : COLUMNS;
    const rows = Math.ceil(this.rooms.length / this.columns);
    this.sheet = new THREE.RenderTarget(CELL * this.columns, HIGH * rows, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cube = new THREE.CubeRenderTarget(HIGH, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.camera = new THREE.CubeCamera(0.12, 90, this.cube);
    scene.add(this.camera);

    // For each room: the place of the picture, and the walls.
    const table = house.zones.map(z => (z.closet ? house.room(z.closet) ?? this.rooms[0] : z)).flatMap(room => {
      const xs = room.poly.map(p => p[0]), ys = room.poly.map(p => p[1]), x = [Math.min(...xs), Math.max(...xs)], y = [Math.min(...ys), Math.max(...ys)], high = room.ceilingHeight ?? room.level.ceiling;
      room.eye = eyeFor(room,x,y);
      const at = toWorld(...room.eye, room.level.z + Math.min(high*.65,4.6)), a = toWorld(x[0], y[0], room.level.z), b = toWorld(x[1], y[1], room.level.z + high);
      room.eyeWorld = at;
      return [new THREE.Vector4(...at, this.rooms.indexOf(room)), new THREE.Vector4(Math.min(a.x, b.x), a.y, Math.min(a.z, b.z), 0), new THREE.Vector4(Math.max(a.x, b.x), b.y, Math.max(a.z, b.z), 0)];
    });
    this.table = uniformArray(table, 'vec4');
    this.room = uniform(0, 'int');
    this.quad = new THREE.QuadMesh(this.blurMaterial());
    this.around = work => work();
  }

  blurMaterial() {
    const material = new THREE.NodeMaterial(), cube = cubeTexture(this.cube.texture), rough = uniformArray(ROUGH, 'float');
    material.fragmentNode = Fn(() => {
      const at = screenCoordinate.xy.sub(vec2(this.room.mod(this.columns).mul(CELL), this.room.div(this.columns).mul(HIGH))).toVar();
      const level = select(at.x.lessThan(HIGH), float(0), min(floor(at.y.div(HIGH).oneMinus().max(0.001).log2().negate()).add(1), 4)).toVar();
      const size = float(HIGH).div(level.exp2()).toVar(), low = vec2(select(level.lessThan(0.5), float(0), float(HIGH)), select(level.lessThan(0.5), float(0), float(HIGH).sub(size.mul(2)))).toVar();
      const n = fromSquare(at.sub(low).sub(1).div(size.sub(2))).toVar(), out = vec3(0).toVar();
      If(level.lessThan(0.5), () => { out.assign(cube.sample(n).level(0).rgb); }).Else(() => {
        const a = rough.element(int(level)).pow(2).toVar(), up = select(abs(n.y).lessThan(0.99), vec3(0, 1, 0), vec3(1, 0, 0)), t = normalize(cross(up, n)).toVar(), b = cross(n, t).toVar(), total = float(0).toVar();
        Loop(RAYS, ({ i }) => {
          const u = float(i).add(0.5).div(RAYS), f = fract(float(i).mul(0.61803398875)).mul(6.2831853), c2 = u.oneMinus().div(u.mul(a.mul(a).sub(1)).add(1)).toVar(), c = sqrt(c2), s = sqrt(c2.oneMinus().max(0));
          const h = normalize(t.mul(s.mul(cos(f))).add(b.mul(s.mul(sin(f)))).add(n.mul(c))).toVar(), l = h.mul(dot(n, h).mul(2)).sub(n).toVar(), nl = dot(n, l).toVar();
          If(nl.greaterThan(0), () => {
            const e = c2.mul(a.mul(a).sub(1)).add(1), density = a.mul(a).div(e.mul(e).mul(Math.PI)).div(4), lod = float(6 * HIGH * HIGH / (4 * Math.PI)).div(density.mul(RAYS)).log2().mul(0.5).add(0.6).max(0);
            out.addAssign(min(cube.sample(l).level(lod).rgb, vec3(30)).mul(nl));
            total.addAssign(nl);
          });
        });
        out.divAssign(max(total, 0.001));
      });
      return vec4(out, 1);
    })();
    return material;
  }

  // Makes the picture of one room again.
  capture(room) {
    const { renderer } = this, index = this.rooms.indexOf(room), old = renderer.getRenderTarget(), clear = renderer.autoClear;
    try {
      this.visible?.(room.id);
      this.camera.position.copy(room.eyeWorld);
      this.camera.updateMatrixWorld(true);
      this.around(() => this.camera.update(renderer, this.scene));
      this.room.value = index;
      const x = index % this.columns * CELL, y = Math.floor(index / this.columns) * HIGH;
      this.sheet.viewport.set(x, y, CELL, HIGH);
      this.sheet.scissor.set(x, y, CELL, HIGH);
      this.sheet.scissorTest = true;
      renderer.autoClear = false;
      renderer.setRenderTarget(this.sheet);
      this.quad.render(renderer);
    } finally {
      renderer.setRenderTarget(old);
      renderer.autoClear = clear;
    }
  }

  dispose() {
    this.camera.removeFromParent();
    this.quad.material.dispose();
    this.sheet.dispose();
    this.cube.dispose();
  }

  captureAll() { for (const room of this.rooms) this.capture(room); }

  // The reflection for a place, a direction and a roughness. light gives the irradiance of the probes.
  lookup({ zoneAt, probeLight, sky }) {
    const sheet = texture(this.sheet.texture), wide = this.sheet.width, deep = this.sheet.height;
    const tile = Fn(([index, level, square]) => {
      const size = float(HIGH).div(level.exp2()), low = vec2(select(level.lessThan(0.5), float(0), float(HIGH)), select(level.lessThan(0.5), float(0), float(HIGH).sub(size.mul(2))));
      const at = vec2(index.mod(this.columns).mul(CELL), index.div(this.columns).mul(HIGH)).add(low).add(1).add(square.mul(size.sub(2)));
      return sheet.sample(at.div(vec2(wide, deep))).level(0).rgb;
    });
    return Fn(([p, ray, rough]) => {
      // The room is the one in front of the surface. A place along the ray can be behind a wall.
      const away = normalWorldGeometry.mul(faceDirection).toVar(), zone = zoneAt(p.add(away.mul(0.09))).toVar(), out = vec3(0).toVar();
      If(zone.lessThan(0.5), () => { out.assign(sky(ray, rough)); }).Else(() => {
        const row = int(zone).sub(1).mul(3).toVar(), eye = this.table.element(row).xyz, low = this.table.element(row.add(1)).xyz, high = this.table.element(row.add(2)).xyz, index = int(this.table.element(row).w).toVar();
        const q = clamp(p, low, high).toVar(), safe = select(abs(ray).lessThan(vec3(1e-4)), vec3(1e-4), ray).toVar(), far = max(high.sub(q).div(safe), low.sub(q).div(safe)).toVar(), t = min(far.x, min(far.y, far.z));
        const d = normalize(mix(normalize(q.add(ray.mul(t)).sub(eye)), ray, smoothstep(0.5, 1, rough))), square = toSquare(d).toVar();
        // The two steps of blur around this roughness.
        const level = select(rough.lessThan(ROUGH[1]), rough.div(ROUGH[1]), select(rough.lessThan(ROUGH[2]), rough.sub(ROUGH[1]).div(ROUGH[2] - ROUGH[1]).add(1), select(rough.lessThan(ROUGH[3]), rough.sub(ROUGH[2]).div(ROUGH[3] - ROUGH[2]).add(2), rough.sub(ROUGH[3]).div(ROUGH[4] - ROUGH[3]).add(3)))).clamp(0, 3.999).toVar();
        const base = floor(level);
        out.assign(mix(tile(index, base, square), tile(index, base.add(1), square), fract(level)));
        // The picture is from the middle of the room. A blurred reflection gets the brightness of its own place.
        If(rough.greaterThan(0.12), () => {
          const here = luminance(probeLight(p, ray, away)).div(Math.PI), there = luminance(tile(index, float(4), toSquare(ray).toVar()));
          out.mulAssign(mix(float(1), here.div(max(there, 0.02)).clamp(0.15, 2.5), smoothstep(0.12, 0.5, rough)));
        });
      });
      return out;
    });
  }
}
