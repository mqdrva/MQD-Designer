// Preview only. Trace the outside fabric of the calibrated sweatpants scan.
// The original split is retained for the editor silhouettes and print files.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {sweatUv} from './sweat-pants-panels.js';

const center=0, rise=.336, inner=-.008, steps=112;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
function smooth(t){t=clamp(t);return t*t*(3-2*t);}
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const axis=(x,z)=>Math.hypot(x,z)||1;
function rows(){
 const h=[];
 function add(a,b,n){for(let i=0;i<n;i++)h.push(mix(a,b,i/n));}
 add(-.918,-.85,17);add(-.85,-.784,28);add(-.784,.295,190);
 add(.295,rise,12);h.push(rise);
 add(.339,.388,16);add(.388,.79,88);add(.79,.903,49);h.push(.903);
 return h;
}

// The old UV islands duplicate some vertices. Interpolate every cut edge
// low to high to join them again, then retain the largest fabric loops.
function sections(position,index,levels){
 const raw=position.array,H=new Float64Array(position.count);
 const next=new Uint16Array(position.count);
 const bins=levels.map(()=>[]);
 for(let i=0;i<position.count;i++){
  const h=H[i]=raw[i*3+1];
  let l=0,r=levels.length;
  while(l<r){const m=(l+r)>>1;if(levels[m]<h)l=m+1;else r=m;}
  next[i]=l;
 }
 const ids=index.array;
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2];
  const n=Math.max(next[a],next[b],next[c]);
  for(let j=Math.min(next[a],next[b],next[c]);j<n;j++)bins[j].push(i);
 }
 return bins.map((triangles,j)=>{
  const h=levels[j],links=new Map();
  function cut(a,b){
   if(H[a]>H[b]){const tmp=a;a=b;b=tmp;}
   const f=(h-H[a])/(H[b]-H[a]);
   const x=mix(raw[3*a],raw[3*b],f),z=mix(raw[3*a+2],raw[3*b+2],f);
   const key=x+','+z;
   let v=links.get(key);
   if(!v){v={p:[x,z],a:null,b:null,used:false};links.set(key,v);}
   return v;
  }
  for(const i of triangles){
   const a=ids[i],b=ids[i+1],c=ids[i+2];
   const ab=(H[a]>h)!==(H[b]>h),bc=(H[b]>h)!==(H[c]>h);
   const v=ab?cut(a,b):cut(c,a),w=bc?cut(b,c):cut(c,a);
   if(v.a)v.b=w;else v.a=w;
   if(w.a)w.b=v;else w.a=v;
  }
  const contours=[];
  for(const start of links.values()){
   if(start.used)continue;
   const ring=[];let cur=start,prev=null,area=0;
   do{
    if(!cur||cur.used)throw Error('Invalid sweatpants contour at '+h);
    cur.used=true;ring.push(cur.p);
    const q=cur.a===prev?cur.b:cur.a;
    if(!q)throw Error('Incomplete sweatpants contour at '+h);
    area+=cur.p[0]*q.p[1]-cur.p[1]*q.p[0];
    prev=cur;cur=q;
   }while(cur!==start);
   if(Math.abs(area)>.01)contours.push({ring:area>0?ring:ring.reverse(),area:Math.abs(area)});
  }
  const count=h<=rise?2:1;
  const rings=contours.sort((a,b)=>b.area-a.area).slice(0,count).map(c=>c.ring);
  if(rings.length!==count)throw Error('Unexpected sweatpants section at '+h);
  return rings.sort((a,b)=>a[0][0]-b[0][0]);
 });
}
function intersection(ring,coordinate,value,direction){
 let best=-Infinity,result;
 for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length];
  if((a[coordinate]<value)===(b[coordinate]<value))continue;
  const t=(value-a[coordinate])/(b[coordinate]-a[coordinate]);
  const p=blend(a,b,t),score=direction*p[1-coordinate];
  p[coordinate]=value;
  if(score>best){best=score;result={p,i};}
 }
 return result;
}

