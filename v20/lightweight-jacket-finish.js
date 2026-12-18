// Fitted surface for MyMerchNow's lightweight-jacket.glb. The scan includes
// a rectangular support, bottom caps and folded arm-to-body contact areas.
// All measurements below are in the jacket's local coordinates.
import {matchesJacketGeometry} from './lightweight-jacket-zones.js';
import {jacketZones,createJacketZones as legacyJacketZones} from './lightweight-jacket-renderer.js?v=surface-1';

const pi=Math.PI;
const saturate=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{t=saturate(t);return t*t*(3-2*t);};
const mix=(a,b,f)=>a+(b-a)*f;
const unit=(x,y,z)=>{const k=1/(Math.hypot(x,y,z)||1);return [x*k,y*k,z*k];};
function sample(profile,t){
 const s=saturate(t)*(profile.length-1),i=Math.floor(s),u=s-i;
 const at=k=>profile[Math.max(0,Math.min(k,profile.length-1))];
 const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
}
const hemAt=(x,z)=>-.84-.007*smooth((Math.abs(x)-.26)/.177);
const cuffAt=(x,z)=>-.829+.057*(z-.102)-.031*(Math.abs(x)-.56);
// This contour crosses the inside face of the hood. The narrow rectangular
// core inside the scanned jacket is discarded along with the closed hem.
function opening(x,y,z){
 if(y<-.752)return y-(Math.abs(x)>.455?cuffAt(x,z):hemAt(x,z));
 if(y<.46)return 1;
 if(y<.599&&Math.abs(x)<.075&&z>-.155&&z<.05)return -.015;
 const w=smooth((y-.706)/.044);
 const radius=Math.hypot(Math.abs((x-.004)/(.088+.08*w))**1.5,Math.abs((z+.071-.007*w)/(.129+.011*w))**1.5);
 return .075*(radius-1);
}
function hoodEdge(x,y,z){
 const w=Math.abs(x);
 const rear=.418+.29*w+1.34*w*w+.78*Math.max(0,z+.255);
 const front=.608+.065*smooth((w-.058)/.148);
 const bound=mix(Math.min(.672,rear),front,smooth((z+.103)/.119));
 return Math.min(y-bound,.318-w);
}
// Follow the sewn shoulder ridge around to the elbow. At the lower inside
// arm the jacket shell and both sleeves touch, then separate at the wrists.
const fore=[.451,.452,.451,.449,.445,.444,.441,.439,.431,.422,.409,.396,.394];
const aft=[.445,.436,.43,.425,.425,.428,.433,.434,.434,.43,.423,.415,.411];
function armX(x,y,z){
 const t=(y+.655)/1.28;
 const f=sample(fore,t)+(x<0 ? .005 : 0),b=sample(aft,t)+(x<0 ? .013 : 0);
 const upper=mix(b,f,smooth((z+.087)/.155));
 return mix(upper,.454,smooth((-.616-y)/.15));
}
const sideZ=y=>.024-.071*smooth((y+.49)/1.124);
function bodyUV(x,y,z,front){
 const a=Math.abs(x),s=front?1:-1,depth=s*(z-sideZ(y));
 const scale=front ? .745 : .685;
 const start=.183,flat=scale*a;
 const around=start*scale+(.495-start*scale)*Math.atan2(Math.max(0,a-start),Math.max(0,depth)*.78)*2/pi;
 const u=.5+s*Math.sign(x)*mix(flat,around,smooth((a-start)/.183)*smooth((.536-y)/.31));
 const v=.01+.609*(y-hemAt(x,z));
 const bend=smooth((y-.395)/.218)*(.055*(1-saturate(depth/.172))**2-.016*smooth((y-.548)/.125));
 return [u,v+bend];
}
// Sleeve center lines at one tenth intervals in Y, from wrist to shoulder.
const axisX=[.56,.555,.544,.526,.512,.505,.5,.496,.49,.483,.477,.47,.465,.455,.403,.323];
const axisZ=[.10,.09,.078,.069,.052,.038,.019,.006,-.007,-.024,-.034,-.035,-.042,-.048,-.046,-.047];
function sleeveUV(x,y,z){
 const t=(y+.8)/1.5,w=Math.abs(x);
 const turn=smooth((y-.388)/.239),wrist=smooth((-.532-y)/.246);
 const theta=Math.atan2(z-sample(axisZ,t),(w-sample(axisX,t))*(1.34+wrist*.115));
 // The sleeve narrows over the shoulder. Ease the angle into the cap
 // instead of squeezing the full print width into its smaller radius.
 const crown=.445*smooth((y-.32)/.33)*(1-smooth((Math.abs(theta)-1.91)/1.17));
 const middle=(x<0 ? .21 : .145)*smooth((y+.11)/.29)*(1-smooth((y-.32)/.215));
 const arc=theta+(.082-.24*wrist)*Math.sin(theta)-.5*middle*Math.sin(2*theta);
 const u=.5-Math.sign(x)*arc*(1-crown)/(2*pi);
 const v=.018+(y+.83)*.647-.084*turn*(w-.41)-.071*(w-.525);
 return [u,mix(v,.012+(y-cuffAt(x,z))*.66,wrist)];
}
function hoodUV(x,y,z){
 const angle=Math.atan2(-x,-z-.09);
 const u=.5+angle/(2*pi);
 const bottom=.397+.20*smooth(Math.abs(angle)/1.87);
 const top=.88-.069*smooth((Math.abs(angle)-1.28)/1.62);
 return [u,.012+.976*saturate((y-bottom)/(top-bottom))];
}
// A cut around each mouth also leaves a loose disk inside the closed scan.
// Join coincident vertices across the GLB's UV seams, then keep just the
// faces reachable from the fabric between the hood and hem.
function connections(p,index,include,anchor){
 const n=p.count,parent=new Int32Array(n+1),weld=new Map();
 parent[n]=n;
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
  return i;
 }
 function join(a,b){
  if(parent[a]===-1||parent[b]===-1)return;
  const r=root(a),s=root(b);
  if(r!==s)parent[Math.min(r,s)]=Math.max(r,s);
 }
 for(let i=0;i<n;i++){
  if(!include(i)){parent[i]=-1;continue;}
  if(anchor(i)){parent[i]=n;continue;}
  parent[i]=i;
  const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);
  if(weld.has(key))join(weld.get(key),i);else weld.set(key,i);
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  if(parent[a]===n&&parent[b]===n&&parent[c]===n)continue;
  join(a,b);join(b,c);join(c,a);
 }
 return i=>parent[i]!==-1&&root(i)===n;
}
function outside(p,index){
 const d=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)d[i]=opening(p.getX(i),p.getY(i),p.getZ(i));
 const core=connections(p,index,i=>d[i]<0&&p.getY(i)>.46,i=>Math.abs(p.getX(i))<.074&&p.getZ(i)<.05&&p.getZ(i)>-.155);
 for(let i=0;i<p.count;i++)if(d[i]<0&&p.getY(i)>.46&&!core(i))d[i]=-d[i];
 const reachable=connections(p,index,i=>d[i]>=0,i=>Math.abs(p.getY(i))<.3&&Math.abs(p.getX(i))>.29);
 for(let i=0;i<p.count;i++)if(d[i]>0&&!reachable(i))d[i]=-d[i];
 return d;
}

