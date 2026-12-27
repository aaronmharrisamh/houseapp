// Static glTF 2.0. Read the embedded geometry only. Never resolve a resource URI.
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';

const check = (ok, reason) => { if (!ok) throw Error('GLB: ' + reason); };
const uint = n => Number.isSafeInteger(n) && n >= 0;
const vector = (a,n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
function get(array,index) {
  check(Array.isArray(array) && uint(index) && array[index], 'invalid object index');
  return array[index];
}

function unpack(buffer) {
  check(buffer instanceof ArrayBuffer && buffer.byteLength >= 28 && buffer.byteLength <= 16*1024*1024, 'expected a file up to 16 MiB');
  const file = new DataView(buffer), u32 = at => file.getUint32(at,true);
  check(u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === file.byteLength, 'invalid header');
  const n = u32(12), offset = 28+n;
  check(n <= 2*1024*1024 && !(n%4) && offset <= file.byteLength && u32(16) === 0x4e4f534a, 'invalid JSON chunk or over 2 MiB');
  const doc = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,20,n)));
  check(doc?.asset?.version === '2.0', 'expected glTF 2.0');
  check(Array.isArray(doc.buffers) && doc.buffers.length === 1 && !('uri' in doc.buffers[0]) &&
    !(doc.images ?? []).some(image => 'uri' in image), 'external resources and URIs are not supported');
  check(!doc.extensionsUsed?.length && !doc.extensionsRequired?.length && !doc.animations?.length && !doc.skins?.length,
    'remove extensions, animations and skins first');
  const size = doc.buffers[0].byteLength;
  check(uint(size) && size > 0 && u32(offset-4) === 0x004e4942 && u32(offset-8) === Math.ceil(size/4)*4 &&
    offset+u32(offset-8) === file.byteLength, 'expected one embedded BIN chunk');
  return [doc,new DataView(buffer,offset,size)];
}

// Return a bounded reader. An indexed primitive can reuse a vertex many times.
function accessor(doc,bin,index,components) {
  const a = get(doc.accessors,index), v = get(doc.bufferViews,a.bufferView);
  const type = a.componentType, bytes = ({5121:1,5123:2,5125:4,5126:4})[type];
  const valid = components === 1 ? [5121,5123,5125].includes(type) && !a.normalized :
    type === 5126 && !a.normalized || components === 2 && [5121,5123].includes(type) && a.normalized === true;
  check(valid && a.type === ['','SCALAR','VEC2','VEC3'][components] && !a.sparse && !v.extensions &&
    uint(a.count) && a.count > 0 && v.buffer === 0, 'unsupported accessor');
  const start = v.byteOffset ?? 0, skip = a.byteOffset ?? 0, stride = v.byteStride ?? bytes*components;
  check(uint(start) && uint(skip) && uint(v.byteLength) && start+v.byteLength <= bin.byteLength &&
    uint(stride) && stride >= bytes*components && stride <= 252 && !(stride%bytes) &&
    skip+(a.count-1)*stride+bytes*components <= v.byteLength, 'accessor outside the buffer');
  const read = ({5121:'getUint8',5123:'getUint16',5125:'getUint32',5126:'getFloat32'})[type];
  return { count:a.count, read(i,c=0) {
    check(i < a.count, 'vertex index outside the mesh');
    const value = bin[read](start+skip+i*stride+c*bytes,true);
    check(Number.isFinite(value), 'invalid vertex number');
    return a.normalized ? value/(2**(8*bytes)-1) : value;
  }};
}

function local(node) {
  if (node.matrix !== undefined) {
    const m = node.matrix;
    check(vector(m,16) && m[3]===0 && m[7]===0 && m[11]===0 && m[15]===1, 'invalid matrix');
    return new Matrix4().fromArray(m);
  }
  const {translation:t=[0,0,0],rotation:r=[0,0,0,1],scale:s=[1,1,1]} = node;
  check(vector(t,3) && vector(r,4) && vector(s,3) && Math.abs(Math.hypot(...r)-1)<.001, 'invalid transform');
  return new Matrix4().compose(new Vector3(...t),new Quaternion(...r).normalize(),new Vector3(...s));
}

