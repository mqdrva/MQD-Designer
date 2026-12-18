import fs from 'node:fs';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fitHoodMaskShirt} from '../v20/hood-mask-finish.js';

// node tests/hood-mask-surface.mjs /path/to/hood-mask-shirt.glb
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const original=digest();
assert.equal(original,'91fd8afd70e8c47051d91ac7b0775471ec148ebc1e4aab155f936ee65d8aab12');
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
assert.throws(()=>fitHoodMaskShirt(changed,THREE),/differs/);
assert(changed.visible);
const zones=fitHoodMaskShirt(source,THREE);
assert.equal(source.visible,false);
assert.equal(digest(),original,'source GLB must stay intact');
assert.equal(zones.size,6);
assert.deepEqual([...zones.keys()],['Front','Back','Left Sleeve','Right Sleeve','Hood','Built-In Mask']);
const front=zones.get('Front'),hood=zones.get('Hood');
const mask=zones.get('Built-In Mask');
assert.equal(new Set([...zones.values()].map(m=>m.material)).size,6);
front.material.color.set('#c10313');hood.material.color.set('#33ff88');
assert.equal(mask.material.color.getHexString(),'ffffff');
mask.material.color.set('#123456');
assert.equal(front.material.color.getHexString(),'c10313');
assert.equal(hood.material.color.getHexString(),'33ff88');
assert.deepEqual([...zones.values()].slice(1,4).map(m=>m.material.color.getHexString()),Array(3).fill('ffffff'));
// A front ray at eye height goes through the aperture. Below it the
// mask, and only the mask, must be the first exterior surface.
const frontHit=(x,y)=>{
 const ray=new THREE.Raycaster(new THREE.Vector3(x,y,.36),new THREE.Vector3(0,0,-1));
 return ray.intersectObjects([...zones.values()],false)[0]?.object;
};
for(const x of [-.077,0,.077]){
 assert.equal(frontHit(x,.646),undefined,'obstruction at eye level');
 assert.equal(frontHit(x,.52),mask);
 assert.equal(frontHit(x,.742),hood);
 assert.equal(frontHit(x,.202),front);
}
{
 const {position,uv}=hood.geometry.attributes;
 let covered=0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i);
  if(position.getZ(i)>-.138||y<.50||y>.672||Math.abs(x)>.055)continue;
  assert(Math.abs(uv.getX(i)-(.5-.9*x))<.017,'rear hood registration');
  assert(Math.abs(uv.getY(i)-(.5+1.66*(y-.58)))<.02,'rear hood print height');
  covered++;
 }
 assert(covered>600);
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
  assert.equal(mesh.children[0].material.color.getHexString(),'222735');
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
   if(Math.abs(v[0])<.169&&v[1]>.092&&v[1]<.24){
    const u=.5+(zone==='Front' ? 1.063 : -1.063)*v[0];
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
  if(zone!=='Front'&&zone!=='Back'&&mesh!==mask)continue;
  const i=index[k];
  if(mesh===mask){
   if(p.getY(i)<.414||p.getY(i)>.574||Math.abs(p.getX(i))>.089)continue;
  }else if(p.getY(i)<.178||Math.abs(p.getX(i))<.14||Math.abs(p.getX(i))>.326)continue;
  // The ratio of principal scales is r. The normalized squared norm is
  // r + 1/r, so the threshold also rejects collapsed and reversed triangles.
  const xyz=j=>new THREE.Vector3().fromBufferAttribute(p,j);
  const pixels=j=>new THREE.Vector2(uv.getX(j)*(mesh===mask ? .996785 : .893939),uv.getY(j));
  const a=xyz(index[k+1]).sub(xyz(i)),b=xyz(index[k+2]).sub(xyz(i));
  const s=pixels(index[k+1]).sub(pixels(i)),t=pixels(index[k+2]).sub(pixels(i));
  const area=a.clone().cross(b).length();crown+=area;
  const trace=s.lengthSq()*b.lengthSq()+t.lengthSq()*a.lengthSq()-2*s.dot(t)*a.dot(b);
  if(trace<(2.4+1/2.4)*area*s.cross(t))regular+=area;
 }
 if(zone==='Front'||zone==='Back'||mesh===mask)assert(crown>0&&regular/crown>.95,zone+' print stretch');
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
for(const test of [(x,y,z)=>Math.abs(x)<.12&&y>.58&&y<.75&&z>.13,(x,y)=>Math.abs(x)<.31&&y<-.7,
 (x,y)=>x>.41&&y<-.80&&y>-.86,(x,y)=>x<-.41&&y<-.80&&y>-.86]){
 assert.equal(loops.filter(loop=>loop.every(p=>test(...p))).length,1);
}
for(const [name,sign] of [['Left Sleeve',1],['Right Sleeve',-1]]){
 const {position:p,uv}=zones.get(name).geometry.attributes;
 let wrist=0,flag=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*sign,y=p.getY(i),z=p.getZ(i);
  assert(x>.25,'sleeve colour crossed the torso');
  if(y<-.7){
   assert(x>.38,'cuff crossed the side wall');
   if(uv.getY(i)<.02)wrist++;
  }
  if(y>.01&&y<.12&&x>.423&&Math.abs(z+.05)<.034){
   flag++;
   assert(Math.abs(uv.getX(i)-.5)<.04,'flag moved off the outer arm');
   // A viewer looking in from either sleeve must read the same artwork.
   assert(Math.abs(uv.getX(i)-(.5-sign*.78*(z+.059)))<.012,'mirrored or distorted sleeve');
  }
 }
 // Measured widths of the existing sleeve cutline, as fractions of
 // its widest point. A full rectangular wrap pinches the cuff print.
 for(const [height,width] of [[.025,.55],[.27,.69],[.52,.835]]){
  let min=1,max=0;
  for(let i=0;i<uv.count;i++)if(Math.abs(uv.getY(i)-height)<.018){
   min=Math.min(min,uv.getX(i));max=Math.max(max,uv.getX(i));
  }
  assert(Math.abs(max-min-width)<.025&&Math.abs(min+max-1)<.02,'sleeve taper or registration');
 }
 assert(flag>180);
 assert(wrist>300,'missing turning at cuff');
}
console.log('PASS six connected panels, mask and hood separation, eye opening, winding, wrists, hem, shading, shoulders and artwork orientation.',loops.map(l=>l.length));
