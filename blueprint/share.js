import {cleanHouse,snapShapes,withoutMedia} from './clean.js';
import {packShapes} from './shapes.js';
import {archive,renderCard} from './codec.js';
import {stamp} from './archive.js';
import {lab} from './engine.js';
import {metadata} from './metadata.js';
import {pixelLimit,nativeLimit} from './pixels.js';
import {materialize,stripInstances} from './furniture.js';
import {resolvePack} from './pack.js';
import {compact} from './stock.js';
import {writePackage} from '../v001/package.js';
import {checkMaterials} from '../v001/components.js';

export function fit(length,{density='medium',side,reserve=false}={}){
  const max={low:2,medium:3,high:5}[density],sizes=side?[side]:[256,512];
  if(!Number.isSafeInteger(length)||length<1||!['low','medium','high'].includes(density)||
     sizes.some(n=>n!==256&&n!==512))throw Error('Choose a supported blueprint size and compression level.');
  for(const n of sizes)for(let bits=1;bits<=max;bits++){
    if(length<=pixelLimit(n,bits)*(reserve?.8:1))return {side:n,bits,native:false};
  }
  // Reserve is a preference. A clean card has priority over the native carrier.
  if(reserve)return fit(length,{density,side});
  for(const n of sizes)if(length<=nativeLimit[n])return {side:n,bits:45,native:true};
  return null;
}

async function encode(view,value,options,engine){
  const bytes=await archive(stamp(value.groups?packShapes(value):value));
  if(bytes.length>4194304)return null;
  const settings={op:'make',bytes,pack:!view.house,side:512};
  let best=await engine(settings);
  // The archive is already DEFLATE compressed. Pay for the full comparison
  // only on request or when it can rescue an otherwise oversize payload.
  if(options.density==='high'||!fit(best.packet.length,options)){
    try {
      const trial=await engine({...settings,high:true});
      if(trial.packet.length<best.packet.length)best=trial;
    } catch { /* Retain the already verified quick encoding. */ }
  }
  const choice=fit(best.packet.length,options);
  if(!choice)return null;
  return {...view,...choice,packet:best.packet,method:best.label,meta:metadata(view,options)};
}

export async function planShare({house,pack},options={},engine=lab){
  if(!house){
    pack=withoutMedia(pack);
    const records=await resolvePack(pack);
    const card=await encode({pack,records},pack,options,engine);
    if(!card)throw Error('This furniture pack is too large for a single PNG. Use the F001 JSON file.');
    return [card];
  }
  const data=await materialize(snapShapes(cleanHouse(house)));
  checkMaterials(data);
  const short=await compact(stripInstances(data));
  const full=await encode({house:data},short,options,engine);
  if(full)return [full];
  const extra=short.furnishings?.pack;
  if(!extra)return [];
  delete short.furnishings.pack;
  const base=await encode({house:data},short,options,engine);
  if(!base)return [];
  const records=await resolvePack(extra);
  const companion=await encode({pack:extra,records},extra,options,engine);
  if(!companion)return [];
  return [{...base,companion:true},companion];
}
export async function makeShare(input,options={}){
  const cards=await planShare(input,options);
  const output=[];
  for(const card of cards)output.push({...card,blob:await renderCard(card)});
  return {cards:output,file:input.house?await writePackage(input.house):new Blob([JSON.stringify(input.pack)],{type:'application/json'})};
}