// Interpolate every attribute at a crossing, including distances to the
// other seams. Both adjacent panels then use the same intersection point.
function split(poly,axis){
 const yes=[],no=[];
 for(let j=0;j<poly.length;j++){
  const a=poly[j],b=poly[(j+1)%poly.length],da=a[axis],db=b[axis];
  (da>=0?yes:no).push(a);
  if((da>=0)===(db>=0))continue;
  const t=da/(da-db),v=a.map((value,i)=>value+t*(b[i]-value));
  v[axis]=0;yes.push(v);no.push(v);
 }
 return [yes,no];
}

// Around the armpits, narrow folds turn back on themselves. A planar or
// cylindrical projection there repeats pixels. Transfer the local right
// and up directions along each triangle edge, then solve for the smallest
// continuous UV correction. Everything outside the folds stays pinned.
function unfoldArmholes(p,uv,index,sleeve){
 const ids=new Map(),nodes=[],at=[];
 for(let i=0;i<p.length/3;i++){
  const x=Math.abs(p[3*i]),y=p[3*i+1],z=p[3*i+2];
  if(x<.314||x>.591||y<-.61||y>.595||Math.abs(z+.015)<.036)continue;
  const fade=smooth((x-.314)/.065)*smooth((.591-x)/.066)*smooth((y+.61)/.095)*
    smooth((.595-y)/.093)*smooth((Math.abs(z+.015)-.036)/.076);
  if(fade<.001)continue;
  const key=p[3*i]+','+y+','+z;
  if(!ids.has(key)){
   const node={u:0,v:0,du:0,dv:0,scale:0,fade,near:[]};
   nodes.push(node);ids.set(key,node);
  }
  at[i]=ids.get(key);
 }
 const horizontal=sleeve ? 1.25 : .78,vertical=sleeve ? .65 : .68;
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2];
  if(!at[a]&&!at[b]&&!at[c])continue;
  const x=p[b*3]-p[a*3],y=p[b*3+1]-p[a*3+1],z=p[b*3+2]-p[a*3+2];
  const X=p[c*3]-p[a*3],Y=p[c*3+1]-p[a*3+1],Z=p[c*3+2]-p[a*3+2];
  const [nx,ny,nz]=unit(y*Z-z*Y,z*X-x*Z,x*Y-y*X);
  const tilt=sleeve?-.148*Math.sign(p[3*a]):0;
  const [rx,ry,rz]=unit(nz,-tilt*nz,tilt*ny-nx);
  const ux=ny*rz-nz*ry,uy=nz*rx-nx*rz,uz=nx*ry-ny*rx;
  for(let k=0;k<3;k++){
   const j=index[i+k],h=index[i+(k+1)%3];
   const dx=p[3*h]-p[3*j],dy=p[3*h+1]-p[3*j+1],dz=p[3*h+2]-p[3*j+2];
   const du=uv[2*h]-uv[2*j]-horizontal*(rx*dx+ry*dy+rz*dz);
   const dv=uv[2*h+1]-uv[2*j+1]-vertical*(ux*dx+uy*dy+uz*dz);
   const m=at[j],n=at[h];
   if(m){m.scale++;m.du+=du;m.dv+=dv;if(n)m.near.push(n);}
   if(n){n.scale++;n.du-=du;n.dv-=dv;if(m)n.near.push(m);}
  }
 }
 for(const m of nodes)m.scale=Math.pow(m.fade,.065)/(m.scale*1.00015);
 for(let step=0;step<46;step++)for(const m of nodes){
  let u=m.du,v=m.dv;
  for(const n of m.near){u+=n.u;v+=n.v;}
  m.u+=1.78*(u*m.scale-m.u);m.v+=1.78*(v*m.scale-m.v);
 }
 for(let i=0;i<at.length;i++)if(at[i]){uv[i*2]+=at[i].u;uv[i*2+1]+=at[i].v;}
}

