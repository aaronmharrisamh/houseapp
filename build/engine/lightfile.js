// The finished light of a furnishing in a small file. The page shows it at once, and it needs no trace. It is also
// the only light on a PC that has no WebGPU. The numbers are differences to the point at the left, so gzip makes
// them small. One step of the brightness is 1 percent.
import * as THREE from 'three';

const STEPS = 64, LOW = 8;                          // steps for each doubling of the light, and the darkest value (2 to the power -8)
const bright = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

// values has 4 numbers for each point, and used gives the points that count.
function pack(values, used) {
  const n = used.length, y = new Uint8Array(n * 2), c = new Uint8Array(n * 2);
  let last = 0, lr = 0, lb = 0;
  for (let i = 0; i < n; i++) {
    const o = used[i] * 4, r = values[o], g = values[o + 1], b = values[o + 2], s = r + g + b, l = bright(r, g, b);
    const v = s > 0 ? Math.max(1, Math.round((Math.log2(l + 1e-6) + LOW) * STEPS)) : 0, cr = s > 0 ? Math.round(r / s * 200) : lr, cb = s > 0 ? Math.round(b / s * 200) : lb;
    const d = v - last, z = d < 0 ? -d * 2 - 1 : d * 2;
    y[i] = z & 255; y[n + i] = z >> 8;
    c[i] = cr - lr & 255; c[n + i] = cb - lb & 255;
    last = v; lr = cr; lb = cb;
  }
  return [y, c];
}

function unpack(y, c, used, out) {
  const n = used.length;
  let v = 0, r = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const z = y[i] | y[n + i] << 8, o = used[i] * 4;
    v += z & 1 ? -(z + 1 >> 1) : z >> 1;
    r = r + c[i] & 255; b = b + c[n + i] & 255;
    if (!v) { out[o] = out[o + 1] = out[o + 2] = 0; continue; }
    const l = 2 ** (v / STEPS - LOW), R = r / 200, B = b / 200, G = Math.max(0, 1 - R - B), k = l / bright(R, G, B);
    out[o] = R * k; out[o + 1] = G * k; out[o + 2] = B * k;
  }
}

const pointsOf = owner => { const list = []; for (let i = 0; i < owner.length; i++) if (owner[i]) list.push(i); return list; };
const count = n => Array.from({ length: n }, (_, i) => i);
const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

export async function packLight({ layout, content, charts, light, probes }) {
  const parts = [...pack(light, pointsOf(charts.owner)), ...pack(probes, count(probes.length / 4))], head = new TextEncoder().encode(JSON.stringify({ layout, content, sizes: parts.map(p => p.length) }).padEnd(256));
  const all = new Uint8Array(256 + parts.reduce((s, p) => s + p.length, 0));
  all.set(head);
  let at = 256;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return through(all, new CompressionStream('gzip'));
}

// Returns the light as numbers, or null when the file is for a different layout of the light map.
export async function unpackLight(file, { layout, charts, probeCount }) {
  const all = await through(file, new DecompressionStream('gzip')), head = JSON.parse(new TextDecoder().decode(all.subarray(0, 256)));
  if (head.layout !== layout) return null;
  const parts = [];
  let at = 256;
  for (const size of head.sizes) { parts.push(all.subarray(at, at + size)); at += size; }
  const light = new Float32Array(charts.wide * charts.deep * 4), probes = new Float32Array(probeCount * 24);
  unpack(parts[0], parts[1], pointsOf(charts.owner), light);
  unpack(parts[2], parts[3], count(probeCount * 6), probes);
  return { content: head.content, light, probes };
}

// A number for some data, to see if it is the same as before.
export function mark(...lists) {
  let h = 0x811c9dc5;
  for (const list of lists) for (let i = 0; i < list.length; i++) h = Math.imul(h ^ Math.round(list[i] * 512), 0x01000193);
  return (h >>> 0).toString(16);
}

export const halves = f => { const h = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) h[i] = THREE.DataUtils.toHalfFloat(f[i]); return h; };
