// Preview geometry for long-sleeve-tshirt.glb. Measurements in mesh-local
// units. Keep the source scan, 2D artwork and production cutlines independent.
import {positionFingerprint} from './tshirt-surface-uv.js';

const pi=Math.PI;
const saturate=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{t=saturate(t);return t*t*(3-2*t);};
const mix=(a,b,f)=>a+(b-a)*f;
const unit=(x,y,z)=>{const k=1/(Math.hypot(x,y,z)||1);return [x*k,y*k,z*k];};

// Symmetric profile samples run from the centre back around to centre front.
// Cubic interpolation keeps the tangent continuous around both shoulders.
function sample(profile,t){
 const s=saturate(t)*(profile.length-1),i=Math.floor(s),u=s-i;
 const at=k=>profile[Math.max(0,Math.min(k,profile.length-1))];
 const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
}
const neckRadius=[.090,.091,.095,.103,.113,.128,.145,.161,.169,.168,.164,.159,.153,.147,.142,.139,.138];
const neckHeight=[.8555,.8555,.8555,.8555,.8555,.855,.852,.846,.833,.814,.796,.783,.774,.768,.764,.762,.761];
const hemHeight=[-.8424,-.8447,-.8501,-.8552,-.8572,-.8572,-.8573,-.857,-.8569,-.856,-.8546,-.854,-.8548,-.8553,-.8553,-.8561,-.8563,-.8565,-.8563,-.8543,-.8502,-.8419,-.8326,-.8249,-.8212];
const polar=(x,z)=>.5+Math.atan2(z,Math.abs(x))/pi;
const neckAt=(x,z)=>polar(x,z+.086);
const hemAt=(x,z)=>sample(hemHeight,polar(x,z))+.009;
const wristAt=(x,z)=>-.8176-.0903*(Math.abs(x)-.743)+.3068*(z-.13)+.009;
function opening(x,y,z){
 if(y>.59){
  const t=neckAt(x,z);
  return Math.hypot(x,z+.086)-sample(neckRadius,t)-.037;
 }
 if(y<-.6)return y-(Math.abs(x)>.55?wristAt(x,z):hemAt(x,z));
 return 1;
}

function sideZ(y){
 return -.022-.137*Math.max(0,y)-.041*smooth((.47-y)/.44)*smooth((y+.44)/.44);
}
const frontFold=[-.032,-.004,.011,.018,.022,.031,.043,.055,.066,.087,.107];
const rearFold=[-.093,-.119,-.15,-.174,-.198,-.22,-.239,-.25,-.257,-.273,-.295];
function armX(y,z){
 // Pass through the fold where the sleeve lifts away from the torso.
 const shoulder=.418-.041*y-.012*smooth((y-.49)/.26);
 const pit=.427-.135*y+.014*smooth((Math.abs(z+.07)-.036)/.08);
 const seam=mix(shoulder,pit,smooth((.33-y)/.27));
 const fold=smooth((y-.043)/.046)*smooth((.54-y)/.10);
 if(!fold)return seam;
 const t=(y-.05)/.45;
 const offset=Math.max(z-sample(frontFold,t),sample(rearFold,t)-z);
 return mix(seam,.417-.01*smooth((y-.31)/.12)+.63*offset,fold);
}

// The original projected frame fixes the chest and back logo placement.
// Blend to angular distance at the sides, and to arc length at the shoulders.
// The V correction at the bottom stays inside the transparent texture border.
function bodyUV(x,y,z,front){
 const width=Math.abs(x),sign=front?1:-1;
 const offset=front ? .49993694 : .50014349,scale=front ? 1.07711196 : 1.10796226;
 const anchor=.13+.072*smooth((y+.04)/.22);
 const length=Math.max(0,width-anchor),sideDepth=Math.max(0,sign*(z-sideZ(y)));
 const angle=2*Math.atan2(length,.675*sideDepth)/pi;
 const along=mix(scale*anchor,.494,angle);
 const side=smooth(length/.07)*smooth((.60-y)/.263);
 const u=offset+sign*Math.sign(x)*mix(scale*width,along,side);
 const depth=sign*(z+.129);
 const axis=front ? .56 : .60,radius=front ? .292 : .231;
 const arc=axis+radius*Math.atan2(y-axis,depth);
 const amount=smooth((y-axis)/(.68-axis))*smooth((.315-depth)/.19);
 const h=mix(y,arc,amount);
 let v=front ? .43025007+.52307583*h : .45402882+.53798291*h;
 if(y<-.54){
  const bottom=hemAt(x,z),base=front ? .43025007+.52307583*bottom : .45402882+.53798291*bottom;
  v+=(.009-base)*smooth((-.54-y)/.27);
 }
 return [u,v];
}

