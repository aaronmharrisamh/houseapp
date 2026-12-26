import {lab} from './engine.js';
import {hide,reveal} from './pixels.js';
import {drawBlueprint} from './art.js';
import {MAX_DATA} from '../v001/package.js';
import {expand} from './stock.js';
import {resolvePack} from './pack.js';
import {materialize} from './furniture.js';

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

export async function unpack({bytes,pack}){
  const value=await unarchive(bytes,pack?8*1024*1024:MAX_DATA);
  if(pack){await resolvePack(value);return {pack:value};}
  return {house:await materialize(await expand(value))};
}

function header(bytes){
  const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<33||h.getUint32(0)!==0x89504e47||h.getUint32(4)!==0x0d0a1a0a||
    h.getUint32(8)!==13||h.getUint32(12)!==0x49484452)throw Error('Choose an original blueprint PNG.');
  const side=h.getUint32(16);
  if(![256,512].includes(side)||side!==h.getUint32(20)||![8,16].includes(bytes[24]))
    throw Error('Use an original 256 or 512 pixel square blueprint.');
  return {side,native:bytes[24]===16};
}

export async function readBlueprint(blob){
  if(!blob?.size||blob.size>4194304)throw Error('Select a blueprint PNG up to 4 MiB.');
  const png=new Uint8Array(await blob.arrayBuffer());
  const {side,native}=header(png);
  if(native)return unpack(await lab({op:'open',side,png}));
  const image=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.drawImage(image,0,0);image.close();
  const packet=await reveal(c.getImageData(0,0,side,side).data,side);
  return unpack(await lab({op:'open',side,packet}));
}

export async function renderCard(card,native=card.native){
  const {side,packet,bits}=card;
  const canvas=drawBlueprint(document.createElement('canvas'),card,side,native);
  const c=canvas.getContext('2d'),image=c.getImageData(0,0,side,side);
  if(native){
    const {png}=await lab({op:'solid',packet,pixels:image.data,side});
    return new Blob([png],{type:'image/png'});
  }
  await hide(image.data,packet,side,bits);
  c.putImageData(image,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('The browser could not make this PNG.');
  const check=await createImageBitmap(blob,{colorSpaceConversion:'none'});
  c.drawImage(check,0,0);check.close();
  const recovered=await reveal(c.getImageData(0,0,side,side).data,side);
  if(recovered.length!==packet.length||!packet.every((v,i)=>v===recovered[i]))throw Error('PNG recovery failed.');
  return blob;
}
