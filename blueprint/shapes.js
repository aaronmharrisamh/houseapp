// Store the shapes of a house in a small form inside a PuttyPNG. The package
// keeps three corners for each triangle, so a curtain can hold the same point
// six times. Here each point is stored once, equal meshes and transforms are
// stored once, and equal kinds of numbers are kept together for the compressor.
// openShapes returns exactly the same groups.
const STEP=1e4, NORMAL=1e3, MAX_NUMBERS=16e6;
const check=ok=>{if(!ok)throw Error('This PuttyPNG contains an invalid shape.');};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sums=list=>{let n=0;return list.map(x=>n+=x);};
const steps=list=>list.map((x,i)=>i?x-list[i-1]:x);

// The direction of the surface at each point, from its triangles. Use only
// operations that every JS engine rounds in the same way.
function directions([x,y,z],corners){
  const sum=x.map(()=>[0,0,0]);
  for(let i=0;i<corners.length;i+=3){
    const [a,b,c]=corners.slice(i,i+3);
    const ux=x[b]-x[a],uy=y[b]-y[a],uz=z[b]-z[a],vx=x[c]-x[a],vy=y[c]-y[a],vz=z[c]-z[a];
    const face=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
    for(const j of [a,b,c])for(let k=0;k<3;k++)sum[j][k]+=face[k];
  }
  return sum.map(([a,b,c])=>{
    const length=Math.sqrt(a*a+b*b+c*c)||1;
    return [a,b,c].map(v=>Math.round(v/length*NORMAL));
  });
}

function packMesh(args){
  const [p,n,uv,mapped]=args,seen=new Map(),points=[],corners=[];
  const flat=uv.every(v=>v===0);
  for(let i=0;i<p.length/3;i++){
    const point=[0,1,2].map(k=>Math.round(p[i*3+k]*STEP));
    for(let k=0;k<3;k++)point.push(Math.round(n[i*3+k]*NORMAL));
    if(!flat)point.push(Math.round(uv[i*2]*STEP),Math.round(uv[i*2+1]*STEP));
    const key=point.join();
    if(!seen.has(key)){seen.set(key,points.length);points.push(point);}
    corners.push(seen.get(key));
  }
  const columns=points[0].map((_,k)=>points.map(point=>point[k]));
  const guess=directions(columns,corners);
  let next=0;
  const mesh={
    // A smooth surface has almost equal steps between points. Try the change of the step too.
    at:columns.slice(0,3).map(steps),
    turn:[0,1,2].map(k=>columns[3+k].map((v,i)=>v-guess[i][k])),
    corners:corners.map(j=>j===next?(next++,0):next-j),mapped
  };
  const bent=mesh.at.map(steps);
  if(JSON.stringify(bent).length<JSON.stringify(mesh.at).length)Object.assign(mesh,{at:bent,bent:true});
  if(!flat)mesh.uv=columns.slice(6).map(steps);
  return same(openMesh(mesh),args)?mesh:{args};
}

function openMesh(mesh){
  if(mesh.args)return mesh.args;
  const {at,turn,uv,corners:back,mapped,bent}=mesh;
  for(const list of [at,turn,...uv?[uv]:[]])check(Array.isArray(list)&&list.length===(list===uv?2:3)&&
    list.every(c=>Array.isArray(c)&&c.length===at[0].length&&c.every(Number.isSafeInteger)));
  check(Array.isArray(back)&&back.length%3===0&&back.every(count));
  let next=0;
  const corners=back.map(n=>n?next-n:next++);
  check(corners.every(j=>j>=0)&&next===at[0].length);
  const place=at.map(c=>sums(bent?sums(c):c)),guess=directions(place,corners),map=uv?.map(sums);
  const p=[],n=[],t=[];
  for(const j of corners){
    for(let k=0;k<3;k++){p.push(place[k][j]/STEP);n.push((turn[k][j]+guess[j][k])/NORMAL);}
    t.push(map?map[0][j]/STEP:0,map?map[1][j]/STEP:0);
  }
  return [p,n,t,mapped];
}

// Name the fields of a short list by position. The items of a longer list share one column.
const child=(path,i,length)=>path+'.'+(length>3&&path.includes('.')?'*':i);
function put(columns,path,value){
  const add=(key,v)=>(columns[key]??=[]).push(v);
  if(!Array.isArray(value))return add(path,value);
  add(path+'#',value.length);
  value.forEach((v,i)=>put(columns,child(path,i,value.length),v));
}
function reader(columns){
  const used=new Map();
  const take=key=>{
    const i=used.get(key)??0;
    check(Object.hasOwn(columns,key)&&Array.isArray(columns[key])&&i<columns[key].length);
    used.set(key,i+1);
    return columns[key][i];
  };
  return function read(path){
    if(!Object.hasOwn(columns,path+'#'))return take(path);
    const length=take(path+'#'),list=[];
    check(count(length));
    for(let i=0;i<length;i++)list.push(read(child(path,i,length)));
    return list;
  };
}

export function packShapes(house){
  const meshes=[],moves=[],known=new Map();
  const share=(list,value,make=v=>v)=>{
    const key=(list===meshes?'mesh':'move')+JSON.stringify(value);
    if(!known.has(key)){known.set(key,list.length);list.push(make(value));}
    return known.get(key);
  };
  const groups=house.groups.map(group=>{
    if(!Array.isArray(group.parts))return group;
    const kinds=[],finishes=[],turns=[],columns={};
    for(const [kind,finish,args,move] of group.parts){
      kinds.push(kind);finishes.push(finish);turns.push(share(moves,move));
      if(kind==='mesh'&&Array.isArray(args))put(columns,'mesh',share(meshes,args,packMesh));
      else put(columns,kind,args);
    }
    return {...group,parts:{kinds,finishes,moves:turns,columns}};
  });
  const packed={...house,groups,shapes:{meshes,moves}};
  // Keep the usual form if any value would change.
  return same(openShapes(packed).groups,house.groups)?packed:house;
}

export function openShapes(data){
  if(!data?.shapes)return data;
  const {shapes,...house}=data,{meshes,moves}=shapes;
  check(Array.isArray(meshes)&&Array.isArray(moves)&&Array.isArray(house.groups));
  const open=meshes.map(openMesh);
  let numbers=0;
  house.groups=house.groups.map(group=>{
    if(!group.parts?.kinds)return group;
    const {kinds,finishes,moves:turns,columns}=group.parts,read=reader(columns);
    check([kinds,finishes,turns].every(list=>Array.isArray(list)&&list.length===kinds.length));
    return {...group,parts:kinds.map((kind,i)=>{
      let args=read(kind);
      if(kind==='mesh'&&count(args)){
        check(args<open.length);
        args=[...open[args]];
        // A few bytes can point to a large mesh many times.
        check((numbers+=args[0].length*8/3)<=MAX_NUMBERS);
      }
      check(count(turns[i])&&turns[i]<moves.length);
      return [kind,finishes[i],args,moves[turns[i]]];
    })};
  });
  return house;
}
