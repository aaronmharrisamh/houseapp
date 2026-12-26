// The programs of the light tracer for the graphics card (WGSL). tracer.js starts them.
// Irradiance is the light that arrives at a surface. Radiance is the light that leaves it in one direction.

export const COMMON = /* wgsl */`
struct Params {
  first: u32, last: u32, sample: u32, count: u32,          // the part of the list, the number of samples before, and the samples of this run
  charts: u32, surfaces: u32, lamps: u32, lampCount: u32,  // where each table starts
  portals: u32, portalCount: u32, objects: u32, objectRoot: u32,
  objectCount: u32, salt: u32, wide: f32, deep: f32,
  sunTo: vec3f, skyPower: f32,
  sunLight: vec3f, skyTurn: f32,
  probeLow: vec3f, probeStep: f32,
  probeSize: vec3u, decay: f32,
  zoneOrigin: vec2f, zoneStep: f32, zoneBottom: f32,
  zoneSize: vec2u, cutCount: u32, zoneTop: f32,
  cuts: array<vec4f, 16>,
}
struct Node { low: vec3f, first: u32, high: vec3f, count: u32 }
struct Hit { t: f32, tri: u32, object: i32, normal: vec3f, surface: u32, chart: u32, back: bool }

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> tris: array<vec4f>;
@group(0) @binding(3) var<storage, read> tab: array<vec4f>;
@group(0) @binding(4) var<storage, read> list: array<vec2u>;
@group(0) @binding(5) var<storage, read> zones: array<u32>;
@group(0) @binding(6) var<storage, read_write> sum: array<vec4f>;
@group(0) @binding(7) var<storage, read> probes: array<vec4f>;
@group(0) @binding(8) var lightMap: texture_2d<f32>;
@group(0) @binding(9) var smooth_: sampler;
@group(0) @binding(10) var sky: texture_2d<f32>;

const PI = 3.14159265;
const FAR = 1e9;
const FOOT = 0.3048;
const AXES = array<vec3f, 6>(vec3f(1, 0, 0), vec3f(-1, 0, 0), vec3f(0, 1, 0), vec3f(0, -1, 0), vec3f(0, 0, 1), vec3f(0, 0, -1));

var<private> seed: u32;
fn random() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
fn mixBits(v: u32) -> u32 { var x = v * 0x9E3779B1u; x = (x ^ (x >> 15u)) * 0x85EBCA77u; x = (x ^ (x >> 13u)) * 0xC2B2AE3Du; return x ^ (x >> 16u); }

fn enter(n: Node, o: vec3f, inv: vec3f, far: f32) -> f32 {
  let a = (n.low - o) * inv; let b = (n.high - o) * inv; let lo = min(a, b); let hi = max(a, b);
  let t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)); let t1 = min(min(hi.x, hi.y), min(hi.z, far));
  return select(FAR, t0, t0 <= t1);
}

// Goes through one tree. any stops at the first hit.
fn walk(root: u32, o: vec3f, d: vec3f, hit: ptr<function, Hit>, object: i32, any: bool) -> bool {
  let inv = 1.0 / select(d, vec3f(1e-12), abs(d) < vec3f(1e-12));
  var stack: array<u32, 40>; var top = 0; var at = root;
  if (enter(nodes[root], o, inv, (*hit).t) >= (*hit).t) { return false; }
  var found = false;
  loop {
    let n = nodes[at];
    if (n.count > 0u) {
      for (var i = n.first; i < n.first + n.count; i++) {
        let v = tris[i * 3u]; let e1 = tris[i * 3u + 1u]; let e2 = tris[i * 3u + 2u];
        let p = cross(d, e2.xyz); let det = dot(e1.xyz, p);
        if (abs(det) < 1e-14) { continue; }
        let f = 1.0 / det; let s = o - v.xyz; let u = f * dot(s, p);
        if (u < 0.0 || u > 1.0) { continue; }
        let q = cross(s, e1.xyz); let w = f * dot(d, q);
        if (w < 0.0 || u + w > 1.0) { continue; }
        let t = f * dot(e2.xyz, q);
        if (t > 1e-5 && t < (*hit).t) { (*hit).t = t; (*hit).tri = i; (*hit).object = object; found = true; if (any) { return true; } }
      }
    } else {
      let a = enter(nodes[n.first], o, inv, (*hit).t); let b = enter(nodes[n.first + 1u], o, inv, (*hit).t);
      if (a < FAR || b < FAR) {
        let nearFirst = a <= b;
        at = select(n.first + 1u, n.first, nearFirst);
        if (max(a, b) < FAR) { stack[top] = select(n.first, n.first + 1u, nearFirst); top++; }
        continue;
      }
    }
    if (top == 0) { break; }
    top--; at = stack[top];
  }
  return found;
}

fn row(i: u32, k: u32) -> vec4f { return tab[P.objects + i * 4u + k]; }

// The house first, then the furniture. Each piece of furniture has its own tree in its own space.
fn trace(o: vec3f, d: vec3f, far: f32, any: bool) -> Hit {
  var hit: Hit; hit.t = far; hit.object = -1; hit.tri = 0xffffffffu;
  if (walk(0u, o, d, &hit, -1, any) && any) { return hit; }
  if (P.objectCount > 0u) {
    let inv = 1.0 / select(d, vec3f(1e-12), abs(d) < vec3f(1e-12));
    var stack: array<u32, 24>; var top = 1; stack[0] = P.objectRoot;
    while (top > 0) {
      top--; let n = nodes[stack[top]];
      if (enter(n, o, inv, hit.t) >= hit.t) { continue; }
      if (n.count == 0u) { stack[top] = P.objectRoot + n.first; stack[top + 1] = P.objectRoot + n.first + 1u; top += 2; continue; }
      for (var i = n.first; i < n.first + n.count; i++) {
        let a = row(i, 0u); let b = row(i, 1u); let c = row(i, 2u);
        let lo = vec3f(dot(a, vec4f(o, 1)), dot(b, vec4f(o, 1)), dot(c, vec4f(o, 1)));
        let ld = vec3f(dot(a.xyz, d), dot(b.xyz, d), dot(c.xyz, d));
        if (walk(bitcast<u32>(row(i, 3u).x), lo, ld, &hit, i32(i), any) && any) { return hit; }
      }
    }
  }
  if (hit.tri != 0xffffffffu && !any) {
    let v = tris[hit.tri * 3u]; let e1 = tris[hit.tri * 3u + 1u]; let e2 = tris[hit.tri * 3u + 2u];
    var n = normalize(cross(e1.xyz, e2.xyz));
    if (hit.object >= 0) { let i = u32(hit.object); n = normalize(row(i, 0u).xyz * n.x + row(i, 1u).xyz * n.y + row(i, 2u).xyz * n.z); }
    hit.surface = bitcast<u32>(v.w); hit.chart = bitcast<u32>(e1.w); hit.back = dot(n, d) > 0.0;
    hit.normal = select(n, -n, hit.back);
  }
  return hit;
}

fn zoneAt(p: vec3f) -> u32 {
  let f = vec3f(p.x, -p.z, p.y) / FOOT;
  let c = vec2i(floor((f.xy - P.zoneOrigin) / P.zoneStep));
  if (any(c < vec2i(0)) || any(c >= vec2i(P.zoneSize)) || f.z < P.zoneBottom || f.z > P.zoneTop) { return 0u; }
  var layer = 0u;
  while (layer < P.cutCount && f.z >= P.cuts[layer / 4u][layer % 4u]) { layer++; }
  let i = (layer * P.zoneSize.y + u32(c.y)) * P.zoneSize.x + u32(c.x);
  return (zones[i / 4u] >> ((i % 4u) * 8u)) & 255u;
}

fn probeAt(c: vec3u) -> u32 { return (c.z * P.probeSize.y + c.y) * P.probeSize.x + c.x; }

// The light at a place in the air, for a surface that looks to n. Only probes of the same zone count.
fn probeLight(p: vec3f, n: vec3f) -> vec3f {
  let zone = f32(zoneAt(p + n * 0.09)); let g = (p + n * 0.12 - P.probeLow) / P.probeStep; let at = vec3f(g.x, -g.z, g.y);      // to the right, to the back, up
  let base = floor(at); let f = at - base; var total = vec3f(0); var weight = 0.0;
  for (var k = 0u; k < 8u; k++) {
    let o = vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u); let c = vec3u(clamp(vec3i(base) + vec3i(o), vec3i(0), vec3i(P.probeSize) - 1));
    let i = probeAt(c) * 6u; let t = mix(1.0 - f, f, vec3f(o));
    var w = max(1e-4, t.x * t.y * t.z) * select(1e-4, 1.0, probes[i].w == zone);
    let s = select(vec3u(1, 3, 5), vec3u(0, 2, 4), n > vec3f(0)); let q = n * n;
    total += w * (probes[i + s.x].rgb * q.x + probes[i + s.y].rgb * q.y + probes[i + s.z].rgb * q.z); weight += w;
  }
  return total / weight;
}

fn skyLight(d: vec3f) -> vec3f {
  let u = atan2(d.z, d.x) / (2.0 * PI) + 0.5 + P.skyTurn; let v = acos(clamp(d.y, -1.0, 1.0)) / PI;
  return textureSampleLevel(sky, smooth_, vec2f(fract(u), v), 0.0).rgb * P.skyPower;
}

fn sunAt(p: vec3f, n: vec3f) -> vec3f {
  let c = dot(n, P.sunTo);
  if (c <= 0.0 || P.sunLight.x <= 0.0) { return vec3f(0); }
  return select(P.sunLight * c, vec3f(0), trace(p + n * 0.003, P.sunTo, 80.0, true).tri != 0xffffffffu);
}

// The light that leaves the hit surface. The light that it receives comes from the result of the run before.
fn leaving(p: vec3f, hit: Hit) -> vec3f {
  let color = tab[P.surfaces + hit.surface].rgb; var got: vec3f;
  if (hit.chart != 0xffffffffu) {
    let c = P.charts + hit.chart * 4u; let a = tab[c]; let u = tab[c + 1u]; let v = tab[c + 2u]; let r = p - a.xyz;
    let at = vec2f(a.w + dot(r, u.xyz) / dot(u.xyz, u.xyz), u.w + dot(r, v.xyz) / dot(v.xyz, v.xyz));
    got = textureSampleLevel(lightMap, smooth_, at / vec2f(P.wide, P.deep), 0.0).rgb;
  } else { got = probeLight(p, hit.normal); }
  return color / PI * (got + sunAt(p, hit.normal));
}

struct Beam { light: vec3f, dir: vec3f }

// One ray to a window, and through it to the sky.
fn windowBeam(p: vec3f, n: vec3f, flat_: bool) -> Beam {
  var out: Beam; var total = 0.0; var pick = 0u; var share = 0.0;
  for (var k = 0u; k < P.portalCount; k++) {
    let c = tab[P.portals + k * 4u]; let q = tab[P.portals + k * 4u + 3u].xyz; let d = c.xyz - p; let l2 = dot(d, d); let e = d / sqrt(l2);
    let w = c.w * select(1.0, max(dot(n, e) + 0.3, 0.02), flat_) * max(-dot(q, e) + 0.1, 0.01) / (l2 + c.w * 0.25);
    total += w; if (random() * total < w) { pick = k; share = w; }
  }
  if (total <= 0.0) { return out; }
  let b = P.portals + pick * 4u; let c = tab[b];
  let to = c.xyz + tab[b + 1u].xyz * (random() * 2.0 - 1.0) + tab[b + 2u].xyz * (random() * 2.0 - 1.0) - p;
  let l2 = dot(to, to); let l = sqrt(l2); let d = to / l; let facing = -dot(tab[b + 3u].xyz, d);
  if (facing <= 0.0 || (flat_ && dot(n, d) <= 0.0)) { return out; }
  let hit = trace(p, d, FAR, false);
  if (hit.t < l + 0.06) { return out; }
  var from_ = skyLight(d);
  if (hit.t < FAR) { from_ = tab[P.surfaces + hit.surface].rgb * P.skyPower * 0.45; }        // a part of the balcony or of the roof
  out.light = 0.86 * from_ * min(facing * c.w / max(l2, 0.02) * total / share, 40.0); out.dir = d;
  return out;
}

// One ray to a lamp.
fn lampBeam(p: vec3f, n: vec3f, flat_: bool) -> Beam {
  var out: Beam; var total = 0.0; var pick = 0u; var share = 0.0;
  for (var k = 0u; k < P.lampCount; k++) {
    let a = tab[P.lamps + k * 4u]; let g = tab[P.lamps + k * 4u + 1u]; let d = a.xyz - p; let l2 = dot(d, d); let e = d / sqrt(l2);
    var w = max(g.r, max(g.g, g.b)) / (l2 + 0.05);
    if (flat_) { w *= max(dot(n, e) + 0.15, 0.0); }
    if (a.w > 0.5) { w *= max(-dot(tab[P.lamps + k * 4u + 3u].xyz, e), 0.0) + 0.02; }
    total += w; if (random() * total < w) { pick = k; share = w; }
  }
  if (total <= 0.0) { return out; }
  let b = P.lamps + pick * 4u; let a = tab[b]; let g = tab[b + 1u]; let u = tab[b + 2u]; let v = tab[b + 3u];
  var at = a.xyz;
  if (u.w > 0.0) { let z = random() * 2.0 - 1.0; let f = random() * 2.0 * PI; let r = sqrt(1.0 - z * z); at += u.w * vec3f(r * cos(f), r * sin(f), z); }
  else { at += u.xyz * (random() * 2.0 - 1.0) + cross(v.xyz, normalize(u.xyz)) * v.w * (random() * 2.0 - 1.0); }
  let to = at - p; let l2 = dot(to, to); let l = sqrt(l2); let d = to / l;
  if (flat_ && dot(n, d) <= 0.0) { return out; }
  var k = 1.0; if (a.w > 0.5) { k = pow(max(-dot(v.xyz, d), 0.0), a.w); }
  if (k <= 0.0 || trace(p, d, max(l - max(u.w * 1.3, 0.03), 0.001), true).tri != 0xffffffffu) { return out; }
  out.light = g.rgb * k / max(l2, 0.01) * total / share; out.dir = d;
  return out;
}
`;

