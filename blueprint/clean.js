// Only the copy for distribution is filtered. A private .house.gz can still
// have reference photos. Keep material names and the geometry of picture frames.
const media=/^(photos?|images?|assets|views|preview|reference(?:s|photos?|images?)?|videos?|screenshots?|attachments?|base64|(?:image|video|photo)(?:url|data|bytes)|thumbnail|blobs?|files?)$/i;
export function withoutMedia(value){
  const clean=JSON.stringify(value,(key,item)=>{
    if(media.test(key))return undefined;
    if(ArrayBuffer.isView(item)||item instanceof ArrayBuffer||item instanceof Blob)
      throw Error('Remove binary attachments before you share a PuttyPNG.');
    if(typeof item==='string' && (/data:.*?;base64,|^blob:|^https?:\/\//i.test(item)||/(?:[a-z0-9+/_-]{512})/i.test(item)))
      throw Error('Remove embedded files and private links before you share a PuttyPNG.');
    return item;
  });
  return JSON.parse(clean);
}
export function cleanHouse(house){
  return {...withoutMedia(house),views:[],assets:{}};
}

// A package can hold positions with 17 digits. Keep 0.0001 ft, or 0.001 ft for
// the scenery outside, which is a third of a millimeter. This changes the copy
// from cleanHouse. A compiled script must keep the numbers of its draft.
const round=(value,digits)=>Array.isArray(value)?value.map(v=>round(v,digits)):
  typeof value==='number'?Math.round(value*10**digits)/10**digits+0:value;
export function snapShapes(house){
  if(house.studio)return house;
  for(const group of house.groups){
    const digits=group.kind==='outside'?3:4;
    group.parts=group.parts.map(([kind,finish,args,move])=>{
      // A transform that enlarges its shape also enlarges the rounding.
      const scale=move?Math.max(...[0,4,8].map(i=>Math.hypot(...move.slice(i,i+3)))):1;
      const extra=Math.max(0,Math.ceil(Math.log10(scale)-.31));
      if(kind==='mesh'){
        const [p,n,uv,mapped]=args;
        // The viewer uses texture positions only for a mapped mesh.
        args=[round(p,4+extra),round(n,3),mapped?round(uv,4):uv.map(()=>0),mapped];
      }else args=round(args,digits+extra);
      return [kind,finish,args,move&&move.map((v,i)=>round(v,i>11?4:6))];
    });
  }
  return house;
}
