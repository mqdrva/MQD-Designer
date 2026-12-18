import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildLongPoloPreview} from '../v20/long-polo-finish.js';

// node tests/long-polo-preview-surface.mjs /path/to/long-sleeve-polo.glb
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const original=digest();
assert.equal(original,'8b5cd00e4bca606641885272bfa91f0b67fac147a2188a71599f61b1c3656e74');
const length=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+length));
const geometry=new THREE.BufferGeometry();
function read(i,Type,size){
 const a=json.accessors[i],v=json.bufferViews[a.bufferView];
 const offset=file.byteOffset+28+length+(v.byteOffset||0)+(a.byteOffset||0);
 return new THREE.BufferAttribute(new Type(file.buffer,offset,a.count*size),size);
}
geometry.setAttribute('position',read(0,Float32Array,3));
geometry.setAttribute('normal',read(1,Float32Array,3));
geometry.setIndex(read(3,Uint32Array,1));
const source=new THREE.Mesh(geometry);new THREE.Group().add(source);
const zones=new Map(),interiors=new Map();
const changed=source.clone();changed.geometry=geometry.clone();
changed.geometry.attributes.position.array[0]+=.01;
assert.equal(buildLongPoloPreview(changed,zones,interiors,THREE),null);
assert.equal(zones.size,0);
const editor=fs.readFileSync(new URL('../v20/editor.js',import.meta.url),'utf8');
const context=vm.createContext({THREE,product:{id:'long-sleeve-polo'},buildLongPoloPreview,
 tshirtZoneMeshes:zones,tshirtInteriorMeshes:interiors});
