// Plan feet, +y back, +z up. Keep the same yaw convention on paper and on the tour map.
export function extent(points,axis){
  let lo=Infinity,hi=-Infinity;
  for(const p of points){lo=Math.min(lo,p[axis]);hi=Math.max(hi,p[axis]);}
  return [lo,hi];
}
export const span=([a,b])=>b-a;
const middle=([a,b])=>(a+b)/2;
export function projection(points,box,yaw,elevation,perspective=false){
  const [X,Y,Z]=[0,1,2].map(i=>extent(points,i));
  const ox=middle(X),oy=middle(Y),oz=middle(Z);
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(elevation),v=Math.sin(elevation);
  const distance=2.1*Math.hypot(span(X),span(Y),span(Z))+1;
  const project=([x,y,z])=>{
    x-=ox;y-=oy;z-=oz;
    const back=c*y-s*x,depth=back*u-z*v;
    const k=perspective?distance/(distance+depth):1;
    return [(c*x+s*y)*k,(-z*u-back*v)*k,depth];
  };
  const fit=points.map(project),a=extent(fit,0),b=extent(fit,1);
  const scale=Math.min((box.w-5)/Math.max(.01,span(a)),(box.h-5)/Math.max(.01,span(b)));
  const screen=p=>{
    const [x,y]=project(p);
    return [box.x+box.w/2+(x-middle(a))*scale,box.y+box.h/2+(y-middle(b))*scale];
  };
  return {project,screen,scale,width:span(a)*scale};
}
