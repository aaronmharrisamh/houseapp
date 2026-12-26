// Trace one level of an axis-aligned plan. Pixel coordinates refer to the source image.
import { feet } from '../layout/shell.js';

function wallMask(dark, w, h, px) {
  const mask=new Uint8Array(w*h);
  // Ignore short marks such as letters. Close a break only between aligned runs.
  const anchor=Math.max(4,Math.round(.85*px)), gap=Math.round(5.5*px);
  function scan(lines,length,row,step) {
    for(let j=0;j<lines;j++) {
      const origin=j*row;
      let end=-Infinity;
      for(let i=0;i<length;) {
        if(!dark[origin+i*step]) { i++; continue; }
        const start=i;
        while(i<length && dark[origin+i*step]) i++;
        if(i-start<anchor) continue;
        for(let k=start-end<=gap?end:start;k<i;k++) mask[origin+k*step]=1;
        end=i;
      }
    }
  }
  scan(h,w,w,1);
  scan(w,h,1,w);
  return mask;
}

// Flood from a label. Reject a leak to the page or a region that cannot be described by one rectangle.
function region(mask,queue,w,h,px,{name,x,y}) {
  const seed=Math.floor(y)*w+Math.floor(x);
  if(mask[seed]===1) throw Error(name+' is on a wall. Move the label to clear floor.');
  if(mask[seed]===2) throw Error(name+' shares a region with another label. Check the dividing wall.');
  let left=w,right=0,top=h,bottom=0,count=0;
  const enqueue=i=>{ if(!mask[i]) { mask[i]=2; queue[count++]=i; } };
  enqueue(seed);
  for(let i=0;i<count;i++) {
    const p=queue[i], u=p%w, v=Math.floor(p/w);
    if(!u||!v||u===w-1||v===h-1) throw Error(name+' is not enclosed. Check wall gaps or use a clearer plan.');
    left=Math.min(left,u); top=Math.min(top,v); right=Math.max(right,u); bottom=Math.max(bottom,v);
    enqueue(p-1); enqueue(p+1); enqueue(p-w); enqueue(p+w);
  }
  const width=right-left+1,height=bottom-top+1;
  if(Math.min(width,height)<Math.max(5,px*1.2) || count<width*height*.94)
    throw Error(name+' needs a clear rectangular region. Check the label, scale and corners.');

  // Return the median wall center line, not the inside face. Ignore long runs through corners.
  function face(edge,sign,lo,hi,step,row) {
    const depths=[];
    const limit=sign<0?edge:(step===1?w:h)-edge-1;
    for(let i=lo;i<=hi;i++) {
      let depth=0;
      while(depth<limit && depth<=px*2 && mask[i*row+(edge+sign*(depth+1))*step]===1) depth++;
      if(depth && depth<=px*2) depths.push(depth);
    }
    if(depths.length<(hi-lo+1)*.6) throw Error(name+' has an unclear wall. Check the plan orientation and scale.');
    depths.sort((a,b)=>a-b);
    return edge+sign*(1+depths[Math.floor(depths.length/2)])/2;
  }
  const a=face(left,-1,top,bottom,1,w), b=face(top,-1,left,right,w,1);
  const c=face(right,1,top,bottom,1,w), d=face(bottom,1,left,right,w,1);
  return {name,rect:[a,b,c-a,d-b]};
}

