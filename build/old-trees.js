// Finds the simple trees of earlier versions and gives each one a recipe for the tree engine.
// A person starts the change in the Trees panel. Nothing here runs when a house opens.
// Three old forms have fixed proportions, so a match is certain. Other plants stay as they are.
import {feet} from '../layout/shell.js';
import {outdoor,treeSeed} from '../layout/outdoor.js';
import {limits,treeBlock,treeRecipe} from '../v001/trees.js';
import {editDraft} from './edit.js';

const near=(a,b,part=.012,least=.006)=>Math.abs(a-b)<=Math.max(least,Math.abs(b)*part);
const short=v=>Math.round(v*1000)/1000, bark=finish=>/bark/i.test(finish);
const move=(m,[x,y,z])=>m?[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]):[x,y,z];
// Upright, with its true height. A round tree can have a different width.
const upright=(m,exact=true)=>!m||near(m[10],1)&&[m[2],m[6],m[8],m[9]].every(v=>Math.abs(v)<1e-4)&&(!exact||near(Math.hypot(m[0],m[1]),1)&&near(Math.hypot(m[4],m[5]),1));

// Select the species from the name, then from the form and the color of the leaves.
export function kindOf({name='',finish='',form='round',height,spread}) {
  const season=!finish||/^(leaf|hedge|foliage)/.test(finish)&&!/(Gold|Rust|Ochre|Bronze|Red)$/.test(finish)?'summer':
    /autumn|gold|rust|ochre|bronze|red|orange|amber/i.test(finish)?'autumn':/pink|blossom|petal|lime/i.test(finish)?'spring':'summer';
  const called=/maple|oak|pine|spruce|\bfir\b|cedar|evergreen|conifer/i.exec(name)?.[0].toLowerCase();
  const species=called==='maple'||called==='oak'?called:called||form==='layers'||form==='item'&&/evergreen|cedar|spruce|pine/i.test(finish)?'pine':
    /bronze|rust|ochre/i.test(finish)||spread>=height*.95?'oak':'maple';
  return {species,season};
}

// The tree of the "tree" kind: a post, eleven branches with one ball each, and a ball on top.
function itemTree(parts,at) {
  const [post,...rest]=parts.slice(at,at+24), args=post?.[2], top=rest[22]?.[2];
  if(rest.length!==23 || post[0]!=='post' || !bark(post[1]) || !upright(post[3]) || rest[22][0]!=='ball') return null;
  const height=args[2][1]/.72, spread=top[4]/.29, depth=top[5]/.29;
  if(args[0]||args[1]||args[2][0]||!near(top[2],.8*height)||!near(top[6],.2*height)||!near(args[3],Math.min(spread,depth,height)*.042)) return null;
  for(let i=0;i<11;i++) {
    const [bar,ball]=rest.slice(i*2,i*2+2), a=i*2.4;
    if(bar[0]!=='bar'||!bark(bar[1])||ball[0]!=='ball'||!near(ball[2][0],Math.cos(a)*spread*.29,.012,.02)||!near(ball[2][1],Math.sin(a)*depth*.29,.012,.02)||!near(ball[2][2],height*(.48+i*.028))) return null;
  }
  const m=post[3];
  return {count:24,form:'item',finish:common(rest.filter(p=>p[0]==='ball')),height,spread,depth,at:move(m,[0,0,0]),turn:m?Math.atan2(m[1],m[0])*180/Math.PI:0};
}

// The evergreen: a short post and 24 cones.
function coneTree(parts,at) {
  const [post,...cones]=parts.slice(at,at+25), args=post?.[2];
  if(cones.length!==24 || post[0]!=='post' || !bark(post[1]) || !upright(post[3])) return null;
  const [low,high]=args[2], height=(high-low)*5;
  if(!near(args[3],height*.012,.03)) return null;
  let wide=0;
  for(const [i,[op,finish,cone]] of cones.entries()) {
    if(op!=='post'||finish!==cones[0][1]||cone[5]!==7||!near(cone[2][0],low+height*(.07+i/24*.86),.012,.02)||!near(cone[2][1]-cone[2][0],height*.11,.02)||!near(cone[4],cone[3]*.12,.03)) return null;
    wide=Math.max(wide,cone[3]*2);
  }
  return {count:25,form:'layers',finish:cones[0][1],height,spread:wide,depth:wide,at:move(post[3],[args[0],args[1],low]),turn:0};
}

