// Draw the resolved parts, including any patches, in the pack's local feet frame.
// A box farther along any separating axis goes down before its nearer neighbour.
function plates(item,view,reverse){
  const hero=view==='hero', side=view==='side', plan=view==='plan';
  const sign=reverse?-1:1, a=hero?.52:side?Math.PI/2:0, b=hero?.32:plan?Math.PI/2:0;
  const c=Math.cos(a), s=Math.sin(a), t=Math.cos(b), u=Math.sin(b);
  const project=([x,y,z])=>[sign*(c*x+s*y),u*(s*x-c*y)-t*z];
  const faces=[];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  function vertex(v){
    const [x,y]=project(v);
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    return [x,y];
  }
  for(const {at:[x,y,z],size:[w,d,h],color} of item.boxes){
    const l=x*sign-w/2,r=l+w,f=y-d/2,k=f+d,p=z-h/2,q=p+h;
    const add=(tone,points,depth)=>{
      const path=points.map(vertex);
      faces.push({tone,path,color,depth});
    };
    // Each face is perpendicular to one local axis. Its points on the
    // other axes contribute to the depth only in the hero view.
    if(hero||side)add(0,[[r,f,p],[r,k,p],[r,k,q],[r,f,q]],s*t*r-c*t*y+u*z);
    if(hero||view==='front')add(1,[[l,f,p],[r,f,p],[r,f,q],[l,f,q]],s*t*x*sign-c*t*f+u*z);
    if(hero||plan)add(2,[[l,f,q],[r,f,q],[r,k,q],[l,k,q]],s*t*x*sign-c*t*y+u*q);
  }
  return {x0,y0,w:x1-x0,h:y1-y0,faces:faces.sort((a,b)=>a.depth-b.depth)};
}

function tint(color,base,weight){
  const rgb=parseInt(color.slice(1),16);
  return 'rgb('+base.map((n,i)=>Math.round(n*(1-weight)+(rgb>>(16-i*8)&255)*weight)).join(',')+')';
}
function drawItem(ctx,item,view,box,reverse){
  const hero=view==='hero';
  const {faces,x0,y0,w,h}=plates(item,view,reverse);
  if(!faces.length||!w||!h)return;
  const scale=Math.min((box.w-4)/w,(box.h-4)/h);
  const left=box.x+(box.w-w*scale)/2,top=box.y+(box.h-h*scale)/2;
  const ink=ctx.createLinearGradient(left,top,left+w*scale,top+h*scale);
  ink.addColorStop(0,'#fff4cb');
  ink.addColorStop(.34,'#ffbb82');
  ink.addColorStop(.66,'#ffa5bf');
  ink.addColorStop(1,'#ba9bff');
  const bases=[[40,25,62],[71,43,94],[118,70,110]];
  ctx.lineJoin='round';
  for(const {path,color,tone} of faces){
    const points=path.map(([x,y])=>[left+(x-x0)*scale,top+(y-y0)*scale]);
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(let i=1;i<4;i++)ctx.lineTo(...points[i]);
    ctx.closePath();
    if(hero){
      const shade=ctx.createLinearGradient(...points[2],...points[0]);
      shade.addColorStop(0,tint(color,bases[tone],[.19,.6,.64][tone]));
      shade.addColorStop(1,tint(color,[31,16,57],[.13,.43,.55][tone]));
      ctx.fillStyle=shade;
    }else ctx.fillStyle=tint(color,[49,34,75],.16);
    ctx.fill();
    ctx.strokeStyle=hero?ink:'#dbbfff';
    ctx.lineWidth=hero?(tone===0?1.15:1.55):1.1;
    ctx.stroke();
  }
}

// The first design anchors the technical drawings. Up to two siblings
// have a second and third position in the dimensional view.
export function drawPack(ctx,records,view,box){
  if(!records?.length)return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x,box.y,box.w,box.h);
  ctx.clip();
  const items=records.slice(0,view==='hero'?3:1);
  const {x,y,w,h}=box;
  if(items.length===1)drawItem(ctx,items[0],view,box,false);
  if(items.length===2){
    drawItem(ctx,items[0],view,{x:x+w*.065,y,w:w*.49,h},true);
    drawItem(ctx,items[1],view,{x:x+w*.565,y:y+h*.11,w:w*.345,h:h*.8},false);
  }
  if(items.length===3){
    drawItem(ctx,items[0],view,{x,y,w:w*.39,h},true);
    for(let i=1;i<3;i++)drawItem(ctx,items[i],view,{
      x:x+w*(.41+.3*(i-1)),y:y+.105*h,w:w*.29,h:h*.79},false);
  }
  ctx.restore();
}
