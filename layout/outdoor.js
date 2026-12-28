import { species, seasons, treeBlock, treeRecipe } from '../v001/trees.js';

// Outdoor parts use feet. The origin is the center of the base. The front faces -y.
const span = (r, center = 0) => [center - r, center + r];
const part = (size, description, draw) => ({ size, kind:'outside', description, draw });
const count = (length, spacing) => Math.max(1, Math.min(128, Math.ceil(length / spacing)));

export const outdoor = {
  roof: part([30, 36, 8], 'Front gable with a ridge along y. Place the base at the wall tops.', (k,s,w,d,h) => {
    const x=w/2, y=d/2, inset=Math.min(0.85,d/6), t=Math.min(0.24,h/9);
    const roof=s.finish??'shingles';
    k.profile('siding',[[-x,0],[x,0],[0,h-t]],span(y-inset));
    const slope=[[-x,0],[0,h-t],[x,0],[x,t],[0,h],[-x,t]];
    k.profile(roof,slope,span(y-inset*.24));
    // Fascia at the overhangs, eave gutters and recessed slat vents on both ends.
    for(const sign of [-1,1]) {
      const end=sign*(y-inset*0.12);
      k.profile('trim',slope,span(.12*inset,end));
      const gutter=Math.min(x*.06,.18);
      k.box('trim',span(gutter,sign*(x-gutter)),span(y),[0,t*1.8]);
      const vent=Math.min(w*.06,h*.16), face=sign*(y-inset);
      k.box('trim',span(vent),span(inset*.1,face),[.38*h,.68*h]);
      k.box('darkSteel',span(vent*.85),span(inset*.03,face+sign*inset*.09),[.41*h,.65*h]);
      for(let i=0;i<6;i++) {
        const z=h*(.42+.04*i);
        k.box('trim',span(vent*.86),span(inset*.04,face+sign*inset*.14),[z,z+.015*h]);
      }
    }
  }),

  deck: part([14, 10, 2.5], 'Raised plank deck. Its walking surface is at the specified height. Add rails separately.', (k,s,w,d,h) => {
    const x=w/2, y=d/2, wood=s.finish??'deck', boards=count(d,.48);
    const t=Math.min(.12,h*.18), frame=Math.min(.6,h*.4), r=Math.min(.22,x/5,y/5);
    for(let i=0;i<boards;i++) k.box(wood,span(x),span(.49*d/boards,(i+.5)*d/boards-y),[h-t,h]);
    const bays=count(w,7);
    for(const sign of [-1,1]) {
      const beam=sign*(y-r*1.5);
      k.box(wood,span(x),span(r,beam),[h-t-frame,h-t]);
      for(let i=0;i<=bays;i++) {
        const u=(2*i/bays-1)*(x-r*1.5);
        k.box(wood,span(r,u),span(r,beam),[0,h-t-frame]);
        k.block(span(r,u),span(r,beam),[0,h-t]);
      }
    }
    const joists=count(w,1.5);
    for(let i=0;i<=joists;i++) {
      const u=(2*i/joists-1)*(x-r*.4);
      k.box(wood,span(r*.4,u),span(y-2.5*r),[h-t-frame,h-t]);
    }
  }),

  railing: part([8, .45, 3.2], 'Straight rail along x with capped posts and metal balusters.', (k,s,w,d,h) => {
    const wood=s.finish??'deck', r=Math.min(d/2,w/6), x=w/2-r, bays=count(w,6);
    for(let i=0;i<=bays;i++) {
      const u=x*(2*i/bays-1);
      k.box(wood,span(r*.8,u),span(r*.8),[0,.96*h]);
      k.box(wood,span(r,u),span(r),[.96*h,h]);
    }
    for(const z of [[.09*h,.14*h],[.87*h,.93*h]]) k.box(wood,span(x),span(r*.68),z);
    const bars=count(2*x/bays,.39);
    for(let i=1;i<bars*bays;i++) {
      if(i%bars===0) continue;
      k.post('blackMetal',x*(2*i/(bars*bays)-1),0,[.14*h,.87*h],r*.15,r*.15,8);
    }
    k.block(span(w/2),span(r),[0,h]);
  }),

  garageDoor: part([16,.45,7], 'Sectional garage door with casing. Use style glazed for top windows (default) or solid for four raised panel rows.', (k,s,w,d,h) => {
    if (s.style !== undefined && !['glazed','solid'].includes(s.style)) throw Error('Use garageDoor style glazed or solid.');
    const x=w/2, y=d/2, door=s.finish??'garageDoor', edge=Math.min(.26,w*.08,h*.08);
    const cols=count(w,4.25), dx=(w-2*edge)/cols, dz=(h-edge)/4;
    k.box('darkSteel',span(x),[0,y],[0,h]);
    for(const sign of [-1,1]) k.box('trim',span(edge/2,sign*(x-edge/2)),[-y,0],[0,h-edge]);
    k.box('trim',span(x),[-y,0],[h-edge,h]);
    for(let row=0;row<4;row++) {
      const z=row*dz;
      k.box(door,span(x-edge),[-.35*y,0],[z+.01*dz,z+.99*dz]);
      for(let col=0;col<cols;col++) {
        const cx=-x+edge+(col+.5)*dx, [a,b]=span(.43*dx,cx), low=z+.14*dz, high=z+.86*dz;
        if(row===3 && s.style !== 'solid') {
          k.box('darkGlass',[a,b],[-.45*y,-.35*y],[low,high]);
          k.box(door,span(dx*.012,cx),[-.54*y,-.45*y],[low,high]);
          k.box(door,[a,b],[-.56*y,-.45*y],span(.024*dz,(low+high)/2));
        } else k.panel(door,[[a,low],[b,low],[b,high],[a,high]],-.35*y,-1,.25*y,Math.min(.12,.1*dx,.1*dz));
      }
    }
    k.block(span(x),span(y),[0,h]);
  }),

  porch: part([10,6,10], 'Covered entrance with two front columns. Walk at the base elevation.', (k,s,w,d,h) => {
    const x=w/2, y=d/2, r=Math.min(.45,x/4,y/3), trim=s.finish??'trim', v=-y+1.5*r;
    k.box('concrete',span(x),span(y),[0,Math.min(.01,h*.005)]);
    for(const u of [r*1.5-x,x-r*1.5]) {
      k.box('stone',span(r,u),span(r,v),[0,.2*h]);
      k.box(trim,span(1.1*r,u),span(1.1*r,v),[.2*h,.23*h]);
      k.post(trim,u,v,[.23*h,.76*h],.73*r,.58*r);
      k.box(trim,span(.9*r,u),span(.9*r,v),[.76*h,.8*h]);
      k.block(span(r,u),span(r,v),[0,.8*h]);
    }
    k.box(trim,span(x),span(y),[.8*h,.855*h]);
    k.box('shingles',span(x),span(y),[.855*h,.88*h]);
    k.profile('shingles',[[-x,.88*h],[x,.88*h],[0,h]],span(y));
    k.post('blackMetal',0,0,[.74*h,.8*h],r*.4);
    k.ball('bulb',0,0,.73*h,Math.min(.025*h,.5*r));
  }),

  chimney: part([3.5,2,8], 'Masonry shaft with a stone crown and two rain caps.', (k,s,w,d,h) => {
    const x=w/2, y=d/2, brick=s.finish??'brick', r=Math.min(w*.09,d*.2);
    k.box(brick,span(.85*x),span(.85*y),[0,.83*h]);
    k.box(brick,span(.93*x),span(.93*y),[.83*h,.87*h]);
    k.box('stone',span(x),span(y),[.87*h,.91*h]);
    for(const u of [-x/2,x/2]) {
      k.post('darkSteel',u,0,[.91*h,.98*h],r);
      k.post('blackMetal',u,0,[.98*h,h],r*1.3,r*.75);
    }
    k.block(span(.85*x),span(.85*y),[0,.91*h]);
  }),

  tree: {...part([12,11,20], 'Tree from the tree engine. Always set species to maple, oak or pine. Size is [spread, depth, height] in feet. Larger trees get more branches and leaves. Optional: season, seed from 1 to 9999 for a different form, leaves from 0 to 2 for the density, trunk for the diameter in feet, and finish for one leaf color. A tree without species keeps the simple shape of earlier houses.', (k,s,w,d,h) => {
    const r=Math.min(w,d,h)*.042;
    k.post('bark',0,0,[0,.72*h],r,.28*r,10);
    k.block(span(r),span(r),[0,.72*h]);
    for(let i=0;i<11;i++) {
      const a=i*2.4, u=Math.cos(a)*w*.29, v=Math.sin(a)*d*.29, z=h*(.48+i*.028);
      k.bar('bark',[0,0,z-.2*h],[u,v,z],r*.5,r*.6);
      k.ball(s.finish??(i%3?'hedge':'leaf'),u,v,z,1,.21*w,.21*d,.18*h,10);
    }
    k.ball(s.finish??'leaf',0,0,.8*h,1,.29*w,.29*d,.2*h,12);
  }), species:Object.fromEntries(Object.entries(species).map(([id,{size:[wide,high]}])=>[id,{size:[wide,wide,high]}])), seasons },

  shrub: part([4,3,3], 'Low clipped shrub. Finish sets the leaf color.', (k,s,w,d,h) => {
    k.ball(s.finish??'hedge',0,0,.5*h,1,w*.4,d*.4,.5*h,12);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      k.ball(s.finish??(i%2?'evergreen':'hedge'),Math.cos(a)*.28*w,Math.sin(a)*.28*d,.42*h,1,.22*w,.22*d,(.35+.05*Math.cos(3*a))*h,8);
    }
    k.block(span(w*.4),span(d*.4),[0,.85*h]);
  })
};

