// Dimensions in feet. The origin is the center of the footprint. The front faces -y.
const signs = [-1,1];
function feet(k,w,d,h,finish) {
  const r = 0.045*Math.min(w,d);
  for (const x of signs) for (const y of signs)
    k.post(finish, x*(w/2-r*1.5), y*(d/2-r*1.5), [0,h], r*.68, r, 12);
}

function seating(k,s,w,d,h) {
  const cloth = s.finish ?? 'linen', arm = Math.min(.13*w,.19*d);
  const a = w/2-arm, n = Math.min(5,Math.max(1,Math.round(2*a/2)));
  feet(k,w,d,.13*h,'walnut');
  k.box(cloth,[-w/2,w/2],[-d*.49,d/2],[.12*h,.34*h],.07);
  k.box(cloth,[-w/2,w/2],[.34*d,d/2],[.32*h,.94*h],.12);
  for (const x of signs)
    k.box(cloth,[x*w/2,x*w/2-x*arm].sort((p,q)=>p-q),[-d/2,.41*d],[.22*h,.72*h],.12);
  // A narrow reveal separates the individual seat and back cushions.
  for (let i=0; i<n; i++) {
    const span = [a*(2*(i+.008)/n-1), a*(2*(i+.992)/n-1)];
    k.box(cloth,span,[-d/2,.32*d],[.335*h,.51*h],.13);
    k.box(cloth,span,[.16*d,.39*d],[.49*h,h],.16);
  }
  if (n>1) for (const x of signs) {
    const r = Math.min(a*.29,h*.19,d*.2);
    k.ball(x>0?'damask':'teal',x*(a-r),.07*d,.51*h+r,r,1,.51,1,16);
  }
  k.block([-w/2,w/2],[-d/2,d/2],[0,h]);
}

function chair(k,s,w,d,h) {
  const wood = s.finish ?? 'walnut', t = .08*Math.min(w,d);
  feet(k,w,d,.445*h,wood);
  k.box(wood,[-w/2,w/2],[-d/2,d/2],[.43*h,.47*h],.025);
  k.box('linen',[-w*.48,w*.48],[-d*.49,d*.36],[.465*h,.535*h],.09);
  for (const x of [-.43,-.21,0,.21,.43])
    k.bar(wood,[x*w,.405*d,.46*h],[x*w,.445*d,.96*h],t*(Math.abs(x)>.4?1:.62),t*.65);
  k.box(wood,[-w/2,w/2],[.4*d,.49*d],[.87*h,h],.04);
  k.block([-w/2,w/2],[-d/2,d/2],[0,h]);
}

function table(k,s,w,d,h) {
  const wood = s.finish ?? 'oak', r = Math.min(w,d)*.042;
  k.box(wood,[-w/2,w/2],[-d/2,d/2],[.943*h,h],.035);
  k.box(wood,[-.43*w,.43*w],[-.4*d,.4*d],[.835*h,.945*h]);
  for (const x of signs) for (const y of signs) {
    const cx = x*.41*w, cy = y*.38*d;
    k.post(wood,cx,cy,[0,.85*h],.69*r,r,12);
    k.post('brass',cx,cy,[.035*h,.075*h],.76*r,.77*r,12);
  }
  k.block([-w/2,w/2],[-d/2,d/2],[0,h]);
}

function bed(k,s,w,d,h) {
  const cover = s.finish ?? 'paleBlue';
  feet(k,w,d,.16*h,'walnut');
  k.box('walnut',[-w/2,w/2],[-d/2,d/2],[.145*h,.285*h],.035);
  k.box('walnut',[-w/2,w/2],[.455*d,d/2],[.23*h,h],.04);
  k.box('linen',[-.47*w,.47*w],[.43*d,.46*d],[.35*h,.965*h],.1);
  for (const x of [-.34,-.17,0,.17,.34])
    k.ball('tan',x*w,.43*d,.82*h,.015*h,1,.6,1,10);
  k.box('white',[-.48*w,.48*w],[-.49*d,.43*d],[.27*h,.47*h],.15);
  k.box(cover,[-w/2,w/2],[-d/2,.195*d],[.395*h,.53*h],.11);
  k.box('linen',[-w/2,w/2],[.09*d,.195*d],[.512*h,.555*h],.06);
  k.box('plaid',[-w/2,w/2],[-.435*d,-.25*d],[.52*h,.56*h],.055);
  const n = w<4 ? 1 : 2;
  for (let i=0; i<n; i++)
    k.box('linen',[w*((i+.04)/n-.5),w*((i+.96)/n-.5)],[.2*d,.415*d],[.465*h,.615*h],.22);
  k.block([-w/2,w/2],[-d/2,d/2],[0,h]);
}

