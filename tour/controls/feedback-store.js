// Only the V001 gzip bytes leave the browser. Revisions and conflicts are local to this house.
import {compressFeedback,newBatch,readFeedback} from '../../blueprint/feedback.js';
import {from64} from '../../blueprint/ink.js';

const token=()=>crypto.getRandomValues(new Uint32Array(4)).join('-');
function database(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('houseapp-feedback',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('batches');
      req.result.createObjectStore('conflicts');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}

// Keep the read, revision comparison and optional write in one transaction.
// Resolve only on commit. In particular a successful put can still be rolled back.
async function transact(name,mode,run){
  const db=await database();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(name,mode);
      tx.onabort=()=>reject(tx.error??Error('Local feedback transaction cancelled.'));
      const result=run(tx.objectStore(name));
      tx.oncomplete=()=>resolve(result());
    });
  }finally{db.close();}
}
function current(key){
  return transact('batches','readonly',store=>{
    const get=store.get(key);
    return ()=>get.result;
  });
}
function compareAndWrite(key,expected,next){
  return transact('batches','readwrite',store=>{
    const get=store.get(key);
    get.onsuccess=()=>{
      if(get.result?.revision!==expected)return;
      try{store.put(next,key);}catch{store.transaction.abort();}
    };
    return ()=>get.result?.revision===expected?next:get.result;
  });
}
async function unpack(house,record){
  if(!record)return {batch:newBatch(house)};
  const batch=await readFeedback(record.bytes);
  if(batch.house.fingerprint!==house.fingerprint)throw Error('Saved feedback belongs to a different house.');
  return {...record,batch};
}

export async function readSaved(house){
  try{return await readBatch(house);}
  catch{
    // Leave unreadable records in place. New work can still be exported from memory.
    return {batch:newBatch(house),offline:true,unreadable:true};
  }
}
async function readBatch(house){
  const key=house.fingerprint,legacy='houseapp-feedback-v1-'+key;
  let stored,text,offline=false;
  // Read the old key first. A second tab may finish migration and remove it while we wait.
  try{text=localStorage.getItem(legacy);}catch{offline=true;}
  try{stored=await current(key);}catch{offline=true;}
  if(stored)return unpack(house,stored);
  if(!text)return {batch:newBatch(house),offline};

  const bytes=from64(text);
  const migrated=await unpack(house,{bytes});
  if(!offline){
    const first={bytes,revision:token()};
    try{
      const saved=await compareAndWrite(key,undefined,first);
      if(saved!==first)return unpack(house,saved);
      // A concurrent legacy writer may have changed this key during validation.
      try{if(localStorage.getItem(legacy)===text)localStorage.removeItem(legacy);}catch{}
      return {...migrated,...first};
    }catch{/* Keep the original value intact for the next attempt. */}
  }
  return {...migrated,offline:true};
}

export async function writeSaved(base,batch,{append=false,replace=false}={}){
  const {house}=batch,key=house.fingerprint;
  const proposed={batch,bytes:await compressFeedback(batch)};
  if(base.offline){
    const available=await readSaved(house);
    if(available.offline)return {offline:true,proposed};
    if(available.series!==base.series||JSON.stringify(base.batch)!==JSON.stringify(available.batch))
      return {latest:available,proposed};
    base=available;
  }
  let expected=base,bytes=proposed.bytes;
  // Only additions to the same, unchanged prefix can be rebased without a decision.
  for(let attempt=0;attempt<4;attempt++){
    const next={revision:token(),series:replace?token():base.series,bytes};
    let stored;
    try{stored=await compareAndWrite(key,expected.revision,next);}
    catch{return {offline:true,proposed};}
    if(stored===next)return {saved:{...next,batch}};
    const latest=await unpack(house,stored);
    if(!append||latest.series!==base.series||attempt===3||
       latest.batch.entries.length<=base.batch.entries.length||
       !base.batch.entries.every((entry,i)=>JSON.stringify(entry)===JSON.stringify(latest.batch.entries[i])))
      return {latest,proposed};
    batch={...latest.batch,entries:[...latest.batch.entries,proposed.batch.entries.at(-1)]};
    // Compression must happen outside the transaction. Check the new revision again on retry.
    try{bytes=await compressFeedback(batch);}catch{return {latest,proposed};}
    expected=latest;
  }
}

// Keep only unresolved conflicts, never a history of ordinary saves.
export function keepCopy(house,bytes,index){
  const key=[house.fingerprint,token()];
  return transact('conflicts','readwrite',store=>{
    store.add({bytes,index},key);
    return ()=>key;
  });
}
export function copyKeys(house){
  return transact('conflicts','readonly',store=>{
    const keys=store.getAllKeys(IDBKeyRange.bound([house.fingerprint],[house.fingerprint,[]]));
    return ()=>keys.result;
  });
}
export async function readCopy(house,key){
  const record=await transact('conflicts','readonly',store=>{
    const get=store.get(key);
    return ()=>get.result;
  });
  return record&&unpack(house,record);
}
export function removeCopy(key){
  return transact('conflicts','readwrite',store=>{
    store.delete(key);
    return ()=>{};
  });
}
