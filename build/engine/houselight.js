// Gives the traced light to all materials. three.js asks a scene environment for two things: the light that
// arrives at a surface from all sides, and the light that a glossy surface reflects.
import * as THREE from 'three';
import { Fn, If, abs, faceDirection, float, floor, ivec2, luminance, max, mix, normalWorld, normalWorldGeometry, positionWorld, select, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { FOOT } from './kit.js';

export const MIDDLE = 3, SOFT = 0.78;

export function makeHouseLight(house, { lightMap, probeMap }) {
  const { zoneGrid: grid, probeGrid: PROBES } = house;
  const { wide, deep } = grid, zoneTexture = new THREE.DataTexture(house.zoneMap, wide, deep * (grid.cuts.length + 1), THREE.RedFormat);
  zoneTexture.needsUpdate = true;
  zoneTexture.unpackAlignment = 1;
  const maps = { light: texture(lightMap), probes: texture(probeMap), zones: texture(zoneTexture) };
  const outsideUp = uniform(new THREE.Color(1, 1, 1)), outsideDown = uniform(new THREE.Color(0.3, 0.3, 0.2)), power = uniform(1);

  // The number of the zone at a place in world meters. 0 is outside.
  const zoneAt = Fn(([p]) => {
    const f = vec3(p.x, p.z.negate(), p.y).div(FOOT).toVar();
    const layer = grid.cuts.reduce((k, z) => k.add(step(z, f.z)), float(0));
    const c = floor(f.xy.sub(vec2(grid.x, grid.y)).div(grid.step)).toVar(), good = c.x.greaterThanEqual(0).and(c.y.greaterThanEqual(0)).and(c.x.lessThan(wide)).and(c.y.lessThan(deep)).and(f.z.greaterThan(grid.minZ)).and(f.z.lessThan(grid.maxZ));
    return select(good, maps.zones.load(ivec2(c.x.clamp(0, wide - 1), layer.mul(deep).add(c.y.clamp(0, deep - 1)))).r.mul(255).round(), float(0));
  });

  // The light of the probes for a direction n. Probes of a different zone do not count, so no light goes through walls.
  // away goes from the surface into the room. It has no bumps, or the pixels at the edge of a room change their zone.
  const probeLight = Fn(([p, n, away]) => {
    const [nx, ny, nz] = PROBES.size, zone = zoneAt(p.add(away.mul(0.09))).toVar(), out = vec3(0).toVar();
    If(zone.lessThan(0.5), () => { out.assign(mix(outsideDown, outsideUp, n.y.mul(0.5).add(0.5))); }).Else(() => {
      const at = p.add(away.mul(0.12)).sub(vec3(...PROBES.low)).div(PROBES.step).toVar(), g = vec3(at.x, at.z.negate(), at.y).toVar();   // x, to the back, up
      const base = floor(g).toVar(), f = g.sub(base).toVar(), total = vec3(0).toVar(), weight = float(0).toVar(), q = n.mul(n).toVar();
      const sx = select(n.x.greaterThan(0), float(0), float(1)), sy = select(n.y.greaterThan(0), float(2), float(3)), sz = select(n.z.greaterThan(0), float(4), float(5));
      for (let k = 0; k < 8; k++) {
        const o = vec3(k & 1, k >> 1 & 1, k >> 2), c = base.add(o).clamp(vec3(0), vec3(nx - 1, ny - 1, nz - 1)).toVar(), t = mix(f.oneMinus(), f, o);
        const x = c.x.mul(6), y = c.z.mul(ny).add(c.y), a = maps.probes.load(ivec2(x.add(sx), y)).toVar();
        const w = max(t.x.mul(t.y).mul(t.z), 1e-4).mul(select(abs(a.a.sub(zone)).lessThan(0.5), float(1), float(1e-4))).toVar();
        total.addAssign(a.rgb.mul(q.x).add(maps.probes.load(ivec2(x.add(sy), y)).rgb.mul(q.y)).add(maps.probes.load(ivec2(x.add(sz), y)).rgb.mul(q.z)).mul(w));
        weight.addAssign(w);
      }
      out.assign(total.div(weight));
    });
    return out;
  });

  // A photo of a room shows less difference between bright and dark places than there is. So bright light gets
  // weaker and weak light gets stronger, and the middle stays.
  const soften = Fn(([e]) => e.mul(max(luminance(e), 0.02).div(MIDDLE).pow(SOFT - 1)));

  const softProbe = Fn(([p, n, away]) => soften(probeLight(p, n, away)));
  const traced = { maps, zoneAt, probeLight: softProbe, outsideUp, outsideDown, power, mirror: null };

  class HouseLight extends THREE.Node {
    static get type() { return 'HouseLight'; }
    constructor() { super('vec3'); }
    setup(builder) {
      const { getUV, getTextureLevel } = builder.context, direction = getUV(this, builder), clean = { getUV: null, getTextureLevel: null };
      // three.js asks two times. For the light from all sides it gives the direction of the surface itself.
      if (direction !== normalWorld) return traced.mirror(positionWorld, direction, getTextureLevel(this)).mul(power).context(clean);
      // three.js gives its own position and level to each texture here. The tables of this file need their own.
      return this.light(builder, direction).div(Math.PI).mul(power).context(clean);
    }
    light(builder, direction) {
      const away = normalWorldGeometry.mul(faceDirection);
      if (!builder.hasGeometryAttribute('uv1')) return softProbe(positionWorld, direction, away);
      return Fn(() => {
        const at = uv(1), out = vec3(0).toVar();
        const found = maps.light.sample(at.max(0)).level(0).toVar();
        If(at.x.lessThan(0).or(found.a.lessThan(0.08)), () => { out.assign(softProbe(positionWorld, direction, away)); }).Else(() => { out.assign(soften(found.rgb.div(found.a))); });
        return out;
      })();
    }
  }
  return Object.assign(traced, { node: new HouseLight() });
}
