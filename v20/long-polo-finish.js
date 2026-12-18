// Preview geometry for long-sleeve-polo.glb. Measurements in mesh-local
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
const polar=(x,z)=>.5+Math.atan2(z,Math.abs(x))/pi;
// Measure from the inner fold of the scanned collar in 7.5 degree steps.
// The neck is offset behind the buttons. A raked cut keeps the rolled rim.
const radii=[.083,.083,.0845,.088,.093,.1,.11,.125,.14,.152,.163,.169,.17,.166,.16,.151,.139,.13,.122,.114,.109,.107,.112,.12,.124];
const neckY=[.8,.8,.8,.8,.8,.8,.8,.8,.8,.801,.801,.8,.79,.779,.765,.749,.73,.72,.71,.699,.694,.702,.724,.737,.744];
const hem=[-.9244,-.9244,-.9242,-.9239,-.9241,-.9246,-.9246,-.9239,-.9233,-.9205,-.9169,-.9172,-.9172,-.917,-.9199,-.9225,-.9234,-.9238,-.9237,-.9237,-.9235,-.9234,-.9238,-.9237,-.9235];
const hemAt=(x,z)=>sample(hem,polar(x,z))+.009;
const wristAt=(x,z)=>-.7952-.00459*(Math.abs(x)-.61)+.28018*(z-.076);
function opening(x,y,z){
 if(y>.585){
  const q=polar(x,z+.074);
  return Math.hypot(x,z+.074)-sample(radii,q)+.31*Math.max(0,y-sample(neckY,q));
 }
 if(y<-.625)return y-(Math.abs(x)>.48?wristAt(x,z):hemAt(x,z));
 return 1;
}
// Follow both points of the turned-down collar and the lower edge of the
// band. The height samples here run in 0.01 model-unit increments along X.
const wing=[.711,.711,.712,.713,.716,.718,.712,.701,.682,.663,.646,.644,.653,.663,.672,.681,.69,.699,.709,.718,.728,.739,.751,.767,.787];
function collarDistance(x,y,z){
 if(y<.59)return y-.715;
 const w=Math.abs(x);
 const front=sample(wing,w/.24);
 const side=mix(.811,.794,smooth((z+.16)/.09));
 const crease=mix(side,front,smooth((z+.093)/.069));
 const inner=.689+.076*smooth((w-.05)/.106);
 const h=mix(crease,Math.min(crease,inner),smooth((.072-z)/.028)*smooth((.108-w)/.036)*smooth((z+.006)/.048));
 return Math.min(y-h,.24-w);
}

function sideZ(x,y){
 return -.042-.054*smooth((y+.5)/.72)-.01*smooth((y-.38)/.3);
}
// The sewn armhole runs outward along the ridge of each upper arm.
// Samples follow the front and rear stitches every .05 vertical units.
const fore=[.401,.403,.409,.418,.434,.449,.465,.48,.495,.51,.532,.555,.565];
const aft=[.401,.403,.406,.419,.437,.455,.475,.492,.511,.526,.543,.561,.57];
function armX(y,z){
 if(y<.1)return .401+.11*Math.max(0,-y);
 const t=(y-.1)/.6;
 return mix(sample(aft,t),sample(fore,t),smooth((z+.17)/.147));
}
// Keep the torso's registered artwork; turn its outer ends around the sides.
// Continue over the shoulder in both Y and Z so the top has usable area.
function bodyUV(x,y,z,front){
 const width=Math.abs(x),sign=front?1:-1,depth=sign*(z-sideZ(x,y));
 const scale=front ? .91099674 : .91099103,offset=front ? .50000363 : .49999695;
 const anchor=.136+.147*smooth((y+.12)/.38);
 const length=Math.max(0,width-anchor);
 const angle=2*Math.atan2(length,.71*Math.max(0,depth))/pi;
 const along=mix(scale*anchor,.494,angle);
 const side=smooth(length/.091)*smooth((.62-y)/.3);
 const planar=scale*width-.096*Math.max(0,width-.264);
 const u=offset+sign*Math.sign(x)*mix(planar,along,side);
 const h=front ? .57843998 : .57814059,b=front ? .53435582 : .53459683;
 const bend=smooth((y-.53)/.127)*smooth((width-.071)/.165);
 const extra=.038*saturate(1-depth/.125)**2;
 let v=b+h*y+bend*(extra-(.172-.11*smooth((width-.26)/.161))*Math.max(0,y-.524));
 if(!front)v-=.011*smooth((y-.71)/.094)*(1-smooth((width-.1)/.116));
 if(y<-.54)v+=(.012-b-h*hemAt(x,z))*smooth((-.54-y)/.32);
 return [u,v];
}
// Horizontal centres sampled at 0.1 intervals from wrist to upper arm.
const axisX=[.607,.601,.601,.586,.586,.576,.569,.555,.554,.54,.528,.522,.511,.503];
const axisZ=[.076,.042,.012,0,-.026,-.051,-.071,-.081,-.082,-.087,-.09,-.097,-.098,-.097];
function sleeveUV(x,y,z){
 const X=Math.abs(x),t=(y+.80)/1.30;
 const dx=X-.354,dy=y-.487;
 const radial=mix(X-sample(axisX,t),X-.445,smooth((y-.39)/.25));
 // At the wrist the cross-section is oval. Turn the print around the
 // narrower axis and keep the repeat on the inside of the forearm.
 const wrist=smooth((-.535-y)/.226);
 const theta=Math.atan2(z-sample(axisZ,t),radial*(1+.43*wrist));
 const u=.5-Math.sign(x)*((theta-(.39-.215*smooth((.20-y)/.46))*Math.sin(theta))/(2*pi)-.018);
 const raised=.87+.52*dy-.124*(dx-.196);
 const base=.785+.619*(y-.378)-.105*(X-.616);
 const top=mix(base,raised,smooth((y-.54)/.17));
 const v=mix(top,.015+(y-wristAt(x,z))*.617,smooth((-.32-y)/.39));
 return [u,v];
}
// Track both folded points as the band widens at the front. Use the
// original angular coordinate and keep the text centre on the rear band.
const bandTop=[.925,.925,.925,.925,.925,.925,.925,.925,.925,.923,.923,.92,.915,.908,.899,.887,.874,.862,.851,.838,.829,.819,.811,.795,.776];
const bandBottom=[.789,.789,.789,.789,.789,.789,.789,.789,.789,.789,.789,.79,.782,.759,.737,.715,.696,.679,.657,.64,.631,.651,.679,.691,.702];
function collarUV(x,y,z){
 const u=.5+Math.atan2(z+.08,x)/(2*pi);
 const t=polar(x,z+.074),low=sample(bandBottom,t),high=sample(bandTop,t);
 const normal=(y-low)/(high-low);
 const back=.5+(y+.4*z-.7975)/.151;
 return [u,saturate(mix(back,normal,smooth((t-.14)/.31)))];
}

