import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildLongSleevePreview} from '../v20/long-sleeve-finish.js';

// node tests/long-sleeve-preview-surface.mjs /path/to/long-sleeve-tshirt.glb
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const original=digest();
assert.equal(original,'76696280964701d18d047e9a0f4caaee89ade8755103aa80f307815dca6ad33f');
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
assert.equal(buildLongSleevePreview(changed,zones,interiors,THREE),null);
assert.equal(zones.size,0);
const editor=fs.readFileSync(new URL('../v20/editor.js',import.meta.url),'utf8');
const context=vm.createContext({THREE,product:{id:'long-sleeve-tshirt'},buildLongSleevePreview,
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
   if(Math.abs(v[0])<.12&&Math.abs(v[1])<.5){
    const [u,w]=zone==='Front'?[.49993694+1.07711196*v[0],.43025007+.52307583*v[1]]:
      [.50014349-1.10796226*v[0],.45402882+.53798291*v[1]];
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
  if(p.getY(i)<.62||Math.abs(p.getZ(i)+.12)>.055||Math.abs(p.getX(i))<.21||Math.abs(p.getX(i))>.37)continue;
  // The ratio of principal scales is r. The normalized squared norm is
  // r + 1/r, so the threshold also rejects collapsed and reversed triangles.
  const xyz=j=>new THREE.Vector3().fromBufferAttribute(p,j);
  const pixels=j=>new THREE.Vector2(uv.getX(j)*(zone==='Front'?.6719643:.6671038),uv.getY(j));
  const a=xyz(index[k+1]).sub(xyz(i)),b=xyz(index[k+2]).sub(xyz(i));
  const s=pixels(index[k+1]).sub(pixels(i)),t=pixels(index[k+2]).sub(pixels(i));
  const area=a.clone().cross(b).length();crown+=area;
  const trace=s.lengthSq()*b.lengthSq()+t.lengthSq()*a.lengthSq()-2*s.dot(t)*a.dot(b);
  if(trace<(1.35+1/1.35)*area*s.cross(t))regular+=area;
 }
 if(zone==='Front'||zone==='Back')assert(crown>0&&regular/crown>.98,zone+' shoulder stretch');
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
for(const test of [(x,y)=>Math.abs(x)<.24&&y>.67,(x,y)=>Math.abs(x)<.5&&y<-.78,
 (x,y)=>x>.65&&y<-.72,(x,y)=>x<-.65&&y<-.72]){
 assert.equal(loops.filter(loop=>loop.every(p=>test(...p))).length,1);
}
console.log('PASS long sleeve: connected panels, face winding, neckline, both wrists, hem, shoulder scale and artwork anchors.',loops.map(l=>l.length));
