// B1 transports the same verified Mark 2 packet in opaque 8-bit RGB.
// Clipboard services usually recreate the PNG and discard ancillary chunks.
// Only the low bits of the decoded pixels need to make the round trip.
const start=64, header=42, magic=[80,80,66,49]; // PPB1
const rgb=i=>Math.floor(i/3)*4+i%3;
const sha=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b));
function check(v){
  if(!v)throw Error('The blueprint pixels changed. Ask for the original PNG as a file.');
}
// Payload space after the transport headers and reserved pixels.
export const nativeLimit=Object.freeze({256:365040,512:1462320});
export const pixelLimit=(side,bits)=>Math.floor((side*side-start)*3*bits/8);
function pixelCheck(p,side){
  check([256,512].includes(side)&&p?.length===side*side*4);
}
function near(value,bits,n){
  const step=1<<bits;
  return n+step*Math.max(0,Math.min((256/step)-1,Math.round((value-n)/step)));
}
export async function hide(pixels,packet,side,bits) {
  pixelCheck(pixels,side);
  check(Number.isInteger(bits)&&bits>=1&&bits<=5&&packet.length&&packet.length<=pixelLimit(side,bits));
  const tag=new Uint8Array(header);
  tag.set(magic);tag[4]=bits;tag[5]=side/256;
  new DataView(tag.buffer).setUint32(6,packet.length);
  tag.set(await sha(packet),10);
  for(let i=0;i<header*4;i++){
    const k=rgb(i);
    pixels[k]=near(pixels[k],2,(tag[i>>2]>>((i%4)*2))&3);
  }
  let buffer=0,n=0,j=0;
  for(let i=start*3;j<packet.length||n>0;i++){
    if(n<bits&&j<packet.length){buffer|=packet[j++]<<n;n+=8;}
    const k=rgb(i);
    pixels[k]=near(pixels[k],bits,buffer&((1<<bits)-1));
    buffer>>>=bits;n-=bits;
  }
  return pixels;
}
export async function reveal(pixels,side){
  pixelCheck(pixels,side);
  const tag=new Uint8Array(header);
  for(let i=0;i<header*4;i++)tag[i>>2]|=(pixels[rgb(i)]&3)<<((i%4)*2);
  check(magic.every((x,i)=>tag[i]===x)&&tag[5]===side/256);
  const bits=tag[4],length=new DataView(tag.buffer).getUint32(6);
  check(bits>0&&bits<=5&&length>0&&length<=pixelLimit(side,bits));
  const packet=new Uint8Array(length);
  let buffer=0,n=0,j=0;
  for(let i=start*3;j<length;i++){
    buffer|=(pixels[rgb(i)]&((1<<bits)-1))<<n;n+=bits;
    if(n>=8){packet[j++]=buffer&255;buffer>>>=8;n-=8;}
  }
  const actual=await sha(packet);
  check(actual.every((x,i)=>x===tag[i+10]));
  return packet;
}
