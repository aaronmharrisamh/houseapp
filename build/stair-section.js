import { inside } from '../v001/house.js';

// Intersect a surface and its holes with the vertical plane through the flight.
// Coordinates in this plane are distance from the first riser and world Z, in feet.
function spans(poly,holes,axis,center,start,end) {
  const across=1-axis, cuts=[start,end];
  for (const ring of [poly,...holes]) for (const [i,a] of ring.entries()) {
    const b=ring[(i+1)%ring.length];
    if ((a[across]>center)===(b[across]>center)) continue;
    const s=a[axis]+(b[axis]-a[axis])*(center-a[across])/(b[across]-a[across]);
    if (s>start && s<end) cuts.push(s);
  }
  cuts.sort((a,b)=>a-b);
  const result=[];
  for (let i=1;i<cuts.length;i++) {
    const a=cuts[i-1], b=cuts[i], mid=(a+b)/2;
    const point=axis?[center,mid]:[mid,center];
    if (b>a && inside(poly,...point) && !holes.some(h=>inside(h,...point))) result.push([a,b]);
  }
  return result;
}

export function stairSection(house,id,flight=0) {
  const stair=id==null?house.stairs[0]:house.stairs.find(s=>s.id===id);
  if (!stair) throw Error(id==null?'This house has no stairs.':'Unknown stair '+id);
  const part=stair.parts.filter(p=>!p.landing)[flight];
  if (!Number.isInteger(flight) || !part) throw Error('Unknown flight '+flight+' in stair '+stair.id);
  const {from,dir,risers,tread,z}=part, {rise}=stair;
  const axis=dir[1]==='x'?0:1, sign=dir[0]==='+'?1:-1;
  const [left,right]=part.x??part.y, center=(left+right)/2;
  const run=(risers-1)*tread, dist=s=>sign*(s-from), end=z+rise*risers;
  const start=Math.min(from,from+sign*run)-3, stop=start+run+6;
  const surfaces=[], guards=[], flights=[];
  for (const level of house.levels) {
    const surface=(poly,holes=[],height,kind)=>{
      for (const [a,b] of spans(poly,holes,axis,center,start,stop))
        surfaces.push({a:dist(a),b:dist(b),za:height,zb:height,kind});
    };
    for (const r of level.rooms) {
      surface(r.poly,r.floorHoles,level.z,'floor');
      if (r.noCeiling) continue;
      surface(r.ceilPoly??r.poly,r.ceilingHoles,level.z+(r.ceilingHeight??level.ceiling),'ceiling');
      for (const more of r.ceilMore??[]) surface(more.poly,[],level.z+more.height,'ceiling');
      if (r.ceilSlope) {
        const {x,y,z:heights}=r.ceilSlope, along=axis?y:x, across=axis?x:y;
        const a=Math.max(start,along[0]), b=Math.min(stop,along[1]);
        const h=t=>heights[0]+(heights[1]-heights[0])*(t-y[0])/(y[1]-y[0]);
        if (a<b && center>=across[0] && center<=across[1])
          surfaces.push({a:dist(a),b:dist(b),za:h(axis?a:center),zb:h(axis?b:center),kind:'ceiling'});
      }
    }
    // Project both side guards onto the cut. They do not obstruct its center.
    for (const wall of level.walls) {
      if (!wall.id.startsWith('guard-')) continue;
      const a=wall.a[1-axis], b=wall.b[1-axis];
      if (Math.max(a,b)<left || Math.min(a,b)>right) continue;
      const [base,za,zb=za]=wall.z??[level.z,level.top];
      guards.push({a:dist(wall.a[axis]),b:dist(wall.b[axis]),base,za,zb});
    }
  }
  for (const other of house.stairs) for (const p of other.parts) {
    if (p.landing || p.dir[1]!==dir[1]) continue;
    const range=p.x??p.y;
    if (range[0]>center || range[1]<center) continue;
    const a=dist(p.from), step=sign*(p.dir[0]==='+'?1:-1)*p.tread, b=a+(p.risers-1)*step;
    const top=p.z+other.rise*p.risers;
    if (Math.max(a,b)<-3 || Math.min(a,b)>run+3) continue;
    const line=[[a,p.z]];
    for (let i=0;i<p.risers;i++) {
      const at=a+i*step;
      if (i) line.push([at,p.z+i*other.rise]);
      line.push([at,p.z+(i+1)*other.rise]);
    }
    const za=p.z+(other.rise>0?-.05:other.rise-.75), zb=top-.75;
    line.push([b,zb],[a,za]);
    flights.push({line,selected:p===part});
    if (p!==part && a!==b) surfaces.push({a,b,za,zb,kind:'underside'});
  }
  // Sample each tread just beyond its nose. Ignore surfaces below the foot.
  let clearance=null;
  for (let i=0;i<risers;i++) {
    const s=i*tread+.001, foot=z+rise*(i+1);
    for (const {a,b,za,zb} of surfaces) {
      const t=(s-a)/(b-a);
      if (t<0 || t>1) continue;
      const gap=za+t*(zb-za)-foot;
      if (gap>.001 && (!clearance || gap<clearance.gap)) clearance={s,foot,gap};
    }
  }
  const section={id:stair.id,flight,risers,rise,tread,run,headroom:clearance?.gap??null};
  return {section,z,end,surfaces,guards,flights,clearance};
}