// The calves sit behind the knees. A fixed plane puts most of each
// lower leg on the back panel and stretches the front along the pockets.
function sideDepth(h){
 return .009-.02*smooth((.855-h)/.27)-.013*smooth((.39-h)/.27)
  -.008*smooth((.821-h)/.139)*smooth((h-.428)/.161)
  -.043*smooth((-.13-h)/.29)+.016*smooth((-.61-h)/.23);
}
function quarter(rings,h,s,f){
 const leg=h<=rise,ring=rings[leg&&s>0?1:0],side=sideDepth(h);
 const a=leg?intersection(ring,1,mix(inner,side,smooth((rise-h)/.105)),-s):intersection(ring,0,center,f);
 const b=intersection(ring,1,side,s);
 const dir=-s*f,n=ring.length,points=[a.p];
 if(h===rise)points[0]=[center,inner];
 for(let k=a.i;k!==b.i;k=(k+dir+n)%n)points.push(ring[(k+(dir>0?1:0))%n]);
 points.push(b.p);
 // Round the rectangular ridge at the rise. Reconstruct the short
 // strip of elastic obscured by the two fused cord roots.
 if(h>.363){
  const band=f>0?smooth((h-.806)/.017):0;
  const radius=mix(.079,.099,band);
  let k=1;
  while(s*points[k][0]<radius)k++;
  const last=points[k],amt=smooth((h-.363)/.086);
  const z0=points[0][1];
  for(let i=0;i<k;i++){
   const t=i/k;
   points[i]=blend(points[i],[last[0]*t,mix(z0,last[1],smooth(t))],amt);
  }
 }
 const arc=[0];
 for(let i=1;i<points.length;i++)arc.push(arc[i-1]+dist(points[i-1],points[i]));
 const length=arc[arc.length-1],line=[points[0]];
 for(let i=1,k=1;i<steps;i++){
  const d=length*i/steps;
  while(arc[k]<d)k++;
  line.push(blend(points[k-1],points[k],(d-arc[k-1])/(arc[k]-arc[k-1])));
 }
 line.push(b.p);
 return line;
}

