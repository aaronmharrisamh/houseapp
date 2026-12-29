import {drawHouse} from '../blueprint/art-house.js';
import {floorRows,lotDiagram,acresText,feetText} from '../blueprint/sheet.js';
import {analyzeHouse} from '../v001/geometry.js';
import {shell,feet} from '../layout/shell.js';
import {outdoor} from '../layout/outdoor.js';
import {lettering,capitals} from '../blueprint/lettering.js';

// A small indexed path target for Solid36. The portable encoder works
// without a canvas, installed fonts, a browser or a graphics driver.
function plotter(line,rect,brush){
  const bright=brush(3,7),teal=brush(2,7),dim=brush(5,7),quiet=brush(8,7);
  let paths,current,clip;
  return {
    save(){},restore(){},clip(){},
    rect(x,y,w,h){clip=[x,y,x+w,y+h];},
    createLinearGradient(){return {addColorStop(){}};},
    beginPath(){paths=[];},
    moveTo(x,y){current=[[x,y]];paths.push(current);},
    lineTo(x,y){current.push([x,y]);},
    closePath(){current.push(current[0]);},
    fill(){
      const color=this.fillStyle==='lot'?2:this.fillStyle==='rgba(102,252,202,.72)'?6:1;
      for(let y=Math.ceil(clip[1]);y<clip[3];y++){
        const ends=[];
        for(const path of paths)for(let j=1;j<path.length;j++){
          const [x0,y0]=path[j-1],[x1,y1]=path[j];
          if((y0>y)!==(y1>y))ends.push(x0+(y-y0)*(x1-x0)/(y1-y0));
        }
        ends.sort((a,b)=>a-b);
        for(let i=1;i<ends.length;i+=2){
          const a=Math.max(clip[0],ends[i-1]),b=Math.min(clip[2],ends[i]);
          if(b>a)rect(a,y,b-a,1,color);
        }
      }
    },
    stroke(){
      const ink=this.globalAlpha<.52?quiet:this.globalAlpha<.8?dim:this.lineWidth>1.45?teal:bright;
      const limit=([x,y])=>[Math.max(clip[0],Math.min(clip[2],x)),Math.max(clip[1],Math.min(clip[3],y))];
      for(const path of paths)for(let j=1;j<path.length;j++)
        line(...limit(path[j-1]),...limit(path[j]),this.lineWidth,ink);
    }
  };
}

// HousePNG.mjs has no Three.js runtime. Use the outdoor kit for exterior
// parts with explicit world positions. Studio supplies its full compilation.
function portableHouse(script){
  const house=shell(script);
  if(!Array.isArray(script.items)||script.items.length>512)return house;
  for(const item of script.items){
    if(!['roof','porch','chimney','garageDoor'].includes(item?.kind)||!Array.isArray(item.at)||
      item.room||item.attach||item.offset||item.side)continue;
    const part=outdoor[item.kind],parts=[];
    const [x,y,z=0]=item.at.map(feet),angle=(item.turn??0)*Math.PI/180;
    const c=Math.cos(angle),s=Math.sin(angle),matrix=[c,s,0,0,-s,c,0,0,0,0,1,0,x,y,z,1];
    const kit={block(){},panel(){},ball(){}};
    for(const op of ['profile','box','post'])kit[op]=(material,...args)=>parts.push([op,material,args,matrix]);
    const size=item.size??part.size;
    if(!Array.isArray(size)||size.length!==3||!matrix.every(Number.isFinite))continue;
    part.draw(kit,item,...size.map(feet));
    house.groups.push({kind:'outside',name:item.kind,parts});
  }
  return house;
}

export function scriptSheet(script,compiled,line,rect,brush){
  let house=compiled;
  // A transport file may contain a partial or invalid draft. It must still
  // round-trip exactly. Draw its shell only when that shell can be built.
  if(!house){
    try{house=portableHouse(script);}catch{return false;}
  }
  const report=analyzeHouse(house),site=report.site;
  const mark=capitals(house.blueprint?.label??'');
  const ctx=plotter(line,rect,brush),white=brush(3,7),aqua=brush(2,7),blue=brush(5,7);
  const text=(s,x,y,w,size=1.65,ink=white)=>lettering(line,s,x,y,size,ink,false,w-10);
  const diagram=lotDiagram(site,{x:370,y:141,w:111,h:103});
  const top=mark?131:112,width=diagram?327:468;
  if(mark)text(mark,22+width/2,109,width,1.75,brush(9,7));
  drawHouse(ctx,house,'hero',{x:22,y:top,w:width,h:277-top});
  if(diagram){
    const shape=(poly,fill)=>{
      ctx.rect(362,135,127,114);
      ctx.beginPath();ctx.moveTo(...poly[0]);
      for(const p of poly.slice(1))ctx.lineTo(...p);
      ctx.closePath();ctx.fillStyle=fill;ctx.fill();
      ctx.globalAlpha=1;ctx.lineWidth=1.6;ctx.stroke();
    };
    shape(diagram.outline,'boundary');
    for(const p of diagram.footprint)shape(p,'lot');
    text(diagram.estimated?'LOT est.':'LOT',425,116,130,1.6,blue);
    text(diagram.coverage+' est.',425,254,130,1.7,aqua);
  }
  const fact=(value,est)=>feetText(value)+(est?' est.':'');
  const items=['PLAN '+fact(report.net,true)+' FT²'];
  if(report.total)items.push(({aboveGrade:'ABOVE',living:'LIVING'}[report.total.scope]??'LISTED')+' '+fact(report.total.sqft,report.total.estimated));
  if(site)items.push(acresText(site.acres)+' AC'+(site.estimated?' est.':''));
  const step=476/items.length;
  items.forEach((s,i)=>text(s,18+step*(i+.5),285,step,1.5,aqua));
  rect(15,306,482,1,8);
  const rows=floorRows(report),column=480/rows.length;
  rows.forEach((r,i)=>{
    const x=16+column*(i+.5);
    if(i)rect(x-column/2,313,1,96,8);
    if(r.more){text('+'+r.more+' LEVELS',x,350,column);return;}
    const extra=16*r.portions.length;
    drawHouse(ctx,house,'plan',{x:x-column/2+8,y:311,w:column-16,h:57-extra},r.level,r.garage);
    text(r.title.toUpperCase()+' FT²',x,373-extra,column,1.45,blue);
    text(fact(r.area,r.est),x,394-extra,column,1.76,white);
    r.portions.forEach((p,j)=>text(p.key.toUpperCase()+' '+fact(p.area,p.estimated),x,412-extra+j*16,column,1.36,aqua));
  });
  return true;
}
