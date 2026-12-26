import {tracePlan} from './trace.js';
import {fitPhoto} from './fit.js';

// Convert the File to pixels locally. Do not keep file handles or include the image in the draft.
export async function localImage(file) {
  if (!file || file.size>32*1024**2 || !/^image\/(png|jpeg|webp)$/.test(file.type))
    throw Error('Select a PNG, JPEG or WebP file up to 32 MB.');
  const image=await createImageBitmap(file);
  try {
    const {width,height}=image;
    if (width*height>12000000) throw Error('Reduce the image to 12 megapixels or less.');
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
    ctx.drawImage(image,0,0);
    return canvas;
  } finally {image.close();}
}

// Read the requested frame before the browser clears its drawing buffer.
export function frame(stage,width,height,draw=stage.draw) {
  const {camera,renderer}=stage, ratio=renderer.getPixelRatio(), aspect=camera.aspect;
  const w=renderer.domElement.width/ratio,h=renderer.domElement.height/ratio;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    draw();
    canvas.getContext('2d').drawImage(renderer.domElement,0,0);
    return canvas;
  } finally {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w,h,false);
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    stage.draw();
  }
}

export function references(stage,task,edit) {
  const $=id=>document.getElementById(id), ref=$('ref'),ctx=ref.getContext('2d'),marks=$('marks');
  let file,view,trace;
  const isPlan=()=>$('refKind').value==='plan';
  const show=()=>{
    $('blendBox').hidden=!view;
    $('useTrace').hidden=!trace;
    ref.hidden=!file;
    if (!file) return;
    ref.width=file.width;ref.height=file.height;
    if(view)ctx.drawImage(view,0,0,ref.width,ref.height);
    ctx.globalAlpha=view?+$('blend').value/100:1;
    ctx.drawImage(file,0,0);ctx.globalAlpha=1;
    if(trace){
      const u=Math.max(1,ref.width/420);
      ctx.lineWidth=2*u;ctx.font='bold '+u*12+'px sans-serif';
      for(const {rect:[x,y,w,h],name} of trace.rooms){
        ctx.fillStyle='#34ab8d40';ctx.fillRect(x,y,w,h);
        ctx.strokeStyle=ctx.fillStyle='#006653';ctx.strokeRect(x,y,w,h);
        ctx.fillText(name,x+3*u,y+h/2,w-6*u);
      }
      ctx.strokeStyle='#f68121';ctx.lineWidth=u*5;
      for(const {a,b} of trace.gaps){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
    }
  };
  function reset(){
    trace=view=null;
    $('refRun').textContent=isPlan()?'Trace plan':'Match camera';
    $('helpImage').textContent=isPlan()?'Click two ends of a known wall. Set its length in feet. Click inside each room and edit its name. Check the green areas and orange gaps.':'Set the eye in feet. Click at least three landmarks. Replace each first triple with its house coordinates. The last two numbers are pixels.';
    marks.value=isPlan()?'{"scale":[null,null,10],\n "labels":[]}':JSON.stringify({eye:[stage.walker?.x??5,stage.walker?.y??5,stage.controls.eye],points:[]});
    $('refReport').textContent='';
    show();
  }
  $('refKind').onchange=reset;
  $('imageFile').onchange=task(async e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    file=await localImage(f);
    $('px').textContent=file.width+' × '+file.height+' px · Local only';
    reset();
  });
  ref.onclick=task(e=>{
    const x=Math.round(e.offsetX*ref.width/ref.clientWidth),y=Math.round(e.offsetY*ref.height/ref.clientHeight);
    const m=JSON.parse(marks.value);
    if(isPlan()){
      const i=m.scale.indexOf(null);
      if(i>=0)m.scale[i]=[x,y];
      else m.labels.push({name:'Room '+(m.labels.length+1),x,y});
    }else m.points.push([null,null,null,x,y]);
    marks.value=JSON.stringify(m).replaceAll('},{','},\n{').replaceAll('],[','],\n[');
    marks.dispatchEvent(new Event('input'));
  });
  marks.oninput=()=>{trace=view=null;$('refReport').textContent='';show();};
  $('blend').oninput=show;
  $('useTrace').onclick=()=>edit(trace.draft);
  $('refRun').onclick=task(()=>{
    if(!file)throw Error('Choose a local image first.');
    const m=JSON.parse(marks.value),{width,height}=file;
    if(isPlan()){
      trace=tracePlan(file.getContext('2d').getImageData(0,0,width,height),m);
      $('refReport').textContent=[trace.rooms.length+' rooms · '+trace.gaps.length+' possible gaps',...trace.warnings].join('\n');
    }else{
      const fit=fitPhoto({...m,width,height});
      stage.look(fit.camera);
      const s=Math.min(1,1600/Math.max(width,height));
      view=frame(stage,Math.max(1,Math.round(width*s)),Math.max(1,Math.round(height*s)));
      $('refReport').textContent='RMS error '+fit.error.toFixed(2)+' px\nCamera '+JSON.stringify(fit.camera.map(x=>+x.toFixed(3)))+'\n'+fit.warnings.join('\n');
    }
    show();
  });
  reset();
}
