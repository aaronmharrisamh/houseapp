import {wallLine} from '../v001/house.js';

import {projection,extent,span} from './projection.js';
import {architecturalFaces} from './architecture.js';
import {roomUse,stairShapes} from '../v001/geometry.js';

const average=([a,b])=>(a+b)/2;
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

export function drawHouse(ctx,house,view,box,levelId,garage=false){
  const model=house.model,hero=view==='hero',plan=view==='plan';
  const entry=model.levels.find(l=>l.rooms.some(r=>r.id===model.entry))??model.levels[0];
  const selected=model.levels.find(l=>l.id===levelId)??entry;
  const levels=plan?[selected]:model.levels;
  const floors=levels.flatMap(l=>l.rooms.filter(r=>roomUse(r,house.property)!=='void').map(r=>({
    use:roomUse(r,house.property),rings:[r.poly,...r.floorHoles??[]].map(ring=>ring.map(([x,y])=>[x,y,l.z]))
  })));
  const points=levels.flatMap(l=>l.rooms.flatMap(r=>r.poly.map(p=>[...p,l.z])));
  for(const l of levels)for(const wall of l.walls){
    const [,a,b=a]=wall.z??[l.z,l.top];
    points.push([...wall.a,a],[...wall.b,b]);
  }
  const X=extent(points,0),Y=extent(points,1),Z=extent(points,2);
  const covers=plan?[]:architecturalFaces(house.groups??[],[X,Y,Z]);
  for(const {poly} of covers)points.push(...poly);
  const yaw=hero?(span(Y)>span(X)*1.2 ? .87 : .57):view==='side'?Math.PI/2:0;
  const elevation=hero ? .39 : plan?Math.PI/2:0;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const {screen,project,width}=projection(points,box,yaw,elevation,hero);
  ctx.save();
  ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip();
  ctx.lineJoin='round';ctx.lineCap='round';
  const ink=ctx.createLinearGradient(box.x+(box.w-width)/2,box.y,box.x+(box.w+width)/2,box.y+box.h*.45);
  ink.addColorStop(0,'#50f9c1');ink.addColorStop(.44,'#83f6ff');
  ink.addColorStop(.68,'#4fcdff');ink.addColorStop(1,'#bcacff');
  function stroke(poly,width=1,opacity=1,color=hero?ink:'#90e5ff',fill){
    ctx.beginPath();
    ctx.moveTo(...screen(poly[0]));
    for(let i=1;i<poly.length;i++)ctx.lineTo(...screen(poly[i]));
    if(poly.length>2)ctx.closePath();
    if(fill){ctx.globalAlpha=1;ctx.fillStyle=fill;ctx.fill();}
    ctx.globalAlpha=opacity;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  const faces=[];
  function layer(poly,draw){
    const depth=poly.reduce((n,p)=>n+project(p)[2],0)/poly.length;
    faces.push({depth,draw});
  }
  if(hero||plan||!entry.walls.length)for(const {rings,use} of floors){
    ctx.beginPath();
    for(const ring of rings){
      ctx.moveTo(...screen(ring[0]));
      for(const p of ring.slice(1))ctx.lineTo(...screen(p));
      ctx.closePath();
    }
    ctx.globalAlpha=1;
    ctx.fillStyle=!plan?'rgba(66,170,248,.085)':garage&&use==='garage'?'rgba(102,252,202,.72)':
      !garage&&use==='living'?'rgba(66,170,248,.28)':'rgba(0,8,30,.38)';
    ctx.fill('evenodd');
    ctx.globalAlpha=plan?.6:.4;
    ctx.strokeStyle=plan?'#90e5ff':ink;
    ctx.lineWidth=plan?1.25:.9;
    ctx.stroke();
  }
  if(plan&&!garage)for(const stair of stairShapes(model)){
    const {low,high,poly,n,at}=stair;
    if(low>selected.z+.01||high<selected.z-.01)continue;
    const on=p=>[...p,selected.z];
    stroke(poly.map(on),1,.95,'#67f9bf','rgba(7,69,81,.85)');
    if(at)for(let i=1;i<n;i+=2)stroke([on(at(i,0)),on(at(i,1))],.9,.86,'#67f9bf');
  }
  for(const l of levels)for(const w of l.walls){
    const line=wallLine(w),[nx,ny]=line.normal;
    const at=(d,h)=>[...line.at(d),l.z+h];
    if(plan){
      let start=0;
      for(const o of line.openings.slice().sort((a,b)=>a.from-b.from)){
        if(o.from>start)stroke([at(start,0),at(o.from,0)],w.ext?2.0:1.3,garage?.48:.96);
        if(o.k==='window')stroke([at(o.from,0),at(o.to,0)],.8,.9,'#59ddf2');
        start=Math.max(start,o.to);
      }
      if(start<line.length)stroke([at(start,0),at(line.length,0)],w.ext?2.0:1.3,garage?.48:.96);
      continue;
    }
    const shell=w.ext??!l.walls.some(t=>t.ext);
    const outer=w.outer??(nx*((w.a[0]+w.b[0])/2-average(X))+ny*((w.a[1]+w.b[1])/2-average(Y))>=0?1:-1);
    const facing=(s*nx-c*ny)*outer;
    if(!hero&&(!shell||facing<.1))continue;
    const [bottom,topA,topB=topA]=w.z??[l.z,w.kind==='rail'?l.z+3:l.top];
    const quad=(x,y,b,h)=>[at(x,b),at(y,b),at(y,h),at(x,h)];
    const wall=[[...w.a,bottom],[...w.b,bottom],[...w.b,topB],[...w.a,topA]];
    const front=shell&&facing>.05;
    layer(wall,()=>{
      if(!front){stroke(wall,.95,shell ? .37 : .15);return;}
      const low=l.z<entry.z-.1;
      const alpha=low ? .49 : 1;
      const fill=low?'rgba(8,42,80,.55)':Math.abs(ny)>.7?'rgba(8,64,94,.86)':'rgba(24,45,96,.89)';
      stroke(wall,hero?1.7:1.2,alpha,undefined,fill);
      if(hero&&topA===topB&&topA>=l.z+l.ceiling)stroke([at(0,l.ceiling-.1),at(line.length,l.ceiling-.1)],.85,.68*alpha);
      for(const o of line.openings){
        const {from,to,sill,head}=o;
        const glass=o.k==='window';
        stroke(quad(from,to,sill,head),hero?1.22:.92,alpha,undefined,glass?'rgba(93,218,255,.19)':'rgba(0,17,51,.86)');
        if(!hero)continue;
        if(glass){
          const n=o.style==='triple'?3:to-from>2?2:1;
          for(let i=1;i<n;i++){
            const x=from+(to-from)*i/n;
            stroke([at(x,sill),at(x,head)],1,.88*alpha);
          }
          const middle=(head+sill)/2;
          stroke([at(from,middle),at(to,middle)],.9,.82*alpha);
          stroke([at(from-.12,sill-.15),at(to+.12,sill-.15)],1,.9*alpha,'#d8fbff');
        }else if(o.k==='door'&&to-from>1.2&&head-sill>2){
          stroke(quad(from+.35,to-.35,sill+.55,head-.5),.85,.78*alpha);
        }
      }
    });
  }
  for(const {poly,kind} of covers){
    if(!hero&&kind==='detail')continue;
    layer(poly,()=>{
      const roof=kind==='roof'||kind==='mesh';
      const detail=kind==='detail';
      stroke(poly,detail?.95:hero?1.58:1.22,detail?.78:.97,undefined,
        poly.length===2?null:roof?'rgba(14,57,100,.89)':'rgba(10,53,90,.86)');
      if(!hero||poly.length!==4||(!roof&&kind!=='door'))return;
      const [a,b,c,d]=poly;
      const count=roof?7:4;
      for(let j=1;j<count;j++){
        const t=j/count;
        const p=roof?[mix(a,b,t),mix(d,c,t)]:[mix(a,d,t),mix(b,c,t)];
        stroke(p,.85,.46);
      }
    });
  }
  faces.sort((a,b)=>b.depth-a.depth);
  for(const f of faces)f.draw();
  ctx.restore();
}
