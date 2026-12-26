// Fitted objects face -y. Only the widths in a kitchen unit list use inches.
function fixture(size, description, draw) {
  return { size, kind:'fixed', description, draw(k,s,w,d,h) {
    draw(k,s,w,d,h);
    k.block([-w/2,w/2],[-d/2,d/2],[0,h]);
  } };
}

function front(k, finish, metal, a,b,y,lo,hi, pull = .5) {
  const w = b-a, h = hi-lo, x = a + pull*w;
  const box = (x,z) => k.box(finish,x,[y-.04,y],z);
  k.box(finish,[a,b],[y,y+.03],[lo,hi]);
  for (const edge of [a,b-.09*w]) box([edge,edge+.09*w],[lo,hi]);
  for (const edge of [lo,hi-.1*h]) box([a+.09*w,b-.09*w],[edge,edge+.1*h]);
  const z = lo + h*.6;
  k.box(metal,[x-.12*w,x+.12*w],[y-.11,y-.04],[z-.024,z+.024]);
}

function basin(k,x,w,d,h,finish,metal) {
  // Surround a recessed basin with four lengths of counter. Keep the opening clear.
  const side = w*.37, rim = [h*.96,h];
  for (const a of [x-w/2,x+side]) k.box(finish,[a,a+.13*w],[-d/2,d/2],rim);
  k.box(finish,[x-side,x+side],[-d/2,-d*.36],rim);
  k.box(finish,[x-side,x+side],[d*.24,d/2],rim);
  k.box('porcelain',[x-side,x+side],[-d*.36,d*.24],[h*.80,h*.82]);
  for (const y of [-.36,.22]) k.box('porcelain',[x-side,x+side],[d*y,d*(y+.02)],[h*.82,h]);
  for (const a of [x-side,x+side-.02*w]) k.box('porcelain',[a,a+.02*w],[-.34*d,.22*d],[h*.82,h]);
  k.post('steel',x,-.06*d,[h*.82,h*.82+.01],.075);
  k.tube(metal,[[x,.35*d,h],[x,.35*d,h+.55],[x,.2*d,h+.8],[x,.04*d,h+.66],[x,.04*d,h+.48]],.04);
  for (const sign of [-1,1]) k.post(metal,x+sign*w*.16,d*.35,[h,h+.18],.065);
}

function kitchen(k,s,w,d,h) {
  const { finish='cabinet', counter='granite', hardware='brass', upper=false } = s;
  const units = s.units ?? ['drawers','sink','dishwasher','range'].map(kind => ({kind,width:w*3}));
  if (!Array.isArray(units) || !units.length || units.length > 64) throw Error('Use 1 to 64 kitchen units.');
  const y = -d/2, inset = .06*d;
  k.box('darkSteel',[-w/2,w/2],[y+inset*2,d/2],[0,h*.11]);
  let a = -w/2;
  for (const unit of units) {
    if (!['cabinet','drawers','sink','dishwasher','range'].includes(unit?.kind) ||
        !Number.isFinite(unit.width) || unit.width <= 0) throw Error('Check kitchen unit kind and positive width in inches.');
    const width = unit.width/12, b = a+width, x = (a+b)/2, edges = [a+.01*width,b-.01*width];
    const range = unit.kind === 'range', sink = unit.kind === 'sink';
    k.box(finish,[a,b],[y+inset,d/2],[h*.11,h*(sink ? .80 : .96)]);
    if (sink) {
      for (const x0 of [a,b-.08*width]) k.box(finish,[x0,x0+.08*width],[y+inset,d/2],[h*.8,h*.96]);
      k.box(finish,[a+.08*width,b-.08*width],[y+inset,y+inset+.03],[h*.8,h*.96]);
    }
    if (sink) basin(k,x,width,d,h,counter,hardware);
    else k.box(range?'blackGlass':counter,[a,b],[y,d/2],[h*.96,h]);
    if (range || unit.kind === 'dishwasher') {
      k.box('steel',edges,[y,y+inset],[h*.115,h*.955]);
      k.box('blackMetal',edges,[y-.02,y],[h*.8,h*.935]);
      k.box('chrome',[x-width*.37,x+width*.37],[y-.12,y],[h*.71,h*.745],.02);
      if (range) {
        k.box('blackGlass',[x-width*.4,x+width*.4],[y-.025,y],[h*.19,h*.65]);
        for (const t of [-.36,-.12,.12,.36]) k.ball('chrome',x+t*width,y-.045,h*.865,.07);
        for (const dx of [-.24,.24]) for (const dy of [-.24,.24]) {
          const radius = Math.min(width,d)*.18;
          k.post('steel',x+dx*width,dy*d,[h,h+.013],radius);
          k.post('darkSteel',x+dx*width,dy*d,[h+.013,h+.02],radius*.88);
        }
      }
    } else if (unit.kind === 'drawers') {
      for (const base of [.115,.395,.675]) front(k,finish,hardware,...edges,y,h*base,h*(base+.27));
    } else {
      front(k,finish,hardware,edges[0],x-.008*width,y,h*.115,h*.95,.75);
      front(k,finish,hardware,x+.008*width,edges[1],y,h*.115,h*.95,.25);
    }
    if (upper) {
      const z = h+(range?2.5:1.5);
      k.box(finish,[a,b],[.03,d/2],[z,h+4.25]);
      front(k,finish,hardware,...edges,0,z+.02,h+4.23);
      k.box(range?'steel':'panelLight',edges,[.025,d*.45],[z-(range ? .18 : .025),z]);
    }
    a = b;
  }
}

