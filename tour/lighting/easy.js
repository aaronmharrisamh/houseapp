// An SD finish is a rendering choice. Keep the package, picker, shadow
// casters, editable walls and furniture actions on their original materials.
import { Group, InstancedMesh, Matrix4, Mesh, MeshLambertNodeMaterial } from 'three';

const fields = [
  'name', 'color', 'map', 'vertexColors', 'aoMap', 'aoMapIntensity',
  'lightMap', 'lightMapIntensity', 'emissive', 'emissiveIntensity', 'emissiveMap',
  'alphaMap', 'alphaTest', 'alphaToCoverage', 'alphaHash', 'side', 'shadowSide',
  'transparent', 'depthTest', 'depthWrite', 'blending', 'premultipliedAlpha',
  'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'flatShading',
  'colorNode', 'emissiveNode', 'opacityNode', 'maskNode', 'maskShadowNode',
  'fa','fb','fc','fd','fe','ff','fg','fh','scanColor','scanDetail',
];

function eligible(m) {
  // Preserve clear glass and its reflections. Thin opaque cuts and near-eye
  // fades still use the same alpha tests and mask nodes.
  return (m?.isMeshStandardMaterial || m?.isMeshStandardNodeMaterial) &&
    !m.transparent && !m.isMeshPhysicalMaterial && !m.userData.furnitureAction;
}

export function simpleCopy(source) {
  const m = new MeshLambertNodeMaterial();
  for (const name of fields) if (source[name] !== undefined) m[name] = source[name];
  m.opacity = source.opacity;
  return m;
}

export function simpleSurfaces(renderer, scene, camera, light, changed) {
  const copies = new WeakMap();
  const ambient = scene.children.find(o=>o.isAmbientLight);
  let wanted = false, prepared = false;
  const state = {active:false, failed:false, pending:null, request, draw,
    restore(next) { renderer = next; }
  };
  function material(source) {
    let entry = copies.get(source);
    if (!entry) {
      const copy = simpleCopy(source);
      entry = {copy, version:source.version};
      copies.set(source,entry);
      const dispose = () => {
        source.removeEventListener('dispose',dispose);
        copies.delete(source);
        copy.dispose();
      };
      source.addEventListener('dispose',dispose);
      entry.dispose = dispose;
    } else if (entry.version !== source.version || entry.copy.maskNode !== (source.maskNode ?? null)) {
      entry.dispose();
      return material(source);
    }
    entry.copy.opacity = source.opacity;
    entry.copy.emissiveIntensity = source.emissiveIntensity;
    return entry.copy;
  }

  function submit(object, world, eye, geometry, original, group, lights, clipping, pass) {
    const use = world === scene && eye === camera && !world.overrideMaterial &&
      object.layers.isEnabled(0) && eligible(original);
    renderer.renderObject(object,world,eye,geometry,use ? material(original) : original,group,lights,clipping,pass);
  }

  function draw(meter) {
    if (!state.active) return light.draw(meter);
    const previous = renderer.getRenderObjectFunction();
    // Diffuse room light replaces the environment contribution lost when
    // the material omits glossy reflections.
    const original = ambient.intensity;
    ambient.intensity *= 2;
    renderer.setRenderObjectFunction(submit);
    try { light.draw(meter); }
    finally {
      renderer.setRenderObjectFunction(previous);
      ambient.intensity = original;
    }
  }

  // Compile a small sample of each shader layout with the real lights and
  // color attachment. Three restores the render list before its async wait.
  async function prepare() {
    await new Promise(requestAnimationFrame);
    const variants = new Map();
    scene.traverse(o => {
      const m=o.material;
      if (!o.isMesh || !eligible(m) || o.layers.mask===2) return;
      // Map samplers, alpha masks and custom node references can differ
      // even when two finishes expose the same list of fields.
      const key=[m.id,o.receiveShadow,!!o.geometry.index,!!o.isInstancedMesh,Object.keys(o.geometry.attributes).join()].join('|');
      if (!variants.has(key)) variants.set(key,o);
    });
    const models=[...variants.values()];
    const size=20;
    for (let i=0;i<models.length;i+=size) {
      const sample=new Group();
      for (const mesh of models.slice(i,i+size)) {
        const copy=mesh.isInstancedMesh ? new InstancedMesh(mesh.geometry,material(mesh.material),1) : new Mesh(mesh.geometry,material(mesh.material));
        if (mesh.isInstancedMesh) copy.setMatrixAt(0,new Matrix4());
        copy.receiveShadow=mesh.receiveShadow;
        copy.frustumCulled=false;
        sample.add(copy);
      }
      const target=renderer.getRenderTarget(), context=renderer.contextNode;
      let compiling;
      try {
        renderer.setRenderTarget(light.full.renderTarget);
        renderer.contextNode=light.full._getContextNode(renderer);
        compiling=renderer.compileAsync(sample,camera,scene);
      } finally {
        renderer.setRenderTarget(target);
        renderer.contextNode=context;
      }
      await compiling;
      if (i+size<models.length) await new Promise(requestAnimationFrame);
    }
    prepared=true;
  }

  function request(on) {
    wanted=!!on && !state.failed;
    if (!wanted || prepared) {
      state.active=wanted;
      return;
    }
    if (state.pending) return state.pending;
    state.pending=prepare().then(()=>{
      state.active=wanted;
    }).catch(error=>{
      state.failed=true;
      state.active=false;
      console.warn('Simple surfaces unavailable. Keeping full finishes.',error);
    }).finally(()=>{
      state.pending=null;
      changed(state.failed);
    });
    return state.pending;
  }
  return state;
}
