// Fit a centered pinhole camera at a known eye. The image has square pixels and no roll.
// World coordinates use feet, +y forward, +z up. Image coordinates start at top left.
const rad = Math.PI / 180;
const vector = (a,n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);

export function fitPhoto({width,height,eye,points} = {}) {
  if (![width,height].every(v => Number.isInteger(v) && v > 0 && v <= 100000))
    throw Error('Give the original photograph width and height in pixels.');
  if (!vector(eye,3)) throw Error('Give the eye position [x, y, z] in feet.');
  if (!Array.isArray(points) || points.length < 3 || points.length > 256)
    throw Error('Match 3 to 256 distinct points in the model and the photo.');
  const rays = points.map((p,i) => {
    if (!vector(p,5) || p[3]<0 || p[3]>width || p[4]<0 || p[4]>height)
      throw Error('Point '+(i+1)+' needs [x, y, z, pixelX, pixelY] inside the photo.');
    const x=p[0]-eye[0], y=p[1]-eye[1], z=p[2]-eye[2], len=Math.hypot(x,y,z);
    if (!Number.isFinite(len) || len<1e-6) throw Error('Move point '+(i+1)+' away from the eye.');
    return { x:x/len, y:y/len, z:z/len, u:p[3]-width/2, v:height/2-p[4] };
  });
  const diagonal = Math.hypot(width,height);
  let spread=0;
  for (let i=0;i<rays.length;i++) for (let j=0;j<i;j++) {
    const a=rays[i], b=rays[j], pixels=Math.hypot(a.u-b.u,a.v-b.v);
    if (pixels<.5 || Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-6)
      throw Error('Points '+(j+1)+' and '+(i+1)+' coincide. Choose different landmarks.');
    spread=Math.max(spread,pixels/diagonal);
  }
  if (spread<.05) throw Error('Use points farther apart in the photo.');

  // First align unit rays. For each pitch and lens, maximize their dot product
  // over yaw analytically. This works even when yaw wraps through 180 degrees.
  let alignment=-Infinity, yaw=0, pitch=0;
  for (let angle=4;angle<=168;angle+=4) {
    const f=height/(2*Math.tan(angle*rad/2));
    let a=0,b=0,c=0,d=0,e=0,g=0,h=0,j=0;
    for (const {x,y,z,u,v} of rays) {
      const l=Math.hypot(f,u,v);
      a+=x*u/l; b+=y*f/l; c-=y*v/l;
      d-=y*u/l; e+=x*f/l; g-=x*v/l;
      h+=z*v/l; j+=z*f/l;
    }
    for (let p=-88;p<=88;p+=2) {
      const C=Math.cos(p*rad), S=Math.sin(p*rad);
      const A=a+b*C+c*S, B=d+e*C+g*S;
      const score=Math.hypot(A,B)+h*C+j*S;
      if (score>alignment) { alignment=score; yaw=Math.atan2(B,A)/rad; pitch=p; }
    }
  }

  // Refine both angles in pixel space. For fixed angles the best focal length
  // is a one-variable least squares fit with zero intercept.
  let best=Infinity, fov=0;
  const projected=new Float64Array(rays.length*2);
  function tryView(a,p) {
    if (Math.abs(p)>89.99) return;
    const ca=Math.cos(a*rad), sa=Math.sin(a*rad), cp=Math.cos(p*rad), sp=Math.sin(p*rad);
    let num=0, den=0, i=0;
    for (const {x,y,z,u,v} of rays) {
      const forward=x*sa+y*ca, depth=forward*cp+z*sp;
      if (depth<=1e-6) return;
      const right=(x*ca-y*sa)/depth, up=(z*cp-forward*sp)/depth;
      projected[i++]=right; projected[i++]=up;
      num+=right*u+up*v; den+=right*right+up*up;
    }
    const f=num/den;
    if (!(f>0)) return;
    let sum=0;
    i=0;
    for (const {u,v} of rays) sum+=(f*projected[i++]-u)**2+(f*projected[i++]-v)**2;
    if (sum<best) { best=sum; yaw=a; pitch=p; fov=2*Math.atan(height/(2*f))/rad; }
  }
  tryView(yaw,pitch);
  for (let step=2;step>1e-6;step/=2) {
    for (let i=0;i<12;i++) {
      const a=yaw, p=pitch;
      for (const x of [-step,0,step]) for (const y of [-step,0,step]) tryView(a+x,p+y);
      if (yaw===a && pitch===p) break;
    }
  }
  if (!Number.isFinite(best) || fov<1 || fov>170)
    throw Error('Cannot fit a camera facing all points. Check the eye and the point pairs.');
  const error=Math.sqrt(best/rays.length), warnings=[];
  if (spread<.25) warnings.push('Choose landmarks closer to the image edges for a more reliable fit.');
  if (error>Math.max(2,diagonal*.005)) warnings.push('Large pixel error. Check the eye, image crop and point pairs.');
  return {camera:[...eye,(yaw+540)%360-180,pitch,fov],error,warnings};
}
