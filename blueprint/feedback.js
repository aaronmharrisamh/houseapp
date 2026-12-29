// Feedback is an independent V001 record. Only the digest identifies the house geometry.
import {feedbackArt} from './art-feedback.js';
import {PNG,Solid36} from './lab37.js';
import {PuttyPNG} from './puttypng-core.mjs';
import {archive,unarchive} from './archive.js';
import {from64,decodeInk,prefix} from './ink.js';
import {digest} from './hash.js';


export const batchLimit=1400000; // Leave room for the Mark 2 envelope on a 512px solid card.
export const identify=async ({id,revision,model,groups})=>{
  const key={id,revision:String(revision??'')};
  return {...key,fingerprint:await digest({...key,model,groups})};
};
export const newBatch=house=>({format:'HouseFeedback',version:'V001',house,entries:[]});

const text=(s,n)=>typeof s==='string'&&s.length<=n;
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const index=x=>Number.isInteger(x)&&x>=0&&x<=7;
const vector=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7);
function record(obj,keys){
  return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
}
// A text run stores the text and three bits for bold, italic and underline.
function rich(runs,limit){
  return Array.isArray(runs)&&runs.length<=1024&&runs.every(r=>Array.isArray(r)&&r.length===2&&
    text(r[0],limit)&&index(r[1])&&(limit-=r[0].length)>=0);
}
function validView(v){
  return record(v,['room','position','rotation','walker','fov','viewport','doors','furnished'])&&
    text(v.room,512)&&vector(v.position,3)&&vector(v.walker,3)&&vector(v.rotation,4)&&
    Math.abs(Math.hypot(...v.rotation)-1)<1e-5&&Number.isFinite(v.fov)&&v.fov>0&&v.fov<180&&
    vector(v.viewport,2)&&v.viewport.every(n=>Number.isInteger(n)&&n>0&&n<=32768)&&
    Array.isArray(v.doors)&&v.doors.length<=4096&&v.doors.every(unit)&&typeof v.furnished==='boolean';
}
export function validateFeedback(batch){
  if(!record(batch,['format','version','house','entries'])||batch.format!=='HouseFeedback'||batch.version!=='V001')
    throw Error('Expected HouseFeedback V001.');
  const {house:h,entries}=batch;
  if(!record(h,['id','revision','fingerprint'])||!text(h.id,512)||!text(h.revision,512)||
    !text(h.fingerprint,64)||!/^[a-f0-9]{64}$/.test(h.fingerprint)||!Array.isArray(entries)||entries.length>500)
    throw Error('Invalid house reference or batch size.');
  for(const [i,e] of entries.entries()){
    if(!record(e,['view','drawing','labels','notes'])||!validView(e.view)||!text(e.drawing,6000000)||
      !rich(e.notes,16000)||!Array.isArray(e.labels)||e.labels.length>100||!e.labels.every(l=>
        record(l,['x','y','color','text'])&&unit(l.x)&&unit(l.y)&&index(l.color)&&rich(l.text,1024)))
      throw Error('Invalid feedback at view '+(i+1)+'. Check the camera, labels and notes.');
    decodeInk(e);
  }
  return batch;
}


const payload='feedback.json.gz';
const maxJSON=32*1024*1024;
export async function compressFeedback(batch){
  validateFeedback(batch);
  if(new Blob([JSON.stringify(batch)]).size>maxJSON)throw Error('Start another batch. The expanded notes exceed 32 MiB.');
  const bytes=await archive(batch);
  if(bytes.length>batchLimit)throw Error('Batch full. Export the saved views and start a new batch.');
  return bytes;
}
export async function encodeCard(batch,details){
  const data=await compressFeedback(batch);
  if(!batch.entries.length)throw Error('Save a view first.');
  const original=await PuttyPNG.make([{name:payload,data}],{type:'png',solid:true,side:512});
  const {pic,side}=await PNG.read(original);
  const {body}=await Solid36.open(pic,side);
  const pixels=await Solid36.pack(body,{side},feedbackArt(batch,details));
  const png=await PNG.write(pixels,side);
  const {files}=await PuttyPNG.read(png);
  if(files.length!==1 || files[0].name!==payload || files[0].data.length!==data.length ||
      !data.every((v,i)=>files[0].data[i]===v))throw Error('The feedback image did not pass verification.');
  return png;
}
export async function readFeedback(source){
  if(typeof source==='string'){
    if(source.length>maxJSON)throw Error('Feedback text is too large.');
    const text=source.trim();
    if(text.startsWith('{'))source=JSON.parse(text);
    else{
      // A marker in a note or the optional instructions is ordinary text.
      const line=text.slice(text.lastIndexOf('\n')+1).trimStart();
      if(!line.startsWith(prefix))throw Error('Expected feedback JSON or a final HouseFeedback payload line.');
      const payload=line.slice(prefix.length);
      if(!payload||payload.length>4*Math.ceil(batchLimit/3)||/\s/.test(payload))
        throw Error('Invalid feedback payload.');
      source=from64(payload);
    }
  }
  if(source instanceof Blob){
    if(source.size>4194304)throw Error('Use an original Feedback Card up to 4 MiB.');
    source=new Uint8Array(await source.arrayBuffer());
  }
  if(source instanceof Uint8Array){
    if(source[0]===137){
      if(source.length>4194304)throw Error('Feedback Card too large.');
      const {files}=await PuttyPNG.read(source);
      if(files.length!==1||files[0].name!==payload)throw Error('Choose a Feedback Card. Supply the house separately.');
      source=files[0].data;
    }
    if(source.length>batchLimit)throw Error('Feedback batch too large.');
    source=await unarchive(source,maxJSON);
  }
  return validateFeedback(source);
}
