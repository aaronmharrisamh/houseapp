// Lab 37 is retained for the original script profile and as a bridge to the
// viewer's PPB1 clipboard carrier. Lab 38 produces the portable packet.
import {makeNative,readNative} from '../blueprint/portable.js';
import {hide,reveal,pixelLimit} from '../blueprint/pixels.js';
import {readRGB,writeRGB} from '../blueprint/rgb.js';
import {stamp,unstamp} from '../blueprint/archive.js';
import {Envelope,PNG,Solid36} from './lab37.js';
import {scriptSheet} from './script-sheet.js';
import {lettering} from './lettering.js';

const maxSource=16*1024*1024;
const utf8=new TextEncoder();

// Solid36 accepts a palette and one palette index per pixel.
function blueprint(script,side,used,capacity,compiled) {
  const palette=[[7,28,58],[16,55,91],[80,235,222],[246,252,255],[26,81,125],
    [161,210,255],[27,111,208],[10,42,77],[43,86,125],[164,255,187]];
  const base=new Uint8Array(side*side);
  const rect=(x,y,w,h,color)=>{
    for(let j=Math.round(y);j<Math.round(y+h);j++)
      base.fill(color,j*side+Math.round(x),j*side+Math.round(x+w));
  };
  // Blend edges into solid labels so the lettering survives a small preview.
  // Allocate a fixed ramp per ink. Base indices must stay within one byte.
  function brush(ink,paper=0){
    const ramp=[paper];
    for(let a=1;a<8;a++){
      const rgb=palette[paper].map((n,c)=>Math.round(n+(palette[ink][c]-n)*a/8));
      ramp.push(palette.push(rgb)-1);
    }
    return [...ramp,ink];
  }
  const arrow=brush(3,6),caption=brush(5);
  function line(x,y,u,v,width,ink){
    const dx=u-x,dy=v-y,length=dx*dx+dy*dy||1,r=width/2+.5;
    for(let j=Math.floor(Math.min(y,v)-r);j<=Math.max(y,v)+r;j++){
      for(let i=Math.floor(Math.min(x,u)-r);i<=Math.max(x,u)+r;i++){
        const t=Math.min(1,Math.max(0,((i-x)*dx+(j-y)*dy)/length));
        const opacity=Math.round(8*(r-Math.hypot(i-x-t*dx,j-y-t*dy)));
        if(opacity<=0||i<0||j<0||i>=side||j>=side)continue;
        const k=j*side+i;
        if(opacity>ink.indexOf(base[k]))base[k]=ink[Math.min(opacity,8)];
      }
    }
  }
  // Header and footer stay clear of the drafting grid.
  line(48,50,48,50,50,brush(6));
  line(48,55,48,35,3,arrow);
  for(const x of [35,61]){
    line(48,35,(x+48)/2,42,3,arrow);
    line(x,48,x,63,3,arrow);
    line(x,48,(x+48)/2,48,3,arrow);
  }
  line(35,63,61,63,3,arrow);
  lettering(line,'Send this PNG to a friend!',90,27,2.55,brush(3));
  lettering(line,'Drop it in House Studio.',90,60,1.9,brush(2));
  rect(0,100,512,321,7);
  for(let i=0;i<=side;i+=16){
    const color=i%64===0?4:1;
    if(i<side)rect(i,100,1,321,color);
    if(i<=320)rect(0,i+100,512,1,color);
  }
  for(const x of [25,487])for(const y of [125,395]){
    rect(x-6,y,13,1,5);rect(x,y-6,1,13,5);
  }
  if(!script.levels||!scriptSheet(script,compiled,line,rect,brush)){
    rect(166,146,180,131,4);rect(154,277,204,26,3);
    for(const x of [166,326])rect(x,303,20,70,2);
    for(const x of [166,326])rect(x,146,20,131,3);
    rect(166,146,180,21,3);
  }
  const phase=[1,2,3,4].includes(script.build?.phase)?script.build.phase:4;
  lettering(line,'Phase '+phase+' / 4',26,444,1.6,caption);
  for(let i=0;i<4;i++)rect(25+35*i,472,30,11,i<phase?2:8);
  const amount=n=>n.toLocaleString('en-US');
  lettering(line,amount(used)+' / '+amount(capacity)+' B',485,444,1.6,caption,true);
  const blocks=Math.ceil(5*used/capacity);
  for(let i=0;i<5;i++)rect(342+30*i,472,25,11,i<blocks?2:8);
  return {base,palette};
}

export async function portablePNG(name,data,script,compiled) {
  const side=512;
  const png=await makeNative(name,data,side);
  const {pic}=await PNG.read(png);
  const {body}=await Solid36.open(pic,side);
  const bits=[1,2,3,4,5].find(n=>body.length<=pixelLimit(side,n));
  if(!bits)return new Blob([png],{type:'image/png'});
  const {base,palette}=blueprint(script,side,body.length,pixelLimit(side,5),compiled);
  const rgba=new Uint8Array(side*side*4).fill(255);
  for(let i=0;i<base.length;i++)rgba.set(palette[base[i]],4*i);
  return writeRGB(await hide(rgba,body,side,bits),side);
}

export async function readPortable(file) {
  if(!file?.size||file.size>4194304)throw Error('Use a PuttyPNG up to 4 MiB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes[24]===16)return readNative(bytes);
  const {pixels,side}=await readRGB(bytes);
  const body=await reveal(pixels,side);
  // Reuse the original packet checks, including the per-file digest.
  const pic=await Solid36.pack(body,{side},{base:new Uint8Array(side*side),palette:[[0,0,0]]});
  return readNative(await PNG.write(pic,side));
}

export async function scriptPNG(script,compiled) {
  const raw=utf8.encode(JSON.stringify(stamp(script)));
  if (raw.length>maxSource) throw Error('Use a JSON file for a script over 16 MiB.');
  const name=script.furniture?'furniture.json':script.update?'update.json':'house.json';
  const zipped=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const packet=await Envelope.frame([{name,data:raw}],raw,1,new Uint8Array(),zipped);
  const side=512,{capacity}=Solid36.layout({side});
  if (packet.length>capacity) throw Error('The compressed script is too large for this PNG. Send the sets separately or save JSON.');
  const pixels=await Solid36.pack(packet,{side},blueprint(script,side,packet.length,capacity,compiled));
  return new Blob([await PNG.write(pixels,side)],{type:'image/png'});
}

export async function readScriptPNG(file,older=false) {
  if (file.size>maxSource) throw Error('Use a PuttyPNG file up to 16 MiB.');
  let meta;
  try {
    const {pic,side}=await PNG.read(new Uint8Array(await file.arrayBuffer()));
    const {body}=await Solid36.open(pic,side);
    meta=Envelope.inspect(body);
  } catch {
    throw Error('Cannot read this picture. Open the original House Studio PuttyPNG file. Copying or resizing can change the pixels.');
  }
  if (meta.items.length!==1 || !/\.json$/i.test(meta.items[0].name) || meta.params.length ||
      ![0,1].includes(meta.method) || meta.n>maxSource)
    throw Error('Use a House Studio PuttyPNG with one JSON script.');
  let raw=meta.body;
  if (meta.method===1) {
    raw=new Uint8Array(meta.n);
    let offset=0;
    for await (const part of new Blob([meta.body]).stream().pipeThrough(new DecompressionStream('deflate'))) {
      if (offset+part.length>raw.length) throw Error('The script exceeds its declared size.');
      raw.set(part,offset);
      offset+=part.length;
    }
    if (offset!==raw.length) throw Error('Incomplete script.');
  }
  await Envelope.restore(meta,raw);
  return unstamp(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),older);
}
