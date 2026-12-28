// Capture drawings as data, using the same transforms as the V001 viewer.
import { Kit } from '../v001/kit.js';
import { feet, bounds, validId } from './shell.js';
import { fitted } from './fitted.js';
import { furnish } from './furnish.js';
import { outdoor, treeItem, treeSize } from './outdoor.js';
import library from '../build/library.json' with {type:'json'};
export { library };

export const catalog = { ...fitted, ...furnish, ...outdoor,
  library:{kind:'furniture',description:'Choose a model and optional exact style from library.json. Use its measured size and local origin. An older viewer displays a simpler shape.',
    draw:drawFallback},
  custom:{size:[1,1,1],kind:'fixed',description:'Local V001 [operation,material,arguments] triples. Add optional obstacle ranges in blocks.',
    draw(k,s) {
      if(!Array.isArray(s.parts) || !s.parts.length || s.parts.length>60000) throw Error('Supply 1 to 60000 custom parts.');
      for(const tuple of s.parts) {
        if(!Array.isArray(tuple) || tuple.length!==3 || !Array.isArray(tuple[2])) throw Error('Use [operation,material,arguments].');
        // The shared V001 validator checks each operation before the drawing kit can run.
        k.record(...tuple);
      }
      for(const block of s.blocks??[]) {
        if(!Array.isArray(block) || block.length!==3 || !block.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]<p[1]))
          throw Error('Use three increasing ranges for an obstacle.');
        k.block(...block);
      }
    }},
  trim:{size:[6,.1,.45],kind:'fixed',description:'Stepped trim. The back faces +y.',
    draw(k,s,w,d,h) {
      for(const [f,a,b] of [[1,0,.72],[.76,.72,.88],[.48,.88,1]])
        k.box(s.finish??'trim',[-w/2,w/2],[d*(.5-f),d/2],[a*h,b*h]);
    }}
};
export const describeItems=()=>Object.fromEntries(Object.entries(catalog).map(([key,{draw,...options}])=>[key,options]));
class Recorder extends Kit {
  shapes=[];
  record(op,material,args) {
    const m=this.matrix.elements;
    this.shapes.push([op,material,args,m.every((n,i)=>n===(i%5===0?1:0))?null:m.slice()]);
    if (this.shapes.length>60000) throw Error('Too many shapes in an item.');
  }
}
for(const name of ['box','post','ball','turned','bar','tube','flat','solid','profile','panel','picture','mat','strip'])
  Recorder.prototype[name]=function(material,...args){ this.record(name,material,args); };

function transform([x,y,z],turn,[a,b,c=0]) {
  const angle=turn*Math.PI/180, cos=Math.cos(angle), sin=Math.sin(angle);
  return [x+a*cos-b*sin,y+a*sin+b*cos,z+c];
}

// A V001 viewer can draw these parts without the optional high-detail catalog.
// Its shapes are centered on the measured box, while the group's origin and
// walking obstacles stay in the detailed model's original coordinate system.
function drawFallback(k,s,w,d,h) {
  const {box:{x,y,z},group,styles,on}=library[s.model], model=s.model;
  const style=s.style??styles[0];
  const finish=({Sage:'teal',Navy:'navy',Blue:'blue',Rose:'rose',White:'white',Black:'black',Ivory:'ivory',
    Oak:'oak',Walnut:'walnut',Mahogany:'mahogany',Cherry:'cherry',Gold:'gilt',Brass:'brass',Silver:'silver',
    Cream:'cream','Brown leather':'leather','Tan leather':'tan','Black leather':'black'})[style];
  const shape=({
    Beds:'bed',Storage:/shelf|bookcase/.test(model)?'shelves':'closet',Tables:'table',Lamps:'lamp',
    Seating:/dining-chair|oval-chair/.test(model)?'chair':'sofa',Rugs:'rug',Plants:'shrub'
  })[group] ?? (/-chair$/.test(model)?'chair':/-sofa$|settee/.test(model)?'sofa':
    /-table$|desk$|secretary/.test(model)?'table':/picture/.test(model)?'picture':({
      'double-vanity':'vanity','modern-toilet':'toilet','clawfoot-tub':'bathtub','stone-shower':'shower',
      'nursery-shelf':'shelves','yoga-mat':'rug','table-tennis':'table',crib:'bed'
    })[model]);
  k.at((x[0]+x[1])/2,(y[0]+y[1])/2,z[0],0,()=>{
    if(shape) catalog[shape].draw(k,{finish},w,d,h);
    else if(/vase|jar|mug|planter/.test(model))
      k.turned(finish??'porcelain',0,0,0,[[w*.24,0],[w*.5,h*.44],[w*.24,h*.85],[w*.27,h]],20);
    else {
      const screen=/tv$|monitor|imac|thinkpad/.test(model), mirror=/mirror/.test(model);
      const surface=group==='Curtains'?'drape':on==='wall'?'paper':group==='Kitchen'?'steel':'walnut';
      k.box(finish??surface,[-w/2,w/2],[-d/2,d/2],[0,h],Math.min(w,d,h)*.04);
      if(screen||mirror) k.picture(screen?'blackGlass':'mirror',[-w*.46,w*.46],-d*.501,[h*.05,h*.95]);
    }
  });
}

