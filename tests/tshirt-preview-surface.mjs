import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';
import * as panels from '../v20/panels.js';
import * as arms from '../v20/tshirt-armhole-seams.js';
import * as mask from '../v20/tshirt-collar-mask.js';
import * as side from '../v20/tshirt-side-wrap.js';
import * as neck from '../v20/tshirt-neck-interior.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as finish from '../v20/tshirt-finish.js';
import {applyTshirtSurfaceUv,decodeTshirtSurfaceUv} from '../v20/tshirt-surface-uv.js';
// node tests/tshirt-preview-surface.mjs /path/to/tshirt.glb
const file=fs.readFileSync(process.argv[2]);
const metadata=JSON.parse(fs.readFileSync(new URL('../assets/calibration/tshirt-surface-uv.json',import.meta.url)));
assert.equal(createHash('sha256').update(file).digest('hex'),metadata.sourceMeshSha256);
const length=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+length)),start=28+length;
const read=n=>{const a=json.accessors[n],v=json.bufferViews[a.bufferView],C={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];return new C(file.buffer,file.byteOffset+start+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,SCALAR:1}[a.type]));};
const mesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial());new THREE.Group().add(mesh);
mesh.geometry.setAttribute('position',new THREE.BufferAttribute(read(0),3));mesh.geometry.setAttribute('normal',new THREE.BufferAttribute(read(1),3));mesh.geometry.setIndex(new THREE.BufferAttribute(read(4),1));
const uv=decodeTshirtSurfaceUv(fs.readFileSync(new URL('../assets/calibration/tshirt-surface-uv.bin',import.meta.url)).buffer),m=new Map();
const c=vm.createContext({THREE,...panels,...arms,...mask,...side,...neck,...finish,applyTshirtSurfaceUv:(z,g)=>applyTshirtSurfaceUv(z,g,uv),product:{id:'tshirt'},tshirtZoneMeshes:m,tshirtInteriorMeshes:new Map(),zoneState:()=>({}),console});
const source=fs.readFileSync(new URL('../v20/editor.js',import.meta.url),'utf-8');vm.runInContext(source.slice(source.indexOf('function splitTshirtGeometry('),source.indexOf('// @mapping-end splitTshirtGeometry')),c);
console.time('split');c.splitTshirtGeometry(mesh);console.timeEnd('split');
assert.equal(m.size,5);
const vertices=new Map(),edges=new Map(),coords=[];
function id(attr,i){
 const xyz=[attr.getX(i),attr.getY(i),attr.getZ(i)],key=xyz.join(',');
 if(!vertices.has(key)){
  vertices.set(key,vertices.size);
  coords.push(xyz);
 }
 return vertices.get(key);
}
const stride=2**21;
for(const [zone,mesh] of m){
 const g=mesh.geometry,{position:p,normal,uv}=g.attributes;
 assert(p.array.every(Number.isFinite)&&uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
 if(zone!=='Collar'){
  assert.equal(mesh.children.length,1);
  const lining=mesh.children[0];
  assert.equal(lining.material.side,THREE.BackSide);
  assert.equal(lining.geometry,g);
  assert.equal(lining.material.map,null);
  assert.notEqual(lining.material,mesh.material);
 }
 // Weld positions, never UVs. Both sides of each material seam must meet
 // even when the printable artwork has entirely different coordinates.
 const ids=new Int32Array(p.count).fill(-1);
 function vertex(i){return ids[i]===-1?(ids[i]=id(p,i)):ids[i];}
 const parent=new Map();
 function root(v){
  let k=v;
  while(parent.has(k))k=parent.get(k);
  if(k!==v)parent.set(v,k);
  return k;
 }
 const used=new Set();
 for(let i=0;i<g.index.count;i+=3){
  for(let j=0;j<3;j++){
   const a=vertex(g.index.getX(i+j)),b=vertex(g.index.getX(i+(j+1)%3));
   assert.notEqual(a,b);
   used.add(a);
   const x=root(a),y=root(b);if(x!==y)parent.set(x,y);
   const key=Math.min(a,b)*stride+Math.max(a,b);
   edges.set(key,(edges.get(key)||0)+1);
  }
 }
 assert.equal(new Set([...used].map(root)).size,1,zone+' must have no detached patches');
}
assert(vertices.size<stride);
const boundary=new Map();
for(const [key,count] of edges){
 assert(count===1||count===2,'non-manifold edge');
 if(count===2)continue;
 const a=Math.floor(key/stride),b=key%stride;
 for(const [i,j] of [[a,b],[b,a]]){
  if(!boundary.has(i))boundary.set(i,[]);
  boundary.get(i).push(j);
 }
}
const loops=[];
for(const start of boundary.keys()){
 const stack=[start],loop=[];
 while(stack.length){
  const v=stack.pop();if(!boundary.has(v))continue;
  const next=boundary.get(v);
  assert.equal(next.length,2,'boundary must be a single loop');
  stack.push(...next);boundary.delete(v);loop.push(coords[v]);
 }
 assert(loop.length>300,'unintended gap');
 loops.push(loop);
}
assert.equal(loops.length,4);
for(const check of [(x,y)=>y<-.8,(x,y)=>y>.74&&Math.abs(x)<.2,
 (x,y)=>x>.42&&y<.31,(x,y)=>x<-.42&&y<.31]){
 assert.equal(loops.filter(loop=>loop.every(v=>check(...v))).length,1);
}
console.log('PASS: five connected panels with only neck, two sleeve and hem openings.');

// Use the calibrated front pattern's affine V frame and the real GLB's U.
// A height-only V collapses across the crest and reverses on the far side.
const front=m.get('Front').geometry,{position:p,uv:art}=front.attributes;
const pattern=art.array.slice();
for(let i=0;i<p.count;i++)pattern[2*i+1]=.40949062+.48982088*p.getY(i);
art.array.set(pattern);
finish.mapFrontShoulders(front,pattern);
const first=art.array.slice();
finish.mapFrontShoulders(front,pattern);
assert.deepEqual(art.array,first,'reapplying the same pattern must not move artwork');
for(let i=0;i<p.count;i++){
 assert.equal(art.getX(i),pattern[2*i]);
 if(p.getY(i)<=.62||p.getZ(i)>=.108)assert.equal(art.getY(i),pattern[2*i+1]);
 else if(art.getY(i)!==pattern[2*i+1])assert(art.getY(i)>0&&art.getY(i)<1);
}

// Compare texture-pixel distances with cloth distances in two dimensions.
// For an affine triangle map, the squared Frobenius norm divided by the
// determinant equals r + 1/r, where r is the ratio of its principal scales.
const areas=[0,0],regular=[0,0],aspect=1075/1600;
const xyz=i=>new THREE.Vector3().fromBufferAttribute(p,i);
const pixel=i=>new THREE.Vector2(art.getX(i)*aspect,art.getY(i));
const ids=front.index.array;
for(let j=0;j<ids.length;j+=3){
 const a=ids[j],b=ids[j+1],d=ids[j+2];
 const z=(p.getZ(a)+p.getZ(b)+p.getZ(d))/3;
 if(z<=-.12||z>=-.06||p.getY(a)<.72)continue;
 const side=p.getX(a)>0?1:0;
 const e=xyz(b).sub(xyz(a)),f=xyz(d).sub(xyz(a));
 const s=pixel(b).sub(pixel(a)),t=pixel(d).sub(pixel(a));
 const area=e.clone().cross(f).length();
 const trace=s.lengthSq()*f.lengthSq()+t.lengthSq()*e.lengthSq()-2*s.dot(t)*e.dot(f);
 areas[side]+=area;
 if(trace<(1.25+1/1.25)*area*s.cross(t))regular[side]+=area;
}
for(const i of [0,1])assert(areas[i]>0&&regular[i]/areas[i]>.99,'stretched or reversed print on a front shoulder');
console.log('PASS: front shoulder artwork scale on both sides, fixed U, chest and hem, stable refresh.');