export const TEXELS = COMMON + /* wgsl */`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let item = P.first + id.x;
  if (item >= P.last) { return; }
  let at = vec2u(list[item].x & 0xffffu, list[item].x >> 16u); let c = P.charts + list[item].y * 4u;
  let a = tab[c]; let u = tab[c + 1u]; let v = tab[c + 2u]; let n = tab[c + 3u].xyz;
  let key = mixBits(item); let shift = vec2f(f32(key & 0xffffu), f32(key >> 16u)) / 65536.0;
  let e1 = normalize(u.xyz); let e2 = cross(n, e1);
  // The points of a ceiling are large, so one of them can be behind a wall, in a dark place that is not in the home.
  let ceiling = n.y < -0.9 && min(length(u.xyz) * v.w, length(v.xyz) * tab[c + 3u].w) > 0.6;
  var got = vec4f(0);
  for (var s = 0u; s < P.count; s++) {
    let i = P.sample + s; seed = mixBits(item ^ mixBits(i * 7919u + P.salt));
    let p = a.xyz + u.xyz * (f32(at.x) - a.w + random()) + v.xyz * (f32(at.y) - u.w + random()) + n * 0.004;
    if (ceiling && zoneAt(p + n * 0.09) == 0u) { continue; }
    // Directions that fill the half sphere evenly.
    let r = fract(shift + vec2f(0.7548776662, 0.5698402910) * f32(i)); let f = 2.0 * PI * r.y; let k = sqrt(r.x);
    let d = normalize(e1 * k * cos(f) + e2 * k * sin(f) + n * sqrt(max(0.0, 1.0 - r.x)));
    let hit = trace(p, d, FAR, false); var light = vec3f(0);
    if (hit.t < FAR) {
      if (hit.back && tab[P.surfaces + hit.surface].w < 0.5) { continue; }          // the back of a solid shape: this place is inside a wall
      let q = p + d * hit.t;
      if (zoneAt(q + hit.normal * 0.06) != 0u) { light = min(PI * leaving(q, hit), vec3f(14.0)); }
    }
    let w = windowBeam(p, n, true); let l = lampBeam(p, n, true);
    light += w.light * max(dot(n, w.dir), 0.0) + l.light * max(dot(n, l.dir), 0.0);
    let top = max(light.r, max(light.g, light.b)); got += vec4f(light * min(1.0, 60.0 / max(top, 1e-3)), 1.0);
  }
  let o = at.y * u32(P.wide) + at.x;
  sum[o] = sum[o] * P.decay + got;
}`;

