import {capitals,decodeText,drawing,lettering} from './lettering.js';

export function feedbackStats(batch) {
  const views=batch.entries.length;
  // One drawing layer per view. The stored pixels do not retain stroke IDs.
  const annotations=batch.entries.reduce((n,e)=>n+e.labels.length+Number(!!e.drawing)+
    Number(e.notes.some(([text])=>text.trim())),0);
  return {views,annotations,rooms:new Set(batch.entries.map(e=>e.view.room)).size};
}

export function feedbackArt(batch,{title,version}={}) {
  const {views,annotations,rooms}=feedbackStats(batch);
  const palette=[[5,38,34],[8,61,51],[19,89,74],[55,173,134],[141,255,196],[247,255,247],
    [44,83,194],[255,222,140],[171,219,206]];
  const art=drawing(512,palette),{line,rect,brush}=art;
  const white=brush(5), mint=brush(4), quiet=brush(8), gold=brush(7,1), plan=brush(4,1);
  const text=(s,y,size,ink=white,w=450,x=256)=>lettering(line,s,x,y,size,ink,false,w);
  const path=(points,width=2,ink=plan)=>{
    for(let i=2;i<points.length;i+=2)line(points[i-2],points[i-1],points[i],points[i+1],width,ink);
  };
  const frame=(x,y,w,h,k)=>{rect(x,y,w,1,k);rect(x,y+h,w,1,k);rect(x,y,1,h,k);rect(x+w,y,1,h+1,k);};
  frame(11,11,489,489,3);
  for(const x of [20,472])for(const y of [20,472]){
    rect(x,y,20,20,4);rect(x+4,y+4,12,12,0);rect(x+8,y+8,4,4,4);
  }
  text('AI FEEDBACK',30,4.15,mint);
  const name=capitals(title||batch.house.id).slice(0,32)||'HOUSE';
  text(name+' / R'+capitals(batch.house.revision).slice(0,10),82,2.05,white);
  rect(22,116,468,146,1);
  for(let i=0;i<29;i++)rect(32+i*16,116,1,146,2);
  for(let i=0;i<9;i++)rect(22,124+i*16,468,1,2);
  // Architectural elevation and a correction mark. No room image is printed.
  path([93,190,169,135,244,190,93,190,93,240,263,240,263,190,244,190]);
  path([169,135,246,135,304,190,244,190]);
  path([280,191,280,240,261,240]);
  path([152,240,152,201,181,201,181,240]);
  for(const x of [108,202,236]){
    path([x,204,x+22,204,x+22,226,x,226,x,204]);
    path([x+11,204,x+11,226],1.5);
    path([x,215,x+22,215],1.5);
  }
  path([157,170,181,170,181,182,157,182,157,170]);
  path([310,214,381,143,399,161,328,232,302,240,310,214,328,232],3.5,gold);
  path([371,153,389,171],3.5,gold);
  path([293,155,305,167,331,137],4,gold);
  const stat=brush(5,1),caption=brush(4,1);
  for(const [i,[value,label]] of [[views,'VIEWS'],[rooms,'ROOMS'],[annotations,'ANNOTATIONS']].entries()) {
    const x=100+156*i;
    rect(x-75,269,150,76,1);
    text(String(value),281,3.2,stat,128,x);
    text(label,318,1.46,caption,132,x);
  }
  text('GIVE THE ORIGINAL PNG AND MATCHING',365,1.75);
  text('HOUSE TO YOUR AI ASSISTANT.',390,1.75);
  const app=capitals(version??'');
  text('HOUSEFEEDBACK '+batch.version+(app?' / VIEWER '+app+' ALPHA':''),423,1.4,quiet);
  rect(50,455,412,35,6);
  text(decodeText,465,1.7,brush(5,6),392);
  return art;
}
