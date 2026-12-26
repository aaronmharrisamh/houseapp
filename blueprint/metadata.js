const area=poly=>Math.abs(poly.reduce((sum,[x,y],i)=>{
  const [a,b]=poly[(i+1)%poly.length];
  return sum+x*b-y*a;
},0))/2;

// Measured room floors include garages and basements. Never infer an official living area.
export function floorArea(house){
  let total=0;
  for(const level of house.model.levels)for(const room of level.rooms){
    if(room.floor===false||room.void||room.openToBelow)continue;
    total+=Math.max(0,area(room.poly)-(room.floorHoles??[]).reduce((s,h)=>s+area(h),0));
  }
  return Math.round(total);
}
const label=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,160):'';
export function locationLabel(house){
  return label(house?.blueprint?.address) || label(house?.model?.address) ||
    label(house?.model?.name) || label(house?.blueprint?.title) || label(house?.name);
}
const fact=n=>Number.isFinite(n)&&n>0?n:undefined;
const street=/\b\d{1,7}\s+[^,\d]+/;
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))?s:undefined;
export function metadata({house,pack,records},options={}){
  const facts=house?.blueprint??{}, hiddenAddress=options.showAddress===false;
  const address=label(facts.address)||label(house?.model.address)||[house?.model.name,house?.name].map(label).find(s=>street.test(s));
  let title=label(facts.title)||label(house?.name)||label(pack?.name)||'House plan';
  if(hiddenAddress&&house&&(street.test(title)||address&&title.toLowerCase().includes(address.toLowerCase())))title='House plan';
  const year=fact(facts.year??house?.model.yearBuilt);
  const modified=date(label(facts.modified))||date(label(house?.modified).slice(0,10))||
    date(options.date)||new Date().toISOString().slice(0,10);
  return {title,address:hiddenAddress?'':address||'',hiddenAddress,modified,
    author:label(options.author??facts.author),version:house?house.schemaVersion+' · R'+house.revision:'F001',
    sqft:house?floorArea(house):undefined,officialSqft:fact(facts.officialSqft??house?.model.officialSqft),
    acres:fact(facts.acres??house?.model.acres),year:Number.isInteger(year)&&year<10000?year:undefined,
    customCount:house?(house.furnishings?.placements.length??0)+(house.groups?.filter(g=>g.customMesh).length??0):records?.length??0};
}