// The tree with branches: each branch starts where another one ends. It can have small balls as leaves.
function branchTree(parts,at) {
  const [op,finish,args,matrix]=parts[at], [path,r,sides]=args??[];
  if(op!=='tube'||!bark(finish)||sides!==7||path.length!==3||!upright(matrix,false)) return null;
  const rise=path[2][2]-path[0][2], total=rise/.3;
  if(!(rise>0)||!near(r,rise*.035)||!near(path[1][2]-path[0][2],rise/2)) return null;
  const ends=[[path[2],r]], balls=[], points=path.map(p=>move(matrix,p));
  let n=1, thin=r;
  for(;at+n<parts.length;n++) {
    const [kind,color,a,m]=parts[at+n];
    if(kind==='tube'&&color===finish&&a[0].length===3) {
      const from=ends.find(([p,thick])=>a[1]<thick*.64&&p.every((v,i)=>near(v,a[0][0][i],0,.004)));
      if(!from) break;
      ends.push([a[0][2],a[1]]);
      thin=Math.min(thin,a[1]);
      points.push(move(m,a[0][2]));
    } else if(kind==='ball'&&!bark(color)&&(a[7]===6&&a[3]<1.65&&near(a[6],.7)||a[7]===7&&near(a[4],1.1)&&near(a[6],.96)&&a[3]<total*.13)) {
      const c=move(m,a);
      if(Math.hypot(c[0]-points[0][0],c[1]-points[0][1])>total*.8) break;
      balls.push(parts[at+n]);
      for(const s of [-1,1]) points.push([c[0]+s*a[3]*a[4],c[1]+s*a[3]*a[5],c[2]+s*a[3]*a[6]]);
    } else break;
  }
  if(ends.length<20||!near(thin,r*.62**4,.03)) return null;
  const size=[0,1,2].map(k=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]))), spread=(size[0]+size[1])/2;
  const base=move(matrix,[path[0][0],path[0][1],path[0][2]+.3]);
  return {count:n,form:'round',finish:balls.length?common(balls):null,height:size[2]-.3,spread,depth:spread,at:base,turn:0};
}
function common(parts) {
  const uses=new Map();
  for(const [,finish] of parts) uses.set(finish,(uses.get(finish)??0)+1);
  return [...uses].sort((a,b)=>b[1]-a[1])[0][0];
}
const fits=t=>[['height',t.height],['spread',t.spread],['spread',t.depth]].every(([key,v])=>v>=limits[key][0]&&v<=limits[key][1]);

// The old trees of a script or of a compiled house. A tree in a large group has the place of its parts.
export function oldTrees(source) {
  if(!source.format) return [...source.items??[],...source.placements??[]].filter(i=>i.kind==='tree'&&!i.species&&!i.ref).map(i=>{
    const [spread,depth,height]=(i.size??outdoor.tree.size).map(feet);
    return {id:i.id,height,spread,depth,...kindOf({name:i.id,finish:i.finish,form:'item',height,spread:Math.max(spread,depth)})};
  }).filter(fits);
  const used=new Set([...source.groups.map(g=>g.name),...source.model.levels.flatMap(l=>[l.id,...l.rooms.map(r=>r.id)])]), found=[];
  let n=1;
  for(const [group,g] of source.groups.entries()) {
    if(g.kind!=='outside'||g.tree) continue;
    for(let at=0;at<g.parts.length;at++) {
      if(!bark(g.parts[at][1])) continue;
      const old=itemTree(g.parts,at)??coneTree(g.parts,at)??branchTree(g.parts,at);
      if(!old) continue;
      const whole=old.count===g.parts.length, {count,finish,form,...tree}=old;
      let id=g.name;
      if(!whole) { while(used.has('tree-'+n)) n++; id='tree-'+n; used.add(id); }
      const kind=finish===null?{species:'maple',season:'winter'}:kindOf({name:whole?id:'',finish,form,height:tree.height,spread:Math.max(tree.spread,tree.depth)});
      if(fits(tree)) found.push({id,...tree,...kind,group,from:at,count,whole,...g.cast===false?{cast:false}:{}});
      at+=count-1;
    }
  }
  return found;
}

export function replaceOldTrees(source,trees=oldTrees(source)) {
  if(!source.format) {
    const all=[...source.items??[],...source.placements??[]];
    const next=editDraft(source,trees.map(t=>({id:t.id,set:{species:t.species,season:t.season,
      ...all.find(i=>i.id===t.id).size?{}:{size:outdoor.tree.size}}})));
    // The season gives the leaf colors now.
    for(const t of trees) delete [...next.items??[],...next.placements??[]].find(i=>i.id===t.id).finish;
    return next;
  }
  const {studio,...house}=structuredClone(source), added=new Map();
  for(const t of trees.toReversed()) {
    const g=house.groups[t.group], at=t.at.map(short), [spread,depth]=[t.spread,t.depth].map(short);
    const tree=treeRecipe({species:t.species,height:short(t.height),spread:spread===depth?spread:[spread,depth],season:t.season,seed:treeSeed({id:t.id})});
    const group={name:t.id,kind:'outside',at,turn:short(t.turn),parts:[],blocks:[treeBlock(tree,at)],tree,...t.cast===false?{cast:false}:{}};
    if(t.whole) house.groups[t.group]={...g,...group};
    else {
      g.parts.splice(t.from,t.count);
      if(!added.has(t.group)) added.set(t.group,[]);
      added.get(t.group).unshift(group);
    }
  }
  house.groups=house.groups.flatMap((g,i)=>[...added.has(i)&&!g.parts.length&&!g.blocks.length?[]:[g],...added.get(i)??[]]);
  return house;
}
