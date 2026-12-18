// Short-sleeve polo preview, measured on the original indexed scan.
// Only a matching model uses this fit. Never modify the input GLB or layers.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {isPoloCollarFace,POLO_FACE_COUNT} from './polo-collar-mask.js';
const pi=Math.PI;
const saturate=t=>Math.min(1,Math.max(0,t));
const smooth=t=>{t=saturate(t);return t*t*(3-2*t);};
const mix=(a,b,f)=>a+(b-a)*f;
const unit=(x,y,z)=>{const k=1/(Math.hypot(x,y,z)||1);return [x*k,y*k,z*k];};

// A draped hem and an asymmetric folded collar need curved cuts. Interpolate
// measurements from back to front every 7.5 degrees in mesh-local units.
function sample(profile,t){
 const s=saturate(t)*(profile.length-1),i=Math.floor(s),u=s-i;
 const at=k=>profile[Math.max(0,Math.min(k,profile.length-1))];
 const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
 return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
}
const polar=(x,z)=>.5+Math.atan2(z,Math.abs(x))/pi;
const neckRadius=[.137,.138,.14,.144,.147,.1535,.161,.1665,.1725,.173,.175,.176,.174,.171,.165,.159,.1545,.1475,.142,.138,.133,.122,.115,.112,.111];
const rightHem=[-.8336,-.8332,-.8391,-.8494,-.8543,-.8558,-.8554,-.8541,-.8537,-.8533,-.8537,-.8545,-.8547,-.8552,-.8554,-.8548,-.8541,-.8539,-.8536,-.8541,-.8555,-.8567,-.8565,-.8545,-.8506];
const leftHem=[-.8336,-.8382,-.8483,-.8535,-.8538,-.8532,-.8527,-.8525,-.8528,-.853,-.8537,-.8545,-.855,-.8553,-.8552,-.8547,-.8552,-.8549,-.8551,-.8537,-.8474,-.8442,-.8453,-.8471,-.8506];
const cuff=[.079,.082,.085,.089,.093,.098,.104,.11,.116,.122,.129,.136,.144,.151,.158,.164,.17,.176,.183];
const cuffAt=x=>.010+sample(cuff,(Math.abs(x)-.415)/.27);
const hemAt=(x,z)=>sample(x>0?leftHem:rightHem,polar(x,z))+.009;
function opening(x,y,z){
 if(y>.60)return Math.hypot(x,z+.01)-sample(neckRadius,polar(x,z+.01));
 if(y<-.63)return y-hemAt(x,z);
 if(y<.27&&Math.abs(x)>.375){
  // The inside end of each sleeve merges into the body in the source.
  const inside=.409+.012*((z+.03)/.12)**2;
  return Math.max(inside-Math.abs(x),y-cuffAt(x),.055-y);
 }
 return 1;
}
function sideZ(x,y){
 return -.024-.018*smooth((y-.41)/.32)*smooth((.45-Math.abs(x))/.19);
}
function armX(y,z){
 const shoulder=.402-.073*smooth((y-.475)/.265);
 const fold=.405+.056*smooth((y-.22)/.25);
 const rise=.12+.055*smooth((y-.18)/.27);
 const crease=.409-.007*smooth((z+.08)/.1)+.62*(Math.abs(z+.031)-rise);
 const blend=smooth((y-.16)/.135)*smooth((.586-y)/.10);
 return mix(shoulder,Math.min(fold,crease),blend);
}