function position(s,rooms,byId,depth,thickness,entry) {
  const {room,level}=rooms.get(s.room)??{};
  if (s.room && !room) throw Error('Unknown room '+s.room);
  if (s.at && (s.side || s.attach) || s.side && s.attach) throw Error('Choose one of at, side or attach.');
  let origin=[0,0,level?.z??0], angle=0;
  if(s.attach) {
    const base=byId.get(s.attach);
    if(!base) throw Error('Put the anchor '+s.attach+' before this item.');
    origin=base.at;
    angle=base.turn;
  } else if (s.side || (room && !s.at)) {
    if(!room) throw Error('Give a room with the side.');
    const [x,y,u,v]=bounds(room.poly);
    let back=depth/2;
    if(entry) {
      const {x,y}=entry.box;
      back=Math.max(...x.flatMap(a=>y.map(b=>transform([0,0,0],s.turn??0,[a,b])[1])));
    }
    const inset=thickness/2 + back + .008;
    switch(s.side) {
      case 'front': origin=[(x+u)/2,y+inset,level.z]; angle=180; break;
      case 'back': origin=[(x+u)/2,v-inset,level.z]; break;
      case 'right': origin=[u-inset,(y+v)/2,level.z]; angle=-90; break;
      case 'left': origin=[x+inset,(y+v)/2,level.z]; angle=90; break;
      case undefined: origin=[(x+u)/2,(y+v)/2,level.z]; break;
      default: throw Error('Unknown wall side '+s.side);
    }
    if(entry?.on==='ceiling') origin[2]+=room.ceilingHeight??level.ceiling;
    if(entry?.on==='wall' && entry.box.z[0]<0 && !s.offset) origin[2]+=5;
  } else if(s.at) {
    if(!Array.isArray(s.at) || ![2,3].includes(s.at.length)) throw Error('Give at as [x,y] or [x,y,z].');
    const [x,y,z=0]=s.at.map(feet);
    origin=[x,y,origin[2]+z];
  } else throw Error('Give a room, an anchor or a position.');
  if(s.offset && (!Array.isArray(s.offset) || s.offset.length!==3)) throw Error('Give offset as [x,y,z].');
  if(!Number.isFinite(s.turn??0)) throw Error('Give turn in degrees.');
  return {at:transform(origin,angle,(s.offset??[0,0,0]).map(feet)),turn:angle+(s.turn??0)};
}

export function addItems(data, items=[]) {
  if(!Array.isArray(items) || items.length>512) throw Error('Use up to 512 items.');
  const {model}=data, rooms=new Map(), byId=new Map();
  for(const level of model.levels) for(const room of level.rooms) rooms.set(room.id,{room,level});
  let count=0;
  for(const [i,s] of items.entries()) {
    try {
      if (!validId(s.id) || rooms.has(s.id) || byId.has(s.id)) throw Error('Give the item a unique lower-case ID.');
      if(!Object.hasOwn(catalog,s.kind)) throw Error('Unknown kind '+s.kind+'. See the catalog.');
      const type=catalog[s.kind];
      if(s.lit!==undefined && (s.kind!=='fireplace'||typeof s.lit!=='boolean')) throw Error('Use lit: true or false only for a fireplace.');
      let entry,design;
      if(s.kind==='library') {
        if(typeof s.model!=='string'||!Object.hasOwn(library,s.model)) throw Error('Unknown library model '+s.model+'. See library.json.');
        entry=library[s.model];
        if(s.size!==undefined) throw Error('Library models have a fixed size. Remove size.');
        const style=s.style===undefined?entry.styles[0]:s.style;
        if(!entry.styles.includes(style)) throw Error('Unknown style for '+s.model+'. Choose '+entry.styles.join(', ')+'.');
        design={model:s.model,style};
      }
      if(s.size && (!Array.isArray(s.size)||s.size.length!==3)) throw Error('Use [width,depth,height].');
      const size=entry?['x','y','z'].map(a=>entry.box[a][1]-entry.box[a][0]):(s.size??treeSize(s)??type.size).map(feet);
      if(s.kind==='kitchen' && s.units) {
        if(!Array.isArray(s.units)||!s.units.length||s.units.length>64 || s.units.some(u=>!Number.isFinite(u.width)||u.width<=0))
          throw Error('Give each kitchen unit a width in inches.');
        size[0]=s.units.reduce((total,u)=>total+u.width/12,0);
      }
      if(size.some(n=>n<=0 || n>400)) throw Error('Use positive sizes up to 400 feet.');
      const {at,turn}=position(s,rooms,byId,size[1],model.wallThickness,entry);
      const k=new Recorder();
      const tree=treeItem(s,at,size);
      if(!tree) k.at(...at,turn,()=>type.draw(k,s,...size));
      if ((count+=k.shapes.length)>80000) throw Error('The house exceeds 80000 parts.');
      const group={name:s.id,kind:s.kind==='custom'&&s.movable?'furniture':type.kind,at,turn,parts:k.shapes,blocks:k.blocks,...tree};
      if(s.lit) group.hearth={at,turn,size};
      if(entry) {
        group.design=design;
        const point=p=>transform(at,turn,p).slice(0,2);
        group.blocks=entry.blocks.map(({a,b,z0,z1,r})=>({a:point(a),b:point(b),z0:z0+at[2],z1:z1+at[2],r}));
      }
      byId.set(s.id,group);
      data.groups.push(group);
      if(['deck','porch'].includes(s.kind)) {
        const [w,d,h]=size;
        const poly=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y])=>transform(at,turn,[x/2,y/2]).slice(0,2));
        model.outside.push({id:s.id,name:s.id,poly,z:at[2]+(s.kind==='deck'?h:0)});
      }
    } catch(e) { throw Error((s?.id??'items['+i+']')+': '+e.message); }
  }
  return data;
}
