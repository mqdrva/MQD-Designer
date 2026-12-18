// Physical measurements of the hooded shirt with the built-in mask, in local coordinates.
// This module only generates meshes for the preview.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {hoodMaskPanelNames} from './hood-mask-panels.js';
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
// Profile measurements are local to the scan. The eye opening, sleeve ends and
// hem are sealed on this asset. Open them before mapping any of the print.
const hemAt=(x,z)=>-.713+.0022*Math.cos(18*x+.8)+.0016*Math.sin(16*z-.2);
const wristAt=(x,z)=>-.829-.219*(Math.abs(x)-.457)+.024*(z-.04);
function opening(x,y,z){
 if(y<-.61)return y-(Math.abs(x)>.353?-.783:hemAt(x,z));
 if(y<.248)return 1;
 const limit=.054+.042*smooth((y-.50)/.18)+.113*smooth((y-.712)/.071);
 const throat=.282+.058*smooth(Math.abs(x)/.11);
 return Math.max(limit-z,throat-y);
}
function hoodEdge(x,y,z){
 const w=Math.abs(x);
 const neckline=mix(.315+.023*smooth(w/.197),.271+.057*smooth(w/.18),smooth((z+.078)/.152));
 return y-neckline;
}
const sideZ=y=>-.00265-.05835*smooth((y+.365)/.578);
const armFront=[.314,.301,.285,.267,.257,.253,.251,.254,.265,.279,.296,.317,.332];
const armBack=[.314,.303,.287,.269,.258,.258,.267,.278,.289,.3,.312,.324,.335];
function armX(y,z){
 const t=(y+.24)/.54;
 return mix(sample(armBack,t),sample(armFront,t),smooth((z+.103)/.11));
}
function bodyUV(x,y,z,front){
 const w=Math.abs(x),sign=front?1:-1,depth=sign*(z-sideZ(y));
 const scale=1.063,anchor=.115+.064*smooth((y+.24)/.397);
 const around=Math.atan2(Math.max(0,w-anchor),.87*Math.max(0,depth))*2/pi;
 const blend=smooth((w-anchor)/.092)*smooth((.183-y)/.301);
 const u=.5+sign*Math.sign(x)*mix(scale*w,mix(scale*anchor,.49,around),blend);
 // On the shoulder, height alone stops advancing as the fabric turns over.
 const lift=smooth((y-.105)/.129);
 const bend=lift*(.061*(1-saturate(depth/.153))**2-.021*smooth((y-.229)/.092));
 return [u,.014+.895*(y-hemAt(x,z))+bend];
}
// Measure from the changing center of each cross section, not the single
// center of the bounding box. Carry the sleeve crown up onto the shoulder.
const axisX=[.461,.447,.434,.421,.405,.391,.374,.355,.332,.301,.259,.218];
const axisZ=[.042,.035,.024,.009,-.012,-.032,-.045,-.054,-.058,-.06,-.059,-.058];
function sleeveUV(x,y,z){
 const w=Math.abs(x),t=(y+.81)/1.1;
 const dx=w-sample(axisX,t),dz=z-sample(axisZ,t);
 const wrist=smooth((-.48-y)/.282);
 const angle=Math.atan2(dz,dx*(1.13+.32*wrist));
 const u=.5-Math.sign(x)*(angle-(.256+.254*smooth((-.198-y)/.425))*Math.sin(angle))/(2*pi);
 const end=mix(-.83,wristAt(x,z),wrist);
 const v=.014+.832*(y-end)-.055*(w-.401)-.39*smooth((y-.136)/.144)*(w-.335);
 return [u,v];
}
function hoodUV(x,y,z){
 // Wrap the lower hood around the neck. Above the eye aperture, carry
 // the print over the dome instead of converging at a single pole.
 const height=y-.556,r=Math.max(.00001,Math.hypot(x,height));
 const arc=Math.atan2(r,.092-z)/r;
 const rear=smooth((.028-z)/.109),cap=smooth((y-.535)/(.163+.113*rear));
 const u=.5-mix(Math.atan2(x,-z)/(2*pi),.161*arc*x,cap);
 const v=mix(.5+1.55*(y-.58),.59+.179*arc*height,cap);
 return [u,v];
}
// Slots 6–9 carry distances from the openings, armhole, body seam and hood.
// After clipping, slots 9–11 contain UV and a subtle seam shadow.
function cloth(v,i){
 let [x,y,z,nx,ny,nz,d,a,b,h]=v;
 const seam=.126*(1-smooth(Math.abs(h)/.008))+
  (i===4?0:.116*(1-smooth(Math.abs(a)/.008))+(i<2 ? .116*(1-smooth(Math.abs(b)/.009)):0));
 const under=i===4?0:.215*smooth((.17-y)/.202)*smooth((y+.285)/.177)*(1-smooth(Math.abs(a)/.061));
 // Round the sharp center notch left by the scan fixture, carrying the
 // same displacement onto both sides of the neckline.
 if(i===0||i===4){
  const gain=smooth((.101-Math.abs(x))/.059)*smooth((z-.037)/.027)*
   smooth((.359-y)/.046)*smooth((y-.195)/.09);
  if(gain){
   z=mix(z,.089-.397*(y-.30)-1.364*x*x,gain);
   const n=unit(2.728*x,.397,1);
   [nx,ny,nz]=unit(mix(nx,n[0],gain),mix(ny,n[1],gain),mix(nz,n[2],gain));
  }
 }
 if(i===4){
  // Blend the upper seam into the fabric over the forehead.
  const forehead=smooth((y-.699)/.054)*smooth((z-.051)/.07)*(1-smooth((y-.775)/.067));
  const dome=unit(1.42*x,y-.578,.723*z);
  [nx,ny,nz]=unit(mix(nx,dome[0],forehead),mix(ny,dome[1],forehead),mix(nz,dome[2],forehead));
  // Relax the deep support dent at the crown toward the measured hood profile.
  const blend=.965*smooth((y-.652)/.109)*smooth((.093-z)/.153);
  const Y=y-.665,Z=z+.018;
  const scale=1/Math.max(.45,Math.hypot(x/.152,Y/.19,Z/.209));
  const normal=unit(x,.64*Y,.529*Z);
  x=mix(x,scale*x,blend);y=mix(y,.665+scale*Y,blend);z=mix(z,scale*Z-.018,blend);
  [nx,ny,nz]=unit(mix(nx,normal[0],blend),mix(ny,normal[1],blend),mix(nz,normal[2],blend));
 }
 const [u,w]=i===4?hoodUV(x,y,z):i>=2?sleeveUV(x,y,z):bodyUV(x,y,z,i===0);
 return [x,y,z,nx,ny,nz,d,a,b,u,w,1-seam-under];
}
function joinRow(panel,a,b,p,q){
 panel.face(b,a,p);panel.face(b,p,q);
}
// The cuff end is twisted flat on the scan. Continue the cross section
// above it to the measured sloping wrist line, then roll the fabric in.
function finishEnd(panel,a,b,cuff){
 function edge(v,t){
  const [x,y,z,nx,ny,nz]=v,s=Math.sign(x);
  const u=(Math.abs(x)-.463)/.045,w=(z-.041)/.078,r=Math.hypot(u,w);
  const ease=.73*smooth(t);
  const X=s*(.463+mix(.045*u,.046*u/r,ease)),Z=.041+mix(.078*w,.071*w/r,ease);
  const Y=mix(y,wristAt(X,Z),t);
  const n=unit(s*u,.08*u,.65*w);
  return [X,Y,Z,...n.map((q,k)=>mix([nx,ny,nz][k],q,smooth(t))),0,0,0,
   ...sleeveUV(X,Y,Z),1-.139*Math.exp(-((t-.77)**2)/.003)];
 }
 let p=a,q=b;
 if(cuff)for(const t of [.18,.36,.56,.694,.77,.841,1]){
  const r=edge(a,t),s=edge(b,t);joinRow(panel,p,q,r,s);p=r;q=s;
 }
 const u=p,v=q;
 function lip(v,drop,inset,angle){
  const [x,y,z]=v,s=Math.sign(x);
  const outward=cuff?unit(x-s*.463,.18*(Math.abs(x)-.463),.58*(z-.041)):unit(x*.83,0,z);
  const down=cuff?unit(-s*.219,-1,.024):[0,-1,0];
  const point=outward.map((d,k)=>v[k]-d*inset+drop*down[k]);
  const n=unit(...outward.map((d,k)=>Math.cos(angle)*d+Math.sin(angle)*down[k]));
  return [...point,...n,0,0,0,v[9],v[10]-.00198*angle,angle>2 ? .47:.873];
 }
 for(const row of [[.002,.00036,.41],[.004,.0015,1.31],[.004,.003,1.91],[.0024,.004,2.81],[-.0009,.0046,3.1]]){
  const r=lip(u,...row),s=lip(v,...row);joinRow(panel,p,q,r,s);p=r;q=s;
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
   const pin=distance===.5 ? .125 : .0014*smooth((.4-distance)/.151)+.2*smooth((.095-distance)/.076)*smooth((y+.154)/.152)*smooth((.218-y)/.102);
   const node={pin,du:0,adj:[],scale:1.52-.571*smooth((.17-distance)/.11)*smooth((y+.15)/.157)};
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
 // The printable sleeve narrows from its widest point near v=.8 to
 // 55% at the wrist. Both sides of the inner seam follow the cutline.
 for(let i=0;i<at.length;i++){
  const v=uv[2*i+1],span=Math.min(1,Math.max(.55,.536+.575*v));
  uv[2*i]=.5+(uv[2*i]+du[at[i]]-.5)*span;
 }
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
 const reachable=connections(p,index,i=>d[i]>=0,i=>Math.abs(p.getY(i))<.17);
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
  if(sleeve&&wrap&&[a,b,c].some(v=>v[9]<.5&&v[1]<=-.202)){
   // Split the triangles along the inner arm rather than snapping the
   // tapered print to a zigzag chain of existing edges. Reuse the
   // original join at the armpit, where the torso shares these edges.
   const poly=[a,b,c],lo=[],hi=[];
   for(let j=0;j<3;j++){
    const v=poly[j],w=poly[(j+1)%3],left=v[9]<.5;
    (left?lo:hi).push(v);
    if(left===(w[9]<.5))continue;
    const l=left?v:w,r=left?w:v;
    if(l[1]>-.202){
     const hit=l.slice();hit[9]+=1;hi.push(hit);
    }else{
     const t=l[9]/(1+l[9]-r[9]);
     const hit=l.map((value,k)=>mix(value,r[k],t));
     hit[9]=0;lo.push(hit);
     const other=hit.slice();other[9]=1;hi.push(other);
    }
   }
   for(const part of [lo,hi])for(let j=2;j<part.length;j++)face(part[0],part[j-1],part[j]);
   return;
  }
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
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_Hood_Mask_'+zone.replace(/ /g,'_');
  mesh.userData.maskShirtSurface=true;

  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#222735',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}


// Each row on the built-in mask runs from the left seam to the right seam.
// Hold the center of the artwork on the cloth, including the chin fold.
const foldDepth=[.101,.108,.115,.134,.153,.166,.179,.186,.19,.195,.198,.198,.201];
const edgeDepth=[.087,.093,.102,.105,.102,.105,.112,.122,.13,.133,.14,.147,.15];
function maskPoint(q,t){
 const w=Math.abs(q),width=.064+.045*Math.sin(t*pi/2);
 const x=q*width;
 const y=mix(.34+.041*w**1.78,.585+.009*w*w,t);
 const center=sample(foldDepth,t);
 const folds=.00186*Math.sin(24*t+3.4*Math.hypot(q,.14))*smooth(t/.22)*smooth((1-t)/.16)*Math.cos(2.5*q-.4);
 const z=mix(center,sample(edgeDepth,t),q*q)+folds*(1-q*q);
 return [x,y,z];
}
function difference(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function cross(a,b){
 return unit(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
}
function maskVertex(q,t){
 const pos=maskPoint(q,t),[x,y,z]=pos,h=.0002;
 const right=difference(maskPoint(q+h,t),maskPoint(q-h,t));
 const up=difference(maskPoint(q,Math.min(t+h,1)),maskPoint(q,Math.max(0,t-h)));
 const n=cross(right,up);
 const u=.5+x*(3.46+.38*q*q);
 const v=.02+.235*t+.765*(3.45*(y-.34)+.933*(z-.101));
 const shadow=.375*(1-smooth((1-Math.abs(q))/.184))+.174*(1-smooth(t/.087));
 const lip=.123*Math.exp(-((t-.965)**2)/.000064);
 return [...pos,...n,0,0,0,u,v,1-shadow-lip];
}
const xyzKey=v=>v.slice(0,3).map(Math.fround).join(',');
function perimeter(edges){
 const next=new Map(edges.map(([a,b])=>[xyzKey(a),b]));
 const loop=[edges[0][0]];
 for(let j=1;j<edges.length;j++)loop.push(next.get(xyzKey(loop[j-1])));
 return loop;
}
// Join the irregular cut on the scan to evenly spaced rows of cloth.
// Both strips meet the same complete set of edges, even at atlas splits.
function bridge(panel,a,b,s){
 let i=0,j=0;
 while(i<a.length-1||j<b.length-1){
  if(i<a.length-1&&(j===b.length-1||s[i+1]<(j+1)/(b.length-1))){
   panel.face(a[i+1],a[i],b[j]);i++;
  }else{
   panel.face(a[i],b[j],b[j+1]);j++;
  }
 }
}
function finishFace(hood,mask,edges){
 const columns=80,rows=80,arch=160;
 const grid=Array.from({length:rows+1},(_,j)=>
  Array.from({length:columns+1},(_,i)=>maskVertex(2*i/columns-1,j/rows)));
 for(let j=1;j<=rows;j++)for(let i=1;i<=columns;i++){
  const a=grid[j-1],b=grid[j];
  mask.face(a[i-1],a[i],b[i]);mask.face(a[i-1],b[i],b[i-1]);
 }
 const brow=Array.from({length:arch+1},(_,i)=>{
  const angle=pi*(i/arch-.5),q=Math.sin(angle),c=Math.max(0,Math.cos(angle));
  return [.109*q,.594+.138*c**.779,.15+.066*c**.742];
 });
 brow[0]=grid[rows][0];brow[arch]=grid[rows][columns];
 const end=brow.length-1,loop=perimeter(edges);
 const near=(x,y)=>loop.reduce((best,v,j)=>Math.hypot(v[0]-x,v[1]-y)<Math.hypot(loop[best][0]-x,loop[best][1]-y)?j:best,0);
 // Clockwise in the front view. Each span has a physical landmark at both ends.
 const marks=[near(0,.76),near(.139,.594),near(.12,.395),near(0,.282),
  near(-.114,.397),near(-.128,.594),near(0,.76)];
 const targets=[brow.slice(arch/2),grid.map(r=>r[columns]).reverse(),
  grid[0].slice(columns/2).reverse(),grid[0].slice(0,columns/2+1).reverse(),
  grid.map(r=>r[0]),brow.slice(0,arch/2+1)];
 const inner=[],outer=[],spans=[];
 for(let k=0;k<targets.length;k++){
  const count=(marks[k+1]-marks[k]+loop.length)%loop.length;
  const path=Array.from({length:count+1},(_,j)=>loop[(marks[k]+j)%loop.length]);
  const dist=[0],section=targets[k];
  for(let j=1;j<=count;j++)dist.push(dist[j-1]+Math.hypot(...difference(path[j],path[j-1])));
  const s=dist.map(d=>d/dist[count]);
  spans.push({path,s,start:inner.length,count:section.length-1});
  let k0=0;
  for(let j=0;j<section.length-1;j++){
   const f=j/(section.length-1);
   while(s[k0+1]<f)k0++;
   const row=path[k0].map((v,i)=>mix(v,path[k0+1][i],(f-s[k0])/(s[k0+1]-s[k0])));
   outer.push(row);inner.push(section[j]);
  }
 }
 const size=inner.length;
 function location(i,t){
  const a=outer[i],b=inner[i];
  const curve=.0053*Math.sin(pi*t)+.0026*Math.exp(-((t-.874)**2)/.009);
  const bend=unit(b[0]*1.53,b[1]-.566,.089);
  return bend.map((v,k)=>mix(a[k],b[k],t)+curve*v);
 }
 function band(i,t){
  const pos=t===1?inner[i].slice(0,3):location(i,t);
  const along=difference(location((i+1)%size,t),location((i+size-1)%size,t));
  const inward=difference(location(i,t+.003),location(i,t-.003));
  const n=cross(inward,along).map((v,k)=>mix(outer[i][k+3],v,smooth(t/.36)));
  const light=1-.19*Math.exp(-((t-.742)**2)/.00176)-.24*smooth((t-.93)/.07);
  return [...pos,...n,0,0,0,...hoodUV(...pos),light];
 }
 let last=null;
 for(const t of [.127,.23,.34,.45,.56,.65,.702,.742,.783,.83,.875,.916,.95,.98,1]){
  const ring=inner.map((v,i)=>band(i,t));
  if(!last){
   for(const {path,s,start,count} of spans){
    const subset=Array.from({length:count+1},(_,j)=>ring[(start+j)%size]);
    bridge(hood,path,subset,s);
   }
  }else for(let i=0;i<size;i++){
   const j=(i+1)%size;joinRow(hood,last[i],last[j],ring[i],ring[j]);
  }
  last=ring;
 }
 // Give the eye aperture a rounded binding. The side corners of the two
 // materials use the same positions on every row, with separate UVs.
 const top=last.slice(size-arch/2).concat(last.slice(0,arch/2+1));
 const edge=top.concat(grid[rows].slice(1,-1).reverse());
 // Keep advancing the print over the fold. The tangent to the brow
 // is measured with the hood texture aspect, the mask is nearly square.
 const normalUV=top.map((v,i)=>{
  const a=top[Math.max(i-1,0)],b=top[Math.min(i+1,end)];
  const dx=1.582*(b[9]-a[9]),dy=b[10]-a[10],length=Math.hypot(dx,dy);
  return [dy/(1.582*length),-dx/length];
 });
 let prev=edge,previousAdvance=0;
 for(const [inset,depth,turn] of [[.0018,.0007,.29],[.003,.002,1.29],[.0029,.005,1.93],[.001,.008,2.7],[-.002,.0095,3.08]]){
  const advance=.0075*turn;
  const row=edge.map((v,i)=>{
   const [x,y,z]=v;
   const dir=unit(-x*.74,.648-y,0);
   const n=unit(...dir.map((c,k)=>c*Math.sin(turn)+Math.cos(turn)*v[k+3]));
   const [du,dv]=i<=end?normalUV[i]:[0,1],step=i<=end ? .0047*turn:advance;
   return [x+dir[0]*inset,y+dir[1]*inset,z-depth,...n,0,0,0,v[9]+du*step,v[10]+dv*step,turn>1.8 ? .45:.86];
  });
  for(let i=0;i<edge.length;i++){
   const j=(i+1)%edge.length;
   if(i<end)joinRow(hood,prev[i],prev[j],row[i],row[j]);
   else{
    const uv=(v,k,step)=>{
     if(k!==0&&k!==end)return v;
     const other=grid[rows][k===0?0:columns];
     if(v===edge[k])return other;
     return [...v.slice(0,9),other[9],other[10]+step,v[11]];
    };
    joinRow(mask,uv(prev[i],i,previousAdvance),uv(prev[j],j,previousAdvance),
     uv(row[i],i,advance),uv(row[j],j,advance));
   }
  }
  prev=row;previousAdvance=advance;
 }
}

export function fitHoodMaskShirt(source,THREE){
 const g=source.geometry,p=g.attributes.position;
 if(p?.count!==277256||g.index?.count!==1500000||
    positionFingerprint(p.array)!==3144077492||positionFingerprint(g.index.array)!==4074801253)
  throw new Error('Hood-mask shirt differs from calibrated asset');
 if(!g.attributes.normal)g.computeVertexNormals();
 const index=g.index.array,n=smoothScan(p,g.attributes.normal,index);
 const panels=hoodMaskPanelNames.map(name=>fabric(name,THREE)),zones=new Map();
 const d=outside(p,index),points=new Array(p.count),rim=[];
 const seam=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)seam[i]=Math.abs(p.getX(i))-armX(p.getY(i),p.getZ(i));
 const torso=connections(p,index,i=>seam[i]<0,i=>Math.abs(p.getX(i))<.21);
 for(let i=0;i<p.count;i++)if(seam[i]<0&&!torso(i))seam[i]=-seam[i];
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   points[i]=[x,y,z,n.getX(i),n.getY(i),n.getZ(i),d[i],seam[i],z-sideZ(y),hoodEdge(x,y,z)];
  }
  return points[i];
 }
 const cache=panels.map(()=>new Map());
 function add(poly,i){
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
   if(i===4)rim.push([a,b]);else finishEnd(panel,a,b,i>=2);
  }
 }
 for(let k=0;k<index.length;k+=3){
  let poly=[point(index[k]),point(index[k+1]),point(index[k+2])];
  if(poly.some(v=>v[6]<0))[poly]=split(poly,6);
  if(poly.length<3)continue;
  const [hood,body]=split(poly,9);
  for(const half of split(hood,8))add(half,4);
  if(body.length<3)continue;
  const [front,back]=split(body,8);
  for(const half of [front,back]){
   const [arm,torso]=split(half,7);
   if(arm.length)add(arm,arm[0][0]>0?2:3);
   add(torso,half===front?0:1);
  }
 }
 finishFace(panels[4],panels[5],rim);
 const group=new THREE.Group();group.name='MQD_Hood_Mask_Panels';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 panels.forEach((panel,i)=>{
  const mesh=panel.finish();group.add(mesh);zones.set(hoodMaskPanelNames[i],mesh);
 });
 source.parent.add(group);source.visible=false;group.updateMatrixWorld(true);return zones;
}