function rug(k,s,w,d,h) {
  // A walkable rug with a woven field, contrasting border and three lozenges.
  const field = s.finish ?? 'damask';
  for (const [r,z,m] of [[.5,.68,'navy'],[.477,.75,'cream'],[.462,.82,'navy'],[.42,.9,field]])
    k.box(m,[-w*r,w*r],[-d*r,d*r],[0,z*h]);
  for (const x of [-.255,0,.255]) for (const [r,z,m] of [[1,.95,'navy'],[.73,1,'cream']])
    k.flat(m,[[w*x,-d*.18*r],[w*(x+.116*r),0],[w*x,d*.18*r],[w*(x-.116*r),0]],h*z);
}

function lamp(k,s,w,d,h) {
  const metal = s.finish ?? 'brass', r = Math.min(w,d)/2;
  k.post(metal,0,0,[0,.041*h],r*.53,r*.4,24);
  k.post(metal,0,0,[.04*h,.8*h],r*.061,r*.061,16);
  k.ball(metal,0,0,.12*h,Math.min(r*.17,h*.08),1,1,1.2,16);
  k.ball('bulb',0,0,.79*h,Math.min(r*.25,h*.08));
  k.turned('shade',0,0,0,[[r*.97,.65*h],[r,.65*h],[r*.73,.965*h],[r*.7,.965*h],[r*.97,.65*h]],32);
  k.post(metal,0,0,[.8*h,h],r*.035,r*.035,12);
  k.block([-r*.53,r*.53],[-r*.53,r*.53],[0,h]);
}

function picture(k,s,w,d,h) {
  // The wall side is +y. Use a small landscape made of geometry, with no photo dependency.
  k.box(s.finish ?? 'walnut',[-w/2,w/2],[-.4*d,d/2],[0,h]);
  k.picture('paper',[-.463*w,.463*w],-.415*d,[.045*h,.955*h]);
  k.picture('paleBlue',[-.406*w,.406*w],-.43*d,[.13*h,.87*h]);
  const sun = Math.min(w,h)*.077;
  k.ball('mustard',.195*w,-.445*d,.707*h,sun,1,d*.01/sun,1,20);
  for (const [material,depth,peaks] of [
    ['teal',.47,[[.406,.42],[.27,.55],[.04,.4],[-.18,.705],[-.406,.45]]],
    ['evergreen',.5,[[.406,.51],[.18,.36],[-.16,.32],[-.406,.4]]]
  ]) {
    const poly = [[-.406,.13],[.406,.13],...peaks].map(([x,z])=>[x*w,z*h]);
    k.profile(material,poly,[-depth*d,-(depth-.01)*d]);
  }
}

export const furnish = {
  sofa:{size:[7,3,3],kind:'furniture',description:'Upholstered sofa with loose cushions and accent pillows',draw:seating},
  armchair:{size:[3,3,3.2],kind:'furniture',description:'Deep upholstered chair with padded arms',draw:seating},
  chair:{size:[1.65,1.75,3.15],kind:'furniture',description:'Dining chair with a slatted back and linen seat',draw:chair},
  table:{size:[6,3.3,2.5],kind:'furniture',description:'Dining table with tapered legs and brass collars',draw:table},
  bed:{size:[5.4,7,4.2],kind:'furniture',description:'Bed with a padded headboard, duvet, throw and pillows',draw:bed},
  rug:{size:[8,5,.052],kind:'furniture',description:'Walkable patterned rug with a contrasting border',draw:rug},
  lamp:{size:[1.5,1.5,5],kind:'furniture',description:'Standing lamp with a tapered fabric shade',draw:lamp},
  picture:{size:[3,.12,2.1],kind:'furniture',description:'Framed landscape. Set the height of its bottom edge above the floor.',draw:picture}
};
