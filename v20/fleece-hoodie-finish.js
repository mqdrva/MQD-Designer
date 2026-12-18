// Mesh-local measurements for the fleece pullover scan. All distances and
// UV corrections below belong to the 3D preview, never to production layers.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {hoodiePanelNames} from './fleece-hoodie-panels.js';
import {hoodieFrontArtworkV} from './hoodie-front-calibration.js';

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
const hemAt=z=>-.851+.008*smooth((z-.17)/.204);
const cuffAt=(x,z)=>-.791-.109*(Math.abs(x)-.655)+.19*(z-.132);
const bandAt=(x,z)=>-.735+.026*smooth((z+.2)/.54)-.007*Math.abs(x);
function opening(x,y,z){
 if(y<-.74)return y-(Math.abs(x)>.488?cuffAt(x,z):hemAt(z));
 if(y>.561)return Math.hypot(x*.995,(z+.043)*.568)-.108;
 return 1;
}
// Keep the deep rear fold and follow the two lips that turn down around
// the hood opening. The ridge on each shoulder is forward of the side seam.
function hoodEdge(x,y,z){
 const w=Math.abs(x),rise=.392+.38*w+1.32*w*w;
 const rear=Math.min(.717, rise+.85*Math.max(0,z+.253));
 const front=.617+.081*saturate(w/.18)+.017*smooth((w-.17)/.12);
 return Math.min(y-mix(rear,front,smooth((z+.054)/.101)),.314-w);
}
const sideZ=y=>.016+.045*smooth((.18-y)/.74);
// At each elbow the scan joins the sleeve to the torso for a short
// distance. Follow the recessed contact line, including the slight offset
// between arms. The cut must pass through the gap as the sleeve lifts away.
const armProfile=[.448,.45,.451,.452,.454,.454,.45,.437,.43,.431,.443,.448];
function armX(x,y,z){
 const right=x<0,centre=right ? .069 : .064;
 const t=(y+.42)/1.1;
 const flank=smooth((.26-y)/.2);
 const depth=Math.abs(z-.004)-(.157+.03*smooth((.32-y)/.18));
 const upper=sample(armProfile,t)+.77*depth*smooth((y-.084)/.15)*smooth((.576-y)/.112);
 const rise=smooth((-.32-y)/.153);
 const pinch=(right ? .439 : .430)+.018*smooth(Math.abs(z-centre)/.103);
 const release=.028*smooth((-.482-y)/.124);
 return mix(upper+.003*flank,pinch+release,rise);
}
// The scan has narrow bridges from the tape and aglets into the front.
// Cut through clear fabric around both of them. Re-knit the fabric inside
// that perimeter along measured chest sections, under the separate cords.
const cx=-.002,cy=.465;
const chest=[.344,.341,.340,.3376,.3353,.3317,.327,.3195,.3134,.3068,.3002,.293,.2855,.2775,.2688,.2597,.2495,.2389,.228,.2166,.205,.192,.1815,.163];
function chestZ(x,y){
 const u=Math.abs(x-cx),end=smooth((y-.61)/.07);
 return sample(chest,(y-.24)/.46)+
   (.0036*Math.cos((y-.312)*14.6)-.001)*saturate((u/.06)**2)+.008*end*smooth(u/.059);
}
function cutChest(x,y,z){
 const along=y-1.05*saturate((y-.607)/.05)*(z-.177);
 return z>.133?((x-cx)/.085)**4+((along-cy)/.222)**4-1:1;
}
function vertex(x,y,z,nx,ny,nz,d,arm=Math.abs(x)-armX(x,y,z)){
 return [x,y,z,nx,ny,nz,d,arm,z-sideZ(y),hoodEdge(x,y,z),y-bandAt(x,z),cutChest(x,y,z)];
}

