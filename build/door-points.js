import {wallLine} from '../v001/house.js';
import {openingRow} from '../layout/walls.js';
import {makeWalker} from '../layout/routes.js';
import {doorLine,doorSites,entranceDoor} from '../layout/door-sites.js';
import {drawPlan} from './plan.js';

// Map the compiled geometry back to an opening by row. A name is optional,
// and two floors can use the same name. Do not add IDs to the house.
export function inspectDoors(data,furnished) {
  const walker=makeWalker(data,furnished,{movingDoors:true}), {house}=walker, doors=[];
  for(const [floor,level] of data.model.levels.entries()) {
    let number=0;
    for(const [wallIndex,wall] of level.walls.entries()) {
      if(wall.kind || !wall.open?.length)continue;
      const line=wallLine(wall);
      for(const [index,o] of line.openings.entries()) {
        if(o.k!=='door')continue;
        const middle=line.at((o.from+o.to)/2);
        const rooms=[1,-1].map(side=>{
          const [x,y]=middle.map((v,i)=>v+side*line.normal[i]*.6);
          const room=house.roomAt(house.levels[floor],x,y);
          return room && (!room.closed || room.closet) ? room.closet??room.id : 'out';
        });
        const label=rooms.map(id=>house.room(id)?.name??'Outside').join(' / ');
        doors.push({floor,wallIndex,index,row:openingRow(wall.open[index]),id:wall.id,openingId:o.id,
          name:(++number)+' · '+(o.id||label),rooms,exterior:wall.ext,outside:rooms.includes('out'),
          middle,z:level.z+o.sill,locked:!!o.note,scarePoints:[...o.scarePoints??[]],
          leaves:[{closed:line.angle,width:o.to-o.from-.02*(o.leaves??1)}]});
      }
    }
  }
  const entrance=entranceDoor(doors,house);
  for(const door of doors) door.excluded=door.locked?'Locked door':door===entrance?'Safe entrance':'';
  function check(door) {
    const sides=[1,-1].map(side=>doorSites(walker,doors,door,side));
    const valid=door.scarePoints.map((_,i)=>sides.some(s=>s.custom[i]));
    return {sides,valid};
  }
  return {doors,check,house};
}

export function applyDoorEdits(source,doors) {
  const draft=structuredClone(source);
  for(const d of doors) {
    if(!d.changed)continue;
    const target=draft.format ? draft.model.levels[d.floor].walls[d.wallIndex].open[d.index] :
      draft.levels[d.floor].openings[d.row];
    if(target?.k!=='door')throw Error('Reopen the current draft before editing a door.');
    if(d.scarePoints.length)target.scarePoints=d.scarePoints;
    else delete target.scarePoints;
  }
  return draft;
}

function markers({g,project},door,{sides,valid},test) {
  const [x,y]=project(door.middle);
  g.save();
  g.lineWidth=2.5;
  function mark(point,kind) {
    const [u,v]=project(point);
    g.beginPath();
    if(test) {
      g.moveTo(x,y);g.lineTo(u,v);
      g.strokeStyle='#346cb590';g.setLineDash([4,3]);g.stroke();g.setLineDash([]);
      g.beginPath();
    }
    g.arc(u,v,kind==='auto'?8:6,0,Math.PI*2);
    g.fillStyle=kind==='custom'?'#087250':'#fff';
    g.strokeStyle=kind==='auto'?'#b86a00':'#fff';
    g.fill();g.stroke();
    if(kind==='blocked') {
      g.beginPath();g.moveTo(u-5,v-5);g.lineTo(u+5,v+5);g.moveTo(u+5,v-5);g.lineTo(u-5,v+5);
      g.strokeStyle='#b3352d';g.stroke();
    }
  }
  for(const side of sides)if(side.automatic)mark(side.automatic,'auto');
  door.scarePoints.forEach((p,i)=>mark(p,valid[i]?'custom':'blocked'));
  g.translate(x,y);g.rotate(Math.PI/4);
  g.fillStyle='#0969d6';g.strokeStyle='#fff';
  g.fillRect(-6,-6,12,12);g.strokeRect(-6,-6,12,12);
  g.restore();
}

