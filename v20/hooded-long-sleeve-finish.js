// Physical measurements of the hooded long-sleeve scan, in local coordinates.
// This module only generates meshes for the preview.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {hoodedLongSleevePanelNames} from './hooded-long-sleeve-panels.js';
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
const hemAt=x=>-.852+.003*Math.sin(10*x);
const cuffAt=x=>-.825+.174*(Math.abs(x)-.659);
function opening(x,y,z){
 const w=Math.abs(x);
 if(y<-.748)return y-(w>.498?cuffAt(x):hemAt(x));
 if(y<.50)return 1;
 // The flat black form above the folded hood connects both rims.
 return neckCut(w)-y;
}
const neckCut=w=>.591+.151*Math.hypot(w,.024)+.98*w*w+.10*smooth((w-.37)/.033);
function hoodEdge(x,y,z){
 const w=Math.abs(x);
 const front=neckCut(w)-.019-.019*smooth((w-.19)/.135);
 const rear=.453+.27*w+1.45*w*w+.66*Math.max(0,z+.089);
 return y-Math.min(neckCut(w)-.024,mix(rear,front,smooth((z+.062)/.062)));
}
const sideZ=y=>-.018+.044*smooth((.76-y)/1.629)+.031*smooth((-.55-y)/.313);
const armFront=[.47,.475].map(low=>[low,.458,.449,.451,.45,.446,.442,.438,.435,.434,.429,.427,.424,.421,.416,.404,.388]);
const armBack=[.47,.475].map(low=>[low,.46,.448,.444,.44,.438,.437,.435,.433,.434,.434,.434,.434,.431,.423,.407,.391]);
function armX(x,y,z){
 const under=smooth((y+.706)/.222);
 const front=armFront[x>0?1:0],back=armBack[x>0?1:0];
 const t=(y+.76)/1.56;
 const seam=mix(sample(back,t),sample(front,t),smooth((z+.028)/.061));
 const a=mix(seam,.485,smooth((-.549-y)/.173));
 return a-(x<0 ? .012 : 0)*under*smooth((.74-y)/.38)-.014*smooth((y+.525)/.145)*smooth((.15-y)/.146);
}
// Both cords intermittently fuse to the printed chest. The narrow cuts
// encompass their attachment points as well as the free portions.
function chestCut(x,y,z){
 if(Math.abs(x)>.21||y<-.29||y>.742)return 1;
 const mid=x>0 ? .119:-.121,low=x>0?-.009:-.248;
 return Math.max(Math.abs(x-mid)-.027,low-y,y-.66,.006-z);
}
const leftZ=[.1060,.1023,.0986,.0947,.0914,.0878,.0843,.0805,.0766,.073,.0698,.0666,.063,.0592,.0547,.0475,.04,.0326,.0231];
const rightZ=[.1038,.1009,.0983,.0953,.0922,.0893,.0864,.0829,.0789,.0755,.0718,.067,.0638,.06,.0559,.0514,.0411,.032,.0234];
const centre=x=>x>0 ? .119:-.121;
function chestZ(x,y){
 const s=(y+.25)/.9;
 const slope=x>0?[.415,.432,.385,.35,.304,.251,.174,.107,.018,-.021]:
  [.489,.447,.393,.345,.274,.209,.16,.117,.069,-.022];
 return sample(x>0?rightZ:leftZ,s)+(x-centre(x))*sample(slope,s);
}
// During cutting, slots 0–5 hold position and normal. The remaining slots
// hold signed distances from an opening, arm seam, side, hood and cord cut.
// After mapping, slots 9–11 hold texture coordinates and cloth shading.
function vertex(x,y,z,nx,ny,nz,d=1,a=Math.abs(x)-armX(x,y,z),h=hoodEdge(x,y,z)){
 return [x,y,z,nx,ny,nz,d,a,z-sideZ(y),h,chestCut(x,y,z)];
}
function restoreChest(a,b,emit){
 const cx=centre(a[0]),cy=cx>0 ? .328:.209;
 function row(v,t){
  const x=mix(cx,v[11]??v[0],t),y=mix(cy,v[12]??v[1],t);
  const f=v[11]===undefined?smooth((t-.78)/.22):0;
  const z=chestZ(x,y)+f*(v[2]-chestZ(v[0],v[1]));
  const e=.0006,n=unit(chestZ(x-e,y)-chestZ(x+e,y),chestZ(x,y-e)-chestZ(x,y+e),2*e);
  return vertex(x,y,z,...n.map((c,k)=>mix(c,v[3+k],f)),opening(x,y,z));
 }
 let u=a,v=b;
 for(let k=31;k>=0;k--){
  const r=row(a,k/32),s=row(b,k/32);
  emit([v,u,r]);if(k)emit([v,r,s]);u=r;v=s;
 }
}
function bodyUV(x,y,z,front){
 const w=Math.abs(x),s=front?1:-1,scale=.807;

 const flat=scale*w,side=Math.atan2(Math.max(0,w-.29),Math.max(0,s*(z-sideZ(y))))*2/pi;
 const around=.29*scale+(.495-.29*scale)*side;
 const u=.5+s*Math.sign(x)*mix(flat,around,smooth((w-.296)/.143)*smooth((-.068-y)/.437));
 const slope=.562,depth=Math.abs(z-sideZ(y));
 const bend=smooth((y-.606)/.161)*.023*(1-saturate(depth/.047))**2;
 return [u,.01+slope*(y-hemAt(x))+bend];
}
// Each sleeve flattens sharply at its outside edge. Trace its changing
// cross section from wrist to shoulder. Both flags face the viewer.
const outerX=[.767,.752,.737,.723,.706,.688,.671,.653,.637,.621,.605,.588,.571,.553,.533,.511,.472,.328];
const outerZ=[.017,.015,.013,.011,.009,.008,.008,.006,.005,.004,.003,.002,.001,.001,0,0,-.014,-.019];
const axisX=[.657,.64,.618,.602,.585,.571,.558,.549,.541,.532,.522,.511,.492,.458,.408,.352,.316,.292];
const axisZ=[.019,.019,.015,.013,.012,.014,.014,.016,.017,.016,.014,.01,-.006,-.026,-.018,-.014,-.018,-.024];
function sleeve(x,y,z,a){
 const w=Math.abs(x),t=(y+.8)/1.7,end=sample(outerX,t);
 const mid=sample(axisX,t),inside=mix(.428,.529,smooth((-.244-y)/.57));
 const reach=saturate((w-inside)/Math.max(.09,end-inside));
 const fall=smooth((.795-y)/.221),edge=smooth(a/.083)*smooth(reach/.537)*fall;
 const outside=sample(outerZ,t),rise=(x>0 ? .012:-.004)*smooth((.4-y)/.64);
 const z0=outside+rise*(1-reach);
 const loft=(.065-.012*smooth((.12-y)/.54))*Math.tanh((z-z0)/.017)*edge;
 const depth=mix(sample(axisZ,t)+rise*(1-reach),z0,smooth((w-mid)/.071));
 const angle=Math.atan2(z-depth,(w-mid)*(.461-.209*smooth((.18-y)/.766)));
 const u=.5-Math.sign(x)*(angle-.115*Math.sin(2*angle))/(2*pi);
 const v=.012+(y-cuffAt(x))*.569-.03*smooth((y-.59)/.16)*(w-.435);
 return [u,v,loft];
}
// Keep the center of the hood artwork on the rear panel. Read across
// the broad back before wrapping the remaining print into the two wings.
function hoodUV(x,y,z){
 const w=Math.abs(x),rear=.2*Math.asinh(w/.148),front=.5-.37*w;
 const u=.5-(x<0?-1:1)*mix(rear,front,smooth((z+.072)/.09));
 return [u,.5+2.08*(y-.695)];
}
function cloth(v,i){
 const [x,y,z,nx,ny,nz,d,a,b,h]=v;
 const [u,w,loft=0]=i===4?hoodUV(x,y,z):i>=2?sleeve(x,y,z,a):bodyUV(x,y,z,i===0);
 const seam=i===4?0:.16*(1-smooth(Math.abs(a)/.011))+(i<2 ? .11*(1-smooth(Math.abs(b)/.012)):0);
 const under=.28*(1-smooth(Math.abs(a)/.055))*smooth((.673-y)/.252)*smooth((y+.59)/.2);
 const rim=.173*(1-smooth(Math.abs(h)/.011));
 const shade=i===0 ? .23*(1-smooth(Math.abs(x-centre(x)-.001)/.019))*smooth((y+(x>0?-.017:.235))/.052):0;
 let n=[nx,ny,nz];
 if(i===4){
  const r=unit(.26*x*smooth((Math.abs(x)-.18)/.138),.04,z+.04);
  const fade=1-smooth(Math.max(0,d)/.048);
  n=unit(...n.map((c,j)=>mix(c,r[j],fade)));
 }
 if(i<2||i===4){
  const f=smooth((y-.428)/.115)*(1-smooth((y-.631)/.023))*
    (1-smooth((Math.abs(x-centre(x))-.02)/.02))*smooth((z-.01)/.012);
  if(f>0)n=unit(...n.map((c,j)=>mix(c,[0,.134,1][j],f)));
 }
 return [x,y,z+loft,...n,d,a,b,u,w,Math.max(.2,1-seam-under-rim-shade)];
}
function turn(panel,a,b,i){
 const cuff=i===2||i===3,hood=a[1]>.38;
 function roll(v,advance,inset,angle){
  const [x,y,z]=v,s=Math.sign(x);
  const dir=hood?[0,1,0]:cuff?unit(s*.174,-1,0):[0,-1,0];
  const r=hood?unit(x*.193,0,z+.036):cuff?unit((x-s*.654)*.6,.174*(Math.abs(x)-.654),z-.021):unit(x*.137,0,z-.068);
  const p=r.map((v0,k)=>v[k]+advance*dir[k]-inset*v0);
  const n=unit(...r.map((v0,k)=>Math.cos(angle)*v0+Math.sin(angle)*dir[k]));
  return [...p,...n,0,0,0,v[9],v[10],angle>2 ? .59:.854];
 }
 const steps=hood?[[.004,.0003,.49],[.006,.003,1.56],[.005,.006,2.42],[.001,.007,3.10]]:
  [[.003,.0005,.54],[.006,.0024,1.5],[.005,.0045,2.58],[.002,.006,3.05]];
 let u=a,v=b;
 for(const step of steps){
  const p=roll(a,...step),q=roll(b,...step);
  panel.face(v,u,p);panel.face(v,p,q);u=p;v=q;
 }
}
// Follow the direction of the actual surface around the flattened sleeve.
// Solve a least-squares correction to angular U. Duplicate atlas vertices
// share the correction so that the inside seam still wraps exactly once.
function refineSleeve(p,uv,indices){
 const id=new Map(),nodes=[],at=new Uint32Array(p.length/3);
 for(let i=0;i<p.length/3;i++){
  const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
  // Weld at GPU precision. Intersections from the two directions of an
  // edge can otherwise differ in the last digits of a double.
  const key=x+','+y+','+z;
  if(!id.has(key)){
   const u=uv[2*i],distance=Math.abs(u-.5);
   const pin=.0014*smooth((.27-distance)/.115)+.2*smooth((.095-distance)/.076)*smooth((y-.217)/.128)*smooth((.58-y)/.113);
   const node={pin,du:0,adj:[],scale:1.45-.404*smooth((.17-distance)/.11)*smooth((y-.18)/.145)};
   id.set(key,nodes.length);nodes.push(node);
  }
  at[i]=id.get(key);
 }
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
  const X=p[c]-p[a],Y=p[c+1]-p[a+1],Z=p[c+2]-p[a+2];
  const [nx,ny,nz]=unit(y*Z-z*Y,z*X-x*Z,x*Y-y*X);
  const [ux,uy,uz]=unit(nz,.155*Math.sign(p[a])*nz,-nx-.155*Math.sign(p[a])*ny);
  for(let j=0;j<3;j++){
   const l=indices[i+j],r=indices[i+(j+1)%3],v=nodes[at[l]],w=nodes[at[r]];
   const dx=p[3*r]-p[3*l],dy=p[3*r+1]-p[3*l+1],dz=p[3*r+2]-p[3*l+2];
   const delta=uv[2*r]-uv[2*l]-.5*(v.scale+w.scale)*(ux*dx+uy*dy+uz*dz);
   v.du+=delta;w.du-=delta;v.adj.push(at[r]);w.adj.push(at[l]);
  }
 }
 // Store consecutive neighbor lists so the relaxation passes do not need
 // to traverse the graph of objects. Each edge contributes in both directions.
 const count=nodes.length,offset=new Uint32Array(count+1),neighbors=new Uint32Array(indices.length*2);
 const rhs=new Float64Array(count),weight=new Float64Array(count),du=new Float64Array(count);
 for(let i=0;i<count;i++){
  const v=nodes[i];
  rhs[i]=v.du;
  neighbors.set(v.adj,offset[i]);
  offset[i+1]=offset[i]+v.adj.length;
  weight[i]=1/(v.adj.length*(1+v.pin));
 }
 for(let pass=0;pass<220;pass++)for(let i=0;i<count;i++){
  let total=rhs[i];
  for(let j=offset[i];j<offset[i+1];j++)total+=du[neighbors[j]];
  du[i]+=1.943*(total*weight[i]-du[i]);
 }
 for(let i=0;i<at.length;i++)uv[2*i]+=du[at[i]];
}
// The scan splits vertices at atlas cuts. Some tiny triangles on the
// sleeves carry isolated, nearly perpendicular normals. Blend the existing
// scan normals at coincident points by the area of their incident faces.
// Do this before clipping so each side of a new seam gets the same shading.
function smoothScan(p,n,index){
 const weights=new Float64Array(p.count),groups=new Map(),averages=new Array(p.count);
 const position=p.array;
 for(let k=0;k<index.length;k+=3){
  const a=index[k]*3,b=index[k+1]*3,c=index[k+2]*3;
  const x=position[b]-position[a],y=position[b+1]-position[a+1],z=position[b+2]-position[a+2];
  const X=position[c]-position[a],Y=position[c+1]-position[a+1],Z=position[c+2]-position[a+2];
  const area=Math.hypot(y*Z-z*Y,z*X-x*Z,x*Y-y*X);
  for(let j=k;j<k+3;j++)weights[index[j]]+=area;
 }
 for(let i=0;i<p.count;i++){
  const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);
  const first=groups.get(key);
  if(first===undefined){groups.set(key,i);continue;}
  const v=averages[first]??=[
   weights[first]*n.getX(first),weights[first]*n.getY(first),weights[first]*n.getZ(first)
  ];
  v[0]+=weights[i]*n.getX(i);v[1]+=weights[i]*n.getY(i);v[2]+=weights[i]*n.getZ(i);
  averages[i]=v;
 }
 const result=n.clone();
 for(let i=0;i<p.count;i++){
  const v=averages[i];
  if(v&&Math.hypot(...v)>1e-12)result.setXYZ(i,...unit(...v));
 }
 return result;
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
 const reachable=connections(p,index,i=>d[i]>=0,i=>Math.abs(p.getY(i))<.3);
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
  const g=new THREE.BufferGeometry();
  const position=new THREE.Float32BufferAttribute(P,3);
  const uv=new THREE.Float32BufferAttribute(UV,2);
  if(sleeve)refineSleeve(position.array,uv.array,I);
  g.setAttribute('position',position);
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',uv);
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(C),3,true));
  g.setIndex(I);g.computeBoundingBox();g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({roughness:.88,metalness:0,vertexColors:true,side:THREE.FrontSide});
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_Hooded_Long_'+zone.replace(/ /g,'_');
  mesh.userData.hoodedSurface=true;

  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#30323b',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}

