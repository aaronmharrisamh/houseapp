import { readPackage, readGzipJSON, validateHouse, writePackage, MAX_FILE, MAX_DATA, FORMAT } from '../v001/package.js';
import { compile } from './check.js';
import { walkHouse } from '../layout/routes.js';
import { readCard,editable,withSource } from './house-card.js';
import { originalPNG } from '../blueprint/webp.js';

const decoder = new TextDecoder('utf-8',{fatal:true});
export async function openSource(file,tour=false,readBlueprint) {
  if (!(file instanceof Blob) || !file.size || file.size>MAX_DATA) throw Error('Select a draft or house up to 96 MiB.');
  const png=await originalPNG(file);
  if(png) {
    const value=await readCard(png,readBlueprint);
    return tour?value:editable(value);
  }
  const sig=new Uint8Array(await file.slice(0,2).arrayBuffer());
  if(sig[0]===31 && sig[1]===139) {
    const json=await readGzipJSON(file);
    return json?.format===FORMAT?validateHouse(json):json;
  }
  const text=decoder.decode(await file.arrayBuffer()).trim();
  if(/^HARRISXR-(HOUSE|SCRIPT):/.test(text)) {
    const chars=text.slice(text.indexOf(':')+1).replace(/\s/g,'');
    if(chars.length>4*Math.ceil(MAX_FILE/3)) throw Error('The copied house is too large.');
    const blob=new Blob([Uint8Array.from(atob(chars),c=>c.charCodeAt(0))]);
    return text.startsWith('HARRISXR-HOUSE:')?readPackage(blob):readGzipJSON(blob);
  }
  const fenced=/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(text);
  try { return JSON.parse(fenced?.[1]??text); }
  catch(e) { throw Error('Open a JSON draft or a .house.gz file. '+e.message); }
}

export function exportName(data) {
  const stem=data.name.replace(/[<>:"/\\|?*\u0000-\u001f]+/g,'-').trim().replace(/[. ]+$/,'').replace(/\.house\.gz$/i,'');
  return (stem||data.id)+'.house.gz';
}

// New drafts use a field allowlist during compilation. Local reference photos never
// enter the house. Existing V001 imports retain their embedded photos when saved.
export async function pack(source,draft) {
  const data=withSource(compile(source),draft);
  const route=walkHouse(data);
  if(!route.ok) throw Error('Walk failed. '+[...new Set([...route.furnished.faults,...route.empty.faults])].join(' '));
  const blob=await writePackage(data);
  const reopened=await readPackage(blob);
  if(reopened.format!==FORMAT || reopened.id!==data.id || reopened.revision!==data.revision)
    throw Error('The saved revision could not be verified.');
  return {file:blob,name:exportName(data),route,revision:data.revision,assets:Object.keys(data.assets).length};
}
