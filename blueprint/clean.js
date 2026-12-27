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