export function tracePlan(imageData, options={}) {
  const {width:w,height:h,data}=imageData??{};
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<12||h<12||data?.length!==4*w*h)
    throw Error('Load a local plan image with RGBA pixels first.');
  if(w*h>24000000) throw Error('Resize the plan to at most 24 million pixels.');
  const {scale,labels,name='Traced house'}=options;
  const valid=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<w&&y>=0&&y<h;
  if(!Array.isArray(scale)||scale.length!==3||!scale.slice(0,2).every(p=>Array.isArray(p)&&p.length===2&&valid(...p)))
    throw Error('Set the scale with two points on the image and the distance in feet.');
  const [[x0,y0],[x1,y1],distance]=scale, length=feet(distance);
  const px=Math.hypot(x1-x0,y1-y0)/length;
  if(!(length>0 && px>=2)) throw Error('Check the scale. Use a positive distance and at least 2 pixels per foot.');
  if(!Array.isArray(labels)||!labels.length||labels.length>256) throw Error('Give one label inside each room.');
  const dark=new Uint8Array(w*h);
  for(let p=0,i=0;p<dark.length;p++,i+=4) {
    const luma=(data[i]*3+data[i+1]*6+data[i+2])/10;
    dark[p]=(255-luma)*data[i+3]>120*255?1:0;
  }
  const mask=wallMask(dark,w,h,px), queue=new Int32Array(w*h);
  const rooms=labels.map((label,i)=>{
    if(!valid(label?.x,label?.y)||typeof label.name!=='string'||!label.name.trim())
      throw Error('Check label '+(i+1)+'. Give a name and a point inside the image.');
    return region(mask,queue,w,h,px,label);
  });
  const left=Math.min(...rooms.map(r=>r.rect[0])), bottom=Math.max(...rooms.map(r=>r.rect[1]+r.rect[3]));
  const ft=n=>Math.round(n*1000/px)/1000;
  const level={id:'main',rooms:[],openings:[]};
  const draft={id:'traced-house',name,units:'feet',levels:[level]};
  const warnings=['Check the scale and wall centers. Only labeled rectangles are included.'];
  const breaks=new Map();
  rooms.forEach(({name,rect:[x,y,width,height]},i)=>{
    const id='room-'+(i+1);
    const a=ft(x-left), b=ft(bottom-y-height);
    level.rooms.push({id,name,evidence:'estimated',rect:[a,b,ft(x+width-left)-a,ft(bottom-y)-b].map(n=>+n.toFixed(3))});
    // Find missing ink along the actual wall center, before the temporary gap closures.
    function inspect(vertical,axis,start,end,side) {
      const point=n=>vertical?[axis,n]:[n,axis];
      let first=null, ink=0;
      for(let n=Math.ceil(start);n<=Math.floor(end);n++) {
        const [u,v]=point(n);
        if(!dark[Math.round(v)*w+Math.round(u)]) { first??=n; continue; }
        ink++;
        if(first!==null && n-first>=px*1.5) {
          const a=point(first-.5), b=point(n-.5), key=a+'/'+b;
          if(!breaks.has(key)) breaks.set(key,{a,b,vertical,owners:[]});
          breaks.get(key).owners.push({id,side,start,end});
        }
        first=null;
      }
      if(ink<(end-start)*.45) throw Error(name+' has too little wall detail. Check the marked region.');
    }
    inspect(true,x,y,y+height,'left'); inspect(true,x+width,y,y+height,'right');
    inspect(false,y,x,x+width,'back'); inspect(false,y+height,x,x+width,'front');
  });
  const gaps=[];
  for(const {a,b,vertical,owners} of breaks.values()) {
    gaps.push({a,b});
    if(owners.length!==2) {
      warnings.push('Check gap '+gaps.length+' on the '+owners[0].side+' of '+owners[0].id+'. It could be a window or exterior door.');
      continue;
    }
    const axis=vertical?1:0, center=(a[axis]+b[axis])/2;
    const offset=vertical?Math.min(...owners.map(o=>o.end))-center:center-Math.max(...owners.map(o=>o.start));
    level.openings.push({id:'gap-'+gaps.length,k:'opening',between:owners.map(o=>o.id),at:ft(offset),wide:ft(b[axis]-a[axis])});
  }
  if(level.openings.length) warnings.push('Shared gaps are provisional openings. Confirm each kind, width and position.');
  const connected=new Set([level.rooms[0].id]);
  for(const id of connected) for(const {between} of level.openings) if(between.includes(id)) between.forEach(k=>connected.add(k));
  for(const r of level.rooms) if(!connected.has(r.id)) warnings.push('Check the way into '+r.name+'. Add a confirmed opening to connect it.');
  return {draft,rooms,gaps,warnings};
}
