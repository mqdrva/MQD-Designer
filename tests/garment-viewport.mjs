import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

for (const name of ['editor','shop-editor']) {
  const js=readFileSync(new URL('../v20/'+name+'.js',import.meta.url),'utf8');
  const camera=new THREE.PerspectiveCamera(34,1,.01,100);
  const garment=new THREE.Group();
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.47,1.7,.53));
  mesh.position.set(3.1,1,1);
  garment.add(mesh);
  const target=new THREE.Vector3();
  const controls={target,update(){camera.lookAt(target)}};
  let w=440,h=976;
  const context=vm.createContext({THREE,camera,controls,garment,renderer:{setSize(){}},
    $:()=>({getBoundingClientRect:()=>({width:w,height:h})})});
  const extract=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));
  vm.runInContext(extract('function resize3DViewport(','function init3D(')+
    extract('// @mapping-begin fitGarment','// @mapping-end fitGarment'),context);
  context.fitGarment();
  const original=camera.position.clone();
  assert(original.z>1.7*2.15,'keep the lower corners in view while rotating');
  garment.updateMatrixWorld(true);
  for (const [width,height] of [[440,976],[390,481],[270,1120],[808,808]]) {
    w=width;h=height;
    assert(context.resize3DViewport());
    const front=camera.position.clone();
    for(let i=0;i<72;i++){
      camera.position.copy(front).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI*i/36);
      controls.update();camera.updateMatrixWorld(true);
      const p=mesh.geometry.attributes.position;
      for(let j=0;j<p.count;j++){
        const v=new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld).project(camera);
        assert(Math.abs(v.x)<=.911 && Math.abs(v.y)<1 && Math.abs(v.z)<1,'clipped at '+width+'×'+height+' '+v.toArray());
      }
    }
    camera.position.copy(front);
  }
  assert(camera.position.distanceTo(original)<1e-6);
  target.set(.23,.03,-.1);
  camera.position.copy(original).multiplyScalar(.61).applyAxisAngle(new THREE.Vector3(0,1,0),.97).add(target);
  const adjusted=camera.position.clone();
  w=324;h=1030;context.resize3DViewport();
  assert(camera.position.clone().sub(target).angleTo(adjusted.clone().sub(target))<1e-6);
  assert(Math.abs(camera.position.distanceTo(target)/garment.userData.previewFit.distance-.61)<1e-6);
  w=790;h=790;context.resize3DViewport();
  assert(camera.position.distanceTo(adjusted)<1e-6);
  mesh.geometry=new THREE.BoxGeometry(.56,1.7,.32);
  context.fitGarment();
  assert(camera.position.distanceTo(new THREE.Vector3(0,1.7*.45,1.7*2.15))<1e-6,'keep original view if it fits');
  w=0;assert.equal(context.resize3DViewport(),false);
}
console.log('PASS framing for both editors, 72 angles, four pane shapes, pan, zoom and hidden panes.');
