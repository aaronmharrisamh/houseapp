import {CircleGeometry,DoubleSide,Group,Mesh,MeshBasicMaterial,PlaneGeometry,RingGeometry,Vector3} from 'three';
import {FOOT,toWorld} from '../shared/kit.js';
import {EYE_ONLY} from '../navigation/marker.js';
import {sound} from '../shared/sound.js';

export const removalTime=400;
export function lift(t) {
  if(t<.62)return .48*(1-(t/.62)**2);
  return .065*Math.sin((t-.62)/.38*Math.PI);
}

export class FurnitureEffects {
  constructor(tour) {
    this.tour=tour;
    this.jobs=new Set();
    this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
  }

  run(duration,draw,end) {
    const start=performance.now(), {items}=this.tour;
    let frame;
    const finish=()=>{
      cancelAnimationFrame(frame);
      this.jobs.delete(finish);
      end();
      items.moves=(items.moves??0)+1;
    };
    this.jobs.add(finish);
    const tick=now=>{
      const t=Math.max(0,(now-start)/duration);
      if(t>=1 || draw(t)===false)return finish();
      items.moves=(items.moves??0)+1;
      frame=requestAnimationFrame(tick);
    };
    tick(start);
    return finish;
  }

  // The ring lies on the picked surface. The center faces the eye so
  // the plus remains readable on a shallow view of a counter.
  mark(hit,small) {
    this.unmark();
    if(!hit?.feet || hit.door)return;
    const {scene,camera,items}=this.tour;
    const root=this.target=new Group();
    root.name='Placement target';
    root.renderOrder=1010;
    root.position.copy(toWorld(...hit.feet));
    const face=new Group(), rim=new Group();
    root.add(rim,face);
    if(camera)face.quaternion.copy(camera.quaternion);
    const n=hit.normal;
    rim.quaternion.setFromUnitVectors(new Vector3(0,0,1),
      n ? new Vector3(n.x,n.y,n.z).normalize() : new Vector3(0,1,0));
    const blue=0x0876ed, white=0xffffff;
    const draw=(group,geometry,color,order,opacity=1)=>{
      const m=new MeshBasicMaterial({color,opacity,transparent:true,side:DoubleSide,
        depthTest:false,depthWrite:false,toneMapped:false});
      m.userData.noShadow=true;
      const mesh=new Mesh(geometry,m);
      mesh.layers.set(EYE_ONLY);
      mesh.renderOrder=1010+order;
      group.add(mesh);
      return mesh;
    };
    draw(rim,new CircleGeometry(1.82,64),blue,0,.18);
    draw(rim,new RingGeometry(1.72,1.85,64),white,1,.94);
    const wave=draw(rim,new RingGeometry(1.84,1.96,64),blue,2);
    draw(face,new CircleGeometry(1,48),white,3);
    draw(face,new CircleGeometry(.87,48),blue,4);
    draw(face,new PlaneGeometry(1.04,.18),white,5);
    draw(face,new PlaneGeometry(.18,1.04),white,5);
    const dots=[-1,0,1].map(i=>{
      const dot=draw(face,new CircleGeometry(.115,16),white,6);
      dot.position.x=i*.37;
      return dot;
    });
    const pixel=camera ? 2*camera.position.distanceTo(root.position)*Math.tan(camera.fov*Math.PI/360)/innerHeight : .013;
    const size=small ? Math.max(9*pixel,Math.min(12*pixel,.115*FOOT)) :
      Math.max(14*pixel,Math.min(19*pixel,.24*FOOT));
    const paint=t=>{
      const s=Math.min(1,t*1.75), bounce=1+(s-1)**2*(2.7*(s-1)+1.7);
      root.scale.setScalar(size*(.25+.75*bounce));
      wave.scale.setScalar(1+.7*t);
      wave.material.opacity=(1-t)**2;
      for(const [i,dot] of dots.entries()){
        dot.position.y=.22*Math.sin(Math.max(0,Math.min(1,(t-i*.065)*3.2))*Math.PI);
        dot.visible=t<.4;
      }
      for(const line of face.children.slice(2,4))line.scale.setScalar(Math.max(0,Math.min(1,(t-.36)*6)));
    };
    scene.add(root);
    if(this.reduce.matches)paint(1);
    else this.pulse=this.run(520,paint,()=>paint(1));
    items.moves=(items.moves??0)+1;
  }

  unmark() {
    if(!this.target)return;
    if(this.jobs.has(this.pulse))this.pulse();
    this.target.removeFromParent();
    this.target.traverse(part=>{
      if(part.isMesh){part.geometry.dispose();part.material.dispose();}
    });
    this.target=this.pulse=null;
    const {items}=this.tour;
    items.moves=(items.moves??0)+1;
  }

  // A preview has no pick tree, colliders, history or saved entry. Only
  // its material belongs to the preview. The catalog owns the geometry.
  showPaste({shape,plan}) {
    this.clearPaste();
    if(!plan.good)return;
    const root=this.pasteGhost=new Group();
    root.name='Paste preview';
    const overlap=!!plan.overlaps?.length;
    this.tint=new MeshBasicMaterial({color:overlap?0xffaa38:0x1688ff,
      opacity:.48,transparent:true,depthWrite:false,toneMapped:false});
    this.tint.userData.noShadow=true;
    for(const {geometry} of shape.meshes) {
      const mesh=new Mesh(geometry,this.tint);
      mesh.layers.set(EYE_ONLY);
      mesh.renderOrder=998;
      root.add(mesh);
    }
    root.position.copy(toWorld(...plan.at));
    root.rotation.y=plan.turn*Math.PI/180;
    this.tour.scene.add(root);
    root.updateMatrixWorld(true);
    this.tour.items.moves=(this.tour.items.moves??0)+1;
  }

  clearPaste() {
    if(!this.pasteGhost)return;
    this.pasteGhost.removeFromParent();
    this.tint.dispose();
    this.pasteGhost=this.tint=null;
    this.tour.items.moves=(this.tour.items.moves??0)+1;
  }

  drop(item) {
    const {group}=item, {items}=this.tour;
    if(this.reduce.matches || ['wall','ceiling'].includes(item.kind.on))return sound('plop');
    const at=item.at;
    let played=false;
    item.landing=true;
    this.run(320,t=>{
      if(item.gone || item.held || item.at!==at)return false;
      group.position.y=(at[2]+lift(t))*FOOT;
      group.updateMatrixWorld(true);
      if(!played && t>=.62) {sound('plop');played=true;}
    },()=>{
      item.landing=false;
      group.position.y=item.at[2]*FOOT;
      group.updateMatrixWorld(true);
      items.dirty.add(item.room);
      if(!played && !item.gone && !item.held && item.at===at)sound('plop');
    });
  }

  remove(item) {
    const echo=new Group();
    const ink=new MeshBasicMaterial({color:0xff4839,transparent:true,depthWrite:false,depthTest:false});
    item.group.updateWorldMatrix(true,true);
    item.group.traverse(part=>{
      if(!part.isMesh)return;
      const mesh=new Mesh(part.geometry,ink);
      part.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);
      mesh.renderOrder=1000;
      echo.add(mesh);
    });
    this.tour.scene.add(echo);
    this.run(removalTime,t=>{
      ink.opacity=.52*(1-t*t);
      if(!this.reduce.matches)echo.position.y=.32*FOOT*t*t;
    },()=>{
      echo.removeFromParent();
      ink.dispose();
    });
  }

  clear() { this.clearPaste(); this.unmark(); for(const finish of this.jobs)finish(); }
}