// A cut around each mouth also leaves a loose disk inside the closed scan.
// Join coincident vertices across the GLB's UV seams, then keep just the
// faces reachable from the fabric between the collar and hem.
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
 const reachable=connections(p,index,i=>d[i]>=0,i=>d[i]===1);
 for(let i=0;i<p.count;i++)if(d[i]>0&&!reachable(i))d[i]=-d[i];
 return d;
}

// Fabric inside the folded band must not become a detached patch of
// torso colour. Follow paths to the body on the open surface only.
function bandField(p,index,d){
 const field=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)field[i]=collarDistance(p.getX(i),p.getY(i),p.getZ(i));
 const body=connections(p,index,i=>field[i]<0&&d[i]>=0,i=>p.getY(i)<.6);
 for(let i=0;i<p.count;i++)if(field[i]<0&&p.getY(i)>.6&&!body(i))field[i]=-field[i];
 return field;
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
  if(x<.319||x>.568||y<.075||y>.595||Math.abs(z+.09)<.036)continue;
  const fade=smooth((x-.319)/.065)*smooth((.568-x)/.066)*smooth((y-.075)/.095)*
    smooth((.595-y)/.093)*smooth((Math.abs(z+.09)-.036)/.076);
  if(fade<.001)continue;
  const key=p[3*i]+','+y+','+z;
  if(!ids.has(key)){
   const node={u:0,v:0,du:0,dv:0,scale:0,fade,near:[]};
   nodes.push(node);ids.set(key,node);
  }
  at[i]=ids.get(key);
 }
 const horizontal=sleeve ? .78 : .8,vertical=sleeve ? .66 : .59;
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
  if(!collar)unfoldArmholes(P,UV,I,sleeve);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(C),3,true));
  g.setIndex(I);g.computeBoundingBox();g.computeBoundingSphere();
  const material=new THREE.MeshStandardMaterial({roughness:.88,metalness:0,vertexColors:true,side:THREE.FrontSide});
  const mesh=new THREE.Mesh(g,material);mesh.name='MQD_'+zone.replace(/ /g,'_');
  mesh.userData.longPoloSurface=true;
  if(collar){mesh.material.side=THREE.DoubleSide;return mesh;}
  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#53535a',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
  return mesh;
 }
 return {face,finish};
}

function cloth(v,i){
 const [x,y,z,nx,ny,nz,d,a,b]=v;
 const uv=i===4?collarUV(x,y,z):i>=2?sleeveUV(x,y,z):bodyUV(x,y,z,i===0);
 const seam=i===4?0:.115*(1-smooth(Math.abs(a)/.01))+(i<2 ? .085*(1-smooth(Math.abs(b)/.009)):0);
 const shade=.30*(1-smooth(Math.abs(y-.18)/.27))*(1-smooth(Math.abs(Math.abs(x)-.42)/.09))*(1-smooth(Math.abs(z+.09)/.193));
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
  const dir=cuff?unit(-s*.00459,-1,.28018):[0,-1,0];
  const r=cuff?unit((x-s*.607)*1.67,.27*(z-.076),z-.076):unit(x,0,z);
  const p=r.map((v0,k)=>v[k]+advance*dir[k]-inset*v0);
  const n=r.map((v0,k)=>Math.cos(angle)*v0+Math.sin(angle)*dir[k]);
  return [...p,...n,0,0,0,v[9],v[10],.87];
 }
 const steps=[[.004,.0005,.4],[.006,.002,1.45],[.005,.004,2.58],[.002,.005,3.02]];
 sew(panel,a,b,steps.map(step=>[roll(a,...step),roll(b,...step)]));
}

