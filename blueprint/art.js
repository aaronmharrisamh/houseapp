import {decodeText} from './lettering.js';
import {pixelLimit,nativeLimit} from './pixels.js';
import {analyzeHouse} from '../v001/geometry.js';
import {floorRows,lotDiagram,feetText,acresText} from './sheet.js';
import {drawHouse} from './art-house.js';
import {drawPack} from './art-pack.js';

const ink={
  home:{paper:'#061735',glow:'#0e4773',grid:'#6ccafa',accent:'#6af1e6',quiet:'#b5ddfc',rim:'#3781ab',tint:'#10466a'},
  pack:{paper:'#1f1432',glow:'#53306b',grid:'#ca99ff',accent:'#ffce90',quiet:'#ebd5ff',rim:'#976dad',tint:'#573965'}
};
const white='#f7fcff';
const clean=v=>String(v??'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,256);
const number=v=>Number.isFinite(v)&&v>0?v.toLocaleString('en-US',{maximumFractionDigits:2}):'';

function label(c,s,x,y,width,size,color,weight=600,mono=false) {
  s=clean(s);
  if(!s)return;
  c.fillStyle=color;
  c.textAlign='center';
  c.textBaseline='middle';
  const font=mono?'Consolas, monospace':'"Segoe UI", Arial, sans-serif';
  do c.font=weight+' '+size+'px '+font;
  while(c.measureText(s).width>width&&--size>=14);
  if(c.measureText(s).width>width){
    const chars=Array.from(s);
    do { chars.pop();s=chars.join('')+'…'; } while(chars.length&&c.measureText(s).width>width);
  }
  c.fillText(s,x,y);
}
// The label is a green tag, so nobody reads it as a part of the address.
function tag(c,s,y){
  c.font='700 17px "Segoe UI", Arial, sans-serif';
  const w=Math.min(280,c.measureText(s).width+32);
  c.beginPath();c.roundRect(256-w/2,y-12.5,w,25,12.5);
  c.fillStyle='#0c4a38';c.fill();
  c.lineWidth=1.5;c.strokeStyle='#4ed58b';c.stroke();
  label(c,s,256,y,w-24,17,'#a4ffbb',700);
}
function rule(c,x,y,X,Y,tint,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
  c.lineWidth=width;c.strokeStyle=tint;c.stroke();
}

// Corner targets evoke registration marks. The packet lives in the pixel data.
function corner(c,x,y,theme){
  const mark=(offset,size,color)=>{
    c.fillStyle=color;
    c.fillRect(x+offset,y+offset,size,size);
  };
  mark(0,28,theme.quiet);mark(4,20,theme.paper);mark(8,12,theme.accent);
}

function paper(c,t,house) {
  const haze=c.createRadialGradient(239,172,15,254,208,295);
  haze.addColorStop(0,t.glow);haze.addColorStop(1,t.paper);
  c.fillStyle=haze;c.fillRect(0,0,512,512);
  for(let i=0;i<=32;i++){
    c.globalAlpha=i%4===0?.14:.055;
    rule(c,16*i+.5,68,16*i+.5,392,t.grid);
    if(i>4&&i<25)rule(c,12,16*i+.5,500,16*i+.5,t.grid);
  }
  c.globalAlpha=1;
  c.strokeStyle=t.rim;c.strokeRect(11.5,11.5,489,489);
  for(const x of [18,466])for(const y of [18,466])corner(c,x,y,t);
  for(const y of [68,294,392,453])rule(c,12,y+.5,500,y+.5,t.rim);
  for(const x of [32,480])for(const y of [87,275]){
    rule(c,x-5,y,x+5,y,t.quiet,1.5);rule(c,x,y-5,x,y+5,t.quiet,1.5);
  }
  if(!house)for(const x of [174,338])rule(c,x+.5,295,x+.5,392,t.rim);
}

function facts(c,t,house,records,meta,small,report){
  const items=[];
  if(house){
    if(number(meta.sqft))items.push([feetText(meta.sqft),'PLAN est.']);
    if(number(meta.officialSqft)){
      const key={aboveGrade:'ABOVE',living:'LIVING'}[report.total?.scope]??'LISTED';
      items.push([feetText(meta.officialSqft),key+(report.total?.estimated?' est.':' FT²')]);
    }
    if(number(meta.acres))items.push([acresText(meta.acres),report.site?.estimated?'AC est.':'ACRES']);
    if(meta.year)items.push([meta.year,'BUILT']);
    if(items.length<3)items.push([house.model.levels.length,'LEVELS']);
    if(items.length<3)items.push([house.model.levels.reduce((s,l)=>s+l.rooms.length,0),'ROOMS']);
    if(meta.customCount>0)items.push([meta.customCount,'CUSTOM',true]);
  } else {
    items.push([records.length,'DESIGNS'],[records.reduce((s,r)=>s+r.boxes.length,0),'PARTS'],
       [records.reduce((s,r)=>s+(r.actions?.length??0),0),'ACTIONS']);
  }
  items.forEach(([value,key,pill],i)=>{
    const w=478/items.length,x=17+(i+.5)*w;
    if(pill){
      const span=Math.min(w-8,116);
      c.fillStyle=t.tint;c.beginPath();c.roundRect(x-span/2,398,span,49,16);c.fill();
    }
    label(c,value,x,412,w-12,small?24:22,pill?t.accent:white,700);
    label(c,key,x,435,w-6,small?16:14,pill?t.accent:t.quiet,650);
  });
}

function houseViews(c,t,house,report,small,render,top){
  const diagram=lotDiagram(report.site,{x:397,y:151,w:87,h:94});
  const titleSize=small?17:15;
  for(const [i,v] of ['front','side'].entries()){
    render(v,21,122+82*i,84,53);
    label(c,v.toUpperCase(),63,185+82*i,90,titleSize,t.quiet,650);
  }
  render('hero',108,top,diagram?281:377,289-top);
  if(diagram){
    function shape(poly,fill,line,width){
      c.beginPath();
      c.moveTo(...poly[0]);
      for(const p of poly.slice(1))c.lineTo(...p);
      c.closePath();
      c.fillStyle=fill;c.fill();c.lineWidth=width;c.strokeStyle=line;c.stroke();
    }
    label(c,diagram.estimated?'LOT est.':'LOT',440,135,100,titleSize,t.quiet,650);
    shape(diagram.outline,'#07325a',t.quiet,1.6);
    for(const poly of diagram.footprint)shape(poly,'#70eed5','#70eed5',.72);
    if(diagram.bar){
      c.fillStyle=t.rim;c.fillRect(397,248,87,5);
      c.fillStyle=t.accent;c.fillRect(397,248,87*report.site.coverage/100,5);
    }
    label(c,diagram.coverage+' est.',440,267,104,titleSize,t.accent,700);
  }
  const rows=floorRows(report),w=488/rows.length;
  rows.forEach((row,i)=>{
    const x=12+(i+.5)*w;
    if(i)rule(c,12+i*w,295,12+i*w,392,t.rim);
    if(row.more){
      label(c,'+'+row.more,x,332,w-12,28,white);
      label(c,'LEVELS',x,366,w-8,17,t.quiet);
      return;
    }
    const extra=row.portions.length;
    const width=Math.min(w-14,158);
    drawHouse(c,house,'plan',{x:x-width/2,y:298,w:width,h:52-extra*16},row.level,row.garage);
    const num=(n,est)=>feetText(n)+(n&&est?' est.':'');
    label(c,row.title+' FT²',x,358-16*extra,w-8,titleSize,t.quiet,650);
    label(c,num(row.area,row.est),x,378-16*extra,w-8,small?21:20,row.garage?t.accent:white,710);
    row.portions.forEach((p,j)=>label(c,p.key+' '+num(p.area,p.estimated),x,381-16*(extra-1-j),w-6,15,t.accent,650));
  });
}

export function capacityMeter(bytes,side,bits,native=false) {
  const limit=native ? nativeLimit[side] : pixelLimit(side,bits);
  return {limit,blocks:Math.min(5,Math.ceil(5*bytes/limit))};
}

function capacity(c,t,bytes,side,bits,native){
  const {limit,blocks}=capacityMeter(bytes,side,bits,native);
  for(let i=0;i<5;i++){
    c.fillStyle=i<blocks?t.accent:t.tint;
    c.beginPath();c.roundRect(342+i*23,462,19,10,3);c.fill();
  }
  const kb=n=>n<1000?(n/1000).toFixed(1):Math.round(n/1000);
  label(c,kb(bytes)+' / '+kb(limit)+' kB',397,486,127,16,t.quiet,650);
}

// Logical sheet coordinates keep the two output sizes and the preview aligned.
export function drawBlueprint(canvas,{house,pack,records=[],meta={},packet,bits,native},side=256,asNative=native) {
  if(side!==256&&side!==512)throw Error('Choose a 256 or 512 pixel blueprint.');
  if(!house&&!records.length)throw Error('Select a house or a furniture pack.');
  canvas.width=canvas.height=side;
  const c=canvas.getContext('2d'),t=house?ink.home:ink.pack,small=side===256;
  c.save();c.scale(side/512,side/512);
  paper(c,t,house);
  let title=clean(meta.title||(house?(meta.hiddenAddress?'House blueprint':house.name):pack?.name));
  if(house&&meta.hiddenAddress&&[meta.address,house.name,house.model.name].some(v=>clean(v)&&title.includes(clean(v))))title='House blueprint';
  let subtitle=!meta.hiddenAddress&&house?clean(meta.address):'';
  if(!subtitle||subtitle===title)subtitle=house?(title==='House blueprint'?'PERSPECTIVE AND PLANS':'HOUSE BLUEPRINT'):'FURNITURE PACK';
  label(c,'Send this PNG to a friend!',256,26,404,26,t.accent,750);
  c.fillStyle='#254fcb';
  c.beginPath();c.roundRect(50,40,412,25,8);c.fill();
  label(c,decodeText,256,53,400,20,white,700);
  const mark=house?clean(meta.label):'';
  let top=119;
  if(!mark){
    label(c,title,256,86,408,25,white,700);
    label(c,subtitle,256,108,410,17,t.quiet,600);
  }else{
    // Without an address, the tag takes the place of the second line.
    const place=subtitle===clean(meta.address);
    label(c,title,256,place?83:86,408,25,white,700);
    if(place)label(c,subtitle,256,104,410,17,t.quiet,600);
    tag(c,mark,place?128:114);
    top=place?143:129;
  }

  function render(view,x,y,w,h){
    c.save();
    c.beginPath();c.rect(x,y,w,h);c.clip();
    if(house)drawHouse(c,house,view,{x,y,w,h});
    else drawPack(c,records,view,{x,y,w,h});
    c.restore();
  }
  const report=house?analyzeHouse(house):undefined;
  if(house)houseViews(c,t,house,report,small,render,top);
  else{
    render('hero',26,120,460,168);
    for(const [i,view] of ['plan','front','side'].entries()){
      const x=92+164*i;
      render(view,x-68,301,136,61);
      label(c,['PLAN','FRONT','SIDE'][i],x,377,140,small?16:14,t.quiet,650);
    }
  }
  facts(c,t,house,records,meta,small,report);
  const version=clean(meta.version||(house?house.schemaVersion:pack?.schemaVersion));
  const byline=[clean(meta.modified),clean(meta.author)].filter(Boolean).join('   /   ');
  const hasData=packet?.length && (asNative || bits);
  const center=hasData?189:256,width=hasData?272:400;
  label(c,'PuttyPNG M2 · '+version,center,byline?467:477,width,17,t.accent,700,true);
  if(byline)label(c,byline,center,488,width,17,t.quiet,500);
  if(hasData)capacity(c,t,packet.length,side,bits,asNative);
  c.restore();
  return canvas;
}
