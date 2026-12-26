import {MAX_DATA,validateHouse} from '../v001/package.js';
import {assetEntries,assetId} from './assets.js';

let ready,provider;
// A private archive tool may supply the old stock library. The site has no provider.
export function stockProvider(read){provider=read;ready=undefined;}
async function index() {
  const lookup=new Map();
  if(!provider)return lookup;
  for(const sample of await provider()){
    for(const {parts} of sample.groups) {
      const hash=await assetId('parts',parts);
      lookup.set(hash,{type:'parts',value:parts,length:JSON.stringify(parts).length});
    }
    for await(const {hash,type,value} of assetEntries(sample)){
      if (!lookup.has(hash)) lookup.set(hash,{type,value,length:JSON.stringify(value).length});
    }
  }
  return lookup;
}
export async function compact(data){
  validateHouse(data);
  const result=structuredClone(data);
  if(Object.hasOwn(data,'stockVersion')) throw Error('Unexpected stock reference table.');
  // Large, unchanged built-in assemblies (including the surrounding scenery)
  // need just one reference. Changes to any part preserve the whole edit.
  for(const g of result.groups) if(g.parts.length>=100 || g.parts.some(p=>p[0]==='mesh')){
    const ref=await assetId('parts',g.parts);
    if((await (ready??=index())).has(ref)) {
      result.stockVersion='S001';
      g.parts={ref};
    }
  }
  for await(const {hash,type,path,groupIndex,partIndex} of assetEntries(result)){
    if(!(await (ready??=index())).has(hash)) continue;
    result.stockVersion='S001';
    if(type==='art')result.assets[path]={ref:hash};
    else result.groups[groupIndex].parts[partIndex][2]={ref:hash};
  }
  return result;
}

export async function expand(raw) {
  if (!Object.hasOwn(raw,'stockVersion')) return validateHouse(raw);
  if(raw.stockVersion!=='S001') throw Error('This blueprint needs a newer stock library.');
  const stock=await (ready??=index());
  let budget=MAX_DATA-new Blob([JSON.stringify(raw)]).size;
  const get=(type,value)=>{
    if(!value || !Object.hasOwn(value,'ref'))return value;
    const asset=stock.get(value.ref);
    if (asset?.type!==type) throw Error('Missing built-in '+type+'. Open this PNG in its original viewer and export a .house.gz file.');
    if ((budget-=asset.length)<0) throw Error('Expanded house is too large.');
    return structuredClone(asset.value);
  };
  const data=structuredClone(raw);
  delete data.stockVersion;
  for(const [name,asset] of Object.entries(data.assets)) data.assets[name]=get('art',asset);
  for(const g of data.groups){
    if(Array.isArray(g.parts)) {
      for(const p of g.parts) if(p[0]==='mesh')p[2]=get('mesh',p[2]);
    } else g.parts=get('parts',g.parts);
  }
  return validateHouse(data);
}