function fabric(zone,THREE){
 const P=[],N=[],UV=[],C=[],I=[],vertices=new Map(),sleeve=zone.includes('Sleeve'),hood=zone==='Hood';
 function id(v,wrap){
  const found=vertices.get(v);
  if(found!==undefined&&!wrap)return found;
  const i=P.length/3;
  if(!wrap)vertices.set(v,i);
  const [x,y,z,nx,ny,nz,d,a,b,u,w,light]=v;
  P.push(x,y,z);N.push(...unit(nx,ny,nz));UV.push(u+(wrap?1:0),w);
  const k=Math.round(255*light);C.push(k,k,k);
  return i;
 }
 function face(a,b,c){
  const wrap=(sleeve||hood)&&Math.max(a[9],b[9],c[9])-Math.min(a[9],b[9],c[9])>.5;
  const i=id(a,wrap&&a[9]<.5),j=id(b,wrap&&b[9]<.5),k=id(c,wrap&&c[9]<.5);
  if(i!==j&&j!==k&&i!==k)I.push(i,j,k);
 }
 function finish(){
  if(!hood)unfoldArmholes(P,UV,I,sleeve);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(C),3,true));
  g.setIndex(I);g.computeBoundingBox();g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({roughness:.88,metalness:0,vertexColors:true,side:THREE.FrontSide});
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_Jacket_'+zone.replace(/ /g,'_');
  mesh.userData.jacketSurface=true;

  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#3c3e48',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}