function finishNeck(liner,a,b){
 // Keep the points and folded wings of the scanned polo. Roll only the
 // inside of the band down into the opening, with no print on the lining.
 function down(v,inset,drop,light){
  const [x,y,z]=v,[c,,s]=unit(x,0,z+.074);
  return [x-inset*c,y-drop,z-inset*s,-c,.12,-s,0,0,0,v[9],v[10],light];
 }
 const steps=[[.0025,.001,1],[.004,.003,.93],[.004,.016,.76],[.003,.035,.59]];
 sew(liner,a,b,steps.map(row=>[down(a,...row),down(b,...row)]));
}
// Three shallow graphite buttons at the centres and pitches of the actual
// moulded placket. Keep the artwork on the cloth behind the buttons.
function placketButtons(THREE){
 const P=[],C=[],I=[];
 const seats=[[-.001,.742,.089,.04,.0215],[-.002,.624,.115,.435,.022],[-.002,.512,.165,.385,.022]];
 for(const [x,y,z,pitch,r] of seats){
  const [,s,c]=unit(0,pitch,1);
  function vertex(u,v,w,value){
   P.push(x+r*u,y+r*v*c+w*s,z-r*v*s+w*c);
   C.push(value*.90,value*.96,value);return P.length/3-1;
  }
  function disk(x0,y0,steps,count){
   let last=vertex(x0,y0,steps[0][1],steps[0][2]);
   for(const [radius,height,value] of steps){
    const at=P.length/3;
    for(let j=0;j<count;j++){
     const a=2*pi*j/count;
     vertex(x0+radius*Math.cos(a),y0+radius*Math.sin(a),height,value);
     const k=(j+1)%count;
     if(at-last===1)I.push(last,at+j,at+k);
     else I.push(last+j,at+j,at+k,last+j,at+k,last+k);
    }
    last=at;
   }
  }
  disk(0,0,[[.58,.0025,.046],[.71,.0026,.054],[.8,.0036,.085],
   [.9,.00375,.104],[.98,.003,.064],[1,.001,.03],[.95,-.006,.016]],48);
  for(const a of [-.21,.21]){
   for(const b of [-.21,.21])disk(a,b,[[.095,.00256,.003],[.13,.00273,.013]],16);
   const j=vertex(-.23,a-.048,.00279,.078);
   vertex(.23,a-.048,.00279,.078);vertex(.23,a+.048,.00279,.085);vertex(-.23,a+.048,.00279,.085);
   I.push(j,j+1,j+2,j,j+2,j+3);
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
 g.setIndex(I);g.computeVertexNormals();
 const buttons=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.46}));
 buttons.name='MQD_LongPolo_Buttons';
 return buttons;
}

// Use only the measured long-sleeve polo scan. Preserve the existing generic
// partitioner for a different model revision.
export function buildLongPoloPreview(source,zones,interiors,THREE){
 const g=source.geometry,p=g.attributes.position,n=g.attributes.normal,index=g.index?.array;
 if(p.count!==298697||index?.length!==1500000||!n||
    positionFingerprint(p.array)!==59162483||positionFingerprint(index)!==1887791789)return null;
 const d=outside(p,index),band=bandField(p,index,d),points=new Array(p.count);
 const names=['Front','Back','Left Sleeve','Right Sleeve','Collar'];
 const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 const liner=fabric('Collar',THREE);
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   points[i]=[x,y,z,n.getX(i),n.getY(i),n.getZ(i),d[i],Math.abs(x)-armX(y,z),z-sideZ(x,y),band[i]];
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
   if(i===4)finishNeck(liner,a,b);
   else turn(panel,a,b,i>=2);
  }
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2];
  if(d[a]<0&&d[b]<0&&d[c]<0)continue;
  const tri=[point(a),point(b),point(c)];
  const [front,back]=split(tri,8);
  for(let i=0;i<2;i++){
   let half=i===0?front:back;
   if(!half.length)continue;
   if(half.some(v=>v[9]>=0)){
    const [band,rest]=split(half,9);add(band,4);
    half=rest;if(!half.length)continue;
   }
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
 inner.name='MQD_LongPolo_Collar_Lining';
 inner.userData.neutralNeckInterior=true;
 inner.add(placketButtons(THREE));
 group.add(inner);interiors.set('Collar',inner);
 return group;
}
