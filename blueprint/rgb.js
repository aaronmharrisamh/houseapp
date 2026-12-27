// A small, bounded PNG path for the same opaque PPB1 pixels in Node and the browser.
// No canvas, external image decoder or optional ancillary chunks are required.
const signature=Uint8Array.of(137,80,78,71,13,10,26,10);
const table=Array.from({length:256},(_,i)=>{
  for(let b=0;b<8;b++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
function crc(bytes){
  let v=-1;
  for(const n of bytes)v=(v>>>8)^table[(v^n)&255];
  return (v^-1)>>>0;
}
function chunk(name,bytes){
  const block=new Uint8Array(bytes.length+12),view=new DataView(block.buffer);
  view.setUint32(0,bytes.length);
  block.set(new TextEncoder().encode(name),4);
  block.set(bytes,8);
  view.setUint32(block.length-4,crc(block.subarray(4,-4)));
  return block;
}
function requireValid(ok){if(!ok)throw Error('Use an original 256 or 512 pixel blueprint PNG.');}
export async function writeRGB(rgba,side){
  requireValid([256,512].includes(side)&&rgba.length===side*side*4);
  const header=new Uint8Array(13),v=new DataView(header.buffer);
  v.setUint32(0,side);v.setUint32(4,side);header.set([8,2],8);
  const raw=new Uint8Array(side*(1+3*side));
  for(let i=0,j=0;i<rgba.length;i+=4){
    if(i%(side*4)===0)j++; // PNG filter None
    raw[j++]=rgba[i];raw[j++]=rgba[i+1];raw[j++]=rgba[i+2];
  }
  const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  const deflated=new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob([signature,chunk('IHDR',header),chunk('IDAT',deflated),chunk('IEND',[])],{type:'image/png'});
}
function paeth(a,b,c){
  const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c);
  return x<=y&&x<=z?a:y<=z?b:c;
}
export async function readRGB(png){
  requireValid(png.length>=45&&png.length<=4194304&&signature.every((x,i)=>png[i]===x));
  const view=new DataView(png.buffer,png.byteOffset,png.length);
  const side=view.getUint32(16),channels=png[25]===2?3:4;
  requireValid(view.getUint32(8)===13&&view.getUint32(12)===0x49484452&&[256,512].includes(side)&&view.getUint32(20)===side&&
    png[24]===8&&[2,6].includes(png[25])&&!png[26]&&!png[27]&&!png[28]);
  const parts=[];
  for(let i=8;i<png.length;){
    requireValid(i+12<=png.length);
    const size=view.getUint32(i),end=i+8+size,type=view.getUint32(i+4);
    requireValid(end+4<=png.length&&crc(png.subarray(i+4,end))===view.getUint32(end));
    if(type===0x49444154)parts.push(png.subarray(i+8,end));
    i=end+4;
    if(type===0x49454e44){requireValid(size===0&&i===png.length);break;}
    requireValid(i<png.length&&parts.length<=4096);
  }
  const stride=1+side*channels,raw=new Uint8Array(side*stride);
  let offset=0;
  for await(const part of new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))){
    requireValid(offset+part.length<=raw.length);
    raw.set(part,offset);offset+=part.length;
  }
  requireValid(offset===raw.length);
  const pixels=new Uint8Array(side*side*4).fill(255);
  for(let y=0;y<side;y++){
    const row=y*stride,filter=raw[row];
    requireValid(filter<=4);
    for(let x=0;x<stride-1;x++){
      const i=row+1+x,a=x>=channels?raw[i-channels]:0,b=y?raw[i-stride]:0,c=y&&x>=channels?raw[i-stride-channels]:0;
      raw[i]+=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>>1:paeth(a,b,c);
      pixels[(y*side+Math.floor(x/channels))*4+x%channels]=raw[i];
    }
  }
  return {side,pixels};
}
