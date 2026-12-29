// Freeze the actual renderer. Only the transparent editing layer stores pixels.
export function captureView({camera,canvas,walker,plan,doors,furnished}){
  return {
    room:plan.label.textContent||'Walkthrough',
    position:camera.position.toArray(),rotation:camera.quaternion.toArray(),fov:camera.fov,
    walker:[walker.x,walker.y,walker.z],viewport:[canvas.clientWidth,canvas.clientHeight],
    furnished:furnished(),doors:doors.list.map(d=>d.part)
  };
}

export function fitFrame([width,height],w,h){
  const scale=Math.min(w/width,h/height);
  return {width:width*scale+'px',height:height*scale+'px'};
}

// Keep the walker's heading and zoom untouched while inspecting another entry.
export function holdView(tour,frame,editing=false){
  const {camera,controls,canvas,doors,walker,ui}=tour, original=captureView(tour);
  const {zoom,zoomTo,locked}=controls;
  const prior=tour.hold, paused=ui.touring&&!ui.paused;
  // Expand the render behind the edge controls. The original camera view
  // maps exactly to the inner drawing rectangle. Replay stays full size.
  const inset=editing ? .86 : 1, cameraZoom=camera.zoom;
  if(paused)ui.pause(true);
  if(controls.mouseLocked)controls.lock(false);
  controls.stopWalk();
  controls.release();
  controls.keys.clear();
  controls.spin=[0,0];
  controls.speed=[0,0];
  controls.movePad(0,0);
  controls.locked=true;
  tour.hold=true;
  ui.marker.hide();
  tour.light.mark([]);
  let current=original;
  function project(){
    const {position,rotation,fov,viewport}=current;
    camera.position.fromArray(position);
    camera.quaternion.fromArray(rotation);
    camera.fov=fov;
    if(editing)camera.zoom=cameraZoom*inset;
    camera.aspect=viewport[0]/viewport[1];
    camera.updateProjectionMatrix();
    tour.draw();
  }
  function layout(){
    const size=fitFrame(current.viewport,innerWidth*inset,innerHeight*inset);
    Object.assign(frame.style,size);
    Object.assign(canvas.style,fitFrame(current.viewport,innerWidth,innerHeight));
    if(editing){
      frame.parentElement.style.setProperty('--edit-width',size.width);
      frame.parentElement.style.setProperty('--edit-height',size.height);
    }
    tour.resize();
  }
  function apply(view){
    current=view;
    if(view.furnished!==tour.furnished())tour.showFurniture(view.furnished);
    walker.place(...view.walker);
    doors.list.forEach((d,i)=>{
      const value=view.doors[i]??original.doors[i];
      if(value!==d.part){d.part=value;doors.turn(d);}
    });
  }
  tour.feedbackProjection=project;
  addEventListener('resize',layout);
  return {
    original,
    show(view){apply(view);layout();},
    close(){
      removeEventListener('resize',layout);
      delete tour.feedbackProjection;
      if(editing)camera.zoom=cameraZoom;
      apply(original);
      Object.assign(canvas.style,{width:'',height:''});
      Object.assign(controls,{zoom,zoomTo,locked});
      tour.resize();
      camera.position.fromArray(original.position);
      camera.quaternion.fromArray(original.rotation);
      tour.hold=prior;
      if(paused)ui.pause(false);
      canvas.focus({preventScroll:true});
    }
  };
}
