// Property records contain evidence. Never replace an observation with a computed value.
const record=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const fields=(v,keys)=>record(v) && Object.keys(v).every(k=>keys.includes(k));
const positive=(v,max)=>Number.isFinite(v)&&v>0&&v<=max;
const flag=v=>v===undefined||typeof v==='boolean';
const check=(ok,key)=>{ if(!ok)throw Error('Invalid house property. Check '+key+'.'); };
function evidence(v) {
  check(['listing','survey','plan','owner','model','estimate'].includes(v.source)&&flag(v.estimated),'source and estimate');
  if(v.date!==undefined)check(typeof v.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(v.date)&&
    Number.isFinite(Date.parse(v.date))&&new Date(v.date).toISOString().slice(0,10)===v.date,'date');
}

export function polygonArea(poly) {
  let sum=0;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++)sum+=poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1];
  return Math.abs(sum)/2;
}
const pair=p=>Array.isArray(p)&&p.length===2;
const side=([x,y],[u,v],[a,b])=>Math.sign((u-x)*(b-y)-(v-y)*(a-x));
function simple(poly){
  const n=poly.length;
  for(let i=0;i<n;i++){
    const a=poly[i], b=poly[(i+1)%n],prev=poly[(i+n-1)%n];
    if(a[0]===b[0]&&a[1]===b[1])return false;
    if(!side(prev,a,b)&&(prev[0]-a[0])*(b[0]-a[0])+(prev[1]-a[1])*(b[1]-a[1])>0)return false;
    for(let j=i+2;j<n;j++){
      if(!i&&j===n-1)continue;
      const c=poly[j], d=poly[(j+1)%n];
      if([0,1].some(k=>Math.min(a[k],b[k])>Math.max(c[k],d[k])||Math.min(c[k],d[k])>Math.max(a[k],b[k])))continue;
      if(side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0)return false;
    }
  }
  return polygonArea(poly)>0;
}
export function checkProperty(p,levels,rooms){
  check(fields(p,['ground','basements','uses','areas','parcel']),'fields');
  check(p.ground===undefined||levels.has(p.ground),'ground level');
  if(p.basements!==undefined)check(Array.isArray(p.basements)&&p.basements.length<=32&&
    p.basements.every(id=>levels.has(id)&&id!==p.ground)&&new Set(p.basements).size===p.basements.length,'basement levels');
  if(p.uses!==undefined)check(record(p.uses)&&Object.entries(p.uses).every(([id,use])=>rooms.has(id)&&
    ['living','garage','seasonal','void','other'].includes(use)),'room uses');
  if(p.areas!==undefined){
    check(Array.isArray(p.areas)&&p.areas.length<=128,'areas');
    const seen=new Set();
    for(const a of p.areas){
      check(fields(a,['level','scope','sqft','source','estimated','date'])&&positive(a.sqft,1e9),'square feet');
      evidence(a);
      check(['aboveGrade','living','floor','garage','finished','unfinished'].includes(a.scope),'area scope');
      check(a.level===undefined?['aboveGrade','living','garage'].includes(a.scope):
        levels.has(a.level)&&a.scope!=='aboveGrade','area level');
      const key=(a.level??'')+'/'+a.scope;
      check(!seen.has(key),'duplicate area '+key);
      seen.add(key);
    }
  }
  const q=p.parcel;
  if(q===undefined)return;
  check(fields(q,['acres','dimensions','boundary','placed','source','date','estimated'])&&
    [q.acres,q.dimensions,q.boundary].some(v=>v!==undefined),'parcel');
  evidence(q);
  check(flag(q.placed)&&(q.placed===undefined||q.boundary!==undefined),'parcel placement');
  if(q.acres!==undefined)check(positive(q.acres,1e6),'acres');
  if(q.dimensions!==undefined)check(pair(q.dimensions)&&q.dimensions.every(v=>positive(v,1e5)),'lot dimensions');
  const b=q.boundary;
  if(b!==undefined)check(Array.isArray(b)&&b.length>=3&&b.length<=256&&
    b.every(pt=>pair(pt)&&pt.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e5))&&simple(b),'parcel boundary');
}
