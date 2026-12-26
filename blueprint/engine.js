import {source} from './lab36.js';
export {notice} from './lab36.js';

// The original lab runs as a classic worker, including its bundled offline codecs.
// Accept only one named archive. Never interpret any recovered bytes as script.
function connect(){
  self.onmessage=async({data:r})=>{
    try{
      await setup;
      const side=r.side, options={side,parity:16,bits:45,finish:'aurora',solid:true};
      const check=(ok,msg='Use an original house or furniture PNG.')=>{if(!ok)throw Error(msg);};
      const valid=x=>x instanceof Uint8Array&&x.length>0&&x.length<=4*1024*1024;
      check([256,512].includes(side));
      const capacity=Solid36.layout(options).capacity;
      let result={capacity};
      if(r.op==='make'){
        check(valid(r.bytes));
        const name=r.pack?'furniture.pack.gz':'home.house.gz';
        const items=[{name,data:r.bytes}];
        const {packet,label}=await encodeStill(items,{...options,mode:r.high?'lab32':'quick'});
        const back=await Engine32.open(packet);
        check(back.items.length===1&&back.items[0].name===name&&Box.eq(back.items[0].data,r.bytes),'The archive verification failed.');
        result={packet,label,capacity};
      }else if(r.op==='solid'){
        check(valid(r.packet)&&r.packet.length<=capacity,'The file exceeds the Lab 36 card limit.');
        // Use the first encountered color in each RGB 2/3/3 bucket for Lab 36's indexed art.
        const pixels=r.pixels;
        check(pixels?.length===side*side*4);
        const base=new Uint8Array(side*side),palette=[];
        const colors=new Map();
        for(let i=0;i<base.length;i++){
          const p=4*i, key=(pixels[p]>>6)*64+(pixels[p+1]>>5)*8+(pixels[p+2]>>5);
          if(!colors.has(key)){
            colors.set(key,palette.length);
            palette.push([pixels[p],pixels[p+1],pixels[p+2]]);
          }
          base[i]=colors.get(key);
        }
        const pic=await Solid36.pack(r.packet,options,{base,palette});
        const png=await PNG.write(pic,side);
        const back=await PNG.read(png);
        const {body}=await WirePNG.open(back.pic,back.side);
        check(Box.eq(r.packet,body),'The PNG verification failed.');
        result={png,capacity};
      }else if(r.op==='open'){
        let packet=r.packet;
        if(r.png){
          check(valid(r.png));
          const png=await PNG.read(r.png);
          check(png.side===side);
          packet=(await WirePNG.open(png.pic,side)).body;
        }
        check(valid(packet)&&packet.length<=capacity);
        const info=Envelope.inspect(packet);
        check(info.n<=4*1024*1024);
        const {items}=await Engine32.open(packet);
        check(items.length===1&&['home.house.gz','furniture.pack.gz'].includes(items[0].name)&&valid(items[0].data));
        result={bytes:items[0].data,pack:items[0].name==='furniture.pack.gz'};
      }else check(r.op==='size');
      self.postMessage({result});
    }catch(e){ self.postMessage({problem:e.message}); }
  };
}

export const workerSource=source+'\n;('+connect.toString()+')();';
export function lab(input,create){
  let objectUrl;
  function url(){
    return objectUrl=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
  }
  return new Promise((resolve,reject)=>{
    const worker=create?create():new Worker(url());
    const done=(error,value)=>{
      clearTimeout(timer);worker.terminate();
      if(objectUrl)URL.revokeObjectURL(objectUrl);
      if(error) reject(Error(error)); else resolve(value);
    };
    const timer=setTimeout(()=>done('PuttyPNG took too long. Use the house file.'),input.high?120000:45000);
    worker.onmessage=({data})=>{
      if(data.result||data.problem)done(data.problem,data.result);
    };
    worker.onerror=e=>done(e.message||'Cannot start the PuttyPNG worker.');
    worker.postMessage(input);
  });
}
