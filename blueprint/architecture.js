import {span} from './projection.js';

// Use the same column-major transforms and local axes as the V001 kit.
// Return architectural surfaces only. The scene also contains neighboring
// buildings, furniture, terrain and thousands of small trim parts.
export function architecturalFaces(groups,[X,Y,Z]){
  const faces=[];
  const near=([x,y,z])=>x>X[0]-12&&x<X[1]+12&&y>Y[0]-12&&y<Y[1]+12&&z>Z[0]-2&&z<Z[1]+32;
  for(const g of groups){
    if(g.kind==='furniture'||g.kind==='decoration'||/neighbo|outside-far|distant/i.test(g.name))continue;
    const porch=/porch|portico|veranda/i.test(g.name),chimney=/chimney/i.test(g.name);
    const garage=/overhead|garage[- ]?(door|front)/i.test(g.name)||g.parts.some(p=>p[1]==='garageDoor');
    const cover=/gable|roof|shingle|dormer|ridge/i.test(g.name);
    for(const [op,material,args,m] of g.parts){
      const roof=/shingle|roof/i.test(material)||op==='profile'&&cover&&args[0].length>=5&&material!=='trim';
      const point=([x,y,z])=>m?[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]):[x,y,z];
      function face(vertices,kind='detail'){
        if(faces.length>=1800)return;
        const poly=vertices.map(point);
        if(poly.every(near))faces.push({poly,kind});
      }
      if(faces.length>=1800)return faces;
      if(op==='profile'&&(roof||cover&&/siding|brick|stone/.test(material))){
        const [poly,depth]=args;
        if(span(depth)<.6)continue;
        // Keep every break in the top slope, including shed and stepped roofs.
        const heights=new Map();
        for(const [x,z] of poly)heights.set(x,Math.max(heights.get(x)??-Infinity,z));
        const ridge=[...heights].sort((a,b)=>a[0]-b[0]);
        const ends=depth.map(y=>ridge.map(([x,z])=>[x,y,z]));
        if(!roof){
          for(const y of depth)face(poly.map(([x,z])=>[x,y,z]),'gable');
          continue;
        }
        for(const end of ends)if(end.length>2)face(end,'gable');
        for(let i=1;i<ridge.length;i++)face([ends[0][i-1],ends[0][i],ends[1][i],ends[1][i-1]],'roof');
      }else if(op==='mesh'&&(roof||cover||porch||/facade|exterior|canopy/i.test(g.name))){
        const p=args[0];
        for(let i=0;i<p.length&&faces.length<1800;i+=9)
          face([p.slice(i,i+3),p.slice(i+3,i+6),p.slice(i+6,i+9)],roof?'mesh':'gable');
      }else if((op==='solid'||op==='flat')&&(roof||cover||porch)){
        const [poly,height]=args,z=op==='solid'?height[1]:height;
        face(poly.map(p=>[...p,z]),roof?'roof':'detail');
        if(op==='solid')for(let i=0;i<poly.length;i++){
          const a=poly[i],b=poly[(i+1)%poly.length];
          face([[...a,height[0]],[...b,height[0]],[...b,z],[...a,z]]);
        }
      }else if(op==='box'&&(roof||porch||chimney||garage)){
        const [x,y,z]=args;
        if(garage&&!roof){
          if(span(x)>4&&span(z)>4&&span(y)<1)face([[x[0],y[0],z[0]],[x[1],y[0],z[0]],[x[1],y[0],z[1]],[x[0],y[0],z[1]]],'door');
          continue;
        }
        if(!roof&&!chimney&&Math.max(span(x),span(y),span(z))<1.6)continue;
        const top=[[x[0],y[0]],[x[1],y[0]],[x[1],y[1]],[x[0],y[1]]];
        face(top.map(a=>[...a,z[1]]),roof?'roof':'detail');
        if(span(z)>.25)for(let i=0;i<4;i++){
          const a=top[i],b=top[(i+1)%4];
          face([[...a,z[0]],[...b,z[0]],[...b,z[1]],[...a,z[1]]]);
        }
      }else if(op==='post'&&porch&&span(args[2])>1){
        const [x,y,z,r]=args;
        for(const side of [-1,1])face(z.map(h=>[x+side*r,y,h]));
      }else if(op==='bar'&&(roof||porch))face(args.slice(0,2));
    }
  }
  return faces;
}
