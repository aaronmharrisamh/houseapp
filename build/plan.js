import { inside, wallLine } from '../v001/house.js';

const ink = '#1b5345', ivory = '#f9f8f3';
function bounds(points) {
  let x=Infinity, y=Infinity, u=-Infinity, v=-Infinity;
  for (const [a,b] of points) {
    x=Math.min(x,a); y=Math.min(y,b); u=Math.max(u,a); v=Math.max(v,b);
  }
  return [x,y,u,v];
}

// Pick a clear horizontal span. A polygon's center can be in another room or over the stairs.
function labelBox(room, stairs) {
  const [x,y,u,v]=bounds(room.poly);
  const holes=[...room.floorHoles??[],...stairs];
  let best, score=0;
  for(const f of [.5,.4,.6,.3,.7,.2,.8]) {
    const cy=y+f*(v-y), cuts=[];
    for(const poly of [room.poly,...holes]) for(let i=0;i<poly.length;i++) {
      const [a,b]=poly[i], [c,d]=poly[(i+1)%poly.length];
      if((b>cy)!==(d>cy)) cuts.push(a+(cy-b)*(c-a)/(d-b));
    }
    cuts.sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i++) {
      const cx=(cuts[i-1]+cuts[i])/2, width=cuts[i]-cuts[i-1];
      const value=width*(1-Math.abs(.5-f));
      if(value<=score || cx<x || cx>u || !inside(room.poly,cx,cy) || holes.some(p=>inside(p,cx,cy))) continue;
      score=value;
      best=[cx,cy,width,2*Math.min(cy-y,v-cy)];
    }
  }
  return best;
}