// Preserve the planar artwork anchors for the chest and back. Continue
// around each side by angle and across the shoulder tops by cloth distance.
function bodyUV(x,y,z,front){
 const width=Math.abs(x),sign=front?1:-1,depth=sign*(z-sideZ(x,y));
 const scale=front?1.15855453:1.15837145,offset=front ? .499968 : .49997043;
 const anchor=.137+.094*smooth((y+.03)/.23);
 const length=Math.max(0,width-anchor);
 const angle=2*Math.atan2(length,.71*Math.max(0,depth))/pi;
 const along=mix(scale*anchor,.494,angle);
 const side=smooth(length/.072)*smooth((.617-y)/.29);
 const u=offset+sign*Math.sign(x)*mix(scale*width,along,side);
 const h=front ? .58348126 : .60205074,b=front ? .49986363 : .51522058;
 const base=b+h*y;
 // A quadratic continuation turns the vertical grain over the crest.
 // Its derivative joins the chest projection smoothly at the shoulder.
 const bend=smooth(front ? (width-.145)/.076 : (width-.06)/.15)*smooth(front ? (y-.46)/.185 : (y-.525)/.032);
 const rise=front ? .042 : .047;
 const extra=rise*saturate(1-depth/(front ? .134 : .155))**2;
 const ease=front ? .16*Math.max(0,y-.74) : .175*Math.max(0,y-.525);
 let v=base+bend*(extra-ease);
 if(front)v+=.019*smooth((y-.46)/.25)*smooth((.20-width)/.115);
 if(y<-.50)v+=(.01-b-h*hemAt(x,z))*smooth((-.50-y)/.325);
 return [u,v];
}
function sleeveUV(x,y,z){
 const X=Math.abs(x),sign=Math.sign(x);
 // The cylinder passes inside the armhole. Turn it toward the shoulder
 // instead of projecting all angles onto one point at the crown.
 const dx=X-.32,dy=y-.513;
 const radial=mix(X-(.535-.125*(y-.145)),Math.hypot(dx,dy)-.045,smooth((y-.405)/.18));
 const theta=Math.atan2(z+.03,radial);
 const u=.5-sign*(theta/(2*pi)+.022);
 const tilt=.25*(X-.32839)+.43*(.72879-y);
 const base=1-tilt/.368;
 const hem=1-(.25*(X-.32839)+.43*(.72879-cuffAt(x)))/.368;
 const v=base+(.019-hem)*smooth((.416-y)/.21);
 return [u,v];
}
function collarUV(x,y,z){
 const u=.5+Math.atan2(-x,-(z+.01))/(2*pi);
 return [u,(y-.663)/.196];
}

// The original collar face mask has small enclosed islands of the shirt
// colour. Weld UV duplicates for connectivity only. Flood from the body
// without crossing the folded collar and give the isolated islands to it.
function connections(p,index,include,anchor,permit){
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
  if(permit&&!permit(k/3))continue;
  join(a,b);join(b,c);join(c,a);
 }
 return i=>parent[i]!==-1&&root(i)===n;
}
function fittedCollar(p,index){
 const mask=new Uint8Array(POLO_FACE_COUNT);
 for(let i=0;i<mask.length;i++)mask[i]=Number(isPoloCollarFace(i));
 const onBody=connections(p,index,()=>true,i=>p.getY(i)<.64,i=>!mask[i]);
 for(let i=0;i<mask.length;i++)if(!onBody(index[i*3]))mask[i]=1;
 // Convert the cleaned face mask into a continuous distance on the scan.
 // Average only neighbours on the fabric so the two sides of a fold stay
 // independent. The 50% contour can cross triangles instead of following
 // the sawtooth pattern made by the original whole-face selection.
 const weld=new Map(),v=new Int32Array(p.count),field=[],edges=[];
 for(let i=0;i<p.count;i++)if(p.getY(i)>.63){
  const key=p.getX(i)+','+p.getY(i)+','+p.getZ(i);
  if(!weld.has(key))weld.set(key,weld.size+1);
  v[i]=weld.get(key);
 }
 const size=weld.size+1,weight=new Float64Array(size);
 for(let i=0;i<size;i++)field.push(0);
 for(let k=0;k<index.length;k+=3){
  if(!v[index[k]])continue;
  for(let h=0;h<3;h++){
   const a=v[index[k+h]],b=v[index[k+(h+1)%3]];
   edges.push(a,b);field[a]+=mask[k/3];weight[a]++;
  }
 }
 for(let i=1;i<size;i++)field[i]/=weight[i]||1;
 const sum=new Float64Array(size);
 for(let step=0;step<5;step++){
  sum.fill(0);
  for(let i=0;i<edges.length;i+=2)sum[edges[i]]+=field[edges[i+1]];
  for(let i=1;i<size;i++)field[i]=mix(field[i],sum[i]/(weight[i]||1),.68);
 }
 return i=>v[i]?field[v[i]]-.49:-.49;
}
function outside(p,index){
 const d=new Float64Array(p.count);
 for(let i=0;i<p.count;i++)d[i]=opening(p.getX(i),p.getY(i),p.getZ(i));
 const reachable=connections(p,index,i=>d[i]>=0,i=>d[i]===1);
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
  if(x<.28||x>.55||y<.075||y>.676||Math.abs(z+.03)<.036)continue;
  const fade=smooth((x-.28)/.075)*smooth((.55-x)/.088)*smooth((y-.075)/.095)*
    smooth((.676-y)/.105)*smooth((Math.abs(z+.03)-.036)/.076);
  if(fade<.001)continue;
  const key=p[3*i]+','+y+','+z;
  if(!ids.has(key)){
   const node={u:0,v:0,du:0,dv:0,scale:0,fade,near:[]};
   nodes.push(node);ids.set(key,node);
  }
  at[i]=ids.get(key);
 }
 const horizontal=sleeve?1.03:.86,vertical=sleeve?1.29:.61;
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2];
  if(!at[a]&&!at[b]&&!at[c])continue;
  const x=p[b*3]-p[a*3],y=p[b*3+1]-p[a*3+1],z=p[b*3+2]-p[a*3+2];
  const X=p[c*3]-p[a*3],Y=p[c*3+1]-p[a*3+1],Z=p[c*3+2]-p[a*3+2];
  const [nx,ny,nz]=unit(y*Z-z*Y,z*X-x*Z,x*Y-y*X);
  const tilt=sleeve?-.39*Math.sign(p[3*a]):0;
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
  mesh.userData.shortPoloSurface=true;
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
  const dir=cuff?unit(s*.4,-1,0):[0,-1,0];
  const r=cuff?unit((x-s*.535),.4*(Math.abs(x)-.535),z+.03):unit(x,0,z);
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
  const [x,y,z]=v,[c,,s]=unit(x,0,z+.01);
  return [x-inset*c,y-drop,z-inset*s,-c,.12,-s,0,0,0,v[9],v[10],light];
 }
 const steps=[[.0025,.001,1],[.004,.003,.93],[.004,.016,.76],[.003,.035,.59]];
 sew(liner,a,b,steps.map(row=>[down(a,...row),down(b,...row)]));
}
// Three shallow graphite buttons at the centres and pitches of the actual
// moulded placket. Keep the artwork on the cloth behind the buttons.
function placketButtons(THREE){
 const P=[],C=[],I=[];
 const seats=[[-.004,.726,.131,.19,.0121],[-.002,.606,.1825,.44,.014],[-.002,.4825,.2335,.323,.014]];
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
 buttons.name='MQD_ShortPolo_Buttons';
 return buttons;
}