// In the original flat template the front and back can have different
// widths at the same height. Measure each footprint before rewrapping it.
function footprint(rings,h,s,f,bounds){
 const leg=h<=rise,ring=rings[leg&&s>0?1:0];
 const seam=(bounds.min.z+bounds.max.z)/2;
 let lo=leg?Infinity:0,hi=0;
 for(let i=0;i<ring.length;i++){
  const [x,z]=ring[i],b=ring[(i+1)%ring.length];
  if(s*x>=0&&f*(z-seam)>=0){lo=Math.min(lo,s*x);hi=Math.max(hi,s*x);}
  if((z>=seam)!==(b[1]>=seam)){
   const a=s*mix(x,b[0],(seam-z)/(b[1]-z));
   if(a>=0){lo=Math.min(lo,a);hi=Math.max(hi,a);}
  }
 }
 return [leg&&h!==rise?lo+.0025:0,hi-.0025];
}
function grain(line,h,limits){
 const [lo,hi]=limits;
 const weight=smooth((h-.155)/.286)*smooth((.798-h)/.268);
 // Keep the drops on the flatter part of each shin and the center of
 // the waist close to scale. Ease the difference into the side turns.
 const waist=.063*smooth((h-.539)/.215);
 const shin=.029*smooth((-.16-h)/.171)*smooth((h+.831)/.177);
 const arc=t=>mix(lo,hi,t+waist*Math.sin(Math.PI*t)-shin*Math.sin(2*Math.PI*t));
 if(!weight)return arc;
 // Follow the contour, keeping the center of each thigh registered to
 // its physical position. Give the curved margins more ease than the logo.
 const pivot=.171;
 let j=1;
 while(Math.abs(line[j][0])<pivot)j++;
 const a=Math.abs(line[j-1][0]),b=Math.abs(line[j][0]);
 const anchor=(j-1+(pivot-a)/(b-a))/steps;
 let length=0;
 for(let i=1;i<=steps;i++)length+=dist(line[i-1],line[i]);
 const l=(pivot-lo)/(anchor*length),r=(hi-pivot)/((1-anchor)*length);
 const gain=Math.min(.927,1.48*l,1.48*r);
 return t=>{
  const q=t<anchor?(anchor-t)/anchor:(t-anchor)/(1-anchor);
  const scale=mix(gain,t<anchor?l:r,q*q*(3-2*q));
  return mix(arc(t),pivot+(t-anchor)*length*scale,weight);
 };
}
function shade(x,h,t,f){
 const d=Math.abs(x);
 const pocket=smooth((h-.445)/.055)*smooth((.793-h)/.076);
 const seam=(.112+.26*pocket)*Math.exp(-(((1-t)/.01)**2))+.067*Math.exp(-((t/.009)**2));
 const elastic=.15*Math.exp(-(((h-.816)/.0032)**2))+.08*Math.exp(-(((h-.866)/.0024)**2));
 const innerShade=.23*smooth((.072-d)/.065)*smooth((.47-h)/.16);
 const cord=f>0 ? .28*Math.exp(-(((d-.068)/.009)**2))*smooth((h-.61)/.021)*smooth((.848-h)/.018):0;
 const cuff=.12*Math.exp(-(((h+.839)/.0035)**2));
 const rib=.032*(1-Math.cos(2*Math.PI*23*t))*smooth((-.836-h)/.013);
 return Math.max(.42,1-seam-elastic-innerShade-cord-cuff-rib);
}
function strip(curves,levels,s,f,bounds){
 const raw=curves.map((rings,r)=>quarter(rings,levels[r],s,f));
 // Where one contour forks into two, its arc length changes rapidly.
 // Keep corresponding columns at the same distance from the outseam.
 const span=raw.map(line=>{
  let d=0;
  for(let i=1;i<=steps;i++)d+=dist(line[i-1],line[i]);
  return d;
 });
 const lines=raw.map((line,r)=>{
  const h=levels[r],around=1-smooth((Math.abs(h-rise)-.025)/.076);
  if(!around)return line;
  let weights=0,weighted=0;
  for(let j=1;j<levels.length;j++){
   const gap=levels[j]-levels[j-1];
   const d=h-(levels[j]+levels[j-1])/2;
   const weight=gap*Math.exp(-((d/.026)**2));
   weights+=weight;weighted+=weight*(span[j]+span[j-1])/2;
  }
  const diff=around*(1-weighted/(weights*span[r]));
  return line.map((p,i)=>{
   if(i===steps||!i)return p;
   const t=i/steps,idx=i+diff*(steps-i)*smooth(t/.259),a=Math.floor(idx);
   return blend(line[a],line[a+1],idx-a);
  });
 });
 // Relax small scan ripples without washing out the elastic gathers.
 for(let pass=0;pass<4;pass++){
  const smoothed=lines.map((line,r)=>line.map((p,i)=>{
   let v=p;
   if(i&&i<steps)v=blend(p,blend(line[i-1],line[i+1],.5),.46);
   if(r&&r+1<levels.length&&i&&i<steps){
    const h=levels[r],w=(h-levels[r-1])/(levels[r+1]-levels[r-1]);
    const amount=(h>.76 ? .32 : .47)*smooth(Math.min(i,steps-i)/5);
    v=blend(v,blend(lines[r-1][i],lines[r+1][i],w),amount);
   }
   return v;
  }));
  for(let r=0;r<lines.length;r++)lines[r]=smoothed[r];
 }
 const output=[];
 const limits=curves.map((rings,r)=>footprint(rings,levels[r],s,f,bounds));
 // Sample the original projection at the mapped height. Ease abrupt
 // changes in the projected edge around gathered ankles towards the
 // inside of the cut piece so we never drag a stripe over a fold.
 function atHeight(y){
  let lo=0,hi=y>.893 ? .277-.42*(y-.893) : Infinity;
  for(let i=0;i<levels.length;i++){
   const d=Math.abs(levels[i]-Math.max(levels[0],y));
   if(d>.066)continue;
   const slack=.55*Math.max(0,d-.003);
   if(y<.32)lo=Math.max(lo,limits[i][0]-slack);
   hi=Math.min(hi,limits[i][1]+slack);
  }
  if(y>=.32&&y<rise)lo=(rise-y)*.32+.002;
  return [lo,hi-.002*smooth((-.91-y)/.012)];
 }
 function row(r,h,fold=0,arc=0,brightness=1){
  const line=lines[r],bottom=h<0;
  // Allow extra length where the curved calf and hip would spread
  // round details horizontally. Pin the waistband, logos, knee and cuff.
  const y=-.107*(h-.506)*smooth((h-.332)/.116)*smooth((.923-h)/.254)
   -.023*Math.sin((h+.435)*8.18)*smooth((h+.86)/.09)*smooth((.003-h)/.095)
   +(fold?(bottom?-.928:.925):h)+(bottom?-1:1)*.00165*arc
   +.009*smooth((-.86-h)/.069)-.011*smooth((h-.86)/.065);
  const map=grain(line,h,atHeight(y));
  output.push(line.map(([x,z],i)=>{
   const t=i/steps;
   const uv=sweatUv(f>0?'Front':'Back',s*map(t),y,bounds);
   // The turned edges leave a real opening and a narrow inner return.
   const dx=x-(bottom?s*.17:0),dz=z-(bottom?-.051:.01);
   const rib=.00035*Math.cos(2*Math.PI*23*t)*smooth((-.836-h)/.013);
   const taper=.005*smooth((h-.903)/.026);
   const offset=(rib-fold-taper)/axis(dx,dz);
   x+=dx*offset;z+=dz*offset;
   return [x,h,z,...uv,brightness*shade(x,h,t,f)];
  }));
 }
 const lip=[[.00026,.0013,.38,.97],[.001,.0024,.83,.91],[.0022,.003,1.5,.84],
  [.0033,.0028,2.06,.79],[.0044,.00165,2.67,.7],[.0047,-.0009,3.11,.55]];
 for(const [inset,off,angle,light] of lip.slice().reverse())row(0,-.928-off,inset,angle,light);
 row(0,-.928);row(0,-.923);
 for(let r=0;r<levels.length;r++)row(r,levels[r]);
 const last=lines.length-1;
 for(let i=1;i<=6;i++)row(last,mix(.903,.925,i/6));
 for(const [inset,off,angle,light] of lip)row(last,.925+off,inset,angle,light);
 return output;
}
function cloth(THREE,outlines,limits,bounds){
 const panels=[],directions=new Map();
 let width;
 for(const f of [1,-1]){
  const p=[],uv=[],c=[],index=[];
  for(const s of [-1,1]){
   const grid=strip(outlines,limits,s,f,bounds);
   width=grid[0].length;
   for(let r=0;r<grid.length;r++)for(let i=0;i<width;i++){
    const [x,y,z,u,v,light]=grid[r][i];
    const id=p.length/3;
    p.push(x,y,z);uv.push(u,v);
    const k=Math.round(255*light);c.push(k,k,k);
    if(i&&r){
     const a=id-width-1,b=a+1,d=id-1;
     if(s===f)index.push(a,b,id,a,id,d);
     else index.push(a,id,b,a,d,id);
    }
   }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(c),3,true));
  g.setIndex(index);g.computeVertexNormals();
  // Weld normals at panel boundaries, leaving artwork coordinates distinct.
  const {position,normal}=g.attributes;
  for(let i=0;i<position.count;i++)if(i%width===0||i%width===width-1){
   const key=position.getX(i)+','+position.getY(i)+','+position.getZ(i);
   if(!directions.has(key))directions.set(key,[]);
   directions.get(key).push([normal,i]);
  }
  // A matte fabric avoids the bright specular stripe along the back fold.
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.FrontSide});
  const m=new THREE.Mesh(g,mat);
  const lining=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshLambertMaterial({color:'#222735',side:THREE.BackSide,vertexColors:true}));
  // Depth-test the lining against folds seen through the openings.
  // A small slope bias keeps edge-on triangles behind the print.
  lining.material.depthFunc=THREE.LessDepth;
  lining.material.polygonOffset=true;
  lining.material.polygonOffsetFactor=1;lining.material.polygonOffsetUnits=4;
  m.name='Sweat_Pants_'+(f>0?'Front':'Back');lining.name=m.name+'_Lining';
  m.add(lining);panels.push(m);
 }
 for(const list of directions.values()){
  const n=new THREE.Vector3();
  for(const [normal,i] of list)n.add(new THREE.Vector3().fromBufferAttribute(normal,i));
  n.normalize();
  for(const [normal,i] of list)normal.setXYZ(i,n.x,n.y,n.z);
 }
 // At grazing angles a coincident dark backing can show through the
 // print. Inset it along the joined normals, meeting the turned edges.
 for(const mesh of panels){
  const g=mesh.geometry,inside=mesh.children[0].geometry;
  const {position,normal,color}=g.attributes,p=position.clone();
  for(let i=0;i<p.count;i++){
   const depth=.00125*smooth((.923-Math.abs(position.getY(i)))/.019);
   for(let c=0;c<3;c++)p.array[3*i+c]-=depth*normal.array[3*i+c];
  }
  inside.setAttribute('position',p);inside.setAttribute('normal',normal);
  inside.setAttribute('color',color);inside.setIndex(g.index);
 }
 return panels;
}