// The free cord doubles back into the raised rim at the top of each cut.
// Parameterize that hidden end by arc length so the new fabric does not
// double back along the direction of the cords.
function rebuildStrips(edges,emit){
 const key=v=>v.slice(0,3).map(Math.fround).join(',');
 const next=new Map(edges.map(([a,b])=>[key(a),[a,b]]));
 while(next.size){
  const loop=[];
  let id=next.keys().next().value;
  do{
   const [a,b]=next.get(id);loop.push(a);next.delete(id);id=key(b);
  }while(next.has(id));
  const n=loop.length;
  const first=loop.findIndex((v,i)=>v[1]>.636&&loop[(i+n-1)%n][1]<=.636);
  if(first!==-1){
   const at=k=>loop[(first+k)%n];
   let end=1;const offsets=[0];
   while(end<n){
    const a=at(end-1),b=at(end);
    offsets.push(offsets[end-1]+Math.max(.00003,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])));
    if(b[1]<=.636)break;
    end++;
   }
   for(let i=1;i<end;i++){
    const v=at(i),t=offsets[i]/offsets[end];
    v[11]=mix(at(0)[0],at(end)[0],t);v[12]=.65+.008*Math.sin(t*pi);
   }
  }
  for(let i=0;i<n;i++)restoreChest(loop[i],loop[(i+1)%n],emit);
 }
}
// Raise a draped rim from the measured edge of the hood. Use the length
// along each half, since the material doubles back near the cord holes.
function finishHood(panel,edges){
 const key=v=>v.slice(0,3).map(Math.fround).join(',');
 const next=new Map(edges.map(([a,b])=>[key(a),b]));
 const start=edges.reduce((p,[v])=>v[0]<p[0]?v:p,edges[0][0]);
 const loop=[start],dist=[0];
 for(let j=0;j<edges.length;j++){
  const a=loop[j],b=next.get(key(a));
  loop.push(b);dist.push(dist[j]+Math.max(.000003,Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])));
 }
 const far=loop.reduce((m,v,i)=>v[0]>loop[m][0]?i:m,0);
 function profile(v,i){
  const back=i<=far;
  const t=back?dist[i]/dist[far]:(dist[edges.length]-dist[i])/(dist[edges.length]-dist[far]);
  const f=2*t-1,a=Math.abs(f),q=a*(1.275-.275*a)+.725*(1-a)*smooth((a-.794)/.206);
  const u=saturate((a-.55)/.45),corner=u*u*(1.5-.5*u);
  const x=Math.sign(f)*.333*q,y=back ? .774+.119*q*q:.663+.23*Math.pow(q,1.64);
  const z=back?-.147+.108*corner:.053-.092*corner;
  const normal=unit(Math.sign(f)*corner,.039,(back?-1:1)*(1-corner));
  return {x,y,z,normal};
 }
 const path=loop.map(profile);path[edges.length]=path[0];
 let prev=loop;
 for(const t of [.14,.28,.42,.56,.69,.80,.88,.935,.965,1]){
  const row=loop.map((v,i)=>{
   const a=path[i],r=a.normal;
   const rib=.0046*Math.sin(pi*t)+.0035*smooth((t-.775)/.106)-.0036*smooth((t-.934)/.066);
   const x=mix(v[0],a.x,t)+r[0]*rib,y=mix(v[1],a.y,t),z=mix(v[2],a.z,t)+r[2]*rib;
   const n=unit(...r.map((c,j)=>mix(v[j+3],c,smooth(t/.36))+(j===1 ? .22*Math.sin(t*2*pi) : 0)));
   const [u,w]=hoodUV(x,y,z);
   return [x,y,z,...n,0,0,0,u,w,1-.24*Math.exp(-((t-.8)**2)/.0025)];
  });
  for(let i=0;i<edges.length;i++){
   panel.face(prev[i+1],prev[i],row[i]);panel.face(prev[i+1],row[i],row[i+1]);
  }
  prev=row;
 }
 for(let i=0;i<edges.length;i++)turn(panel,prev[i],prev[i+1],4);
}
// Freestanding woven tape, finished tips and a pair of dark metal eyelets.
// The drawstrings share one material independent of the five print zones.
function addCords(THREE,zones){
 const hood=zones.get('Hood');
 const P=[],C=[],I=[],metalP=[],metalC=[],metalI=[];
 function lathe(curve,rows,columns,section,hardware=false){
  const positions=hardware?metalP:P,indices=hardware?metalI:I,colors=hardware?metalC:C;
  const base=positions.length/3;
  for(let j=0;j<rows;j++){
   const t=j/(rows-1),p=curve.getPointAt(t),axis=curve.getTangentAt(t);
   const u=new THREE.Vector3(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u);
   for(let k=0;k<columns;k++){
    const angle=2*pi*k/columns;
    const [r,s,f,shade]=section(t,angle,j);
    const q=p.clone().addScaledVector(u,r).addScaledVector(v,s).addScaledVector(axis,f);
    positions.push(q.x,q.y,q.z);colors.push(shade,shade,shade);
    const a=base+j*columns+k,b=base+j*columns+(k+1)%columns;
    if(j)indices.push(a-columns,b-columns,a,a,b-columns,b);
   }
  }
 }
 for(const side of [-1,1]){
  const x=centre(side),y=.657;
  // The front edge sits slightly forward of the cloth. Intersect the
  // reconstructed rim so that neither eyelet hovers above the folds.
  const {index,attributes:{position}}=hood.geometry;
  const ray=new THREE.Ray(new THREE.Vector3(x,y,.3),new THREE.Vector3(0,0,-1));
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),hit=a.clone(),axis=a.clone();
  let z=0;
  for(let k=0;k<index.count;k+=3){
   a.fromBufferAttribute(position,index.getX(k));b.fromBufferAttribute(position,index.getX(k+1));c.fromBufferAttribute(position,index.getX(k+2));
   if(ray.intersectTriangle(a,b,c,true,hit)&&hit.z>z){
    z=hit.z;THREE.Triangle.getNormal(a,b,c,axis);
   }
  }
  const centrePoint=new THREE.Vector3(x,y,z);
  const tipY=side<0?-.186:.064;
  const curve=new THREE.CatmullRomCurve3([
   centrePoint.clone().add(new THREE.Vector3(0,0,-.002)),
   new THREE.Vector3(x,.652,z+.012),
   new THREE.Vector3(x,.633,Math.max(z+.014,.064)),
   new THREE.Vector3(x+side*.001,.594,.061),
   ...[.53,.45,.35,.265,.17,.10]
     .map(h=>new THREE.Vector3(x+side*.003*Math.sin(10*h),h,chestZ(x,h)+.016)),
   ...(side<0?[.012,-.073,-.13].map(h=>new THREE.Vector3(x-.002,h,chestZ(x,h)+.016)):[]),
   new THREE.Vector3(x+side*.002,tipY,chestZ(x,tipY)+.019)
  ]);
  lathe(curve,176,24,(t,a,j)=>{
   const rib=Math.cos(6*a+j*pi*.86),fade=.55+.45*smooth(t/.074);
   return [.0062*Math.cos(a)*(1+.024*rib),.0048*Math.sin(a),0,fade*(.885+.085*rib)];
  });
  const end=curve.getPoint(1),tangent=curve.getTangent(1);
  const tip=new THREE.LineCurve3(end.clone().addScaledVector(tangent,-.003),end.clone().addScaledVector(tangent,.043));
  lathe(tip,10,24,(t,a,j)=>{
   const r=[.00001,.0059,.0062,.0056,.0055,.0054,.0054,.0054,.005,.00001][j];
   const offset=[0,.0001,.002,.003,.004,.034,.043,.044,.045,.046][j]-.046*t;
   return [r*Math.cos(a),r*Math.sin(a),offset,j===3||j===6 ? .18 : .42];
  },true);
  const socket=centrePoint.clone().addScaledVector(axis,.0012);
  const eye=new THREE.LineCurve3(socket,socket.clone().addScaledVector(axis,.001));
  lathe(eye,8,48,(t,a,j)=>{
   const r=[.0001,.008,.0092,.010,.012,.013,.0135,.014][j];
   const f=[.0001,.0002,.0028,.004,.004,.003,.002,-.008][j]-.001*t;
   return [r*Math.cos(a),r*Math.sin(a),f,j<2 ? .018 : .34];
  },true);
 }
 function mesh(name,positions,colors,indices,hardware){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:hardware ? .38 : .87,
   metalness:hardware ? .43 : 0,color:hardware?'#778090':'#FFFFFF',side:THREE.DoubleSide});
  const m=new THREE.Mesh(g,material);m.name=name;return m;
 }
 const cords=mesh('MQD_Hooded_Long_Drawstrings',P,C,I,false);
 hood.add(mesh('MQD_Hooded_Long_Eyelets_Tips',metalP,metalC,metalI,true));
 hood.add(cords);
}
// Route only the measured scan through this build. Keep the original
// topology guard if a different asset is loaded.
export function fitHoodedShirt(source,THREE){
 const g=source.geometry,p=g.attributes.position;
 if(p?.count!==288086||g.index?.count!==1500000||
    positionFingerprint(p.array)!==1441029011||positionFingerprint(g.index.array)!==418496254)
  throw new Error('Hooded long-sleeve model differs from calibrated asset');
 if(!g.attributes.normal)g.computeVertexNormals();
 const index=g.index.array,n=smoothScan(p,g.attributes.normal,index),zones=new Map();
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
 const names=hoodedLongSleevePanelNames;
 const rim=[],strips=[]; const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   points[i]=vertex(x,y,z,n.getX(i),n.getY(i),n.getZ(i),d[i],seam[i],hoodField[i]);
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
   if(a[6]===0&&b[6]===0){if(i===4)rim.push([a,b]);else turn(panel,a,b,i);}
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
  if(d[a]<0&&d[b]<0&&d[c]<0&&p.getY(a)>.725)continue;
  const tri=[point(a),point(b),point(c)];
  if(tri.every(v=>v[10]>=0)){finish(tri);continue;}
  const [keep]=split(tri,10);finish(keep);
  for(let j=0;j<keep.length;j++){
   const v=keep[j],w=keep[(j+1)%keep.length];
   if(v[10]===0&&w[10]===0)strips.push([v,w]);
  }
 }
 rebuildStrips(strips,finish);
 finishHood(panels[4],rim);
 const group=new THREE.Group();group.name='MQD_Hooded_Long_Sleeve_Zones';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 panels.forEach((panel,i)=>{
  const mesh=panel.finish();group.add(mesh);zones.set(names[i],mesh);
 });
 addCords(THREE,zones);
 source.parent.add(group);source.visible=false;group.updateMatrixWorld(true);return zones;
}