export function drawPlan(canvas,data,levelId,activeRoom,onSelect,markers=[]) {
  const model=data.model, level=model.levels.find(l=>l.id===levelId)??model.levels[0];
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if(!w || !h) return;
  const dpr=window.devicePixelRatio||1;
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  const g=canvas.getContext('2d');
  g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  g.fillStyle=ivory;
  g.fillRect(0,0,w,h);
  const [x,y,u,v]=bounds([...level.rooms.flatMap(r=>r.poly),...level.walls.flatMap(a=>[a.a,a.b])]);
  const pad=Math.min(w*.06,h*.07,28), footer=h>220 && w>200 ? 22 : 0;
  const scale=Math.min((w-pad*2)/Math.max(1,u-x),(h-pad*2-footer)/Math.max(1,v-y));
  const ox=(w-(u+x)*scale)/2, oy=(h-footer+(y+v)*scale)/2;
  const project=([a,b])=>[ox+a*scale,oy-b*scale];
  const wall=Math.max(2.4,model.wallThickness*scale);
  function path(points) {
    g.beginPath();
    g.moveTo(...project(points[0]));
    for(let i=1;i<points.length;i++) g.lineTo(...project(points[i]));
  }
  function line(points,color=ink,width=1) {
    path(points);
    g.strokeStyle=color; g.lineWidth=width; g.stroke();
  }
  function fill(poly,color) {
    path(poly); g.closePath(); g.fillStyle=color; g.fill();
  }
  for(const room of level.rooms) {
    fill(room.poly,room.id===activeRoom?'#cde2d1':room.closed?'#e5e4db':room.floor==='tile'?'#edf2f1':'#fffef9');
    g.strokeStyle='#bfcfc4'; g.lineWidth=1; g.stroke();
    for(const cut of room.floorHoles??[]) fill(cut,ivory);
  }

  const stairs=[];
  for(const stair of model.stairs) {
    const first=stair.parts[0].z, last=stair.parts.at(-1);
    const end=last.z+stair.rise*(last.risers??0);
    if(level.z<Math.min(first,end)-.01 || level.z>Math.max(first,end)+.01) continue;
    for(const p of stair.parts) {
      const alongX=p.dir?.[1]==='x', sign=p.dir?.[0]==='-'?-1:1;
      const [a,b]=p.x??p.y, n=p.risers-1;
      const at=(i,t)=> {
        const axis=p.from+sign*i*p.tread, across=a+t*(b-a);
        return alongX?[axis,across]:[across,axis];
      };
      const poly=p.landing?[[p.x[0],p.y[0]],[p.x[1],p.y[0]],[p.x[1],p.y[1]],[p.x[0],p.y[1]]]:
        [at(0,0),at(0,1),at(n,1),at(n,0)];
      stairs.push(poly);
      fill(poly,'#ebe6d8');
      line([...poly,poly[0]],'#8c9c8c');
      if(p.landing) continue;
      for(let j=1;j<n;j++) line([at(j,0),at(j,1)],'#adb5a7');
      const tip=stair.rise>0?.82:.18, base=1-tip, wing=tip*.85+base*.15;
      line([at(base*n,.5),at(tip*n,.5),at(wing*n,.32)],ink,1.4);
      line([at(tip*n,.5),at(wing*n,.68)],ink,1.4);
    }
  }

  for(const edge of level.walls) {
    const {length,at,openings,normal}=wallLine(edge);
    const width=edge.kind?wall*.55:wall;
    let cursor=0;
    for(const o of openings.filter(o=>o.sill<6).sort((a,b)=>a.from-b.from)) {
      if(o.from>cursor) line([at(cursor),at(o.from)],ink,width);
      cursor=Math.max(cursor,o.to);
      if(o.k==='window') {
        const span=[at(o.from),at(o.to)];
        line(span,'#578c83',width);
        line(span,'#e3f3f1',Math.max(1,width*.6));
      }
      if(o.k!=='door') continue;
      const swing=(o.into==='+y'||o.into==='-x')?1:-1;
      const leaves=o.leaves===2?[1,-1]:[o.hinge==='hi'?-1:1];
      for(const dir of leaves) {
        const hinge=dir===1?o.from:o.to, r=(o.to-o.from)/leaves.length;
        const arc=Array.from({length:13},(_,i)=>{
          const theta=Math.PI*i/24, pt=at(hinge+dir*r*Math.cos(theta));
          return pt.map((p,j)=>p+swing*r*normal[j]*Math.sin(theta));
        });
        line(arc,'#a4b5a9');
        line([at(hinge),arc.at(-1)],'#53786b',1.5);
      }
    }
    if(cursor<length) line([at(cursor),at(length)],ink,width);
  }

  g.textAlign='center';
  g.textBaseline='middle';
  for(const room of level.rooms) {
    const box=labelBox(room,stairs);
    if(!box) continue;
    const [cx,cy,width,height]=box, [px,py]=project([cx,cy]);
    const available=width*scale-wall-6;
    if(available<12 || height*scale<12) continue;
    const selected=room.id===activeRoom;
    const font=Math.min(15,Math.max(10,Math.round(w/36)),height*scale*.46);
    g.font=(selected?'700 ':'550 ')+font+'px system-ui, sans-serif';
    g.fillStyle=selected?ink:'#40594f';
    const title=room.name;
    // Leave space for the selected door and the point markers on small plans.
    const widthPx=Math.min(g.measureText(title).width,available);
    const fits=y=>markers.every(p=>{
      const [mx,my]=project(p);
      return Math.abs(px-mx)>widthPx/2+11 || Math.abs(y-my)>font+10;
    });
    const labelY=[py,py-font-16,py+font+16].find(y=>Math.abs(y-py)+font/2<height*scale/2 && fits(y));
    if(labelY===undefined)continue;
    if(g.measureText(title).width>available && title.includes(' ') && height*scale>font*3) {
      const parts=title.split(' '), i=Math.ceil(parts.length/2);
      g.fillText(parts.slice(0,i).join(' '),px,labelY-font*.58,available);
      g.fillText(parts.slice(i).join(' '),px,labelY+font*.58,available);
    } else g.fillText(title,px,labelY,available);
  }
  if(footer) {
    const units=[100,50,20,10,5,2,1].find(n=>n*scale<w*.23);
    if(units) {
      const end=pad+units*scale;
      g.fillStyle='#536d63'; g.font='11px system-ui, sans-serif'; g.textAlign='left';
      g.fillRect(pad,h-16,units*scale,1);
      for(const a of [pad,end]) g.fillRect(a,h-20,1,5);
      g.fillText(units+' ft',end+7,h-17);
    }
  }

  const unproject=event=>{
    const rect=canvas.getBoundingClientRect();
    const a=((event.clientX-rect.left)*w/rect.width-ox)/scale;
    const b=(oy-(event.clientY-rect.top)*h/rect.height)/scale;
    return [a,b];
  };
  const hit=event=>{
    const [a,b]=unproject(event);
    return level.rooms.find(r=>inside(r.poly,a,b) && !r.floorHoles?.some(p=>inside(p,a,b)));
  };
  canvas.onpointermove=e=>{ canvas.style.cursor=hit(e)?'pointer':''; };
  canvas.onclick=e=>{ const room=hit(e); if(room) onSelect?.(room.id); };
  return {g,project,unproject};
}
