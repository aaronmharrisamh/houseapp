// A small picture of each piece of furniture, for the slots. The house draws it with its own light and materials:
// the piece goes high above the house for one picture, and everything else is hidden.
import * as THREE from 'three';
import { kinds, loadModels, shapeOf, styleOf } from '../shared/catalog.js';

const SIZE = 160, HIGH = 90;
const curve = v => { v = Math.max(0, v * 0.3); v = v * (1 + v * 0.16) / (1 + v * 0.72) * 1.45; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055); };

export class Thumbs {
  constructor(renderer, scene, light, materials) {
    Object.assign(this, { renderer, scene, light, materials, done: new Map(), queue: [], busy: false });
    this.target = new THREE.RenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 });
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    // The sun is behind the left shoulder of the camera.
    const sun = light.sun.position.clone().sub(light.sun.target.position);
    this.around = Math.atan2(sun.x, sun.z) - 0.85;
  }

  static key({ kind, style, more }) { return `${kind}|${styleOf(kinds.get(kind), style)}${more ? JSON.stringify(more) : ''}`; }

  // Draws the picture of a piece on a canvas, now or when it is ready.
  show(canvas, value) {
    const key = Thumbs.key(value), g = canvas.getContext('2d');
    canvas.dataset.key = key;
    g.clearRect(0, 0, canvas.width, canvas.height);
    const paint = image => { if (canvas.dataset.key === key) { g.clearRect(0, 0, canvas.width, canvas.height); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, canvas.width, canvas.height); } };
    if (this.done.has(key)) return paint(this.done.get(key));
    const job = this.queue.find(j => j.key === key);
    if (job) job.paints.push(paint); else this.queue.push({ key, value, paints: [paint] });
  }
  // Pictures that nobody needs any more do not wait.
  forget() { this.queue.length = 0; }

  // Makes one picture. The page calls it between two pictures of the house.
  async work() {
    if (this.busy || !this.queue.length || this.light.sun.shadow.needsUpdate) return false;
    this.busy = true;
    const job = this.queue.shift(), { value } = job, kind = kinds.get(value.kind);
    try {
      if (kind.model) await loadModels([kind.model.file]);
      const image = await this.make(shapeOf(this.materials, value.kind, value.style, value.more), kind);
      this.done.set(job.key, image);
      for (const paint of job.paints) paint(image);
    } catch (e) { console.error(`The picture of ${value.kind} was not made: ${e.message}`); }
    this.busy = false;
    return true;
  }

  async make(shape, kind) {
    const { renderer, scene, camera, light } = this, group = new THREE.Group(), box = new THREE.Box3();
    for (const { geometry, material } of shape.meshes) { group.add(new THREE.Mesh(geometry, material)); box.union(geometry.boundingBox); }
    const middle = box.getCenter(new THREE.Vector3()), flat = kind.on === 'wall', turn = this.around + (flat ? 0.25 : 0.52), up = kind.free ? 0.8 : flat ? 0.06 : 0.36;
    // The front of a piece looks to +z here.
    group.position.set(0, HIGH, 0);
    group.rotation.y = this.around;
    group.updateMatrixWorld(true);
    middle.applyMatrix4(group.matrixWorld);
    // As near as possible with all corners in the picture.
    const back = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)), corner = new THREE.Vector3();
    camera.position.copy(middle).add(back); camera.lookAt(middle); camera.updateMatrixWorld(true);
    const x = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), y = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), slope = Math.tan(camera.fov * Math.PI / 360) * 0.9;
    let far = 0;
    for (let i = 0; i < 8; i++) { corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(group.matrixWorld).sub(middle); far = Math.max(far, Math.max(Math.abs(corner.dot(x)), Math.abs(corner.dot(y))) / slope + corner.dot(back)); }
    camera.position.copy(middle).addScaledVector(back, far);
    camera.near = far * 0.2; camera.far = far * 3; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);

    const others = scene.children.filter(o => o !== light.sun && o !== light.sun.target && o.visible), old = [scene.background, renderer.getRenderTarget(), renderer.getClearAlpha()];
    for (const o of others) o.visible = false;
    scene.background = null;
    scene.add(group);
    renderer.setRenderTarget(this.target);
    renderer.setClearAlpha(0);
    light.drawThumbnail(() => renderer.render(scene, camera));
    renderer.setRenderTarget(old[1]);
    renderer.setClearAlpha(old[2]);
    scene.background = old[0];
    scene.remove(group);
    for (const o of others) o.visible = true;

    const data = await renderer.readRenderTargetPixelsAsync(this.target, 0, 0, SIZE, SIZE), image = new ImageData(SIZE, SIZE), half = data instanceof Uint16Array ? v => THREE.DataUtils.fromHalfFloat(v) : v => v, down = !renderer.backend.isWebGPUBackend;
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const from = ((down ? SIZE - 1 - j : j) * SIZE + i) * 4, to = (j * SIZE + i) * 4, a = half(data[from + 3]);
      for (let k = 0; k < 3; k++) image.data[to + k] = a > 0 ? curve(half(data[from + k]) / a) : 0;
      image.data[to + 3] = Math.min(1, a) * 255;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas;
  }
}