// Cross sections of the bent sleeve. The forearm swings forward almost
// 0.2 units. A single cylinder would put its axis outside the wrist.
const sleeveX=[.744,.739,.712,.687,.664,.639,.616,.600,.586,.560,.526,.495,.458,.423];
const sleeveZ=[.130,.109,.071,.045,.018,-.007,-.029,-.050,-.068,-.070,-.080,-.093,-.099,-.099];
function sleeveUV(x,y,z){
 const t=(y+.8)/1.3,X=Math.abs(x),cx=sample(sleeveX,t),cz=sample(sleeveZ,t);
 // Turn the cylinder towards the neckline over the cap. The singularity
 // of the angular map then remains inside the armhole at every height.
 const cap=smooth((y-.32)/.255),dx=X-.358,dy=y-.477;
 const radial=mix(X-cx,Math.hypot(dx,dy)-.058,cap);
 const theta=Math.atan2(z-cz,radial);
 // The upper arm is fuller towards the back. Spread the outside of
 // the print smoothly around it and keep the inner meridian continuous.
 const upper=smooth((y-.135)/.21)*smooth((.715-y)/.19);
 const roll=(theta+.235*Math.sin(theta)**2*upper)/(2*pi);
 const u=.5-Math.sign(x)*(roll-.04*upper);
 // Keep the upper-arm artwork frame. Unroll the crown to the shoulder
 // seam instead of compressing the entire print into its last few rows.
 const tilt=(X-.44)*.31-(y-.69)*1.48;
 const base=1-(tilt+.11428)/2.5149;
 const bend=Math.atan2(dy,dx);
 const raised=.805+.125*bend*Math.min(1,Math.hypot(dx,dy)/.225);
 const top=mix(base,raised,smooth((y-.494)/.172));
 const v=mix(top,.017+(y-wristAt(x,z))*.565,smooth((-.37-y)/.33));
 return [u,v];
}

// A cut around each mouth also leaves a loose disk inside the closed scan.
// Join coincident vertices across the GLB's UV seams, then keep just the
// faces reachable from the fabric between the collar and hem.
function outside(p,index){
 const n=p.count,d=new Float64Array(n),parent=new Int32Array(n+1),weld=new Map();
 parent[n]=n;
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
  return i;
 }
 function join(a,b){
  if(d[a]<0||d[b]<0)return;
  const r=root(a),s=root(b);
  if(r!==s)parent[Math.min(r,s)]=Math.max(r,s);
 }
 for(let i=0;i<n;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  d[i]=opening(x,y,z);
  parent[i]=i;
  if(y>-.6&&y<.59){parent[i]=n;continue;}
  if(d[i]<0)continue;
  const key=x+','+y+','+z;
  if(weld.has(key))join(weld.get(key),i);else weld.set(key,i);
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  if(parent[a]===n&&parent[b]===n&&parent[c]===n)continue;
  join(a,b);join(b,c);join(c,a);
 }
 for(let i=0;i<n;i++)if(d[i]>0&&root(i)!==n)d[i]=-d[i];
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

function fabric(zone,THREE){
 const P=[],N=[],UV=[],C=[],I=[],vertices=new Map(),sleeve=zone.includes('Sleeve'),collar=zone==='Collar';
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
  const wrap=(sleeve||collar)&&Math.max(a[9],b[9],c[9])-Math.min(a[9],b[9],c[9])>.5;
  const i=id(a,wrap&&a[9]<.5),j=id(b,wrap&&b[9]<.5),k=id(c,wrap&&c[9]<.5);
  if(i!==j&&j!==k&&i!==k)I.push(i,j,k);
 }
 function finish(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(C),3,true));
  g.setIndex(I);g.computeBoundingBox();g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({roughness:.88,metalness:0,vertexColors:true,side:THREE.FrontSide});
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_'+zone.replace(/ /g,'_');
  mesh.userData.longSleeveSurface=true;
  if(collar){mesh.material.side=THREE.DoubleSide;return mesh;}
  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#53535a',vertexColors:true,roughness:1,side:THREE.BackSide,
   polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}

function cloth(v,i){
 const [x,y,z,nx,ny,nz,d,a,b]=v;
 const uv=i>=2?sleeveUV(x,y,z):bodyUV(x,y,z,i===0);
 const seam=.115*(1-smooth(Math.abs(a)/.01))+(i<2 ? .085*(1-smooth(Math.abs(b)/.009)):0);
 const shade=.30*(1-smooth(Math.abs(y-.18)/.27))*(1-smooth(Math.abs(Math.abs(x)-.42)/.09))*(1-smooth(Math.abs(z+.07)/.193));
 const stitch=.13*(1-smooth(Math.abs(d)/.009));
 return [x,y,z,nx,ny,nz,d,a,b,...uv,1-seam-shade-stitch];
}

