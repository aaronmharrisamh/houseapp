import example from './example.pack.json' with {type:'json'};
import schema from './pack.schema.json' with {type:'json'};
import {stockCatalog} from './catalog.js';
import {notice} from './engine.js';
import {resolvePack} from './pack.js';
import {makeShare} from './share.js';
import {withLabel} from './metadata.js';
import {labelLength} from '../layout/shell.js';
import {readBlueprint} from './codec.js';
import {furnishHouse,materialize} from './furniture.js';
import {expand} from './stock.js';
import {readPackage,validateHouse} from '../v001/package.js';
import {walkHouse} from '../layout/routes.js';

const help=`Open Let AI Build the Home. Follow the four phases in the AI instructions.
Use the three optional inspection passes for a detailed review.
Use house or listing evidence. Label estimates and leave private reference images out.
Read the property section of the draft schema. Use HouseBuilder.geometry() in Studio.
Check the floor estimates, basement, garage and lot coverage. Use local feet for the parcel.
Put property in the draft or supply the complete property object to B.make. Leave disputed facts out.
const H = window.HouseBuilder, B = window.HouseBlueprint
const saved = await H.export(H.info().revision)
const result = await B.make(saved.file)
if(result.cards.length)await B.read(result.cards[0].blob)
B.download(result)
Use B.stock("cabinet") for natural sizes. B.example and B.schema describe F001.
Inspect await B.check(pack) for resolved hashes. Supply optional {pack, placements:[{id, item, at:[x,y,z], turn}], facts:{title, label, address, modified, author, year, officialSqft, acres}} to B.make.
A label such as "Ideal" goes on the card in green, apart from the address.
Use feet and degrees. Place the bottom center. Hinge, slide and light each target a named box.
B.make(pack) exports furniture only. B.make checks both walks on a house. Inspect all PNGs and verify the final house.
Deliver the PNG, .house.gz, source and assumptions. Send a second PNG only if returned. Zero cards requires the gzip file.
Use await B.preview(result.cards[0]) for a full-size visual check. Click Close when finished.
Use B.download(result) to save the PNGs. B.download(result,"file") saves the fallback.`;

async function stock(search=''){
  const query=String(search).toLowerCase();
  return (await stockCatalog()).filter(r=>[r.id,r.name,r.category,r.hash,r.group].some(x=>String(x).toLowerCase().includes(query)));
}
async function make(input,options={}){
  if(input?.format==='HarrisXR.Furniture')return makeShare({pack:input},options);
  let house=await materialize(input instanceof Blob?await readPackage(input,{resolveStock:expand}):validateHouse(input));
  if(options.property!==undefined)house=validateHouse({...house,property:structuredClone(options.property)});
  if(options.facts){
    const info={...house.blueprint};
    for(const [name,value] of Object.entries(options.facts)){
      const numeric=['year','officialSqft','acres'].includes(name);
      if(numeric?!(Number.isFinite(value)&&value>0):
         !(['title','label','address','author','modified'].includes(name)&&typeof value==='string'&&value.length<=(name==='label'?labelLength:160)))
        throw Error('Check blueprint field '+name+'.');
      if(name==='modified'&&(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value))))throw Error('Use YYYY-MM-DD.');
      if(name!=='label')info[name]=value;
    }
    house={...house,blueprint:info};
    if(options.facts.label!==undefined)house=withLabel(house,options.facts.label);
  }
  if(options.pack||options.placements)house=await furnishHouse(house,options.pack,options.placements);
  const route=walkHouse(house);
  if(!route.ok)throw Error('Check the walks. '+[...new Set([...route.furnished.faults,...route.empty.faults])].join(' '));
  return {...await makeShare({house},options),route};
}
function download(result,kind='png'){
  const start=(blob,name)=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  };
  if(kind==='file'||!result.cards.length)return start(result.file,result.file.type==='application/json'?'furniture.pack.json':'home.house.gz');
  for(const card of result.cards)start(card.blob,card.house?'house.png':'furniture.png');
}
async function preview(card){
  const dialog=document.createElement('dialog'),img=new Image(),close=document.createElement('button');
  img.alt=card.meta.title;
  img.src=URL.createObjectURL(card.blob);
  img.style.cssText='display:block;max-width:80vw;max-height:75vh;margin-bottom:10px';
  close.textContent='Close';close.onclick=()=>dialog.close();
  dialog.onclose=()=>{URL.revokeObjectURL(img.src);dialog.remove();};
  dialog.setAttribute('aria-label','Blueprint preview');
  dialog.append(img,close);document.body.append(dialog);
  try{await img.decode();dialog.showModal();}catch(e){dialog.onclose();throw e;}
}
export function exposeBlueprint(){
  globalThis.HouseBlueprint=Object.freeze({help,notice,stock,check:resolvePack,make,download,preview,read:readBlueprint,
    get example(){return structuredClone(example);},get schema(){return structuredClone(schema);}});
}