export function editDoorPoints(data,source,levelId,furnished,save) {
  const $=id=>document.getElementById(id);
  const box=$('scareBox'), floor=$('scareFloor'), select=$('scareDoor'), canvas=$('scarePlan');
  const apply=$('scareApply'), form=$('scareAdd'), result=$('scareResult');
  const {doors,check,house}=inspectDoors(data,furnished);
  const levels=data.model.levels;
  let door, report, test=false;
  const canEdit=()=>door && !door.excluded && !(source.format && source.studio) &&
    (source.format || door.row!==undefined);
  function paint() {
    const marks=door?[door.middle,...door.scarePoints,...report.sides.map(s=>s.automatic).filter(Boolean)]:[];
    const view=drawPlan(canvas,data,levels[+floor.value].id,null,null,marks);
    if(!view)return;
    if(door)markers(view,door,report,test);
    canvas.onpointermove=null;
    canvas.style.cursor=canEdit()?'crosshair':'default';
    canvas.onclick=e=>{
      if(!canEdit())return;
      const [x,y]=view.unproject(e).map(n=>Number(n.toFixed(2)));
      add(x,y);
    };
  }
  function changed() {
    door.changed=true;
    apply.disabled=false;
    refresh();
  }
  function add(x,y) {
    if(!canEdit())return;
    if(door.scarePoints.length>=8) {result.textContent='Remove a point before adding another.';return;}
    if(door.scarePoints.some(([a,b])=>a===x&&b===y)) {result.textContent='This point is already on the plan.';return;}
    door.scarePoints.push([x,y]);
    changed();
  }
  function refresh() {
    form.reset();
    result.textContent='';
    test=false;
    door=select.value===''?null:doors[+select.value];
    report=door && !door.excluded?check(door):{sides:[],valid:[]};
    $('scareHint').textContent=!door?'There are no doors on this floor.':
      door.excluded?door.excluded+'. The search skips this door.':
      !canEdit()?'Open the matching editable script to change these points.':
      'Tap the plan or enter coordinates in feet. Leave a side empty for automatic placement.';
    form.hidden=!canEdit();
    $('scareTest').disabled=!door || !!door.excluded;
    $('scareList').replaceChildren(...(door?.scarePoints??[]).map(([x,y],i)=>{
      const row=document.createElement('div');
      row.className='row'+(report.valid[i]?'':' blocked');
      row.textContent=(i+1)+'.  ('+x+', '+y+') ft · '+(report.valid[i]?'Clear':'Unavailable');
      if(canEdit()){
        const remove=document.createElement('button');
        remove.textContent='Remove';
        remove.setAttribute('aria-label','Remove point '+(i+1));
        remove.onclick=()=>{door.scarePoints.splice(i,1);changed();};
        row.append(remove);
      }
      return row;
    }));
    paint();
  }
  function chooseFloor() {
    const options=[];
    doors.forEach((d,i)=>{
      if(d.floor===+floor.value)options.push(new Option(d.name+(d.excluded?' · '+d.excluded:''),i));
    });
    select.replaceChildren(...options);
    select.disabled=!options.length;
    const first=options.find(o=>!doors[+o.value].excluded && doors[+o.value].scarePoints.length) ??
      options.find(o=>!doors[+o.value].excluded);
    if(first)select.value=first.value;
    refresh();
  }
  floor.replaceChildren(...levels.map((l,i)=>new Option(l.name,i,false,l.id===levelId)));
  floor.onchange=chooseFloor;
  select.onchange=refresh;
  form.onsubmit=e=>{e.preventDefault();add($('scareX').valueAsNumber,$('scareY').valueAsNumber);};
  $('scareTest').onclick=()=>{
    test=true;
    paint();
    const {n}=doorLine(door);
    result.textContent=report.sides.map(({custom,automatic},i)=>{
      const count=custom.filter(Boolean).length;
      const room=house.room(door.rooms[i])?.name??'Outside';
      const direction=(i?-1:1)*(Math.abs(n[0])>Math.abs(n[1])?n[0]:n[1]);
      const axis=Math.abs(n[0])>Math.abs(n[1])?'X':'Y';
      const outcome=count?count+' custom':automatic?'Automatic':'No clear position';
      return room+' ('+(direction>0?'+':'−')+axis+') · '+outcome;
    }).join('\n')+'\nThe tour also checks visibility when the door opens.';
  };
  $('scareCheck').onclick=()=>{
    const issues=[];
    let count=0;
    for(const d of doors){
      if(d.excluded)continue;
      count++;
      const {valid,sides}=check(d), blocked=valid.filter(v=>!v).length;
      const missing=sides.filter(s=>!s.automatic && !s.custom.some(Boolean)).length;
      if(blocked || missing)issues.push(levels[d.floor].name+' · '+d.name+' — '+
        [blocked && blocked+' blocked',missing && missing+(missing===1?' side':' sides')+' without a position'].filter(Boolean).join(', '));
    }
    result.textContent=['Doors checked across all floors · '+count+(furnished?' with furniture':' without furniture'),...issues].join('\n');
  };
  $('scareCancel').onclick=()=>box.close();
  apply.disabled=true;
  apply.onclick=async()=>{
    apply.disabled=true;
    try {
      await save(applyDoorEdits(source,doors));
      box.close();
    } catch(error) {
      apply.disabled=false;
      result.textContent=error.message;
    }
  };
  const observer = new ResizeObserver(paint);
  box.onclose=()=>observer.disconnect();
  box.showModal();
  chooseFloor();
  observer.observe(canvas);
}
