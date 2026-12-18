import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {finishHat,paintHat} from '../v20/hat-finish.js';

// Run with the unmodified catalog hat.glb.
const file=fs.readFileSync(process.argv[2]);
const digest=()=>createHash('sha256').update(file).digest('hex');
const initial=digest();
assert.equal(initial,'384d47ae61f25e2246e7b46afe96ef1cd5cd2fff6323f4716274fac83c72365b');
const len=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+len));
function attr(i,Type,n){
 const a=json.accessors[i],v=json.bufferViews[a.bufferView];
 const start=file.byteOffset+28+len+(v.byteOffset||0)+(a.byteOffset||0);
 return new T.BufferAttribute(new Type(file.buffer,start,a.count*n),n);
}
const g=new T.BufferGeometry();
g.setAttribute('position',attr(0,Float32Array,3));g.setIndex(attr(3,Uint32Array,1));
const source=new T.Mesh(g),root=new T.Group();root.add(source);
for(const key of ['position','index']){
 const changed=new T.Mesh(g.clone());root.add(changed);
 const arr=(key==='index'?changed.geometry.index:changed.geometry.attributes.position).array;
 arr[32]+=1;
 assert.equal(finishHat(changed,T),null);
 assert(changed.visible);root.remove(changed);
}
const panels=finishHat(source,T);
assert.deepEqual([...panels.keys()],['Front Panel','Top of Bill']);
assert.equal(source.visible,false);
const front=panels.get('Front Panel'),bill=panels.get('Top of Bill'),group=front.parent;
const find=name=>group.getObjectByName('Hat_'+name);
assert.equal(group.children.length,9);
assert.equal(find('Rest').material.color.getHexString(),'111111');
assert.equal(find('Trim').material.color,front.material.color);
const vertex=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)].map(v=>Math.round(v*1e6)).join();
// Match positions, not UVs. Each cut edge must have one oppositely
// directed neighbor, including the lining, sweatband and facing.
function closed(parts){
 const points=new Map(),edges=new Map();
 for(const name of parts){
  const geometry=find(name).geometry;
  for(const a of Object.values(geometry.attributes))assert(a.array.every(Number.isFinite),name);
  const p=geometry.attributes.position,uv=geometry.attributes.uv,index=geometry.index.array;
  const ids=Array.from({length:p.count},(_,i)=>{
   const key=vertex(p,i);
   if(!points.has(key))points.set(key,points.size);
   return points.get(key);
  });
  const printable=['Front_Panel','Top_of_Bill'].includes(name);
  if(printable)assert(uv.array.every(x=>x>0&&x<1));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let k=0;k<index.length;k+=3){
   const i=index[k],j=index[k+1],l=index[k+2];
   a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j).sub(a);c.fromBufferAttribute(p,l).sub(a);
   b.cross(c);
   assert(b.lengthSq()>1e-22,'degenerate triangle '+name);
   if(name==='Top_of_Bill')assert(b.y>0,'bill top must face up');
   if(name==='Underside')assert(b.y<0,'bill underside must face down');
   if(printable){
    const area=(uv.getX(j)-uv.getX(i))*(uv.getY(l)-uv.getY(i))-(uv.getY(j)-uv.getY(i))*(uv.getX(l)-uv.getX(i));
    assert(area>0,'flipped print '+name);
   }
   for(const [x,y] of [[ids[i],ids[j]],[ids[j],ids[l]],[ids[l],ids[i]]]){
    const key=Math.min(x,y)*1000000+Math.max(x,y);
    const dir=x<y?1:-1;
    if(edges.has(key)){assert.equal(edges.get(key),-dir,'duplicate directed edge '+name);edges.set(key,0);}
    else edges.set(key,dir);
   }
  }
 }
 for(const n of edges.values())assert.equal(n,0,'unpaired edge');
 return points;
}
const shell=closed(['Front_Panel','Rest','Sweatband','Lining']);
closed(['Top_of_Bill','Binding','Underside']);
closed(['Trim']);closed(['Fastener']);
const billP=bill.geometry.attributes.position;
for(let i=0;i<=216;i++)assert(shell.has(vertex(billP,i)),'root of brim must coincide with crown');
const box=new T.Box3().setFromObject(group);
// The curved binding extends .005 beyond the printable tip.
assert(Math.abs(new T.Box3().setFromObject(bill).max.z-.922)<.003);
assert(Math.abs(box.max.y-.485)<.002&&Math.abs(box.max.z-.927)<.003);
assert(Math.abs(box.max.x-.613)<.005&&Math.abs(box.min.x+.613)<.005);
assert(Math.abs(box.min.z+.922)<.009&&box.min.y>-.48);
const centerRay=new T.Raycaster(new T.Vector3(0,-1,-.31),new T.Vector3(0,1,0));
assert(centerRay.intersectObject(group,true)[0].point.y>.4,'no head form in opening');
const states=[{background:'#fa4011',layers:[{}]},{background:'#19b973',layers:[{visible:false}]}];
const paint=()=>paintHat(panels,T,key=>states[key==='Front Panel'?0:1],(_,n)=>({width:n,height:n}),8);
paint();let disposed=false;
front.material.map.addEventListener('dispose',()=>{disposed=true;});
assert.equal(find('Trim').material.color.getHexString(),'fa4011');
assert.equal(find('Trim').material.map,null);
assert.equal(bill.material.color.getHexString(),'19b973');
assert.equal(bill.material.map,null);
states[0].layers=[];states[1].layers[0].visible=true;paint();
assert(disposed);assert.equal(front.material.map,null);assert.equal(bill.material.map.anisotropy,8);
assert.equal(find('Rest').material.color.getHexString(),'111111');
assert.equal(digest(),initial);
console.log('PASS fitted hat model guard, winding, closed shells, full bill join, open interior, UV orientation, linked trim and independent texture lifecycle.');
