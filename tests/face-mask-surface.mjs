import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as T from 'three';
import {finishFaceMask} from '../v20/face-mask-finish.js';
import {applyMaskTexture,MASK_MAPPING_CALIBRATION} from '../v20/mask-renderer.js';

// node tests/face-mask-surface.mjs /path/to/mask-v3.glb
const file=fs.readFileSync(process.argv[2]);
const sha=()=>createHash('sha256').update(file).digest('hex');
const digest=sha();
assert.equal(digest,'015818028762b2925f116e121bdd00c34a92525800b41e5212e07c130f5d1ed0');
const len=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+len));
const attr=(i,Type,n)=>{
 const a=json.accessors[i],v=json.bufferViews[a.bufferView];
 const start=file.byteOffset+28+len+(v.byteOffset||0)+(a.byteOffset||0);
 return new T.BufferAttribute(new Type(file.buffer,start,a.count*n),n);
};
const g=new T.BufferGeometry();
g.setAttribute('position',attr(0,Float32Array,3));g.setAttribute('normal',attr(1,Float32Array,3));
g.setAttribute('uv',attr(2,Float32Array,2));g.setIndex(attr(3,Uint32Array,1));
const original=new T.Mesh(g),root=new T.Group();root.add(original);
const other=new T.Mesh(g.clone());
other.geometry.attributes.position.array[5]+=.1;
assert.equal(finishFaceMask(other,T),other);
assert.equal(other.material.customProgramCacheKey(),MASK_MAPPING_CALIBRATION);
const front=finishFaceMask(original,T);
assert.equal(original.visible,false);assert.equal(front.parent,root);assert.equal(sha(),digest);
const back=front.getObjectByName('MQD_Mask_Back'),lining=front.getObjectByName('MQD_Mask_Lining');
assert.equal(front.children.length,2);
assert.equal(front.material.side,T.FrontSide);assert.equal(back.material.side,T.FrontSide);
assert.equal(lining.material.side,T.BackSide);
const {position:p,normal:n,uv}=front.geometry.attributes;
assert.equal(p,back.geometry.attributes.position);assert.equal(n,back.geometry.attributes.normal);
assert(!back.geometry.attributes.uv&&!lining.geometry.attributes.uv);
g.computeBoundingBox();front.geometry.computeBoundingBox();
for(const k of ['min','max']){
 const diff=g.boundingBox[k].clone().sub(front.geometry.boundingBox[k]);
 assert(diff.length()<.02,'changed overall silhouette');
}
for(const hex of ['#03294c','#faae12']){
 const tex=new T.Texture();assert(applyMaskTexture(front,tex,hex,T));
 assert.equal(front.material.map,tex);assert.equal(tex.colorSpace,T.SRGBColorSpace);
 assert.equal(back.material.map,null);assert.equal(lining.material.map,null);
 assert.equal(back.material.color.getHexString(),hex.slice(1));
 assert.equal(lining.material.color.getHexString(),'bec2cb');
}
const edges=new Set(),open=new Set(),step=1<<19;
const roots=Array.from({length:p.count},(_,i)=>i);
function rootId(i){
 while(i!==roots[i]){roots[i]=roots[roots[i]];i=roots[i];}
 return i;
}
const vertex=(a,i)=>new T.Vector3().fromBufferAttribute(a,i);
const middle=[],marks=[[],[]];
let score=0,total=0;
for(const mesh of [front,back]){
 const printed=mesh===front,idx=mesh.geometry.index.array;
 for(let k=0;k<idx.length;k+=3){
  const a=idx[k],b=idx[k+1],c=idx[k+2];
  for(let j=0;j<3;j++){
   const x=idx[k+j],y=idx[k+(j+1)%3];
   const pair=x*step+y;
   assert(x!==y&&!edges.has(pair),'collapsed or duplicate edge');edges.add(pair);
   roots[rootId(x)]=rootId(y);
   if(!open.delete(y*step+x))open.add(pair);
   assert(p.getZ(x)*(printed?1:-1)>-1e-6,'print assignment crossed side boundary');
  }
  const u=vertex(p,b).sub(vertex(p,a)),v=vertex(p,c).sub(vertex(p,a)),cross=u.clone().cross(v);
  const normal=vertex(n,a).add(vertex(n,b)).add(vertex(n,c));
  assert(cross.dot(normal)>0,'reversed or degenerate face');
  const pi=lining.geometry.attributes.position;
  const inner=vertex(pi,b).sub(vertex(pi,a)).cross(vertex(pi,c).sub(vertex(pi,a)));
  assert(inner.dot(cross)>0,'inverted lining');
  if(!printed)continue;
  const point=i=>new T.Vector2(uv.getX(i)*3100/3110,uv.getY(i));
  const start=point(a),d=point(b).sub(start),e=point(c).sub(start);
  assert(d.cross(e)>0,'collapsed or mirrored print');
  const x=uv.getX(a),y=uv.getY(a);
  assert(x>=0&&x<=1&&y>=0&&y<=1);
  if(Math.abs(x-.5)<.004&&Math.abs(y-.5)<.004)middle.push(vertex(p,a));
  if(Math.abs(Math.abs(x-.5)-.1225)<.004&&Math.abs(y-.61)<.004)marks[+(x>.5)].push(vertex(p,a));
  if(Math.abs(Math.abs(x-.5)-.1225)<.076&&Math.abs(y-.61)<.048){
   const trace=d.lengthSq()*v.lengthSq()+e.lengthSq()*u.lengthSq()-2*d.dot(e)*u.dot(v);
   const area=cross.length();total+=area;
   if(trace<(1.5+1/1.5)*area*d.cross(e))score+=area;
  }
 }
}
assert(total>.13&&score/total>.97,'flag or logo stretched');
assert(middle.length&&middle.every(q=>Math.abs(q.x)<.015&&Math.abs(q.y)<.038));
for(let i=0;i<2;i++){
 const expected=i?.204:-.204;
 assert(marks[i].length&&marks[i].every(q=>Math.abs(q.x-expected)<.027&&Math.abs(q.y-.1935)<.014));
}
assert.equal(new Set(roots.map((_,i)=>rootId(i))).size,1);
const next=new Map(),loops=[];
for(const key of open){
 const a=Math.floor(key/step),b=key%step;
 assert(!next.has(a),'branch on rim');next.set(a,b);
}
while(next.size){
 let start=next.keys().next().value,x=start;const loop=[];
 do{assert(next.has(x));loop.push(p.getY(x));let y=next.get(x);next.delete(x);x=y;}while(x!==start);
 loops.push(loop);
}
assert.equal(loops.length,2,'only top and bottom may be open');
assert.equal(loops.filter(l=>l.every(y=>y>.74)).length,1);
assert.equal(loops.filter(l=>l.every(y=>y<-.36)).length,1);
for(const x of [-.2,0,.2]){
 const ray=new T.Raycaster(new T.Vector3(x,1.2,0),new T.Vector3(0,-1,0));
 assert.equal(ray.intersectObject(front,true).length,0,'unexpected cap or internal obstruction');
}
console.log('PASS face mask, one continuous outer surface, two turned openings, upright front artwork, original placement, unprinted rear, neutral interior and scan fallback.',p.count,loops.map(l=>l.length));