// Keep trim separate from the artwork. Neutral woven cords pass through
// rolled eyelets and finish inside the metal tips, clear of the print.
function trim(group,T){
 const tau=2*Math.PI;
 const steel=new T.MeshStandardMaterial({color:0xc9cdd4,metalness:.52,roughness:.38});
 const weave=new T.MeshStandardMaterial({color:0xf5f5f1,roughness:.91,vertexColors:true});
 const lining=new T.MeshStandardMaterial({color:0x20252c,roughness:.93});
 function add(geometry,material,name,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);
  mesh.name='Sweat_Pants_'+name;group.add(mesh);
  return mesh;
 }
 for(const s of [-1,1]){
  const side=s>0?'Left':'Right',eye=s*.065;
  const end=s*.069,tip=s>0 ? .616 : .613;
  const y=.842,z=.175;
  const ring=add(new T.TorusGeometry(.008,.0025,16,56),steel,side+'_Eyelet',eye,y,z);
  ring.rotation.y=s*.09;
  const socket=add(new T.CylinderGeometry(.007,.007,.002,40),lining,side+'_Socket',eye,y,z+.0006);
  socket.rotation.x=Math.PI/2;socket.rotation.z=-s*.09;
  const path=new T.CatmullRomCurve3([
   [eye,y,z-.003],[eye,y,z+.005],[eye+s*.0004,y-.004,z+.013],
   [s*.066,.82,.195],[s*.067,.799,.196],[s*.068,.745,.195],
   [end,.69,.193],[end,.665,.193],[end,.649,.193]
  ].map(p=>new T.Vector3(...p)));
  const m=144,n=32,g=new T.TubeGeometry(path,m,.00385,n,false);
  const colors=[];
  for(let r=0;r<=m;r++)for(let j=0;j<=n;j++){
   const a=tau*6*j/n,phase=r*1.55;
   const k=.90+.052*Math.sin(phase+a)+.048*Math.cos(phase-a);
   colors.push(k,k,k);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  add(g,weave,side+'_Cord');
  const profile=[[0,0],[.004,0],[.0052,.0008],[.0055,.002],[.0055,.036],
   [.0058,.037],[.0055,.038],[.0042,.038],[.0035,.037],[0,.037]];
  add(new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),36),steel,side+'_Tip',end,tip,.193);
 }
}

// Call only after the unchanged template masks have been rasterized.
// Leave unrecognized replacement scans on their original preview path.
export function finishSweatpants(source,original,THREE){
 const g=source.geometry,position=g.attributes.position,index=g.index;
 if(position?.count!==287137||index?.count!==1500000||
    positionFingerprint(position.array)!==3399422819||positionFingerprint(index.array)!==426974481)
  return original.panels;
 const levels=rows(),curves=sections(position,index,levels);
 const [front,back]=cloth(THREE,curves,levels,original.bounds);
 const group=original.panels.get('Front').parent;
 for(const mesh of original.panels.values()){
  group.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
 }
 group.add(front,back);trim(group,THREE);
 original.panels.set('Front',front);original.panels.set('Back',back);
 group.updateMatrixWorld(true);
 return original.panels;
}
