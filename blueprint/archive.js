// Shared gzip data layer for the browser worker and the standalone Node tools.
import {MAX_DATA} from '../v001/package.js';

// Every PuttyPNG names the card version that made it. Change this number only
// when the viewer can no longer open the earlier cards. It then stops them all.
export const cardVersion='0.7.4';
export class CardVersionError extends Error {}
export const stamp=value=>({...value,cardVersion});

// Remove the stamp, so the house or the pack is the same as before the export.
// The Node tool sets older to recover the data of an earlier card.
export function unstamp(data,older=false){
  const {cardVersion:made,...value}=data??{};
  const order=typeof made==='string'?made.localeCompare(cardVersion,'en',{numeric:true}):-1;
  if(order>0)throw new CardVersionError('This PuttyPNG needs a newer viewer. It uses card version '+made+'.');
  if(order<0&&!older)throw new CardVersionError('This PuttyPNG is from before version '+cardVersion+
    ', so this viewer cannot open it. An AI model will need to fix it. Give the model this PNG and HousePNG.mjs from the AI page.');
  return value;
}

export async function archive(value) {
  const json=new Blob([JSON.stringify(value)]);
  if(json.size>MAX_DATA)throw Error('The house exceeds the uncompressed size limit.');
  return new Uint8Array(await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

export async function unarchive(bytes,limit=MAX_DATA){
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts=[];
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if((limit-=value.length)<0){
      await reader.cancel();throw Error('The blueprint expands past its size limit.');
    }
    parts.push(value);
  }
  return JSON.parse(await new Blob(parts).text());
}