export function glbParts(buffer, material = 'walnut') {
  const [doc,bin] = unpack(buffer);
  check(Array.isArray(doc.nodes) && doc.nodes.length <= 512, 'use up to 512 nodes');
  const parts = [], seen = new Set();
  let triangles = 0;
  function draw(p,matrix) {
    check((p.mode ?? 4) === 4 && !p.targets && !p.extensions, 'use uncompressed static triangles');
    const attrs = p.attributes, pos = accessor(doc,bin,attrs?.POSITION,3);
    const norm = attrs.NORMAL === undefined ? null : accessor(doc,bin,attrs.NORMAL,3);
    const tex = attrs.TEXCOORD_0 === undefined ? null : accessor(doc,bin,attrs.TEXCOORD_0,2);
    const idx = p.indices === undefined ? null : accessor(doc,bin,p.indices,1);
    const count = idx?.count ?? pos.count;
    check(count%3 === 0 && (triangles += count/3) <= 100000 && parts.length < 512, 'use up to 100000 triangles in 512 parts');
    const normalMatrix = new Matrix3().getNormalMatrix(matrix), reversed = matrix.determinant()<0;
    const positions=[], normals=[], uv=[];
    const point = (a,i) => new Vector3(a.read(i),a.read(i,1),a.read(i,2));
    const append = (out,v) => out.push(v.x,v.y,v.z);
    for (let i=0; i<count; i+=3) {
      const face = [];
      for (const j of (reversed ? [i,i+2,i+1] : [i,i+1,i+2])) {
        const index = idx ? idx.read(j) : j;
        const v = point(pos,index).applyMatrix4(matrix);
        check(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=10000, 'vertex outside V001 bounds');
        face.push(v);
        append(positions,v);
        if (norm) append(normals,point(norm,index).applyNormalMatrix(normalMatrix));
        if (tex) uv.push(tex.read(index),tex.read(index,1));
        else uv.push(v.x,v.y);
      }
      if (!norm) {
        const n = face[1].sub(face[0]).cross(face[2].sub(face[0])).normalize();
        for (let j=0;j<3;j++) append(normals,n);
      }
    }
    check(normals.every(Number.isFinite) && uv.every(x => Math.abs(x)<=10000), 'invalid normals or texture coordinates');
    // Short numbers make a small PuttyPNG. The viewer makes its own texture positions for this mesh.
    const short=(list,step)=>list.map(v=>Math.round(v*step)/step+0);
    parts.push(['mesh',material,[short(positions,1e4),short(normals,1e3),uv.map(()=>0),false]]);
  }
  function visit(index,parent,depth) {
    check(depth <= 64 && !seen.has(index), 'node cycle, repeated node or depth above 64');
    seen.add(index);
    const node = get(doc.nodes,index);
    check(node.skin === undefined && !node.extensions && !node.weights, 'use static nodes');
    const world = parent.clone().multiply(local(node));
    check(Number.isFinite(world.determinant()) && world.determinant() !== 0, 'invalid scale');
    if (node.mesh !== undefined) for (const p of get(doc.meshes,node.mesh).primitives) draw(p,world);
    for (const child of node.children ?? []) visit(child,world,depth+1);
  }
  // Y-up meters become Z-up feet with the front at -y.
  const basis = new Matrix4().set(1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1).scale(new Vector3().setScalar(1/.3048));
  const roots = get(doc.scenes,doc.scene ?? 0).nodes;
  check(Array.isArray(roots), 'expected scene nodes');
  for (const index of roots) visit(index,basis,1);
  check(parts.length, 'scene contains no geometry');
  return parts;
}