vm.runInContext(editor.slice(editor.indexOf('function splitTshirtGeometry('),editor.indexOf('// @mapping-end splitTshirtGeometry')),context);
assert.equal(context.splitTshirtGeometry(source),true);
assert.equal(source.visible,false);
assert.equal(digest(),original,'source GLB must stay intact');
assert.equal(zones.size,5);
assert.equal(interiors.size,1);
assert(interiors.get('Collar').userData.neutralNeckInterior);
const coords=[],ids=new Map(),edges=new Set(),free=new Set(),stride=2**21;
for(const [zone,mesh] of [...zones,...interiors]){
 const {position:p,normal,uv}=mesh.geometry.attributes,index=mesh.geometry.index.array;
 assert(p.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite));
 if(zone!=='Collar'){
  assert.equal(mesh.material.side,THREE.FrontSide);
  assert.equal(mesh.children.length,1);
  assert.equal(mesh.children[0].material.side,THREE.BackSide);
  assert.equal(mesh.children[0].geometry,mesh.geometry);
  assert.equal(mesh.children[0].material.map,null);
 }
 const verts=new Uint32Array(p.count),parent=new Map();
 function root(i){
  if(!parent.has(i))return i;
  const r=root(parent.get(i));parent.set(i,r);return r;
 }
 for(let i=0;i<p.count;i++){
  const v=[p.getX(i),p.getY(i),p.getZ(i)],key=v.join(',');
  if(!ids.has(key)){ids.set(key,coords.length);coords.push(v);}
  verts[i]=ids.get(key);
  assert(uv.getY(i)>=0&&uv.getY(i)<=1);
  if(zone==='Front'||zone==='Back'){
   assert(uv.getX(i)>.002&&uv.getX(i)<.998&&uv.getY(i)>.002&&uv.getY(i)<.998);
   // Keep the central logo frame. Check both back and front orientation.
   if(Math.abs(v[0])<.26&&v[1]>.29&&v[1]<.523){
    const [u,w]=zone==='Front'?[.50000363+.91099674*v[0],.53435582+.57843998*v[1]]:
      [.49999695-.91099103*v[0],.53459683+.57814059*v[1]];
    assert(Math.abs(u-uv.getX(i))<1e-6&&Math.abs(w-uv.getY(i))<1e-6);
   }
  }
 }
 let crown=0,regular=0;
 for(let k=0;k<index.length;k+=3){
  for(let j=0;j<3;j++){
   const ia=index[k+j],ib=index[k+(j+1)%3],a=verts[ia],b=verts[ib];
   const left=root(a),right=root(b);if(left!==right)parent.set(left,right);
   assert.notEqual(a,b);
   assert(Math.abs(uv.getX(ia)-uv.getX(ib))<.1,'artwork must not sweep across an angular seam');
   const key=a*stride+b,opposite=b*stride+a;
   assert(!edges.has(key),'winding or duplicate face');edges.add(key);
   if(!free.delete(opposite))free.add(key);
  }
  if(zone!=='Front'&&zone!=='Back')continue;
  const i=index[k];
  if(p.getY(i)<.69||Math.abs(p.getZ(i)+.106)>.055||Math.abs(p.getX(i))<.24||Math.abs(p.getX(i))>.33)continue;
  // The ratio of principal scales is r. The normalized squared norm is
  // r + 1/r, so the threshold also rejects collapsed and reversed triangles.
  const xyz=j=>new THREE.Vector3().fromBufferAttribute(p,j);
  const pixels=j=>new THREE.Vector2(uv.getX(j)*(zone==='Front' ? .7 : .740625),uv.getY(j));
  const a=xyz(index[k+1]).sub(xyz(i)),b=xyz(index[k+2]).sub(xyz(i));
  const s=pixels(index[k+1]).sub(pixels(i)),t=pixels(index[k+2]).sub(pixels(i));
  const area=a.clone().cross(b).length();crown+=area;
  const trace=s.lengthSq()*b.lengthSq()+t.lengthSq()*a.lengthSq()-2*s.dot(t)*a.dot(b);
  if(trace<(1.85+1/1.85)*area*s.cross(t))regular+=area;
 }
 if(zone==='Front'||zone==='Back')assert(crown>0&&regular/crown>.975,zone+' shoulder stretch');
 assert.equal(new Set([...verts].map(root)).size,1,zone+' has a detached colour patch');
}
assert(coords.length<stride);
const next=new Map();
for(const k of free){
 const a=Math.floor(k/stride),b=k%stride;
 assert(!next.has(a),'branched boundary');next.set(a,b);
}
const loops=[];
while(next.size){
 let start=next.keys().next().value,pos=start;
 const loop=[];
 do{
  assert(next.has(pos),'open seam');
  loop.push(coords[pos]);const to=next.get(pos);next.delete(pos);pos=to;
 }while(pos!==start);
 assert(loop.length>200);
 loops.push(loop);
}
assert.equal(loops.length,4);
for(const test of [(x,y)=>Math.abs(x)<.24&&y>.63,(x,y)=>Math.abs(x)<.5&&y<-.88,
 (x,y)=>x>.5&&y<-.73&&y>-.85,(x,y)=>x<-.5&&y<-.73&&y>-.85]){
 assert.equal(loops.filter(loop=>loop.every(p=>test(...p))).length,1);
}
const buttons=interiors.get('Collar').getObjectByName('MQD_LongPolo_Buttons');
assert(buttons&&buttons.material.map===null&&buttons.material.vertexColors);
for(const [name,sign] of [['Left Sleeve',1],['Right Sleeve',-1]]){
 const {position:p,uv}=zones.get(name).geometry.attributes;
 let wrist=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*sign,y=p.getY(i),z=p.getZ(i);
  assert(x>.39,'sleeve colour crossed the torso');
  if(y<-.67){
   assert(x>.49);
   if(uv.getY(i)<.02)wrist++;
  }
  if(y>.63)assert(x>.53,'sleeve colour on shoulder');
  if(y>.31&&y<.5&&x>.60&&Math.abs(z+.07)<.015){
   assert(Math.abs(uv.getX(i)-.5)<.066,'flag moved off the outer arm');
  }
 }
 assert(wrist>300,'missing turning at cuff');
}
console.log('PASS long-sleeve polo connectivity, face winding, collar, angled wrists, hem, shoulder scale, buttons and artwork anchors.',loops.map(l=>l.length));
