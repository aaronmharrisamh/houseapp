import {materialize,stripInstances} from './furniture.js';
import {addItems} from '../layout/items.js';
import {validateHouse} from '../v001/package.js';
import {stockCatalog} from './catalog.js';
import {FOOT} from '../v001/kit.js';

// Uncatalogued local objects are captured as inert V001 triangles. Pack
// authors should prefer F001 for reusable edits, lights, doors and drawers.
function capture(data,item,name){
  const {turn,at}=item, angle=turn*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const matrix=[c,s,0,0,-s||0,c,0,0,0,0,1,0,...at,1];
  const round=n=>Math.round(n*100000)/100000;
  const parts=item.shape.meshes.map(({geometry,material})=>{
    const {position:q,normal:v,uv:t}=geometry.attributes;
    const count=geometry.index?.count??q.count;
    if(count>300000||!v)throw Error('Simplify '+item.kind.id+' to share its mesh.');
    const p=[],n=[],uv=[];
    for(let i=0;i<count;i++){
      const j=geometry.index?.getX(i)??i;
      p.push(round(q.getX(j)/FOOT),round(-q.getZ(j)/FOOT),round(q.getY(j)/FOOT));
      n.push(round(v.getX(j)),round(-v.getZ(j)),round(v.getY(j)));
      uv.push(round(t?.getX(j)??0),round(t?.getY(j)??0));
    }
    const color=material.color?.getHex()??0x887766,key='obj'+color.toString(16);
    (data.model.palette??={})[key]=color;
    return ['mesh',key,[p,n,uv,false],matrix];
  });
  const blocks=item.blocks.map(({a,b,z0,z1,r})=>({a,b,z0,z1,r}));
  data.groups.push({name,kind:'furniture',parts,blocks,at,turn,customMesh:true});
}

export async function currentHouse(tour,entry){
  const data=structuredClone(entry.data);
  data.settings={...data.settings,furnished:tour.furnished()};
  // A moved original now has a live replacement or a slot in the hotbar.
  const removed = new Set(tour.packageFurniture?.filter(p=>p.removed).map(p=>p.name));
  if(removed.size)data.groups=data.groups.filter(g=>!removed.has(g.name));
  const pack=data.furnishings;
  const changedPack=pack && (pack.placements.some(p=>removed.has('pack-'+p.id)) ||
    tour.items?.list.some(item=>!item.preview && item.kind.placement));
  if(changedPack)pack.placements=pack.placements.filter(p=>!removed.has('pack-'+p.id));
  if(tour.items?.list.some(i=>!i.preview)){
    const used=new Set(data.groups.map(g=>g.name));
    let next=0;
    const catalog=await stockCatalog();
    const specs=tour.items.specs(),items=tour.items.list.filter(i=>!i.preview);
    for(const [i,spec] of specs.entries()){
      while(used.has('live-'+next))next++;
      const id='live-'+next++,stock=catalog.find(r=>r.id===spec.kind);
      if(items[i].kind?.packageGroup){
        const group=items[i].kind.packageGroup(items[i]);
        const original=items[i].kind.placement;
        if(original){
          let key=original.id;
          while(used.has('pack-'+key))key='copy-'+next++;
          pack.placements.push({...original,id:key,at:group.at,turn:group.turn});
          used.add('pack-'+key);
          continue;
        }
        if(used.has(group.name))group.name=id;
        used.add(group.name);
        data.groups.push(group);
        continue;
      }
      if(!stock){capture(data,items[i],id);continue;}
      const style=stock.styles.includes(spec.style)?spec.style:stock.styles[0];
      addItems(data,[{id,kind:'library',model:spec.kind,style,at:spec.at,turn:spec.turn}]);
      const g=data.groups.at(-1);
      g.stockHash=stock.hash;
      if(spec.more)g.design.more=structuredClone(spec.more);
      if(items[i].blocks?.length)g.blocks=items[i].blocks.map(({a,b,z0,z1,r})=>({a,b,z0,z1,r}));
    }
    if(tour.house?.tour?.length)data.tour=structuredClone(tour.house.tour);
  }
  for(const level of data.model.levels)for(const r of level.rooms){
    const chosen=tour.rooms?.chosen?.[r.id];
    if(!chosen) continue;
    for(const [part,key] of [['floor','floor'],['wall','wallMaterial'],['ceiling','ceilingMaterial']]){
      const value=chosen[part];
      if(value)r[key]=tour.rooms.exportFinish(value,data.model.palette??={});
    }
  }
  if(data.studio && (changedPack || removed.size || data.groups.length!==entry.data.groups.length ||
    JSON.stringify(data.model)!==JSON.stringify(entry.data.model)))delete data.studio;
  if(changedPack) return materialize(stripInstances(data));
  return validateHouse(data);
}