export const PROBES = COMMON + /* wgsl */`
@compute @workgroup_size(16) fn main(@builtin(global_invocation_id) id: vec3u) {
  let item = P.first + id.x;
  if (item >= P.last) { return; }
  let c = vec3u(item % P.probeSize.x, (item / P.probeSize.x) % P.probeSize.y, item / (P.probeSize.x * P.probeSize.y));
  let p = P.probeLow + vec3f(f32(c.x), f32(c.z), -f32(c.y)) * P.probeStep;
  var got: array<vec3f, 6>; var back = 0.0; let key = mixBits(item + 91u); let shift = vec2f(f32(key & 0xffffu), f32(key >> 16u)) / 65536.0;
  for (var s = 0u; s < P.count; s++) {
    let i = P.sample + s; seed = mixBits(item ^ mixBits(i * 6271u + P.salt));
    let r = fract(shift + vec2f(0.7548776662, 0.5698402910) * f32(i)); let z = 1.0 - 2.0 * r.x; let k = sqrt(max(0.0, 1.0 - z * z));
    let d = vec3f(k * cos(2.0 * PI * r.y), z, k * sin(2.0 * PI * r.y));
    let hit = trace(p, d, FAR, false); var light = vec3f(0);
    if (hit.t < FAR) {
      if (hit.back && tab[P.surfaces + hit.surface].w < 0.5) { back += 1.0; }
      else { let q = p + d * hit.t; if (zoneAt(q + hit.normal * 0.06) != 0u) { light = 4.0 * PI * leaving(q, hit); } }
    }
    let w = windowBeam(p, d, false); let l = lampBeam(p, d, false);
    for (var a = 0u; a < 6u; a++) { got[a] += light * max(dot(d, AXES[a]), 0.0) + w.light * max(dot(w.dir, AXES[a]), 0.0) + l.light * max(dot(l.dir, AXES[a]), 0.0); }
  }
  for (var a = 0u; a < 6u; a++) {
    let o = item * 6u + a;
    sum[o] = sum[o] * P.decay + vec4f(got[a], select(f32(P.count), back, a == 1u));
  }
}`;