// Sew the collar and the folded edges directly onto the clipped edge,
// sharing the exact first row of positions with the exterior.
function sew(panel,a,b,ring){
 for(const [p,q] of ring){
  panel.face(b,a,p);panel.face(b,p,q);a=p;b=q;
 }
}
function turn(panel,a,b,cuff){
 function roll(v,advance,inset,angle){
  const [x,y,z]=v,s=Math.sign(x);
  const dir=cuff?unit(-s*.0903,-1,.3068):[0,-1,0];
  const r=cuff?unit((x-s*.745)*1.55,0,z-.13):unit(x,0,z);
  const p=r.map((v0,k)=>v[k]+advance*dir[k]-inset*v0);
  const n=r.map((v0,k)=>Math.cos(angle)*v0+Math.sin(angle)*dir[k]);
  return [...p,...n,0,0,0,v[9],v[10],.87];
 }
 const steps=[[.004,.0005,.4],[.006,.002,1.45],[.005,.004,2.58],[.002,.005,3.02]];
 sew(panel,a,b,steps.map(step=>[roll(a,...step),roll(b,...step)]));
}
function collarEdge(panel,liner,a,b){
 function row(v,step){
  const [x,y,z]=v,t=neckAt(x,z),rho=Math.hypot(x,z+.086),c=x/rho,s=(z+.086)/rho;
  const apex=sample(neckRadius,t),top=sample(neckHeight,t);
  const [fraction,bulge,drop,tilt,w,brightness]=step;
  const radius=mix(rho,apex,fraction)+bulge;
  const k=Math.atan2(rho-apex,top-y)+tilt;
  const u=.5+Math.atan2(z+.086,x)/(2*pi);
  return [fraction?c*radius:x,mix(y,top,fraction)-drop,fraction?s*radius-.086:z,
   c*Math.cos(k),Math.sin(k),s*Math.cos(k),0,0,0,u,w,brightness];
 }
 const profile=[[0,0,0,-.25,0,.80],[.09,.002,0,-.24,.09,.95],[.35,.003,0,0,.35,1],
  [.92,.001,0,.06,.92,1],[1,0,.0006,.36,1,1],[1,-.002,-.0004,1,1,.98],
  [1,-.005,.0015,1.96,1,.92],[.93,-.006,.003,2.85,.92,.75],[.68,-.006,.005,3.12,.67,.65],[.05,-.007,.006,3.14,.04,.56]];
 // The inside follows the collar colour without repeating an outside logo.
 const rows=profile.map(step=>[row(a,step),row(b,step)]);
 sew(panel,...rows[0],rows.slice(1,5));
 sew(liner,...rows[4],rows.slice(5));
}

// Use only the measured long-sleeve scan. Preserve the existing generic
// partitioner for a different model revision.
export function buildLongSleevePreview(source,zones,interiors,THREE){
 const g=source.geometry,p=g.attributes.position,n=g.attributes.normal,index=g.index?.array;
 if(p.count!==276194||index?.length!==1500000||!n||
    positionFingerprint(p.array)!==3930631186||positionFingerprint(index)!==722815753)return null;
 const d=outside(p,index),points=new Array(p.count);
 const names=['Front','Back','Left Sleeve','Right Sleeve','Collar'];
 const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 const liner=fabric('Collar',THREE);
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   points[i]=[x,y,z,n.getX(i),n.getY(i),n.getZ(i),d[i],Math.abs(x)-armX(y,z),z-sideZ(y)];
  }
  return points[i];
 }
 function add(poly,i){
  if(!poly.length)return;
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
   if(a[6]!==0||b[6]!==0)continue;
   if(a[1]>0)collarEdge(panels[4],liner,a,b);
   else turn(panel,a,b,i>=2);
  }
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  if(d[a]<0&&d[b]<0&&d[c]<0)continue;
  const tri=[point(a),point(b),point(c)];
  const [front,back]=split(tri,8);
  for(let i=0;i<2;i++){
   const half=i===0?front:back;
   if(!half.length)continue;
   const [arm,body]=split(half,7);
   if(arm.length)add(arm,arm[0][0]>0?2:3);
   add(body,i);
  }
 }
 const group=new THREE.Group();group.name='MQD_Tshirt_Zones';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 panels.forEach((panel,i)=>{
  const mesh=panel.finish();
  group.add(mesh);zones.set(names[i],mesh);
 });
 const inner=liner.finish();
 inner.name='MQD_LongSleeve_Collar_Lining';
 inner.userData.neutralNeckInterior=true;
 group.add(inner);interiors.set('Collar',inner);
 return group;
}
