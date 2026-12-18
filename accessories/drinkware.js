import * as THREE from 'three';
import {wrapGeometry} from './catalog.js';

export function buildModel(s,texture){
  const T=THREE,group=new T.Group(),mug=s.p.id==='mug';
  const {r,arc,start,height:h}=wrapGeometry(s),top=mug?s.p.bodyHeight/2:h/2+.16;
  const ceramic=new T.MeshPhongMaterial({color:0xffffff,shininess:62,specular:0x414141});
  const metal=new T.MeshPhongMaterial({color:0xc0c9d5,shininess:36,specular:0xe1ebfa});
  function add(shape,mat,y=0){
    const part=new T.Mesh(shape,mat);part.position.y=y;group.add(part);return part
  }
  function band(y,rad,height,mat){return add(new T.CylinderGeometry(rad,rad,height,128),mat,y)}
  function rim(y,rad,t,mat){const ring=add(new T.TorusGeometry(rad,t,14,128),mat,y);ring.rotation.x=Math.PI/2}
  const profile=[[0,-top],[r-.12,-top],[r-.03,-top+.035],[r,-top+.12],[r,top-.045],[r-.04,top],[r-.1,top-.015],[r-.13,top-.045],[r-.13,-top+.25],[0,-top+.25]];
  add(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),128),ceramic);
  const decal=new T.MeshPhongMaterial({map:texture,transparent:true,shininess:50,specular:0x282828});
  add(new T.CylinderGeometry(r+.003,r+.003,h,160,1,true,start,arc),decal);
  if(mug){
    const path=new T.CatmullRomCurve3([[r-.09,1.29],[r+.68,1.28],[r+1.07,1.03],[r+1.14,.45],[r+.98,-.37],[r+.51,-.94],[r-.07,-1.13]].map(([x,y])=>new T.Vector3(x,y,0)));
    add(new T.TubeGeometry(path,72,.203,24,false),ceramic);
    const inside=new T.MeshPhongMaterial({color:0xd8dbdf,side:T.BackSide});
    add(new T.CylinderGeometry(r-.135,r-.135,2*top-.29,128,1,true),inside,-.115);
  }else{
    const lid=new T.MeshPhongMaterial({color:0x95afc5,shininess:95,specular:0xffffff});
    band(top+.015,r+.012,.11,metal);band(top+.105,r+.014,.09,new T.MeshPhongMaterial({color:0x344152}));
    band(top+.20,r+.025,.146,lid);rim(top+.28,r-.04,.055,metal);rim(top+.275,r*.84,.027,metal);
    const slider=add(new T.BoxGeometry(.94,.105,.62),metal,top+.30);slider.position.z=.37;
    rim(-top+.095,r-.049,.055,metal)
  }
  return {group,decal}
}
export function createViewer(){
  const gl=surfaceForGL();
  if(!gl.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true}))return null;
  const t=new THREE.WebGLRenderer({canvas:gl,alpha:true,antialias:true,preserveDrawingBuffer:true});
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,80),scene=new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfffcfa,0xe0e6f4,1.68));
  for(const [x,y,z,k] of [[-5,7,5,1.87],[4,4,-1,1.06],[1,-2,6,.44]]){
    const l=new THREE.DirectionalLight(0xffffff,k);l.position.set(x,y,z);scene.add(l)
  }
  let last,model,texture;
  return (s,art,W,H)=>{
    if(t.getContext().isContextLost())throw Error('3D context lost');
    const key=s.p.id+'-'+wrapGeometry(s).height;
    if(last!==key){
      if(model){
        model.group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
        scene.remove(model.group);texture.dispose()
      }
      texture=new THREE.CanvasTexture(art);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
      model=buildModel(s,texture);scene.add(model.group);last=key
    }else if(texture.image!==art){texture.image=art;texture.needsUpdate=true}
    const mug=s.p.id==='mug',half=Math.max(mug?2.68:5.28,(mug?3.12:1.95)*H/W);
    camera.left=-half*W/H;camera.right=half*W/H;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
    camera.position.set(0,mug?3.9:3,20);camera.lookAt(0,0,0);
    model.group.rotation.y=wrapGeometry(s).spin;
    model.group.position.x=mug?-.42*Math.cos(model.group.rotation.y):0;
    if(gl.width!==W||gl.height!==H)t.setSize(W,H,false);
    t.render(scene,camera);return gl
  }
}
function surfaceForGL(){return document.createElement('canvas')}
