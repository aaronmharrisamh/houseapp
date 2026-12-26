import {resolvePack} from './pack.js';
import {digest} from './hash.js';
import {stockCatalog,findSubstitute} from './catalog.js';
import {addItems} from '../layout/items.js';
import {validateHouse} from '../v001/package.js';

const id=/^[a-z][a-z0-9-]{0,47}$/, hash=/^[a-f0-9]{64}$/;
const xyz=(v,min,max)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&n>=min&&n<=max);
function check(v){if(!v) throw Error('Check the F001 furniture references and placements.');}
const key=p=>'pack-'+p.id;
export async function furnishHouse(data,pack,instances) {
  const records=await resolvePack(pack);
  check(Array.isArray(instances)&&instances.length<=256);
  const placements=instances.map(({id,item,at,turn=0})=>{
    const record=records.find(r=>r.id===item);
    check(record&&!data.groups.some(g=>g.name===key({id})));
    const {hash,category,mount,size}=record;
    return {id,hash,category,mount,size,at,turn};
  });
  check(!data.furnishings);
  return materialize({...data,furnishings:{version:'F001',requires:await digest(pack),placements,pack}});
}

// Keep portable parts in a saved .house.gz. Only the PNG transport elides them.
export function stripInstances(data) {
  const f=data.furnishings;
  if(!f)return data;
  check(f.version==='F001'&&typeof f.requires==='string'&&hash.test(f.requires)&&
    Array.isArray(f.placements)&&f.placements.length<=256);
  const names=new Set();
  for(const p of f.placements){
    check(typeof p.id==='string'&&id.test(p.id)&&typeof p.hash==='string'&&hash.test(p.hash)&&
      typeof p.category==='string'&&id.test(p.category)&&['floor','wall','ceiling','table'].includes(p.mount)&&
      xyz(p.at,-9500,9500)&&xyz(p.size,.001,100)&&Number.isFinite(p.turn)&&Math.abs(p.turn)<=3600);
    check(!names.has(key(p)));names.add(key(p));
  }
  return {...data,groups:data.groups.filter(g=>!names.has(g.name)||g.packItem!==true)};
}

const range=(n,s)=>[n-s/2,n+s/2];
function world(p,[x,y,z]) {
  const a=p.turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [p.at[0]+c*x-s*y,p.at[1]+s*x+c*y,p.at[2]+z];
}
function placeholder([w,d,h]){
  const edges=[];
  for(let i=0;i<3;i++)for(const sign of [-1,1])for(const end of [-1,1]){
    const size=[w,d,h], at=[0,0,h/2];
    for(const [axis,n] of [[(i+1)%3,sign],[(i+2)%3,end]]){
      const t=Math.min(.035,size[axis]/4);
      at[axis]+=n*(size[axis]-t)/2;
      size[axis]=t;
    }
    edges.push({at,size,color:'#f2ad47'});
  }
  return edges;
}
function draw(data,p,record) {
  const [w,d,h]=p.size,[x,y,z]=p.at,a=p.turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const matrix=[c,s,0,0,-s||0,c,0,0,0,0,1,0,x,y,z,1];
  const parts=(record?.boxes??placeholder(p.size)).map(b=>{
    const color=parseInt(b.color.slice(1),16);
    let mat='fp'+b.color.slice(1);
    while(Object.hasOwn(data.model.palette,mat)&&data.model.palette[mat]!==color)mat+='_';
    if(!record&&!Object.hasOwn(data.model.palette,mat))data.furnishings.previewMaterial=mat;
    data.model.palette[mat]=color;
    return ['box',mat,b.at.map((v,i)=>range(v,b.size[i])),matrix];
  });
  const r=Math.min(w,d)/2,point=n=>world(p,[n*(w/2-r),n*(d/2-r),0]).slice(0,2);
  const blocks=[{a:point(-1),b:point(1),z0:z,z1:z+h,r}];
  data.groups.push({kind:'furniture',name:key(p),packItem:true,at:p.at,turn:p.turn,parts,blocks,
    label:record?.name??'Missing furniture',status:record?'original':'missing'});
}

export async function materialize(source, incoming=source.furnishings?.pack) {
  if(!source.furnishings)return validateHouse(source);
  const data=structuredClone(stripInstances(source));
  const f=data.furnishings;
  if(incoming) {
    if(await digest(incoming)!==f.requires)throw Error('This furniture pack belongs to a different blueprint.');
    f.pack=structuredClone(incoming);
  }
  // The missing-item preview owns only its amber edge material. Drop that
  // transient swatch when the exact design arrives, unless it was pre-existing.
  if(incoming && f.previewMaterial){
    const key=f.previewMaterial;
    if(/^fpf2ad47_*$/.test(key)&&data.model.palette?.[key]===0xf2ad47&&
       !data.groups.some(g=>g.parts.some(part=>part[1]===key)))delete data.model.palette[key];
    delete f.previewMaterial;
  }
  const records=incoming?await resolvePack(incoming):[], stock=await stockCatalog();
  data.model.palette??={};
  let count=0,actions=0;
  for(const p of f.placements){
    const item=records.find(r=>r.hash===p.hash);
    if(incoming)check(item&&item.category===p.category&&item.mount===p.mount&&item.size.every((n,i)=>n===p.size[i]));
    if((actions+=item?.actions.length??0)>256)throw Error('Use at most 256 active controls in one house.');
    const match=!item&&findSubstitute(p,stock);
    if(!match) {
      check((count+=item?.boxes.length??12)<=60000);
      draw(data,p,item);
      continue;
    }
    const {x,y,z}=match.box, at=world(p,[-(x[0]+x[1])/2,-(y[0]+y[1])/2,-z[0]]);
    addItems(data,[{kind:'library',id:key(p),model:match.id,at,turn:p.turn}]);
    Object.assign(data.groups.at(-1),{packItem:true,status:'substitute',label:match.name,stockHash:match.hash});
  }
  return validateHouse(data);
}