// Makes the picture that the materials use: the mean, less noise, and a value for the places inside walls.
export const SHOW_TEXELS = /* wgsl */`
struct Show { wide: u32, deep: u32, part: f32, samples: f32 }
@group(0) @binding(0) var<uniform> S: Show;
@group(0) @binding(1) var<storage, read> sum: array<vec4f>;
@group(0) @binding(2) var<storage, read> owner: array<u32>;
@group(0) @binding(3) var<storage, read_write> shown: array<vec4f>;
@group(0) @binding(4) var target_: texture_storage_2d<rgba16float, write>;
fn bright(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
// The light of a point of the same surface. w is 0 when there is none.
fn take(q: vec2i, mine: u32, enough: f32) -> vec4f {
  if (q.x < 0 || q.y < 0 || q.x >= i32(S.wide) || q.y >= i32(S.deep)) { return vec4f(0); }
  let k = u32(q.y) * S.wide + u32(q.x); let n = sum[k];
  if (owner[k] != mine || n.w <= enough) { return vec4f(0); }
  return vec4f(n.rgb / n.w, 1.0);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= S.wide || id.y >= S.deep) { return; }
  let o = id.y * S.wide + id.x; let mine = owner[o];
  if (mine == 0u) { return; }
  let enough = S.samples * 0.6; let c = sum[o]; let good = c.w > enough; var value = vec3f(0); var weight = 0.0;
  if (good) {
    // The mean of the nearest points, and then points in rings around it that have nearly the same light. With
    // more samples there is less noise, so the light must agree better and small shadows stay sharp.
    var near = vec3f(0); var count = 0.0;
    for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) { let v = take(vec2i(id.xy) + vec2i(i, j), mine, enough); near += v.rgb * v.w; count += v.w; } }
    near /= count; let loose = 1.3 / sqrt(max(S.samples, 1.0)) + 0.015; value = near * 1.5; weight = 1.5;
    for (var ring = 0; ring < 4; ring++) {
      let r = array<f32, 4>(1.5, 3.0, 5.5, 9.0)[ring];
      for (var k = 0; k < 8; k++) {
        let f = (f32(k) + f32(ring) * 0.5) * 0.7853982; let v = take(vec2i(id.xy) + vec2i(round(vec2f(cos(f), sin(f)) * r)), mine, enough);
        if (v.w == 0.0) { continue; }
        let off = (bright(v.rgb) - bright(near)) / ((bright(near) + 0.02) * loose); let w = exp(-off * off) * exp(-r * r / 60.0);
        value += v.rgb * w; weight += w;
      }
    }
  } else {
    for (var j = -4; j <= 4; j++) { for (var i = -4; i <= 4; i++) { let v = take(vec2i(id.xy) + vec2i(i, j), mine, enough); let w = v.w * exp(-f32(i * i + j * j) * 0.6); value += v.rgb * w; weight += w; } }
    // A narrow strip, for example between two door frames, has only places that are half inside a solid part. The
    // samples that count are from the part that a person can see.
    if (weight <= 0.0) { for (var j = -2; j <= 2; j++) { for (var i = -2; i <= 2; i++) { let v = take(vec2i(id.xy) + vec2i(i, j), mine, S.samples * 0.06); let w = v.w * exp(-f32(i * i + j * j) * 0.6); value += v.rgb * w; weight += w; } } }
  }
  // A place with no light point anywhere near it, for example inside a wall. There the materials use the probes.
  if (weight <= 0.0) { shown[o] = vec4f(0); textureStore(target_, id.xy, vec4f(0)); return; }
  let now = mix(shown[o].rgb, value / weight, select(S.part, 1.0, shown[o].a < 0.5));
  shown[o] = vec4f(now, 1.0);
  textureStore(target_, id.xy, vec4f(now, 1.0));
}`;

