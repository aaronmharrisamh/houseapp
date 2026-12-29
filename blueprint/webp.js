// A chat app can rename a PNG or save its exact pixels as a WebP. The first bytes
// identify the picture. The checksum in the pixels decides if the house survived.
import {reveal} from './pixels.js';
import {writeRGB} from './rgb.js';

const kinds=[['PNG',/^\x89PNG\r\n\x1a\n/],['WebP',/^RIFF[^]{4}WEBP/],['JPEG',/^\xff\xd8\xff/],
  ['GIF',/^GIF8[79]a/],['AVIF',/^[^]{4}ftypavi[fs]/]];
const latin=bytes=>String.fromCharCode(...bytes);
const start=async(file,n)=>new Uint8Array(await file.slice(0,n).arrayBuffer());

// The name of the picture format, or undefined for any other file.
export async function pictureKind(file){
  const text=latin(await start(file,16));
  return kinds.find(([,mark])=>mark.test(text))?.[0];
}

// Read the size before the browser decodes the picture.
function square(b){
  const type=latin(b.subarray(12,16)),v=new DataView(b.buffer);
  if(b.length<30)return 0;
  let w,h;
  if(type==='VP8L'){const n=v.getUint32(21,true);w=(n&16383)+1;h=(n>>>14&16383)+1;}
  else if(type==='VP8X'){w=(v.getUint32(24,true)&0xffffff)+1;h=(v.getUint32(26,true)>>>8)+1;}
  return w===h&&[256,512].includes(w)?w:0;
}

async function pixelsOf(file,side){
  const image=await createImageBitmap(file,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.drawImage(image,0,0);image.close();
  return c.getImageData(0,0,side,side).data;
}

// Give each card reader a PNG. A WebP needs every one of its 8-bit colors, so a
// lossy or resized copy stops here. A file that is not a picture gives undefined.
export async function originalPNG(file){
  const kind=await pictureKind(file);
  if(!kind)return;
  if(kind==='PNG')return file.type==='image/png'?file:file.slice(0,file.size,'image/png');
  if(kind==='WebP'){
    if(!globalThis.document)throw Error('This tool cannot read a WebP picture. Open it in the house viewer, or use the original PNG.');
    const side=file.size<=4194304&&square(await start(file,30));
    if(side)try{
      const pixels=await pixelsOf(file,side);
      await reveal(pixels,side);
      return await writeRGB(pixels,side);
    }catch{ /* The pixels changed. */ }
  }
  throw Error('This '+kind+' picture has no complete house data. An app can remove the data when it converts a PNG. Ask for the original PNG as a file.');
}
