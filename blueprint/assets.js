import {hashBytes} from './hash.js';

// Asset identity excludes the placement and the name on the source machine.
// The mesh arguments are dense arrays of numbers, UV coordinates and a flag.
export const assetId=(type,value)=>hashBytes(new TextEncoder().encode(
  type+'\n'+(type==='art'?value:JSON.stringify(value))
));

export function artCategory(path){
  if (/^art\/rug-/.test(path)) return 'rug';
  if (/^art\/(stripe|paisley|towel|floral|border)\./.test(path)) return 'fabric';
  if (path==='art/fire.jpg') return 'hearth';
  return 'artwork';
}

// Only the local installation can supply the reference material. Never add
// a shared document to this index or use a path in the document to fetch data.
export async function* assetEntries(data) {
  for(const [path,image] of Object.entries(data.assets)) {
    if(!path.startsWith('art/')) continue;
    yield {type:'art',category:artCategory(path),path,hash:await assetId('art',image),value:image};
  }
  for(const [groupIndex,g] of data.groups.entries()){
    if(!Array.isArray(g.parts)) continue;
    for(const [partIndex,part] of g.parts.entries()){
      if(part[0]!=='mesh')continue;
      yield {type:'mesh',category:g.kind==='outside'?'outdoor':g.kind==='fixed'?'fixture':'furniture',
        hash:await assetId('mesh',part[2]),value:part[2],groupIndex,partIndex};
    }
  }
}
