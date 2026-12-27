import {review} from './check.js';
import {walkHouse} from '../layout/routes.js';
import {aiVersion} from './chat.js';
import library from './library.json' with {type:'json'};

// Only suggest stock models. Keep the original model and placement until the author accepts a change.
export function matches({name='',on='floor',size=[],style=''}={}) {
  if (!Array.isArray(size) || size.length>3 || size.some(n=>!Number.isFinite(n)||n<=0))
    throw Error('Give up to three positive dimensions in feet.');
  const words=String(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return Object.entries(library).filter(([,m])=>m.on===on).map(([model,m])=>{
    const dims=['x','y','z'].map(k=>+(m.box[k][1]-m.box[k][0]).toFixed(3));
    const label=[model,m.name,m.group].join(' ').toLowerCase();
    const hits=words.filter(w=>label.includes(w)).length;
    const finish=m.styles.find(s=>style && s.toLowerCase()===String(style).toLowerCase());
    const distance=size.reduce((d,n,i)=>d+Math.abs(Math.log(n/dims[i])),0);
    return {model,size:dims,style:finish,hits,score:distance-hits*2-(finish?.length?0.4:0)};
  }).filter(m=>!words.length||m.hits).sort((a,b)=>a.score-b.score)
    .slice(0,3).map(({model,size,style})=>({model,size,style}));
}

const short=value=>String(value??'house').replace(/[\r\n\t]/g,' ').slice(0,100);
const issue=(code,id,sentence)=>'STD-E'+code+' ['+short(id)+'] '+sentence+'.';
export function diagnosis({id,message='',missing}) {
  if(missing) return issue('06',id,'Load the missing model '+short(missing)+' or select an available replacement');
  const dim=message.match(/(Width|Depth) differs by ([-.\d]+) inches.*?to ([.\d]+) ft/);
  if(dim) return issue('02',id,'Set the center span to '+dim[3]+' ft to correct the '+dim[1].toLowerCase()+' error of '+dim[2]+' in');
  const length=message.match(/wall length ([.\d]+) ft/);
  if(length) return issue('03',id,'Move or narrow the opening to fit the '+length[1]+' ft wall');
  if(/ambiguous wall/.test(message)) return issue('03',id,'Select one wall with side and segment from the matching edges');
  if(/stair|riser|step sizes|landing/i.test(message)) return issue('04',id,'Check the stair rise and tread and clear both landings');
  if(/No way in|blocked|start is|stop is/i.test(message)) return issue('05',id,'Clear the path from the entry to this position');
  if(/fixed light|room in Final|without lighting/i.test(message))return issue('08',id,'Check the room in Final and add a fixed light if necessary');
  if(/overlap|wall|outline|opening|hinge|sill/i.test(message)) return issue('03',id,'Align the room edges and check the position of each opening');
  const dense=message.match(/^Dense mesh of (\d+)/);
  if(dense) return issue('13',id,'Replace the mesh of '+dense[1]+' triangles with a library model or built-in shapes, or simplify it below 4000');
  if(/^Long decimals/.test(message)) return issue('13',id,'Round the shape numbers in the script to 3 decimals');
  const finish=message.match(/Unknown material ([\w-]+)/);
  if(finish)return issue('07',id,'Define the missing finish '+short(finish[1])+' in the palette or use a known material');
  if(/finish|material|palette/i.test(message)) return issue('07',id,'Replace the unknown finish or add its color to the palette');
  if(/step|base|revision|update/i.test(message)) return issue('09',id,'Use the last saved step as the base and increase the step by one');
  if(/PNG|image|archive|gzip/i.test(message)) return issue('12',id,'Open the original PuttyPNG file or paste the complete JSON script');
  return issue('01',id,'Check the script format and correct this object with the draft schema');
}

// Keep the shared report free of file paths, source pictures, private links and arbitrary exception text.
export function diagnosticReport(source,checked=review(source)) {
  const {report:r,data}=checked;
  const routes=data?walkHouse(data):null;
  const lines=['House AI '+aiVersion+' | '+short(source?.id)+' | '+(source?.build?'phase '+source.build.phase+' step '+source.build.step:'draft')];
  for(const error of r.errors)lines.push(diagnosis(error));
  for(const warning of r.warnings) {
    lines.push('Warning '+diagnosis(warning));
    if(warning.missing){
      const item=source?.placements?.find(p=>p.id===warning.id);
      const list=matches({name:item?.fallback||String(warning.missing).split('/').pop()});
      if(list.length)lines.push('Possible models (ft) '+list.map(m=>m.model+' '+m.size.join('×')).join(', '));
    }
  }
  for(const d of r.spans??[])lines.push(short(d.id)+' '+d.axis+' | inside '+d.actual+' ft | plan '+d.target+' ft | difference '+d.delta+' in');
  const uncertain=r.evidence.filter(e=>['estimated','assumed'].includes(e.source)).map(e=>short(e.id));
  if(uncertain.length)lines.push('Estimated or assumed ('+uncertain.length+') '+uncertain.join(', '));
  if(!routes)lines.push('Walks skipped until the draft passes.');
  else for(const name of ['empty','furnished']){
    const {rooms,faults}=routes[name];
    lines.push(name+' walk | '+rooms+' rooms | '+(faults.length?'failed':'passed'));
    for(const fault of faults) {
      const item=fault.match(/clearance near ([\w-]+)/)?.[1];
      const room=fault.split(':')[0];
      lines.push(name==='empty'?issue('10',room,'Clear the blocked path through the doors and stairs'):
        issue('11',room,'Move '+(item||'the furniture')+' away from the blocked path'));
    }
  }
  return {ok:r.ok&&routes?.ok===true,text:lines.join('\n')};
}
