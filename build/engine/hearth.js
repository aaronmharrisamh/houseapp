import * as THREE from 'three';
import {Kit} from './kit.js';
import {random} from './textures.js';

// Each tongue bends and narrows as it rises. Store linear light for additive
// blending so the gaps between flames leave the dark firebox visible.
function flames() {
  const w=256,h=192, pixels=new Uint8Array(w*h*4), rand=random(438);
  const jets=Array.from({length:23},(_,i)=>{
    const x=(i+2)/27;
    return {x,height:(.3+.65*rand())*Math.sin(Math.PI*x)**.55,width:.013+.048*rand(),phase:rand()*6.28};
  });
  const byte=v=>Math.round(255*Math.max(0,Math.min(1,v)));
  for(let j=0;j<h;j++) {
    const y=j/h;
    const row=jets.filter(f=>y<f.height).map(f=>{
      const t=y/f.height, drift=.032*Math.sin(11*y+f.phase)+.009*Math.cos(27*y+f.phase);
      return [f.x+drift+.04*t*(.5-f.x),f.width*(1-t)**.63];
    });
    for(let i=0;i<w;i++){
      const x=i/w, u=x+.009*Math.sin(47*x+16*y)+.004*Math.sin(94*x-41*y);
      let heat=.11*Math.exp(-12*(x-.5)**2-4*y);
      for(const [center,r] of row) {
        const d=Math.abs((u-center)/r);
        if(d<3) heat+=.5*Math.exp(-d*d)+.08*(1-d/3);
      }
      heat*=Math.min(1,y*15)*(1-y*.62);
      pixels.set([byte(heat*2),byte(heat**1.75*.82),byte(heat**3*.12),255],4*(j*w+i));
    }
  }
  const map=new THREE.DataTexture(pixels,w,h);
  map.generateMipmaps=true;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

export function hearth(item) {
  const {at,turn,size}=item?.hearth??{};
  const triple=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(item?.kind!=='fixed'||!triple(at)||at.some(n=>Math.abs(n)>10000)||!Number.isFinite(turn)||
     !triple(size)||size.some(n=>n<=0||n>400))return null;
  const [w,d,h]=size, kit=new Kit(), rand=random(32), map=flames();
  const glow=(r,g,b,texture=null)=>{
    const m=new THREE.MeshBasicMaterial({color:new THREE.Color(r,g,b),map:texture,side:THREE.DoubleSide,
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    m.userData.noShadow=true;
    return m;
  };
  const fire=glow(3.6,2.8,2.1,map), coal=glow(1.5,.09,.008), spark=glow(5,1.45,.16);
  // Match the three logs and the marble opening in fitted.js. All coordinates,
  // including the lamp's, are baked into world space like the V001 fixed group.
  kit.at(...at,turn,()=>{
    kit.picture(fire,[-.295*w,.295*w],.09*d,[.15*h,.64*h]);
    kit.at(-.015*w,-.092*d,0,180,()=>kit.picture(fire,[-.23*w,.23*w],0,[.145*h,.455*h]));
    for(let i=0;i<3;i++) for(let j=0;j<38;j++){
      const x=(rand()-.5)*.46*w, y=(i*.13-.145+.087*rand())*d;
      const r=(.003+.005*rand())*h;
      kit.ball(rand()<.2?spark:coal,x,y,.18*h,r,2,.7,.55,6);
    }
    for(let i=0;i<17;i++) kit.ball(spark,(rand()-.5)*.4*w,-.12*d,(.21+.31*rand())*h,.0014*h,1,1,2,6);
    kit.lamp([0,-.31*d,.29*h],[.9,.42,.14],{r:.09*h});
  });
  return {group:kit.build('Hearth glow',{cast:false}),lamps:kit.lamps,
    dispose(){map.dispose(); fire.dispose(); coal.dispose(); spark.dispose();}};
}
