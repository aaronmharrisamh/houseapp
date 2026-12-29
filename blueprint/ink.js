// One V001 sample is (alpha step - 1) * 8 + color + 1. Zero is transparent.
export const prefix='HOUSE-FEEDBACK-V001:';
export const inks=['#ff414d','#30de83','#3694ff','#ac75ff','#ffbc32','#20dbef','#ffffff','#161925'];
const palette=inks.map(hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)));
export function rasterSize([w,h]){
  const scale=Math.min(1,1920/Math.max(w,h),1080/Math.min(w,h));
  return [w,h].map(x=>Math.max(1,Math.round(x*scale)));
}
export function to64(bytes){
  const chunks=[];
  for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  return chunks.join('');
}
export function from64(text){
  const raw=atob(text), bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}
function nearest(r,g,b){
  let best=Infinity,index=0;
  for(let i=0;i<8;i++){
    const p=palette[i],distance=(p[0]-r)**2+(p[1]-g)**2+(p[2]-b)**2;
    if(distance<best){best=distance;index=i;if(!best)break;}
  }
  return index;
}
// Each run contains a clear gap, a length (both unsigned base 128), then its samples.
// The unused tail of the image is transparent. Save only drawing pixels.
export function encodeInk(rgba){
  const bytes=[];
  function count(n){
    while(n>=128){bytes.push((n&127)|128);n>>>=7;}
    bytes.push(n);
  }
  let previous=0;
  for(let i=0;i<rgba.length;){
    if(rgba[i+3]<19){i+=4;continue;}
    count((i-previous)/4);
    let end=i+4;
    while(end<rgba.length&&rgba[end+3]>=19)end+=4;
    count((end-i)/4);
    for(;i<end;i+=4)bytes.push(1+nearest(rgba[i],rgba[i+1],rgba[i+2])+8*(Math.round(7*rgba[i+3]/255)-1));
    previous=end;
  }
  return to64(Uint8Array.from(bytes));
}
// Validation and small previews can read samples without a full RGBA image.
export function decodeInk(entry,target,visit){
  const [w,h]=rasterSize(entry.view.viewport),bytes=from64(entry.drawing);
  let at=0,offset=0;
  const fail=()=>{throw Error('Invalid feedback drawing.');};
  if(target){if(target.length!==4*w*h)fail();target.fill(0);}
  function count(){
    let n=0;
    for(let shift=0;shift<=14&&at<bytes.length;shift+=7){
      const x=bytes[at++];
      n+=(x&127)<<shift;
      if(x<128)return n;
    }
    fail();
  }
  while(at<bytes.length){
    offset+=count();
    const size=count();
    if(!size||offset+size>w*h||at+size>bytes.length)fail();
    for(let end=at+size;at<end;offset++){
      const v=bytes[at++]-1;
      if(v<0||v>=56)fail();
      visit?.(offset,v&7,(v>>3)+1);
      if(target){
        target.set(palette[v&7],4*offset);
        target[4*offset+3]=Math.round(((v>>3)+1)*255/7);
      }
    }
  }
}
