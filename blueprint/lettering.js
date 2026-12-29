// Original single-stroke lettering for Studio cards, shared by the CLI and browser.
// Each path lists x,y pairs on an eight-unit cap height. The stroke width and
// spacing scale with the text, so labels do not depend on installed fonts.
const oval=[2,2, 3,2, 4.5,3, 5,4.5, 5,5.5, 4.5,7, 3,8, 2,8, .5,7, 0,5.5, 0,4.5, .5,3, 2,2];
const stem=[0,0, 0,8], arch=[0,4, 1,2.5, 2,2, 3,2, 4,2.5, 4.5,3.5, 4.5,8];
const paths={
  A:[[0,8, 3,0, 6,8],[1,5, 5,5]],
  C:[[6,1, 4.5,0, 2,0, 0,2, 0,6, 2,8, 4.5,8, 6,7]],
  E:[stem,[0,0, 5,0],[0,4, 4,4],[0,8, 5,8]],
  F:[stem,[0,0, 5,0],[0,4, 4,4]],
  L:[stem,[0,8, 5,8]],
  M:[[0,8, 0,0, 3,4.8, 6,0, 6,8]],
  O:[[2,0, 4,0, 6,2, 6,6, 4,8, 2,8, 0,6, 0,2, 2,0]],
  R:[stem,[0,0, 4,0, 5.5,1.5, 5.5,3, 4,4.5, 0,4.5],[2.5,4.5, 6,8]],
  T:[[0,0, 6,0],[3,0, 3,8]],
  U:[[0,0, 0,6, 2,8, 4,8, 6,6, 6,0]],
  V:[[0,0, 3,8, 6,0]],
  '%':[[0,8, 6,0],[0,1, 1,0, 2,1, 1,2, 0,1],[4,7, 5,6, 6,7, 5,8, 4,7]],
  '+':[[0,4, 6,4],[3,1, 3,7]],
  '<':[[5,0, 0,4, 5,8]],
  '—':[[0,4, 5,4]],
  '²':[[0,.7, .7,0, 2.2,0, 3,.9, 3,1.6, 0,4.3, 3,4.3]],
  B:[stem,[0,0, 4,0, 5,1, 5,3, 4,4, 0,4],[4,4, 5.5,5, 5.5,7, 4,8, 0,8]],
  D:[stem,[0,0, 3,0, 5,1, 6,3, 6,5, 5,7, 3,8, 0,8]],
  G:[[6,1, 4.5,0, 2,0, .5,1.5, 0,3, 0,5, .5,6.5, 2,8, 4.5,8, 6,7, 6,4.5, 3.5,4.5]],
  H:[stem,[0,4, 6,4],[6,0, 6,8]],
  I:[[0,0, 3,0],[1.5,0, 1.5,8],[0,8, 3,8]],
  N:[stem,[0,0, 6,8, 6,0]],
  P:[stem,[0,0, 4,0, 5.5,1.5, 5.5,3, 4,4.5, 0,4.5]],
  S:[[5.5,1, 4,0, 1.5,0, 0,1.25, 0,2.5, 1.5,3.5, 4.5,4.5, 5.5,5.5, 5.5,7, 4,8, 1.5,8, 0,7]],
  J:[[5,0, 5,6, 3.5,8, 1.5,8, 0,6.5]],
  K:[stem,[5.5,0, 0,5],[2,3.4, 5.5,8]],
  Q:[[2,0, 4,0, 6,2, 6,6, 4,8, 2,8, 0,6, 0,2, 2,0],[3.8,5.6, 6.2,8.4]],
  W:[[0,0, 1.8,8, 3.5,2.5, 5.2,8, 7,0]],
  X:[[0,0, 5.5,8],[5.5,0, 0,8]],
  Y:[[0,0, 3,4, 6,0],[3,4, 3,8]],
  Z:[[0,0, 5.5,0, 0,8, 5.5,8]],
  '-':[[0,4, 3.5,4]],
  "'":[[0,0, 0,2]],
  '&':[[6,8, 1.2,2.4, 1.2,1, 2.2,0, 3.2,0, 4,1, 4,2, .3,5, 0,6.5, 1.2,8, 3,8, 5.8,5]],
  '#':[[1.8,.5, 1,7.5],[4.6,.5, 3.8,7.5],[.4,2.8, 5.6,2.8],[0,5.3, 5.2,5.3]],
  ':':[[0,3, 0,3],[0,7, 0,7]],
  '(':[[2,-.5, .5,2, .5,6, 2,8.5]],
  ')':[[0,-.5, 1.5,2, 1.5,6, 0,8.5]],
  c:[[4.5,3,3,2,1.5,2,0,3.5,0,6.5,1.5,8,3,8,4.5,7]],
  l:[stem],
  m:[[0,8,0,2],[0,3,1.5,2,2.5,2,3.3,3,3.3,8],[3.3,3,4.5,2,5.5,2,6.5,3,6.5,8]],
  y:[[0,2,2.4,8],[4.8,2,2,9,.8,10,0,10]],
  a:[[.5,2.8, 2,2, 3.5,2, 4.5,3, 4.5,8],[4.5,4.5, 1.5,4.5, 0,5.5, 0,7, 1.5,8, 3,8, 4.5,6.5]],
  d:[oval,[5,0, 5,8]],
  e:[[5,6.9, 3.5,8, 2,8, .5,7, 0,5.5, 0,4.5, .5,3, 2,2, 3,2, 4.5,3, 5,4.8, 0,4.8]],
  f:[[1,8, 1,1, 2,0, 3.5,0],[0,2.5, 3,2.5]],
  h:[stem,arch],
  i:[[0,0, 0,0],[0,2.5, 0,8]],
  n:[[0,2, 0,8],arch],
  o:[oval],
  p:[oval,[0,2, 0,10]],
  r:[[0,2, 0,8],[0,4, 1,2.5, 2.5,2, 3,2]],
  s:[[4,2.6, 3,2, 1.5,2, .25,2.75, .25,4, 1.25,4.6, 3.5,5.4, 4.25,6, 4.25,7, 3,8, 1.25,8, 0,7.3]],
  t:[[1,.5, 1,7, 2,8, 3.2,8],[0,2.5, 3,2.5]],
  u:[[0,2, 0,6.5, 1,8, 3,8, 4.5,6.5],[4.5,2, 4.5,8]],
  '!':[[0,0, 0,5],[0,8, 0,8]],
  '.':[[0,8, 0,8]],
  ',':[[1,7.5, 0,9.5]],
  '/':[[0,8.5, 4,-.5]],
  0:[[2,0, 3,0, 4.5,1, 5,3, 5,5, 4.5,7, 3,8, 2,8, .5,7, 0,5, 0,3, .5,1, 2,0]],
  1:[[.5,1.5, 2.5,0, 2.5,8],[.5,8, 4.5,8]],
  2:[[0,1.5, 1.5,0, 3.5,0, 5,1.5, 5,3, 0,8, 5,8]],
  3:[[0,0, 5,0, 2,3.5, 4,3.5, 5,5, 5,6.5, 3.5,8, 1.5,8, 0,7]],
  4:[[4,8, 4,0, 0,5.5, 5.5,5.5]],
  5:[[5,0, 0,0, 0,3.5, 3.5,3.5, 5,5, 5,6.5, 3.5,8, 1.5,8, 0,7]],
  6:[[4.5,.5, 3,0, 1.5,.5, 0,3, 0,6.5, 1.5,8, 3.5,8, 5,6.5, 5,5, 3.5,3.5, 2,3.5, 0,5]],
  7:[[0,0, 5,0, 1.5,8]],
  8:[[1.5,0, 3.5,0, 5,1.5, 5,2.5, 3.5,4, 1.5,4, 0,2.5, 0,1.5, 1.5,0],[1.5,4, 0,5.5, 0,6.5, 1.5,8, 3.5,8, 5,6.5, 5,5.5, 3.5,4]],
  9:[[.5,7.5, 2,8, 3.5,7.5, 5,5, 5,1.5, 3.5,0, 1.5,0, 0,1.5, 0,3, 1.5,4.5, 3,4.5, 5,3]]
};