function cloth(v,i){
 const [x,y,z,nx,ny,nz,d,a,b,h]=v;
 const uv=i===4?hoodUV(x,y,z):i>=2?sleeveUV(x,y,z):bodyUV(x,y,z,i===0);
 const seam=i===4?0:.13*(1-smooth(Math.abs(a)/.011))+(i<2 ? .093*(1-smooth(Math.abs(b)/.01)) : 0);
 const under=.27*(1-smooth(Math.abs(a)/.089))*(1-smooth(Math.abs(z)/.209))*
   smooth((.53-y)/.32)*smooth((y+.747)/.25);
 const rim=.18*(1-smooth(Math.abs(h)/.01));
 const occlusion=i===4 ? .28*(1-smooth(d/.04)) : 0;
 const tape=i===0 ? .26*(1-smooth((Math.abs(x)-.012)/.01)) : 0;
 return [x,y,z,nx,ny,nz,d,a,b,...uv,Math.max(.2,1-seam-under-rim-occlusion-tape)];
}
// Roll each edge over the same intersection vertices as the outer surface.
function turn(panel,a,b,i){
 const cuff=i===2||i===3,hood=a[1]>.32;
 function roll(v,advance,inset,angle){
  const [x,y,z]=v,s=Math.sign(x);
  const dir=cuff?unit(-s*.031,-1,.057):[0,-1,0];
  const r=hood?unit(-x,0,-1.2*(z+.067)):cuff?unit((x-s*.56)*1.38,.057*(z-.1),z-.1):unit(x,0,z-.04);
  const p=r.map((v0,k)=>v[k]+advance*dir[k]-inset*v0);
  const n=unit(...r.map((v0,k)=>Math.cos(angle)*v0+Math.sin(angle)*dir[k]));
  return [...p,...n,0,0,0,v[9],v[10],hood ? .68-.35*smooth(advance/.04) : .82];
 }
 const steps=hood?[[.003,-.002,.31],[.006,-.003,.29],[.021,-.003,.15],[.045,-.001,.06]]:
  [[.003,.0005,.54],[.005,.0024,1.5],[.004,.0045,2.58],[.002,.006,3.05]];
 let u=a,v=b;
 for(const step of steps){
  const p=roll(a,...step),q=roll(b,...step);
  panel.face(v,u,p);panel.face(v,p,q);u=p;v=q;
 }
}

