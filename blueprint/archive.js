// Shared gzip data layer for the browser worker and the standalone Node tools.
import {MAX_DATA} from '../v001/package.js';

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
