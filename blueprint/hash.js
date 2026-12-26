// Content IDs are independent of object insertion order and file formatting.
// Only JSON data can be part of a definition. A digest is not a signature.
export function canonical(value) {
  const seen = new Set();
  function encode(v,depth) {
    if (depth>80) throw Error('The definition is nested too deeply.');
    if (v===null || typeof v==='string' || typeof v==='boolean' || Number.isFinite(v)) return JSON.stringify(v);
    if (typeof v!=='object' || seen.has(v)) throw Error('Use finite JSON values.');
    seen.add(v);
    let out;
    if (Array.isArray(v)) {
      if (Object.keys(v).length!==v.length) throw Error('Use a complete list.');
      out='['+v.map(x=>encode(x,depth+1)).join(',')+']';
    } else {
      const p=Object.getPrototypeOf(v);
      if (p!==Object.prototype && p!==null) throw Error('Use plain objects.');
      out='{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+encode(v[k],depth+1)).join(',')+'}';
    }
    seen.delete(v);
    return out;
  }
  return encode(value,0);
}

export async function hashBytes(bytes) {
  if(!globalThis.crypto?.subtle) throw Error('Open the offline file or use HTTPS or localhost for content checks.');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export const digest=value=>hashBytes(new TextEncoder().encode(canonical(value)));
