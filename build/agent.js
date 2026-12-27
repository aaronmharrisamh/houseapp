import {readBlueprint} from '../blueprint/codec.js';
import {diagnosticReport,matches} from './diagnostics.js';
import {lookup} from './inspect.js';
import {check,finishes} from './check.js';
import library from './library.json' with {type:'json'};
import {describeItems} from '../layout/items.js';
import {editDraft} from './edit.js';
import {resolveScript} from './script.js';
import {renderView} from './views.js';
import {measure} from './measure.js';
import {geometryReport} from '../v001/geometry.js';
import {walkHouse} from '../layout/routes.js';
import {pack,openSource} from './share.js';
import {localImage} from './reference.js';
import {tracePlan} from './trace.js';
import {fitPhoto} from './fit.js';

export const actions={
  geometry:'geometry()',
  report:'report(input?)', match:'match(options)', inspection:'inspection()', info:'info()', catalog:'catalog(query?)', read:'read()', check:'check(input?)',
  load:'await load(draftOrBlob, expectedRevision?)',
  edit:'await edit(expectedRevision, edits)', measure:'measure(id?, otherId?)', walk:'walk()',
  camera:'camera([x,y,eyeZ,yaw,pitch,fov]?)',
  quality:'await quality(mode, revision?)', settled:'await settled(revision?)',
  render:'render({revision?,mode?,camera?,width?,height?,level?,room?,cut?,stair?})',
  trace:'await trace(imageFile, {scale,labels})', fit:'fit({width,height,eye,points})',
  compare:'await compare(imageFile, {revision?,camera?,...view})',
  export:'await export(expectedRevision, download=false)'
};

export function makeAgent({state,load,download,stage,setQuality,waitForQuality}) {
  function current(expected){
    const s=state();
    if(expected!==undefined && expected!==s.revision)throw Error('Stale revision. Read info() and apply changes to the current draft.');
    if(!s.data || s.busy || s.dirty)throw Error('Wait for a valid preview. Apply any unsaved changes first.');
    return s;
  }
  function guard(expected){
    if(!Number.isSafeInteger(expected))throw Error('Supply the integer revision from info().');
    return current(expected);
  }
  function render(options={}){
    const {revision}=current(options.revision);
    return {revision,...stage.fidelity(),...renderView(stage,options)};
  }
  const api={
    geometry(){
      const {revision,data}=current();
      return {revision,...geometryReport(data)};
    },
    info(){
      const {revision,data,busy,dirty,refining}=state();
      const view=stage.fidelity();
      return {version:1,...view,settled:!busy && !refining && view.settled,format:'HarrisXR.House V001',actions:{...actions},revision,busy,dirty,refining,
        name:data?.name,houseRevision:data?.revision,stats:{...stage.stats},
        renderer:stage.renderer.backend.isWebGPUBackend?'WebGPU':'WebGL'};
    },
    catalog:query=>structuredClone(lookup({items:describeItems(),finishes,library},query)),
    report(input){return diagnosticReport(input===undefined?current().source:resolveScript(input,state().source));},
    match:matches,
    inspection(){
      const {revision,data,furniture}=current();
      const levels=data.model.levels.map(l=>({id:l.id,z:l.z,rooms:l.rooms.map(r=>r.id)}));
      const stairs=data.model.stairs.map(s=>({id:s.id,floors:s.parts.map(p=>p.z)}));
      return {revision,levels,stairs,tour:structuredClone(data.tour),furniture};
    },
    read(){
      const {revision,source}=current();
      return {revision,source:structuredClone(source)};
    },
    check(input){
      if(input!==undefined) {
        try {return check(resolveScript(input,state().source));}
        catch (e) {return {ok:false,errors:[{id:'script',message:e.message}],warnings:[],evidence:[],defaults:[]};}
      }
      const {revision,report}=current();
      return {revision,...structuredClone(report)};
    },
    async load(input,expected){
      const {revision}=current(expected);
      const next=input instanceof Blob ? await openSource(input,true,readBlueprint) : input;
      current(revision);
      return structuredClone(await load(next));
    },
    async edit(expected,edits){
      const {source}=guard(expected);
      return structuredClone(await load(editDraft(source,edits),true));
    },
    measure(id,other){
      const {revision,data}=current();
      return {revision,result:measure(data,id,other)};
    },
    walk(){
      const {revision,data}=current();
      return {revision,...walkHouse(data)};
    },
    camera(value){
      const {revision}=current();
      if(value)stage.look(value);
      const {walker:{x,y},controls:{eye,yaw,pitch,fov}}=stage;
      return {revision,camera:[x,y,eye,yaw,pitch,fov]};
    },
    render,
    async quality(mode,expected){
      const {revision}=current(expected);
      const result=await setQuality(mode);
      current(revision);
      return {revision,...result};
    },
    async settled(expected){
      const {revision}=current(expected);
      const result=await waitForQuality();
      current(revision);
      return {revision,...result};
    },
    async trace(file,options){
      const c=await localImage(file);
      return tracePlan(c.getContext('2d').getImageData(0,0,c.width,c.height),options);
    },
    fit:fitPhoto,
    async compare(file,options={}){
      const {revision}=current(options.revision);
      const c=await localImage(file);
      const size=Math.min(1,1600/Math.max(c.width,c.height)),width=Math.round(size*c.width),height=Math.round(size*c.height);
      const view=render({...options,revision,width,height});
      const img=new Image();
      img.src=view.image;
      await img.decode();
      current(revision);
      const canvas=document.createElement('canvas');
      canvas.width=width*2;canvas.height=height;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(c,0,0,width,height);ctx.drawImage(img,width,0);
      const a=ctx.getImageData(0,0,width,height).data,b=ctx.getImageData(width,0,width,height).data;
      let diff=0;
      for(let i=0;i<a.length;i++)if(i%4!==3)diff+=Math.abs(a[i]-b[i]);
      return {revision,width,height,meanAbsoluteRGB:diff/(width*height*3),image:canvas.toDataURL()};
    },
    async export(expected,save=false){
      const {data,furniture,revision,source}=guard(expected);
      const result=await pack({...data,settings:{...data.settings,furnished:furniture}},source);
      guard(revision);
      if(save)download(result.file,result.name);
      return {...result,revision,houseRevision:result.revision};
    }
  };
  return Object.freeze(api);
}