// Use only the measured short-sleeve polo scan. Preserve the existing generic
// partitioner for a different model revision.
export function buildShortPoloPreview(source,zones,interiors,THREE){
 const g=source.geometry,p=g.attributes.position,n=g.attributes.normal,index=g.index?.array;
 if(p.count!==287560||index?.length!==1500000||!n||
    positionFingerprint(p.array)!==1878923261||positionFingerprint(index)!==67562381)return null;
 const d=outside(p,index),collar=fittedCollar(p,index),points=new Array(p.count);
 const names=['Front','Back','Left Sleeve','Right Sleeve','Collar'];
 const panels=names.map(name=>fabric(name,THREE)),cache=names.map(()=>new Map());
 const liner=fabric('Collar',THREE);
 function point(i){
  if(!points[i]){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   // The scanned top button is a tall solid stud. Give its graphite
   // face a low seat on the folded band, clear of the inner neckline.
   const inset=y>.706&&Math.abs(x)<.026&&z>.12
      ? .61*Math.max(0,z-.122+(y-.728)*.16)*smooth((y-.706)/.013) : 0;
   points[i]=[x,y,z-inset,n.getX(i),n.getY(i),n.getZ(i),d[i],Math.abs(x)-armX(y,z),z-sideZ(x,y),collar(i)];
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
 inner.name='MQD_ShortPolo_Collar_Lining';
 inner.userData.neutralNeckInterior=true;
 inner.add(placketButtons(THREE));
 group.add(inner);interiors.set('Collar',inner);
 return group;
}

// Only the bottom opaque, full-bleed layer belongs at the back hem.
// Keep the existing vertical registration for logos and cropped artwork.
export function poloBackBase(layers,aspect,opaque){
 const base=layers.find(layer=>layer.visible!==false);
 if(!base||base.type!=='image'||!base.image||base.rotation||base.teamLogo||
    (base.opacity!=null&&base.opacity<1)||Object.values(base.crop||{}).some(Number))return null;
 const bounds=base.libraryContentBounds;
 if(bounds&&(bounds.left||bounds.top||bounds.right!==1||bounds.bottom!==1))return null;
 const {image}=base,ratio=(image.naturalWidth||image.width)/(image.naturalHeight||image.height)/aspect;
 const scale=base.scale||1;
 if(Math.max(1,ratio)*scale>=1+Math.abs(base.x||0)/100&&
    Math.max(1,1/ratio)*scale>=1+Math.abs(base.y||0)/100&&opaque(image))return base;
 return null;
}