export const SHOW_PROBES = /* wgsl */`
struct Show { size: vec3u, part: f32 }
@group(0) @binding(0) var<uniform> S: Show;
@group(0) @binding(1) var<storage, read> sum: array<vec4f>;
@group(0) @binding(2) var<storage, read> zone: array<u32>;
@group(0) @binding(3) var<storage, read_write> shown: array<vec4f>;
@group(0) @binding(4) var target_: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(16) fn main(@builtin(global_invocation_id) id: vec3u) {
  let all_ = S.size.x * S.size.y * S.size.z;
  if (id.x >= all_) { return; }
  let c = vec3i(vec3u(id.x % S.size.x, (id.x / S.size.x) % S.size.y, id.x / (S.size.x * S.size.y)));
  let mine = zone[id.x]; let good = sum[id.x * 6u + 1u].w < sum[id.x * 6u].w * 0.2;
  let reach = select(2, 0, good && mine > 0u);
  for (var a = 0u; a < 6u; a++) {
    var value = vec3f(0); var weight = 0.0;
    for (var z = -reach; z <= reach; z++) { for (var y = -reach; y <= reach; y++) { for (var x = -reach; x <= reach; x++) {
      let q = c + vec3i(x, y, z);
      if (any(q < vec3i(0)) || any(q >= vec3i(S.size))) { continue; }
      let k = (u32(q.z) * S.size.y + u32(q.y)) * S.size.x + u32(q.x); let n = sum[k * 6u].w;
      if (n <= 0.0 || sum[k * 6u + 1u].w >= n * 0.2 || (mine > 0u && zone[k] != mine)) { continue; }
      let w = exp(-f32(x * x + y * y + z * z)); value += sum[k * 6u + a].rgb / n * w; weight += w;
    } } }
    let o = id.x * 6u + a; var now = shown[o].rgb;
    if (weight > 0.0) { now = mix(now, value / weight, S.part); }
    shown[o] = vec4f(now, f32(mine));
    textureStore(target_, vec2u((id.x % S.size.x) * 6u + a, id.x / S.size.x), vec4f(now, f32(mine)));
  }
}`;
