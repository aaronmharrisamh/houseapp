import {analyzeHouse} from '../v001/geometry.js';
import {labelLength} from '../layout/shell.js';

// Measured room floors include garages and basements. Never infer an official living area.
export function floorArea(house){
  const total=analyzeHouse(house).net;
  return total===null?undefined:Math.round(total);
}
const label=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,160):'';
export function locationLabel(house){
  return label(house?.blueprint?.address) || label(house?.model?.address) ||
    label(house?.model?.name) || label(house?.blueprint?.title) || label(house?.name);
}
// The label travels in the house data, apart from the name and the address. The
// editable script keeps the same label. An empty text removes it.
export function withLabel(house,text){
  const value=label(text).slice(0,labelLength).trim();
  if(value===label(house.blueprint?.label))return house;
  const put=({label:old,...rest}={})=>value?{...rest,label:value}:rest;
  const {studio}=house;
  return {...house,blueprint:put(house.blueprint),...studio?.source&&{studio:{...studio,source:put(studio.source)}}};
}
const fact=n=>Number.isFinite(n)&&n>0?n:undefined;
const street=/\b\d{1,7}\s+[^,\d]+/;
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))?s:undefined;
export function metadata({house,pack,records},options={}){
  const geometry=house?analyzeHouse(house):undefined;
  const facts=house?.blueprint??{}, hiddenAddress=options.showAddress===false;
  const address=Object.hasOwn(facts,'address')?label(facts.address):label(house?.model.address)||[house?.model.name,house?.name].map(label).find(s=>street.test(s));
  let title=label(facts.title)||label(house?.name)||label(pack?.name)||'House plan';
  if(hiddenAddress&&house&&(street.test(title)||address&&title.toLowerCase().includes(address.toLowerCase())))title='House plan';
  let tag=label(facts.label);
  if(hiddenAddress&&address&&tag.toLowerCase().includes(address.toLowerCase()))tag='';
  const year=fact(facts.year??house?.model.yearBuilt);
  const modified=date(label(facts.modified))||date(label(house?.modified).slice(0,10))||
    date(options.date)||new Date().toISOString().slice(0,10);
  return {title,label:tag,address:hiddenAddress?'':address||'',hiddenAddress,modified,
    author:label(options.author??facts.author),version:house?house.schemaVersion+' · R'+house.revision:'F001',
    sqft:geometry?.net==null?undefined:Math.round(geometry.net),officialSqft:geometry?.total?.sqft,
    acres:geometry?.site?.acres,year:Number.isInteger(year)&&year<10000?year:undefined,
    customCount:house?(house.furnishings?.placements.length??0)+(house.groups?.filter(g=>g.customMesh).length??0):records?.length??0};
}

export function withDetails(house,fields) {
  const name=label(fields.title), revision=Number(fields.revision);
  if(!name || name.length>120)throw Error('Use 1 to 120 characters for the title.');
  if(!Number.isSafeInteger(revision) || revision<1 || revision>=Number.MAX_SAFE_INTEGER)
    throw Error('Use a positive whole revision number.');
  const modified=label(fields.modified);
  if(modified && (!date(modified) || new Date(modified).toISOString().slice(0,10)!==modified))
    throw Error('Use a valid date.');
  const card={address:label(fields.address),author:label(fields.author).slice(0,55),modified};
  const updated=withLabel(house,fields.label);
  const result={...updated,name,revision,model:{...updated.model,name},
    blueprint:{...updated.blueprint,...card,title:name}};
  if(updated.studio?.source)result.studio={...updated.studio,
    source:{...updated.studio.source,name,revision,card}};
  return result;
}