export function drawStairSection(house,id,flight,width,height) {
  const {section,z,end,surfaces,guards,flights,clearance}=stairSection(house,id,flight);
  const canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d'), {run,risers,rise,tread}=section;
  const unit=Math.min(width/780,height/470);
  const low=Math.min(z,end)-1.6, high=Math.max(z,end)+10;
  const scale=Math.min((width-unit*48)/(run+6),(height-unit*105)/(high-low));
  const x=s=>width/2+(s-run/2)*scale, y=h=>height/2+unit*14+((low+high)/2-h)*scale;
  const ink='#173931', gold='#a96029', green='#0c7162';
  ctx.fillStyle='#f7f7f1'; ctx.fillRect(0,0,width,height);
  const text=(value,a,b,size,color=ink)=>{
    ctx.fillStyle=color; ctx.font='600 '+(size*unit)+'px system-ui';
    ctx.fillText(value,a,b,width-40*unit);
  };
  const segment=(a,b,c,d,color,weight)=>{
    ctx.strokeStyle=color; ctx.lineWidth=weight*unit;
    ctx.beginPath();ctx.moveTo(x(a),y(b));ctx.lineTo(x(c),y(d));ctx.stroke();
  };
  ctx.save();ctx.beginPath();ctx.rect(x(-3),y(high),scale*(run+6),scale*(high-low));ctx.clip();
  for (let h=Math.ceil(low);h<=high;h++) segment(-3,h,run+3,h,'#dae3dc',.7);
  for (const {a,b,za,zb,kind} of surfaces) {
    if (kind==='underside') continue;
    const floor=kind==='floor';
    segment(a,za,b,zb,floor?ink:'#718680',floor?4:2);
    for (const [s,h] of [[a,za],[b,zb]]) segment(s,h,s,h+(floor?-.22:.22),ink,2);
  }
  for (const {line,selected} of flights) {
    ctx.beginPath();
    for (const [s,h] of line) ctx.lineTo(x(s),y(h));
    ctx.closePath();ctx.fillStyle=selected?'#62b6a2':'#c7d2cc';ctx.fill();
    ctx.strokeStyle=selected?green:'#70827c';ctx.lineWidth=1.7*unit;ctx.stroke();
  }
  ctx.setLineDash([5*unit,3*unit]);
  for (const {a,b,za,zb,base} of guards) {
    segment(a,base,a,za,gold,1.5);segment(a,za,b,zb,gold,2);segment(b,zb,b,base,gold,1.5);
  }
  ctx.setLineDash([]);
  if (clearance) {
    const {s,foot,gap}=clearance;
    segment(s,foot,s,foot+gap,green,2);
    for (const h of [foot,foot+gap]) segment(s-.19,h,s+.19,h,green,2);
  }
  ctx.restore();
  text('Stair section   /   '+section.id,20*unit,28*unit,19);
  text(risers+' risers at '+Math.abs(rise*12).toFixed(2)+' in    ·    Tread '+(tread*12).toFixed(2)+' in    ·    Run '+run.toFixed(2)+' ft    ·    Headroom '+(clearance?clearance.gap.toFixed(2)+' ft':'unknown'),20*unit,52*unit,14);
  text('Orange dashes show projected guards. Headroom samples the center of the flight.',20*unit,height-14*unit,12,gold);
  return {image:canvas.toDataURL('image/png'),section};
}
