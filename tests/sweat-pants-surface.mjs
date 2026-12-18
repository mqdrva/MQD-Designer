import fs from 'node:fs';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSweatPanels} from '../v20/sweat-pants-panels.js';
import {finishSweatpants} from '../v20/sweat-pants-finish.js';

// node tests/sweat-pants-surface.mjs /path/to/sweat-pants.glb
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const original=digest();
assert.equal(original,'1847ac6ecaf80324331f7da26d9e2b2d792dd018876b0420cfcacb782908b710');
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
const untouched=new Map();
assert.equal(finishSweatpants(changed,{panels:untouched},THREE),untouched);
assert(changed.visible);
const initial=createSweatPanels(source,THREE);
const before=Array.from(initial.panels.values()),parent=before[0].parent;
const bounds=initial.bounds.clone();
const zones=finishSweatpants(source,initial,THREE);
assert.equal(zones,initial.panels);
assert(initial.bounds.equals(bounds));
assert.equal(zones.get('Front').parent,parent);
for(const old of before)assert.equal(old.parent,null);
assert.equal(source.visible,false);
assert.equal(digest(),original,'source GLB must stay intact');
assert.deepEqual([...zones.keys()],['Front','Back']);
const front=zones.get('Front'),back=zones.get('Back'),group=front.parent;
assert.notEqual(front.material,back.material);
assert.equal(back.parent,group);
assert.equal(group.name,'MQD_Sweat_Pants_Panels');
front.material.color.setHex(0xff0060);back.material.color.setHex(0x00ff40);
const cord=group.getObjectByName('Sweat_Pants_Left_Cord');
for(const side of ['Left','Right']){
 for(const part of ['Cord','Eyelet','Tip','Socket']){
  const hardware=group.getObjectByName('Sweat_Pants_'+side+'_'+part);
  assert(hardware?.isMesh);
  assert(![front.material,back.material].includes(hardware.material));
  assert.equal(hardware.material.map,null);
 }
}
assert.equal(cord.material.color.getHexString(),'f5f5f1');
assert.equal(group.getObjectByName('Sweat_Pants_Right_Cord').material,cord.material);
const pts=[],ids=new Map(),normals=[],open=new Set(),directed=new Set(),stride=1<<21;
const parents=[];
function root(i){
 while(i!==parents[i]){parents[i]=parents[parents[i]];i=parents[i];}
 return i;
}
for(const [zone,mesh] of zones){
 const {position:p,normal:n,uv}=mesh.geometry.attributes,t=mesh.geometry.index.array;
 const local=new Uint32Array(p.count),sign=zone==='Front'?1:-1;
 assert.equal(mesh.material.side,THREE.FrontSide);
 const liner=mesh.children[0];
 assert.equal(liner.material.side,THREE.BackSide);assert.equal(liner.geometry.index,mesh.geometry.index);
 assert.notEqual(liner.geometry.attributes.position,p);
 assert.equal(liner.material.polygonOffset,true);
 assert.equal(liner.material.depthWrite,true);
 assert.equal(mesh.material.isMeshLambertMaterial,true);
 assert.equal(liner.material.color.getHexString(),'222735');assert.equal(liner.material.map,null);
 for(let i=0;i<p.count;i++){
  const v=[p.getX(i),p.getY(i),p.getZ(i)],key=v.join(',');
  assert(v.every(Number.isFinite));
  const a=new THREE.Vector3().fromBufferAttribute(n,i);
  assert(Math.abs(a.length()-1)<1e-5);
  if(!ids.has(key)){ids.set(key,pts.length);parents.push(pts.length);pts.push(v);normals.push(a);}
  const id=local[i]=ids.get(key);
  assert(a.distanceTo(normals[id])<1e-6,'shading break at shared edge');
  const u=uv.getX(i),q=uv.getY(i);
  assert(u>0&&q>0&&u<1&&q<1,'outside original panel');
  if(Math.abs(v[0])>.01)assert.equal(u>.5,sign*v[0]>0,'wrong leg or mirrored design');
  if(Math.abs(Math.abs(v[0])-.171)<.004&&Math.abs(v[1]-.506)<.023){
   assert(Math.abs((sign>0?u:1-u)-(v[0]-bounds.min.x)/(bounds.max.x-bounds.min.x))<.006,'thigh registration');
   assert(Math.abs(q-(v[1]-bounds.min.y)/(bounds.max.y-bounds.min.y))<.003,'logo height');
  }
 }
 let area=0,regular=0;
 for(let i=0;i<t.length;i+=3){
  for(let j=0;j<3;j++){
   const a=local[t[i+j]],b=local[t[i+(j+1)%3]];
   assert.notEqual(a,b);
   const A=root(a),B=root(b);if(A!==B)parents[A]=B;
   const key=a*stride+b;
   assert(!directed.has(key),'duplicate or flipped edge');
   directed.add(key);
   if(!open.delete(b*stride+a))open.add(key);
  }
  const a=t[i],b=t[i+1],c=t[i+2];
  const v1=uv.getY(b)-uv.getY(a),v2=uv.getY(c)-uv.getY(a);
  const u1=uv.getX(b)-uv.getX(a),u2=uv.getX(c)-uv.getX(a);
  assert(u1*v2-u2*v1>0,'mirrored or collapsed UV triangle');
  assert(Math.abs(u1)<.02&&Math.abs(u2)<.02,'artwork bridged the pattern gap');
  const pos=k=>new THREE.Vector3().fromBufferAttribute(p,k);
  const e=pos(b).sub(pos(a)),f=pos(c).sub(pos(a)),cross=e.clone().cross(f);
  assert(cross.dot(normals[local[a]])>0,'inverted cloth or zero area');
  const liningPos=k=>new THREE.Vector3().fromBufferAttribute(liner.geometry.attributes.position,k);
  const outward=liningPos(b).sub(liningPos(a)).cross(liningPos(c).sub(liningPos(a)));
  assert(outward.dot(cross)>0,'inverted lining');
  if(p.getY(a)<.444||p.getY(a)>.564||Math.abs(p.getX(a))<.099||Math.abs(p.getX(a))>.247)continue;
  const aspect=(bounds.max.x-bounds.min.x)/(bounds.max.y-bounds.min.y);
  const s=new THREE.Vector2(u1*aspect,v1),d=new THREE.Vector2(u2*aspect,v2);
  const trace=s.lengthSq()*f.lengthSq()+d.lengthSq()*e.lengthSq()-2*s.dot(d)*e.dot(f);
  const weight=cross.length();area+=weight;
  if(trace<(1.4+1/1.4)*weight*s.cross(d))regular+=weight;
 }
 assert(area>.05&&regular>.97*area,'logo or flag stretch');
}
assert(pts.length<stride);assert.equal(new Set(pts.map((_,i)=>root(i))).size,1);
const links=new Map(),loops=[];
for(const edge of open){
 const a=Math.floor(edge/stride),b=edge%stride;
 assert(!links.has(a),'branched opening');links.set(a,b);
}
while(links.size){
 const start=links.keys().next().value,loop=[];
 let i=start;
 do{assert(links.has(i),'unmatched boundary');loop.push(pts[i]);const j=links.get(i);links.delete(i);i=j;}while(i!==start);
 loops.push(loop);
}
assert.equal(loops.length,3,'only the waist and two cuffs should be open');
for(const test of [(x,y)=>y>.87,(x,y)=>x<0&&y<-.90,(x,y)=>x>0&&y<-.90]){
 assert.equal(loops.filter(loop=>loop.length>=200&&loop.every(p=>test(...p))).length,1);
}
for(const x of [-.17,.17]){
 const ray=new THREE.Raycaster(new THREE.Vector3(x,1.05,-.042),new THREE.Vector3(0,-1,0));
 assert.equal(ray.intersectObjects([...zones.values()],true).length,0,'closed waist or cuff');
}
console.log('PASS calibrated sweatpants, two printable panels, original logo anchors, three openings, winding, connected fabric, readable artwork, isolated cords and trim.',pts.length,loops.map(q=>q.length));
