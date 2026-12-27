import {validateHouse,FORMAT} from '../v001/package.js';
import {compact,expand} from '../blueprint/stock.js';
import {stripInstances,materialize} from '../blueprint/furniture.js';
import {resolvePack} from '../blueprint/pack.js';
import {archive,unarchive,stamp,unstamp,CardVersionError} from '../blueprint/archive.js';
import {withoutMedia,cleanHouse,snapShapes} from '../blueprint/clean.js';
import {packShapes,openShapes} from '../blueprint/shapes.js';
import {aiVersion} from './chat.js';
import {compile} from './check.js';
import {diagnosticReport} from './diagnostics.js';
import {portablePNG,readPortable,readScriptPNG} from './putty.js';

// Different JS engines round trig results a few ulps apart. Compare the
// serialized model with an absolute tolerance far below any visible distance.
function equal(a,b){
  if(a===b)return true;
  if(typeof a==='number'&&typeof b==='number')return Math.abs(a-b)<=1e-8;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
const sameModel=(a,b)=>['id','revision','name','model','tour','groups','property'].every(k=>{
  const left=JSON.stringify(a[k]),right=JSON.stringify(b[k]);
  return left===right||(left!==undefined&&right!==undefined&&equal(JSON.parse(left),JSON.parse(right)));
});

// A viewer edit or a separate F001 layer takes priority over a stale snapshot.
// Keep the compiled house intact when an earlier compiler used different geometry.
export function editable(house){
  if(house?.format!==FORMAT || !house.studio || house.furnishings)return house;
  const {version,source}=house.studio;
  if(version===1 && !source?.format && Array.isArray(source?.levels)){
    try{
      const draft=withoutMedia(source);
      if(sameModel(compile(draft),house))return draft;
    }catch{ /* Keep the verified tour available. */ }
  }
  return house;
}

export function withSource(house,source,report=false) {
  if(!source||source.format)return house;
  const draft=withoutMedia(source);
  if(!sameModel(compile(draft),house))throw Error('Apply the matching draft before you save this tour.');
  const studio={version:1,aiVersion,source:draft};
  if(report)studio.report=diagnosticReport(draft).text.slice(0,8192);
  return {...house,studio};
}

// Only the Node tool reads an older card. An AI model can then repair its data.
export async function readCard(file,readBlueprint,older=false){
  let record;
  try{record=await readPortable(file);}
  catch(error){
    if(readBlueprint){
      try{
        const {house,pack}=await readBlueprint(file);
        return house??pack;
      }catch(problem){
        // Try the original editable script profile next.
        if(problem instanceof CardVersionError)throw problem;
      }
    }
    try{return await readScriptPNG(file,older);}
    catch(problem){
      if(problem instanceof CardVersionError)throw problem;
      throw Error('Open the original PuttyPNG file. Copying or resizing can change the pixels. '+error.message);
    }
  }
  const {data,name}=record;
  if(name==='home.house.gz')return materialize(await expand(openShapes(unstamp(await unarchive(data),older))));
  if(name==='furniture.pack.gz'){
    const pack=unstamp(await unarchive(data,8*1024*1024),older);
    await resolvePack(pack);
    return pack;
  }
  return unstamp(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data)),older);
}

// A complete checkpoint goes in one viewer-compatible archive, even before
// the last phase. Keep small edit and collection files independent of a tour.
export async function housePNG(input,{report=false,furnished}={}){
  const source=input?.format===FORMAT?cleanHouse(input):withoutMedia(input);
  if(source?.update||source?.furniture===1){
    const name=source.update?'update.json':'furniture.json';
    const json=JSON.stringify(source);
    const file=await portablePNG(name,new TextEncoder().encode(JSON.stringify(stamp(source))),source);
    if(JSON.stringify(await readCard(file))!==json)throw Error('Save the original script. The PNG verification failed.');
    return file;
  }
  if(source?.format==='HarrisXR.Furniture'){
    await resolvePack(source);
    return portablePNG('furniture.pack.gz',await archive(stamp(source)),source);
  }
  let house=source?.format===FORMAT?await materialize(snapShapes(validateHouse(source))):withSource(compile(source),source,report);
  if(furnished!==undefined)house.settings={...house.settings,furnished};
  const bytes=await archive(stamp(packShapes(await compact(stripInstances(house)))));
  if(bytes.length>4194304)throw Error('Save JSON or separate the furniture to fit this house in a PuttyPNG.');
  const file=await portablePNG('home.house.gz',bytes,house.studio?.source??house.model,house);
  const back=await readCard(file);
  if(!sameModel(back,house) || JSON.stringify(back.studio)!==JSON.stringify(house.studio))
    throw Error('The PuttyPNG did not restore the same house. Save JSON.');
  return file;
}