// Capitals only. Leave out the characters that have no path.
export const capitals=s=>[...s.toUpperCase()].filter(c=>c===' '||paths[c]).join('').replace(/ +/g,' ').trim();

export function lettering(line,text,x,y,size,ink,right=false,centerWidth=0){
  const advance=c=>c===' '?4:Math.max(...paths[c].flat().filter((_,i)=>i%2===0))+2.6;
  if(right||centerWidth){
    const width=[...text].reduce((w,c)=>w+advance(c),0)-2.6;
    if(centerWidth)size=Math.min(size,centerWidth/width);
    x-=size*width*(right?1:.5);
  }
  for(const c of text){
    for(const path of paths[c]??[])for(let i=2;i<path.length;i+=2)
      line(x+path[i-2]*size,y+path[i-1]*size,x+path[i]*size,y+path[i+1]*size,size*1.15,ink);
    x+=size*advance(c);
  }
}

export const decodeText='PuttyPNG.com/llm for decode instructions';

export function drawing(side,palette) {
  const base=new Uint8Array(side*side);
  const rect=(x,y,w,h,color)=>{
    for(let j=Math.round(y);j<Math.round(y+h);j++)
      base.fill(color,j*side+Math.round(x),j*side+Math.round(x+w));
  };
  // Blend edges into solid labels so the lettering survives a small preview.
  // Allocate a fixed ramp per ink. Base indices must stay within one byte.
  function brush(ink,paper=0){
    const ramp=[paper];
    for(let a=1;a<8;a++){
      const rgb=palette[paper].map((n,c)=>Math.round(n+(palette[ink][c]-n)*a/8));
      ramp.push(palette.push(rgb)-1);
    }
    return [...ramp,ink];
  }
  function line(x,y,u,v,width,ink){
    const dx=u-x,dy=v-y,length=dx*dx+dy*dy||1,r=width/2+.5;
    for(let j=Math.floor(Math.min(y,v)-r);j<=Math.max(y,v)+r;j++){
      for(let i=Math.floor(Math.min(x,u)-r);i<=Math.max(x,u)+r;i++){
        const t=Math.min(1,Math.max(0,((i-x)*dx+(j-y)*dy)/length));
        const opacity=Math.round(8*(r-Math.hypot(i-x-t*dx,j-y-t*dy)));
        if(opacity<=0||i<0||j<0||i>=side||j>=side)continue;
        const k=j*side+i;
        if(opacity>ink.indexOf(base[k]))base[k]=ink[Math.min(opacity,8)];
      }
    }
  }

  return {base,palette,rect,brush,line};
}