// Follow the shape around the flanks, keeping the design upright on the
// flat chest. The ordinary front artwork ends above the ribbed waistband.
function bodyUV(x,y,z,front){
 const a=Math.abs(x),s=front?1:-1,depth=s*(z-sideZ(y));
 const scale=front ? .696 : .695;
 const start=.207,flat=scale*a;
 const around=start*scale+(.495-start*scale)*Math.atan2(Math.max(0,a-start),Math.max(0,depth)*.76)*2/pi;
 const u=.5+s*Math.sign(x)*mix(flat,around,smooth((a-start)/.163)*smooth((.54-y)/.35));
 const y0=y+(-.72-bandAt(x,z))*smooth((-.42-y)/.28);
 const v=front?hoodieFrontArtworkV((Math.min(y0,.69868)+.72)/1.44015136129)+
   .52*Math.max(0,y0-.69868):(y0+.72)*.636;
 const slope=front ? .626 : .636;
 const round=smooth((y-.50)/.174);
 const shoulder=.12*(1-saturate(depth/.196))**2-.016*smooth((y-.555)/.176);
 return [u,.004+.987*(v+round*shoulder*slope)];
}
// Sections at 0.10 intervals. At the folded elbow the arm bends forward
// and at the cuff its long axis is oblique to the original projection.
const axisX=[.658,.647,.625,.596,.576,.557,.54,.525,.511,.5,.496,.489,.475,.451,.403,.33];
const axisZ=[.132,.123,.107,.091,.074,.059,.046,.034,.029,.023,.021,.019,.014,.01,.013,.02];
function sleeveUV(x,y,z){
 const t=(y+.8)/1.5,w=Math.abs(x);
 const turn=smooth((y-.416)/.25),wrist=smooth((-.588-y)/.14);
 const theta=Math.atan2(z-sample(axisZ,t),(w-sample(axisX,t))*(1.16+wrist*.19));
 const u=.5-Math.sign(x)*(theta+(.10-.26*wrist)*Math.sin(theta))/(2*pi);
 const v=.026+(y+.79)*.645-.126*turn*(w-.416)-.093*(w-.52);
 // Travel along the underside of the fold as the sleeve widens above
 // the ribbed cuff. Height alone runs backwards on this part of the scan.
 const rise=y-cuffAt(x,z);
 const radius=Math.hypot((w-.657)*1.18,z-.125);
 const along=.012+.50*rise+.49*(radius-.084)*smooth(rise/.046);
 return [u,mix(v,along,wrist)];
}
function hoodUV(x,y,z){
 const angle=Math.atan2(-x,-z-.018);
 const u=.5+angle/(2*pi);
 const bottom=.393+.247*smooth(Math.abs(angle)/1.8);
 const top=.818+.032*Math.sin(angle)**2-.124*smooth((Math.abs(angle)-2.25)/.89);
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

// Around the armpits, narrow folds turn back on themselves. A planar or
// cylindrical projection there repeats pixels. Transfer the local right
// and up directions along each triangle edge, then solve for the smallest
// continuous UV correction. Everything outside the folds stays pinned.
function unfoldArmholes(p,uv,index,sleeve){
 const ids=new Map(),nodes=[],at=[];
 for(let i=0;i<p.length/3;i++){
  const x=Math.abs(p[3*i]),y=p[3*i+1],z=p[3*i+2];
  if(x<.314||x>.591||y<-.284||y>.595||Math.abs(z-.003)<.036)continue;
  const fade=smooth((x-.314)/.065)*smooth((.591-x)/.066)*smooth((y+.284)/.095)*
    smooth((.595-y)/.093)*smooth((Math.abs(z-.003)-.036)/.076);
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
  if(!hood&&zone!=='Waistband')unfoldArmholes(P,UV,I,sleeve);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(C),3,true));
  g.setIndex(I);g.computeBoundingBox();g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({roughness:.88,metalness:0,vertexColors:true,side:THREE.FrontSide});
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_Hoodie_'+zone.replace(/ /g,'_');
  mesh.userData.fleeceSurface=true;

  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#53535a',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}

function cloth(v,i){
 const [x,y,z,nx,ny,nz,d,a,b,h,band]=v;
 const uv=i===5?[.5+x,.5]:i===4?hoodUV(x,y,z):i===2||i===3?sleeveUV(x,y,z):bodyUV(x,y,z,i===0||i===5);
 const seam=i===4?0:.145*(1-smooth(Math.abs(a)/.012))+(i<2 ? .098*(1-smooth(Math.abs(b)/.013)):0);
 const under=.32*(1-smooth(Math.abs(a)/.074))*(1-smooth(Math.abs(z-.014)/.205))*
   smooth((.53-y)/.32)*smooth((y+.46)/.25);
 const rim=.135*(1-smooth(Math.abs(h)/.011));
 const waist=i<2||i===5 ? .19*(1-smooth(Math.abs(band)/.012)):0;
 const cordShadow=z>.14 ? .19*(1-smooth(Math.abs(Math.abs(x-cx)-.034)/.018))*smooth((y-.25)/.031)*smooth((.69-y)/.062):0;
 const occlusion=i===4 ? .32*(1-smooth(d/.054)):0;
 return [x,y,z,nx,ny,nz,d,a,b,...uv,Math.max(.2,1-seam-under-rim-waist-cordShadow-occlusion)];
}
function sew(panel,a,b,steps,roll){
 for(const step of steps){
  const u=roll(...step,0),v=roll(...step,1);
  panel.face(b,a,u);panel.face(b,u,v);a=u;b=v;
 }
}
// Turn the outside over into the lining. Reuse each exact boundary vertex,
// including intersections at side seams, to keep all four mouths continuous.
function turn(panel,a,b,i){
 const cuff=i===2||i===3,hood=i===4;
 function roll(advance,inset,angle,end){
  const v=end?b:a,[x,y,z]=v,s=Math.sign(x);
  const dir=hood?[0,-1,0]:cuff?unit(-s*.109,-1,.19):[0,-1,0];
  const r=hood?unit(-x,0,-.45*(z+.043)):cuff?unit((x-s*.659)*1.35,.19*(z-.13),z-.13):unit(x,0,z-.061);
  const p=r.map((v0,k)=>v[k]+advance*dir[k]-inset*v0);
  const n=unit(...r.map((v0,k)=>Math.cos(angle)*v0+Math.sin(angle)*dir[k]));
  return [...p,...n,0,0,0,v[9],v[10],hood ? .63-.32*smooth(advance/.04):.83];
 }
 const steps=hood?[[.003,-.002,.38],[.006,-.003,.54],[.018,-.004,.31],[.037,-.003,.16]]:
  [[.004,.0005,.4],[.007,.003,1.5],[.006,.006,2.58],[.003,.008,3.05]];
 sew(panel,a,b,steps,roll);
}
function restoreChest(a,b,emit){
 function row(v,t){
  if(t===1)return v;
  const x=mix(cx,v[0],t),y=mix(cy,v[1],t);
  const f=smooth((t-.73)/.27),z=chestZ(x,y)+f*(v[2]-chestZ(v[0],v[1]));
  const e=.0005;
  const n=unit(chestZ(x-e,y)-chestZ(x+e,y),chestZ(x,y-e)-chestZ(x,y+e),2*e);
  return vertex(x,y,z,...n.map((component,k)=>mix(component,v[k+3],f)),1);
 }
 let u=a,v=b;
 for(let k=27;k>=0;k--){
  const r=row(a,k/28),s=row(b,k/28);
  emit([v,u,r]);if(k)emit([v,r,s]);u=r;v=s;
 }
}
// Freestanding woven tape, finished tips and a pair of dark metal eyelets.
// The drawstrings share one material independent of the five print zones.
function makeCords(THREE){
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
  const S=(u,y,z)=>new THREE.Vector3(cx+side*u,y,z);
  const curve=new THREE.CatmullRomCurve3([
   S(.046,.663,.194),S(.041,.655,.215),S(.03,.615,.241),
   S(.027,.575,.26),S(.029,.508,.286),S(.032,.438,.314),
   S(.037,.357,.338),S(.039,.314+side*.004,.346)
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
  const axis=new THREE.Vector3(side*.055,.55,.84).normalize();
  const centre=S(.046,.663,.1985);
  const eye=new THREE.LineCurve3(centre,centre.clone().addScaledVector(axis,.001));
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
 const cords=mesh('MQD_Hoodie_Drawstrings',P,C,I,false);
 cords.add(mesh('MQD_Hoodie_Eyelets_Tips',metalP,metalC,metalI,true));
 return cords;
}
// Route only the measured scan through this build. A different topology
// continues through the normal five-zone partitioner.
export function buildFleecePreview(source,zones,THREE){
 const g=source.geometry,p=g.attributes.position,n=g.attributes.normal,index=g.index?.array;
 if(p.count!==294895||index?.length!==1500000||!n||
    positionFingerprint(p.array)!==2263537647||positionFingerprint(index)!==3670883621)return null;
 const d=outside(p,index),points=new Array(p.count);
 // The inside elbow can turn back across the cut. Move small isolated
 // fragments across the seam according to welded surface connectivity.
 const seam=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)seam[i]=Math.abs(p.getX(i))-armX(p.getX(i),p.getY(i),p.getZ(i));
 const torso=connections(p,index,i=>seam[i]<0,i=>Math.abs(p.getX(i))<.32);
 for(let i=0;i<p.count;i++)if(seam[i]<0&&!torso(i))seam[i]=-seam[i];
 const names=[...hoodiePanelNames,'Waistband'];
 const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 function point(i){
  if(!points[i])points[i]=vertex(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),d[i],seam[i]);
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
  if(tri.some(v=>v[11]<0)){
   const [outer]=split(tri,11);
   for(let j=0;j<outer.length;j++){
    const u=outer[j],v=outer[(j+1)%outer.length];
    if(u[11]===0&&v[11]===0)restoreChest(u,v,finish);
   }
   finish(outer);
  }else if(tri.some(v=>v[10]<0)&&Math.abs(tri[0][0])<.49){
   const [body,band]=split(tri,10);
   for(const part of split(band,8))add(part,5);
   finish(body);
  }else finish(tri);
 }
 const group=new THREE.Group();group.name='MQD_Fleece_Hoodie_Zones';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 panels.forEach((panel,i)=>{
  const mesh=panel.finish();
  if(i<5){group.add(mesh);zones.set(names[i],mesh);}
  else zones.get('Front').add(mesh);
 });
 zones.get('Front').add(makeCords(THREE));
 return group;
}

// Compose ordinary layers directly on the fabric. Special bottom-anchored
// library layers keep their own UVs and ordering when mixed with text.
export function paintFleecePanel(THREE,target,zone,batches,draw,background,anisotropy,overlays){
 const band=target.getObjectByName('MQD_Hoodie_Waistband');
 for(const mesh of [target,band]){
  if(!mesh)continue;
  const mat=mesh.material;
  if(mat.map){mat.map.dispose();mat.map=null;mat.needsUpdate=true;}
  mat.color.set(background);
 }
 for(const [order,batch] of batches.entries()){
  const image=draw(batch);
  const direct=batches.length===1&&!batch.splash;
  if(direct){
   const ctx=image.getContext('2d');ctx.save();ctx.globalCompositeOperation='destination-over';
   ctx.fillStyle=background;ctx.fillRect(0,0,image.width,image.height);ctx.restore();
  }
  const map=new THREE.CanvasTexture(image);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=anisotropy;
  if(zone.includes('Sleeve')||zone==='Hood')map.wrapS=THREE.RepeatWrapping;
  if(direct){
   target.material.map=map;target.material.color.set('#FFFFFF');
   target.material.needsUpdate=true;continue;
  }
  for(const surface of batch.splash&&band?[target,band]:[target]){
   const geometry=surface.geometry.clone();
   if(batch.splash&&zone==='Front'){
    const {position,uv}=geometry.attributes;
    for(let i=0;i<uv.count;i++){
     const hem=hemAt(position.getZ(i))-.007;
     uv.setY(i,saturate((position.getY(i)-hem)/(.747-hem)));
    }
   }
   const layer=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map,vertexColors:true,
    transparent:true,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    roughness:.88,metalness:0}));
   layer.applyMatrix4(surface.matrixWorld);layer.renderOrder=10+order;overlays.add(layer);
  }
 }
}