function shelves(k,s,w,d,h) {
  const m = s.finish ?? 'walnut';
  k.box(m,[-w/2,w/2],[.46*d,d/2],[0,h]);
  for (const x of [-.5,.46]) k.box(m,[x*w,(x+.04)*w],[-d/2,.46*d],[0,h]);
  for (let i=0;i<=5;i++) k.box(m,[-.46*w,.46*w],[-d/2,.46*d],[i*.196*h,(i*.196+.02)*h]);
}

export const fitted = {
  kitchen: fixture([10,2,3],'Base units with widths in inches. Set upper to true to add wall cabinets.',kitchen),
  vanity: fixture([3,1.9,2.9],'Recessed basin, faucet and framed doors.',(k,s,w,d,h) =>
    kitchen(k,{finish:'walnut',counter:'marble',hardware:'chrome',...s,units:[{kind:'sink',width:w*12}]},w,d,h)),
  toilet: fixture([1.5,2.4,2.6],'Porcelain bowl with seat, tank and lever.',(k,s,w,d,h) => {
    const m = s.finish ?? 'porcelain';
    k.box(m,[-.46*w,.46*w],[.18*d,.5*d],[.38*h,.94*h],.07);
    k.box(m,[-.5*w,.5*w],[.16*d,.5*d],[.94*h,h],.03);
    k.box('chrome',[-.39*w,-.22*w],[.145*d,.18*d],[.80*h,.84*h]);
    k.post(m,0,0,[0,.36*h],.29*w,.24*w);
    k.ball(m,0,-.13*d,.38*h,1,.45*w,.36*d,.18*h);
    k.ball('white',0,-.13*d,.56*h,1,.45*w,.36*d,.035*h);
  }),
  bathtub: fixture([5,2.5,1.7],'Tub with a recessed floor, rim and spout.',(k,s,w,d,h) => {
    const m = s.finish ?? 'porcelain';
    k.box(m,[-w/2,w/2],[-d/2,d/2],[0,h*.17],.05);
    for (const t of [-1,1]) {
      k.box(m,[(.46*t-.04)*w,(.46*t+.04)*w],[-d/2,d/2],[h*.17,h],.055);
      k.box(m,[-.42*w,.42*w],[(.43*t-.07)*d,(.43*t+.07)*d],[h*.17,h],.055);
    }
    k.post('chrome',-.34*w,0,[h*.17,h*.18],.08);
    k.tube('chrome',[[-.46*w,0,h],[-.46*w,0,h+.32],[-.34*w,0,h+.3],[-.34*w,0,h+.18]],.05);
  }),
  shower: fixture([3,3,7],'Tile, glass, drain, shower head and handle.',(k,s,w,d,h) => {
    k.box('porcelain',[-w/2,w/2],[-d/2,d/2],[0,.16]);
    k.post('steel',0,0,[.16,.17],.12);
    k.box(s.finish??'wallTile',[-w/2,w/2],[.46*d,d/2],[.16,h]);
    for (const x of [-w/2,w/2-.03]) k.box('showerGlass',[x,x+.03],[-d/2,d*.46],[.16,h]);
    k.box('showerGlass',[-w*.49,w*.49],[-d/2,-d/2+.03],[.16,h*.95]);
    k.post('chrome',.3*w,-d/2,[h*.4,h*.57],.045);
    k.tube('chrome',[[0,d*.46,h*.9],[0,d*.22,h*.9],[0,d*.17,h*.84]],.04);
    k.post('chrome',0,d*.17,[h*.82,h*.84],.23);
  }),
  shelves: fixture([3,1,6],'Five open shelves with a back panel.',shelves),
  closet: fixture([4,2,7],'Storage with two framed doors.',(k,s,w,d,h) => {
    const m = s.finish ?? 'trim';
    shelves(k,{finish:m},w,d,h);
    for (const x of [-.5,0]) front(k,m,s.hardware??'knob',w*(x+.004),w*(x+.496),-d/2-.03,.02*h,.98*h,x ? .8 : .2);
  }),
  fireplace: fixture([6,1.7,4.5],'Stone surround, hearth, logs and stepped mantel.',(k,s,w,d,h) => {
    const m = s.finish ?? 'stone', trim = s.counter ?? 'walnut';
    k.box(m,[-w/2,w/2],[-d/2,d/2],[0,h*.09]);
    k.box('black',[-w*.31,w*.31],[.28*d,.46*d],[h*.09,h*.65]);
    for (const x of [-.45,.31]) k.box(m,[w*x,w*(x+.14)],[-d*.22,d/2],[h*.09,h*.65]);
    for (let i=0;i<3;i++) k.box('espresso',[-w*.25,w*.25],[(i*.13-.16)*d,(i*.13-.04)*d],[h*.09,h*.18],.08);
    k.box(m,[-w*.45,w*.45],[-d*.22,d/2],[h*.65,h*.88]);
    k.box(trim,[-w*.47,w*.47],[-d*.29,d/2],[h*.88,h*.93]);
    k.box(trim,[-w/2,w/2],[-d*.35,d/2],[h*.93,h],.035);
  })
};