// Three independent finishes. Do not project ink across the closure, pull,
// eyelets or cords. The zip follows the measured ridge from hem to collar.
const zipperZ=[.3676,.3687,.3687,.3662,.3625,.3583,.3542,.3494,.3460,.3422,.3385,.335,.3312,.3275,.3224,.3181,.315,.3115,.3038,.2954,.2892,.2801,.2722,.2644,.2554,.2478,.2382,.2303,.2231,.2139,.2017,.1904,.1781,.1659,.1495,.132,.1123,.0941];
function addTrim(T,zones){
 const front=zones.get('Front'),hood=zones.get('Hood');
 function bundle(){
  const P=[],I=[],C=[];
  function piece(g,light=1,warp){
   const base=P.length/3,attr=g.attributes.position,k=Math.round(255*light);
   for(let i=0;i<attr.count;i++){
    const p=new T.Vector3().fromBufferAttribute(attr,i);
    if(warp)warp(p);
    P.push(p.x,p.y,p.z);C.push(k,k,k);
   }
   for(const i of g.index.array)I.push(base+i);
   g.dispose();
  }
  function make(parent,name,color,roughness,metalness){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(P,3));
   g.setAttribute('color',new T.BufferAttribute(new Uint8Array(C),3,true));
   g.setIndex(I);g.computeVertexNormals();
   const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,color,roughness,metalness}));
   mesh.name='MQD_Jacket_'+name;parent.add(mesh);
  }
  return {piece,make};
 }
 const tape=bundle(),metal=bundle(),cords=bundle();
 const fit=p=>{p.z+=sample(zipperZ,(p.y+.84)/1.48);};
 const box=(w,h,d,x,y,z,n=1)=>new T.BoxGeometry(w,h,d,1,n,1).translate(x,y,z);
 tape.piece(box(.030,1.477,.009,0,-.1015,-.002,172),.55,fit);
 for(const side of [-1,1]){
  tape.piece(box(.002,1.477,.004,side*.014,-.1015,.002,172),1,fit);
  tape.piece(box(.002,1.46,.003,side*.006,-.1,.003,172),.83,fit);
  for(let i=0;i<218;i++){
   const y=-.817+i*.0066+side*.00165;
   metal.piece(box(.0058,.0037,.0035,side*.0025,y,.004),.48,fit);
  }
 }
 metal.piece(box(.018,.022,.005,0,-.826,.005),.61,fit);
 metal.piece(box(.021,.033,.009,0,.607,.008),.59,fit);
 metal.piece(box(.013,.017,.008,0,.61,.014),.88,fit);
 const ring=new T.TorusGeometry(.005,.0019,8,24);
 ring.scale(1.31,1.74,1).translate(0,.599,.017);
 metal.piece(ring,1,fit);
 for(const s of [-1,1])metal.piece(box(.004,.043,.004,s*.006,.569,.017),.85,fit);
 metal.piece(box(.016,.013,.004,0,.572,.017),.78,fit);
 for(const y of [.548,.59])metal.piece(box(.016,.005,.004,0,y,.017),.94,fit);
 tape.make(front,'Zipper','#282d37',.82,0);

 // Anchor each eyelet on its own fold, using the actual surface normal.
 const probe=new T.Ray(),triangle=new T.Triangle(),hit=new T.Vector3();
 const {index,attributes:{position}}=hood.geometry;
 function socket(x,z){
  probe.origin.set(x,1,z);probe.direction.set(0,-1,0);
  const center=new T.Vector3(x,0,z),normal=new T.Vector3();
  for(let k=0;k<index.count;k+=3){
   const {a,b,c}=triangle;
   a.fromBufferAttribute(position,index.getX(k));b.fromBufferAttribute(position,index.getX(k+1));c.fromBufferAttribute(position,index.getX(k+2));
   if(probe.intersectTriangle(a,b,c,true,hit)&&hit.y>center.y){
    center.copy(hit);triangle.getNormal(normal);
   }
  }
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal);
  const place=p=>p.applyQuaternion(q).add(center);
  metal.piece(new T.CylinderGeometry(.009,.01,.004,28).rotateX(pi/2),.18,place);
  metal.piece(new T.TorusGeometry(.0073,.0017,8,32).translate(0,0,.0023),.92,place);
  return center;
 }
 for(const s of [-1,1]){
  const a=socket(s*.193,-.047),b=s<0?socket(-.143,.044):socket(.165,.037);
  const path=new T.CubicBezierCurve3(a,
   a.clone().add(new T.Vector3(-s*.079,.026,.013)),
   b.clone().add(new T.Vector3(-s*.065,.018,.023)),b);
  cords.piece(new T.TubeGeometry(path,52,.0048,12,false));
 }
 metal.make(front,'Hardware','#818895',.44,.36);
 cords.make(hood,'Cords','#000000',.92,0);
}
// Route only the measured scan through this build. Keep the original
// topology guard if a different asset is loaded.
export function createFittedJacket(source,THREE){
 const g=source.geometry,p=g.attributes.position;
 if(!matchesJacketGeometry(p,g.index))return legacyJacketZones(source);
 if(!g.attributes.normal)g.computeVertexNormals();
 const n=g.attributes.normal,index=g.index.array,zones=new Map();
 const d=outside(p,index),points=new Array(p.count);
 // The inside elbow can turn back across the cut. Move small isolated
 // fragments across the seam according to welded surface connectivity.
 const seam=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)seam[i]=Math.abs(p.getX(i))-armX(p.getX(i),p.getY(i),p.getZ(i));
 const torso=connections(p,index,i=>seam[i]<0,i=>Math.abs(p.getX(i))<.32);
 for(let i=0;i<p.count;i++)if(seam[i]<0&&!torso(i))seam[i]=-seam[i];
 const hoodField=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)hoodField[i]=hoodEdge(p.getX(i),p.getY(i),p.getZ(i));
 const crown=connections(p,index,i=>hoodField[i]>=0,i=>p.getY(i)>.745);
 for(let i=0;i<p.count;i++)if(hoodField[i]>=0&&!crown(i))hoodField[i]=-hoodField[i];
 const names=jacketZones;
 const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   points[i]=[x,y,z,n.getX(i),n.getY(i),n.getZ(i),d[i],seam[i],z-sideZ(y),hoodField[i]];
  }
  return points[i];
 }
 function add(poly,i){
  if(poly.length<3)return;
  if(poly.some(v=>v[6]<0))[poly]=split(poly,6);
  if(poly.length<3)return;
  const panel=panels[i],mapped=cache[i];
  const vertices=poly.map(v=>{
   if(!mapped.has(v))mapped.set(v,cloth(v,i));
   return mapped.get(v);
  });
  for(let k=2;k<vertices.length;k++)panel.face(vertices[0],vertices[k-1],vertices[k]);
  for(let j=0;j<vertices.length;j++){
   const a=vertices[j],b=vertices[(j+1)%vertices.length];
   if(a[6]===0&&b[6]===0)turn(panel,a,b,i);
  }
 }
 function finish(poly){
  if(poly.length<3)return;
  const [hood,body]=split(poly,9);
  for(const part of split(hood,8))add(part,4);
  if(body.length<3)return;
  const [front,back]=split(body,8);
  for(const half of [front,back]){
   if(!half.length)continue;
   const [arm,torso]=split(half,7);
   if(arm.length)add(arm,arm[0][0]>0?2:3);
   if(torso.length)add(torso,half===front?0:1);
  }
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  if(d[a]<0&&d[b]<0&&d[c]<0)continue;
  const tri=[point(a),point(b),point(c)];
  finish(tri);
 }
 const group=new THREE.Group();group.name='MQD_Lightweight_Jacket_Zones';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 panels.forEach((panel,i)=>{
  const mesh=panel.finish();group.add(mesh);zones.set(names[i],mesh);
 });
 addTrim(THREE,zones);
 source.parent.add(group);source.visible=false;group.updateMatrixWorld(true);return zones;
}
