import {readPackage,writePackage} from '../v001/package.js';
import {resolvePack} from './pack.js';
import {materialize} from './furniture.js';
import {digest} from './hash.js';
import {expand} from './stock.js';
import {readBlueprint} from './codec.js';

const memory=new Map();
async function stored(hash,pack){
  if(!pack&&memory.has(hash))return memory.get(hash);
  if(pack)memory.set(hash,pack);
  try{
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('HarrisXR.Furniture',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('packs');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=req.onblocked=()=>reject(Error('Storage unavailable.'));
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('packs',pack?'readwrite':'readonly'),table=tx.objectStore('packs');
        const request=pack?table.put(pack,hash):table.get(hash);
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  }catch{return undefined;}
}

export const isBlueprint=file=>file?.type==='image/png'||/\.(png|pack\.json)$/i.test(file?.name);
export async function attachStored(house){
  const f=house.furnishings;
  if(!f)return house;
  return materialize(house,f.pack??await stored(f.requires));
}

// A third-party Lab 36 reader can also extract the compact .house.gz.
// Convert any stock references back to portable parts before saving locally.
export async function houseTransfer(file){
  let compact=false;
  const raw=await readPackage(file,{resolveStock:value=>{compact=true;return expand(value);}});
  const data=await attachStored(raw);
  return {data,file:compact||data!==raw?await writePackage(data):file};
}

export async function receive(files,{current,open,show,report}){
  if(!files.length||files.length>2)throw Error('Choose one house and at most one furniture pack.');
  let house,pack;
  for(const file of files){
    let input;
    if(/\.pack\.json$/i.test(file.name)){
      if(file.size>8388608)throw Error('Use a pack file up to 8 MiB.');
      input={pack:JSON.parse(await file.text())};await resolvePack(input.pack);
    }else if(isBlueprint(file))input=await readBlueprint(file);
    else input={house:await readPackage(file,{resolveStock:expand})};
    if(input.house){
      if(house)throw Error('Open one house at a time.');
      house=input.house;
    }else{
      if(pack)throw Error('Open one furniture pack at a time.');
      pack=input.pack;
    }
  }
  if(pack){
    const hash=await digest(pack);
    if(house&&house.furnishings?.requires!==hash)throw Error('This furniture pack does not match the house.');
    const saved=await stored(hash,pack);
    if(!house&&current?.furnishings?.requires===hash)house=current;
    if(!house){
      await show(pack);
      report(saved?'Furniture saved. Open its house to use it.':'Keep this tab open to use the furniture.');
      return;
    }
  }
  const ready=await attachStored(house);
  await open(await writePackage(ready),ready);
}

export function listen(target,callbacks,signal){
  function handle(e){
    if(e.target.closest?.('input,textarea,[contenteditable]'))return;
    const files=Array.from((e.dataTransfer??e.clipboardData)?.files??[]);
    if(!files.some(isBlueprint))return;
    e.preventDefault();e.stopImmediatePropagation();
    document.getElementById('welcome')?.classList.remove('receiving');
    receive(files,callbacks).catch(err=>callbacks.report(err.message,true));
  }
  for(const type of ['paste','drop'])target.addEventListener(type,handle,{capture:true,signal});
}

export async function paste(callbacks){
  if(!navigator.clipboard?.read)throw Error('Use Ctrl+V or drop the original PNG here.');
  const items=await navigator.clipboard.read();
  const item=items.find(i=>i.types.includes('image/png'));
  if(!item)throw Error('Copy a blueprint PNG first.');
  return receive([await item.getType('image/png')],callbacks);
}
