import {extent,span} from './projection.js';

export const isEstimate=f=>!!f?.estimated||['estimate','model'].includes(f?.source);
export const feetText=n=>Number.isFinite(n)?Math.round(n).toLocaleString('en-US'):'—';
export const acresText=n=>n<.001?'<0.001':n.toLocaleString('en-US',{maximumFractionDigits:3});

// Floor labels must say what a reported area covers. A finished area is
// never silently treated as the area of an entire basement.
export function floorRows(report){
  const basements=report.floors.filter(l=>l.basement);
  const above=report.floors.filter(l=>!l.basement&&!l.ground);
  const rows=report.floors.map(f=>{
    let title=f.basement?(basements.length>1?'B'+(basements.length-basements.indexOf(f)):'BSMT'):
      f.ground?'MAIN':above.length===1&&f.z>report.floors.find(l=>l.ground).z?'UPPER':('L'+(report.floors.indexOf(f)+1));
    let area=f.sqft,est=f.estimated;
    const portions=[];
    for(const [key,fact] of [['Fin.',f.finished],['Unfin.',f.unfinished]]){
      if(fact)portions.push({key,area:fact.sqft,estimated:isEstimate(fact)});
    }
    if(!f.reported&&portions.length===1){
      const p=portions.pop();
      title+=' '+p.key.toUpperCase();
      area=p.area;est=p.estimated;
    }
    return {level:f.id,title,area,est,portions,basement:f.basement,ground:f.ground};
  });
  const garage=report.garageFact??report.floors.find(f=>f.garageFact)?.garageFact;
  if(rows.length<4&&(garage||report.garage>0))rows.push({title:'GARAGE',garage:true,
    level:garage?.level??report.floors.find(f=>f.garage>0)?.id??report.ground,
    area:garage?.sqft??report.garage,est:!garage||isEstimate(garage),portions:[]});
  if(rows.length<=4)return rows;
  const ground=Math.max(0,rows.findIndex(r=>r.ground));
  const start=Math.min(rows.length-3,Math.max(0,ground-1));
  return [...rows.slice(start,start+3),{more:rows.length-3}];
}

// With area only the square is a comparison at the same scale. Its shape
// and the building position are schematic. Do not use the extent of a lawn.
export function lotDiagram(site,box){
  if(!site?.coverage)return;
  const side=Math.sqrt(site.acres*43560),[w,h]=site.dimensions??[side,side];
  const outline=site.boundary??[[0,0],[w,0],[w,h],[0,h]];
  const X=extent(outline,0),Y=extent(outline,1),center=([a,b])=>(a+b)/2;
  const scale=Math.min(box.w/span(X),box.h/span(Y));
  const project=([x,y])=>[box.x+box.w/2+(x-center(X))*scale,box.y+box.h/2-(y-center(Y))*scale];
  const points=site.footprint.flat();
  const dx=site.placed?0:center(X)-center(extent(points,0)),dy=site.placed?0:center(Y)-center(extent(points,1));
  const shapes=site.footprint.map(poly=>poly.map(([x,y])=>[x+dx,y+dy]));
  const tooWide=span(extent(points,0))>span(X)||span(extent(points,1))>span(Y);
  // Centering a footprint in an unregistered concave boundary can put it outside.
  const bar=!site.placed&&(tooWide||!!site.boundary);
  return {outline:outline.map(project),footprint:bar?[]:shapes.map(p=>p.map(project)),bar,
    coverage:(site.coverage<.1?'<0.1':site.coverage.toFixed(1))+'%',estimated:!site.placed||site.placementEstimated};
}
