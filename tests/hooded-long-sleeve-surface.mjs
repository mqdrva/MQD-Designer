import fs from 'node:fs';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fitHoodedShirt} from '../v20/hooded-long-sleeve-finish.js';

// node tests/hooded-long-sleeve-surface.mjs /path/to/hooded-long-sleeve.glb
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const original=digest();
assert.equal(original,'26322e0888690db62c13312afde4770b6c6333d784b6b68c8f40e319a029fafa');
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
const changed=source.clone();changed.geometry=geometry.clone();
changed.geometry.attributes.position.array[0]+=.01;
assert.throws(()=>fitHoodedShirt(changed,THREE),/differs/);
assert(changed.visible);
const zones=fitHoodedShirt(source,THREE);
assert.equal(source.visible,false);
assert.equal(digest(),original,'source GLB must stay intact');
assert.equal(zones.size,5);
assert.deepEqual([...zones.keys()],['Front','Back','Left Sleeve','Right Sleeve','Hood']);
const front=zones.get('Front'),hood=zones.get('Hood');
const strings=hood.getObjectByName('MQD_Hooded_Long_Drawstrings');
const hardware=hood.getObjectByName('MQD_Hooded_Long_Eyelets_Tips');
const all=[...zones.values(),strings,hardware];
assert.equal(new Set(all.map(m=>m.material)).size,7);
for(const piece of [strings,hardware]){
 assert.equal(piece.material.map,null);
 assert(piece.geometry.attributes.position.array.every(Number.isFinite));
 piece.geometry.computeBoundingBox();
}
const bounds=strings.geometry.boundingBox;
assert(bounds.min.y<-.18&&bounds.min.y>-.2&&bounds.max.y>.65&&bounds.max.y<.67);
assert(hardware.geometry.boundingBox.min.y<-.22,'tips must extend below the cords');
for(const side of [-1,1]){
 const {position:p}=strings.geometry.attributes;
 const ys=[];
 for(let i=0;i<p.count;i++)if(p.getX(i)*side>0)ys.push(p.getY(i));
 assert(Math.max(...ys)>.654);
 assert(Math.abs(Math.min(...ys)-(side<0?-.186:.064))<.004,'preserve the two cord lengths');
}
front.material.color.set('#c10313');hood.material.color.set('#33ff88');
assert.equal(strings.material.color.getHexString(),'ffffff');
strings.material.color.set('#123456');assert.equal(front.material.color.getHexString(),'c10313');
assert.equal(hood.material.color.getHexString(),'33ff88');
assert.equal(hardware.material.color.getHexString(),'778090');
assert.equal(hood.children[0].material.color.getHexString(),'30323b');
// The flat hood center belongs on the outward-facing back of the hood.
{
 const {position,uv}=hood.geometry.attributes;
 let covered=0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i);
  if(position.getZ(i)>-.1||y<.635||y>.752||Math.abs(x)>.105)continue;
  assert(Math.abs(uv.getX(i)-(.5-1.3*x))<.008,'rear hood print alignment');
  assert(Math.abs(uv.getY(i)-(.5+2.08*(y-.695)))<1e-5,'rear hood print height');
  covered++;
 }
 assert(covered>100);
}
const coords=[],ids=new Map(),edges=new Set(),free=new Set(),stride=2**21;
for(const [zone,mesh] of zones){
 const {position:p,normal,uv}=mesh.geometry.attributes,index=mesh.geometry.index.array;
 assert(p.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite));
 {
  assert.equal(mesh.material.side,THREE.FrontSide);
  assert(mesh.children.length>=1);
  assert.equal(mesh.children[0].material.side,THREE.BackSide);
  assert.equal(mesh.children[0].geometry,mesh.geometry);
  assert.equal(mesh.children[0].material.map,null);
 }
 const verts=new Uint32Array(p.count),parent=new Map(),shading=new Map();
 function root(i){
  if(!parent.has(i))return i;
  const r=root(parent.get(i));parent.set(i,r);return r;
 }
 for(let i=0;i<p.count;i++){
  const v=[p.getX(i),p.getY(i),p.getZ(i)],key=v.join(',');
  if(!ids.has(key)){ids.set(key,coords.length);coords.push(v);}
  verts[i]=ids.get(key);
  const n=new THREE.Vector3().fromBufferAttribute(normal,i);
  assert(Math.abs(n.length()-1)<1e-5,'normal magnitude');
  if(shading.has(verts[i])){
   assert(shading.get(verts[i]).distanceTo(n)<.01,'visible shading split at an atlas cut');
  }else shading.set(verts[i],n);
  assert(uv.getY(i)>=0&&uv.getY(i)<=1);
  if(zone==='Front'||zone==='Back'){
   assert(uv.getX(i)>.002&&uv.getX(i)<.998&&uv.getY(i)>.002&&uv.getY(i)<.998);
   if(Math.abs(v[0])<.18&&v[1]>.18&&v[1]<.5){
    const u=.5+(zone==='Front' ? .807 : -.807)*v[0];
    assert(Math.abs(u-uv.getX(i))<1e-5,'horizontal logo orientation and scale');
   }
  }
 }
 let crown=0,regular=0;
 for(let k=0;k<index.length;k+=3){
  for(let j=0;j<3;j++){
   const ia=index[k+j],ib=index[k+(j+1)%3],a=verts[ia],b=verts[ib];
   const left=root(a),right=root(b);if(left!==right)parent.set(left,right);
   assert.notEqual(a,b);
   assert(Math.abs(uv.getX(ia)-uv.getX(ib))<.065,'artwork must not sweep across an angular seam');
   const key=a*stride+b,opposite=b*stride+a;
   assert(!edges.has(key),'winding or duplicate face');edges.add(key);
   if(!free.delete(opposite))free.add(key);
  }
  if(zone!=='Front'&&zone!=='Back')continue;
  const i=index[k];
  if(p.getY(i)<.58||Math.abs(p.getX(i))<.308||Math.abs(p.getX(i))>.392)continue;
  // The ratio of principal scales is r. The normalized squared norm is
  // r + 1/r, so the threshold also rejects collapsed and reversed triangles.
  const xyz=j=>new THREE.Vector3().fromBufferAttribute(p,j);
  const pixels=j=>new THREE.Vector2(uv.getX(j)*(zone==='Front' ? .75257732 : .74807198),uv.getY(j));
  const a=xyz(index[k+1]).sub(xyz(i)),b=xyz(index[k+2]).sub(xyz(i));
  const s=pixels(index[k+1]).sub(pixels(i)),t=pixels(index[k+2]).sub(pixels(i));
  const area=a.clone().cross(b).length();crown+=area;
  const trace=s.lengthSq()*b.lengthSq()+t.lengthSq()*a.lengthSq()-2*s.dot(t)*a.dot(b);
  if(trace<(2.4+1/2.4)*area*s.cross(t))regular+=area;
 }
 if(zone==='Front'||zone==='Back')assert(crown>0&&regular/crown>.95,zone+' shoulder stretch');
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
for(const test of [(x,y)=>Math.abs(x)<.36&&y>.61,(x,y)=>Math.abs(x)<.5&&y<-.83,
 (x,y)=>x>.51&&y<-.785&&y>-.86,(x,y)=>x<-.51&&y<-.785&&y>-.86]){
 assert.equal(loops.filter(loop=>loop.every(p=>test(...p))).length,1);
}
for(const [name,sign] of [['Left Sleeve',1],['Right Sleeve',-1]]){
 const {position:p,uv}=zones.get(name).geometry.attributes;
 let wrist=0,flag=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*sign,y=p.getY(i),z=p.getZ(i);
  assert(x>.39,'sleeve colour crossed the torso');
  if(y<-.7){
   assert(x>.45,'cuff crossed the side wall');
   if(uv.getY(i)<.02)wrist++;
  }
  if(y>.35&&y<.46&&x>.54&&Math.abs(z)<.035){
   flag++;
   assert(Math.abs(uv.getX(i)-.5)<.04,'flag moved off the outer arm');
   // A viewer looking in from either sleeve must read the same artwork.
   assert(Math.abs(uv.getX(i)-(.5-sign*.75*z))<.012,'mirrored or distorted sleeve');
  }
 }
 assert(flag>180);
 assert(wrist>300,'missing turning at cuff');
}
console.log('PASS hooded long-sleeve connectivity, winding, hood, angled wrists, hem, shoulders, independent hardware and drawstrings and artwork anchors.',loops.map(l=>l.length));
