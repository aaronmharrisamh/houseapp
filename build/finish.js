// The base RGB color is available to every V001 viewer. These optional numeric
// settings adjust standard materials in the builder and its portable viewer.
export function applySurfaces(draft,pkg) {
  if (draft.surfaces==null) return;
  if (typeof draft.surfaces!=='object' || Array.isArray(draft.surfaces) || Object.keys(draft.surfaces).length>256)
    throw Error('Use up to 256 named surfaces.');
  const out={};
  for (const [key,s] of Object.entries(draft.surfaces)) {
    if (!/^[a-zA-Z][\w-]{0,63}$/.test(key) || !s || !/^#[a-fA-F0-9]{6}$/.test(s.color)) throw Error('Supply a surface color for '+key+' as #rrggbb.');
    const opts={};
    for(const [field,value] of Object.entries(s)) {
      if(field==='color') continue;
      if(!['metalness','roughness','opacity'].includes(field) || !Number.isFinite(value) || value<0 || value>1)
        throw Error(key+': use only color, roughness, metalness or opacity. Use values from 0 to 1.');
      opts[field]=value;
    }
    pkg.model.palette[key]=parseInt(s.color.slice(1),16);
    out[key]=opts;
  }
  pkg.model.surfaceSettings=out;
}
