import {wallLine} from '../v001/house.js';

function extent(points,axis){
  let lo=Infinity,hi=-Infinity;
  for(const p of points){lo=Math.min(lo,p[axis]);hi=Math.max(hi,p[axis]);}
  return [lo,hi];
}
const average=([a,b])=>(a+b)/2;
const span=([a,b])=>b-a;
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// A gable is a V001 extrusion in local XZ. Take the outer silhouette of
// the shingle profile and apply the same column-major transform as the kit.
function roofs(groups,x,y,z){
  const result=[];
  for(const group of groups){
    if(/neighbo|outside-far/.test(group.name))continue;
    for(const [shape,material,args,m] of group.parts){
      if(shape!=='profile'||!(/shingle|roof/i.test(material)||/roof|gable/i.test(group.name)))continue;
      const [poly,depth]=args;
      if(poly.length<3||span(depth)<1)continue;
      const top=poly.reduce((u,v)=>u[1]>v[1]?u:v);
      const [left,right]=extent(poly,0);
      const edge=x=>poly.filter(p=>p[0]===x).reduce((u,v)=>u[1]>v[1]?u:v);
      if(top[0]===left||top[0]===right||right-left<1)continue;
      const ends=depth.map(d=>[edge(left),top,edge(right)].map(([u,v])=>
        m?[0,1,2].map(i=>m[i]*u+m[4+i]*d+m[8+i]*v+m[12+i]):[u,d,v]));
      if(ends.flat().every(([a,b,c])=>a>x[0]-10&&a<x[1]+10&&b>y[0]-10&&b<y[1]+10&&c>z[0]&&c<z[1]+30))
        result.push(ends);
      if(result.length>=100)return result;
    }
  }
  return result;
}

export function drawHouse(ctx,house,view,box){
  const model=house.model,hero=view==='hero',plan=view==='plan';
  const entry=model.levels.find(l=>l.rooms.some(r=>r.id===model.entry))??model.levels[0];
  const levels=plan?[entry]:model.levels;
  const floors=levels.flatMap(l=>l.rooms.map(r=>r.poly.map(([x,y])=>[x,y,l.z])));
  const points=floors.flat();
  for(const l of levels)for(const wall of l.walls){
    const [,a,b=a]=wall.z??[l.z,l.top];
    points.push([...wall.a,a],[...wall.b,b]);
  }
  const X=extent(points,0),Y=extent(points,1),Z=extent(points,2);
  const covers=plan?[]:roofs(house.groups??[],X,Y,Z);
  for(const ends of covers)points.push(...ends.flat());
  const yaw=hero?(span(Y)>span(X)*1.2 ? .87 : .57):view==='side'?Math.PI/2:0;
  const elevation=hero ? .39 : plan?Math.PI/2:0;
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(elevation),v=Math.sin(elevation);
  const distance=2.1*Math.hypot(span(X),span(Y),span(Z))+1;
  const project=([x,y,z])=>{
    x-=average(X);y-=average(Y);z-=average(Z);
    const back=c*y-s*x,depth=back*u-z*v;
    const k=hero?distance/(distance+depth):1;
    return [(c*x+s*y)*k,(-z*u-back*v)*k,depth];
  };
  const fit=points.map(project),a=extent(fit,0),b=extent(fit,1);
  const scale=Math.min((box.w-5)/Math.max(.01,span(a)),(box.h-5)/Math.max(.01,span(b)));
  const screen=p=>{
    const [x,y]=project(p);
    return [box.x+box.w/2+(x-average(a))*scale,box.y+box.h/2+(y-average(b))*scale];
  };
  ctx.save();
  ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip();
  ctx.lineJoin='round';ctx.lineCap='round';
  const ink=ctx.createLinearGradient(box.x+(box.w-span(a)*scale)/2,box.y,box.x+(box.w+span(a)*scale)/2,box.y+box.h*.45);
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
  if(hero||plan||!entry.walls.length)for(const poly of floors){
    stroke(poly,plan?1.25:.9,plan ? .55 : .45,undefined,'rgba(66,170,248,.085)');
  }
  for(const l of levels)for(const w of l.walls){
    const line=wallLine(w),[nx,ny]=line.normal;
    const at=(d,h)=>[...line.at(d),l.z+h];
    if(plan){
      let start=0;
      for(const o of line.openings.slice().sort((a,b)=>a.from-b.from)){
        if(o.from>start)stroke([at(start,0),at(o.from,0)],w.ext?2.0:1.3,.96);
        if(o.k==='window')stroke([at(o.from,0),at(o.to,0)],.8,.9,'#59ddf2');
        start=Math.max(start,o.to);
      }
      if(start<line.length)stroke([at(start,0),at(line.length,0)],w.ext?2.0:1.3,.96);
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
  for(const [near,far] of covers){
    for(const end of [near,far])layer(end,()=>stroke(end,1.25,.9,undefined,'rgba(16,64,99,.75)'));
    for(let i=0;i<2;i++){
      const face=[near[i],near[i+1],far[i+1],far[i]];
      layer(face,()=>{
        stroke(face,hero?1.8:1.35,1,undefined,'rgba(14,57,100,.86)');
        if(!hero)return;
        for(let j=1;j<7;j++){
          const t=j/7;
          stroke([mix(near[i],near[i+1],t),mix(far[i],far[i+1],t)],.85,.42);
        }
        stroke([near[1],far[1]],1.35,.94,'#d4fbff');
      });
    }
  }
  faces.sort((a,b)=>b.depth-a.depth);
  for(const f of faces)f.draw();
  ctx.restore();
}