// A tree with a species is a recipe, not a list of parts. The name gives the seed, so a row of
// trees does not look the same but can still share shapes.
export const treeSeed = s => s.seed ?? 1+[...s.id].reduce((n,c)=>(n*31+c.charCodeAt(0))%9973,7);
const settings = ['species','season','seed','leaves','trunk'];
export function treeItem(s,at,size) {
  if(s.kind!=='tree' || s.species===undefined) {
    const extra=settings.find(key=>s[key]!==undefined);
    if(extra) throw Error(s.kind==='tree'?'Give the tree a species: '+Object.keys(species).join(', ')+'.':'Use '+extra+' only for a tree.');
    return null;
  }
  const {season,leaves,trunk,finish}=s, [w,d,h]=size;
  const seed=treeSeed(s);
  const tree=treeRecipe(JSON.parse(JSON.stringify({species:s.species,height:h,spread:w===d?w:[w,d],season,leaves,trunk,seed,finish})));
  return {tree,blocks:[treeBlock(tree,at)]};
}
// A tree with no size gets the usual size, up to 12 percent smaller or larger.
export function treeSize(s) {
  if(s.kind!=='tree' || !Object.hasOwn(species,s.species??'')) return null;
  const part=.88+.24*(treeSeed(s)*.618%1);
  return outdoor.tree.species[s.species].size.map(v=>Math.round(v*part*10)/10);
}
