// Resolve from this module so subpaths and the editor base URL cannot redirect assets.
const TYPES = { avif: 'image/avif', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', glb: 'model/gltf-binary', json: 'application/json', bin: 'application/octet-stream' };

export async function fileBytes(name) {
  const reply = await fetch(new URL('../../build/' + name, import.meta.url));
  if (!reply.ok) throw new Error(`The file ${name} is missing (${reply.status}).`);
  return reply.arrayBuffer();
}

export const fileBlob = async name => new Blob([await fileBytes(name)], { type: TYPES[name.split('.').pop()] });
export const fileJson = async name => JSON.parse(new TextDecoder().decode(await fileBytes(name)));

// Work that must end before the house shows, for example a picture that still loads.
const waiting = new Set();
export function wait(promise) { waiting.add(promise); promise.finally(() => waiting.delete(promise)); return promise; }
export async function filesReady() { while (waiting.size) await Promise.all(waiting); }
