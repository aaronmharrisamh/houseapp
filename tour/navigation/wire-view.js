import {projection,span,extent} from '../../blueprint/projection.js';
import {wallLine} from '../shared/house.js';

export function stairLines(stairs,level){
  const lines=[];
  for(const {poly,low,high,n,at} of stairs){
    if(low>level.z+.01||high<level.z-.01)continue;
    lines.push([...poly,poly[0]]);
    if(at)for(let i=1;i<n;i++)lines.push([at(i,0),at(i,1)]);
  }
  return lines;
}

export class WireView {
  constructor(svg,plan,jump,node){
    this.svg=svg;
    this.plan=plan;
    this.node=node;
    this.angle=.62;
    this.levels=[...plan.house.levels].sort((a,b)=>a.z-b.z);
    this.groups=new Map();
    const points=this.levels.flatMap(l=>l.rooms.flatMap(r=>r.poly));
    this.gap=.61*Math.max(span(extent(points,0)),span(extent(points,1)));
    for(const level of this.levels){
      const group=node('g',{'data-floor':level.id},svg),rooms=new Map();
      for(const r of level.rooms){
        const path=node('path',{class:r.closed?'closed':'room','fill-rule':'evenodd'},group);
        node('title',{},path).textContent=r.name;
        if(!r.closed)path.onclick=()=>{if(!this.dragged)jump(r);};
        rooms.set(r,path);
      }
      const paths=['riser','edge','glass'].map(c=>node('path',{class:c},group));
      this.groups.set(level,{group,rooms,paths});
    }
    this.dot=node('g',{class:'person'},svg);
    node('path',{d:'M0 -12 L-5 -3 L5 -3 Z',class:'sight'},this.dot);
    node('circle',{r:4},this.dot);
    let start;
    svg.onpointerdown=e=>{
      this.dragged=false;
      start=[e.clientX,this.angle,e.pointerId];
    };
    svg.onpointermove=e=>{
      if(!start||start[2]!==e.pointerId)return;
      const dx=e.clientX-start[0];
      if(!this.dragged&&Math.abs(dx)<4)return;
      this.dragged=true;
      svg.setPointerCapture(e.pointerId);
      this.angle=start[1]+dx*.016;
      this.draw();
    };
    svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=()=>{start=null;};
    svg.onpointerleave=()=>{if(!this.dragged)start=null;};
    svg.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      this.angle=e.key==='Home'?.62:this.angle+(e.key==='ArrowLeft'?-1:1)*Math.PI/12;
      this.draw();
    };
  }

  // Only a rotation or mode change rebuilds paths. Walking moves the marker.
  draw(){
    const {plan,levels}=this;
    const spread=plan.mode==='exploded';
    this.svg.classList.toggle('spread',spread);
    const height=spread?320:235;
    this.svg.setAttribute('viewBox','0 0 292 '+height);
    const shift=l=>spread?levels.indexOf(l)*this.gap:0;
    const bounds=levels.flatMap(l=>l.rooms.flatMap(r=>r.poly.flatMap(p=>[
      [...p,l.z+shift(l)],[...p,l.top+shift(l)]
    ])));
    const {screen}=projection(bounds,{x:6,y:7,w:280,h:height-14},this.angle,spread?.51:.69);
    this.project=(l,p,z=l.z)=>screen([...p,z+shift(l)]);
    for(const [l,{rooms,paths}] of this.groups){
      const pt=(p,z)=>this.project(l,p,z).map(n=>n.toFixed(2)).join(',');
      const line=poly=>'M'+poly.map(p=>pt(p)).join('L');
      for(const [room,path] of rooms)path.setAttribute('d',[room.poly,...room.floorHoles??[]].map(p=>line(p)+'Z').join(''));
      let edges='',glass='';
      for(const w of l.walls){
        const {at,openings}=wallLine(w),[base,a,b=a]=w.z??[l.z,w.kind==='rail'?l.z+3:l.top];
        const f=spread?.38:1;
        const top=h=>base+(h-base)*f;
        edges+='M'+pt(w.a,base)+'L'+pt(w.a,top(a))+'L'+pt(w.b,top(b))+'L'+pt(w.b,base);
        for(const o of openings){
          const from=at(o.from),to=at(o.to),sill=l.z+o.sill*f,head=l.z+o.head*f;
          glass+='M'+pt(from,sill)+'L'+pt(from,head)+'L'+pt(to,head)+'L'+pt(to,sill)+(o.k==='window'?'Z':'');
        }
      }
      const stairs=stairLines(plan.stairs,l).map(line).join('');
      [stairs,edges,glass].forEach((d,i)=>paths[i].setAttribute('d',d));
    }
    this.update();
  }
  update(){
    const {plan}=this;
    if(!this.project||!plan.position)return;
    if(this.shown!==plan.shown||this.mode!==plan.mode){
      this.shown=plan.shown;
      this.mode=plan.mode;
      for(const [l,{group}] of this.groups){
        group.classList.toggle('active',this.shown===l);
        group.style.opacity=this.shown===l?1:this.mode==='3d'?.19:.68;
      }
    }
    if(this.room!==plan.room){
      this.here?.classList.remove('here');
      this.room=plan.room;
      this.here=this.groups.get(plan.current)?.rooms.get(this.room);
      this.here?.classList.add('here');
    }
    const {x,y,z,yaw}=plan.position;
    const [u,v]=this.project(plan.current,[x,y],z);
    const dir=yaw*Math.PI/180+this.angle;
    const angle=Math.atan2(Math.sin(dir),Math.cos(dir)*Math.sin(this.mode==='exploded'?.51:.69));
    this.dot.setAttribute('transform','translate('+u+' '+v+') rotate('+angle*180/Math.PI+')');
  }
}
