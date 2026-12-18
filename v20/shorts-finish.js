// Preview surface for the shorts scan. The source has solid end caps, and
// parts of both drawcords have been fused into the front of the waistband.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {shortsTemplatePolygons} from './shorts-panels.js';

const center=.004, side=.082, rise=-.0918, inner=.034, steps=112;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
function smooth(t){t=clamp(t);return t*t*(3-2*t);}
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const axis=(x,z)=>Math.hypot(x,z)||1;
function rows(){
 const h=[];
 function add(a,b,n){for(let i=0;i<n;i++)h.push(mix(a,b,i/n));}
 add(-.801,-.13,87);add(-.13,rise,9);h.push(rise);
 add(-.0905,-.077,9);add(-.077,.13,37);add(.13,.74,92);
 add(.74,.894,54);h.push(.894);
 return h;
}

// Slice parallel to the elastic at the top, and to the angled hems at
// the bottom. The scan duplicates positions wherever its old UVs split.
// Interpolate every edge low to high to get identical crossing positions.
function sections(position,index,levels){
 const raw=position.array,H=new Float64Array(position.count);
 const next=new Uint16Array(position.count);
 const bins=levels.map(()=>[]);
 for(let i=0;i<position.count;i++){
  const x=raw[i*3],y=raw[i*3+1],z=raw[i*3+2];
  const h=H[i]=y+.064*z*smooth((y-.12)/.62)-(.0292*Math.abs(x)+.0102*z)*smooth((-.38-y)/.375);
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
    if(!cur||cur.used)throw Error('Invalid shorts contour at '+h);
    cur.used=true;ring.push(cur.p);
    const q=cur.a===prev?cur.b:cur.a;
    if(!q)throw Error('Incomplete shorts contour at '+h);
    area+=cur.p[0]*q.p[1]-cur.p[1]*q.p[0];
    prev=cur;cur=q;
   }while(cur!==start);
   // Discard the isolated cord/tip contours, keeping only the fabric.
   if(Math.abs(area)>.2)contours.push(area>0?ring:ring.reverse());
  }
  if(contours.length!==(h<=rise?2:1))throw Error('Unexpected shorts section at '+h);
  if(contours.length===2&&contours[0][0][0]>contours[1][0][0])contours.reverse();
  return contours;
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

// Follow the cloth between the rise or inseam and the side seam. Each
// quarter of the garment carries one of the two existing flat cut pieces.
function quarter(rings,h,s,f){
 const leg=h<=rise,ring=rings[leg&&s>0?1:0];
 const a=leg?intersection(ring,1,inner+.025*smooth((rise-h)/.31),-s):intersection(ring,0,center,f);
 const b=intersection(ring,1,side,s);
 const dir=-s*f,n=ring.length,points=[a.p];
 if(h===rise)points[0]=[center,inner];
 for(let k=a.i;k!==b.i;k=(k+dir+n)%n)points.push(ring[(k+(dir>0?1:0))%n]);
 points.push(b.p);
 if(f<0&&h>.115&&h<.78){
  // Relax the deep notch in the scanned back rise, retaining a center seam.
  let k=1;
  while(s*(points[k][0]-center)<.083)k++;
  const amt=smooth((h-.115)/.112)*smooth((.78-h)/.062);
  const z0=-.30-.042*smooth((h-.23)/.193)+.03*smooth((h-.542)/.199);
  const last=points[k];
  for(let i=0;i<k;i++){
   const t=i/k;
   points[i]=blend(points[i],[mix(center,last[0],t),mix(z0,last[1],1-(1-t)**2)],amt);
  }
 }
 if(f>0&&h>.123){
  // Interpolate cloth under the scanned cord fragments. Neither the top
  // opening nor the leg graphics should inherit any cord-shaped holes.
  let end=1;
  while(s*(points[end][0]-center)<.122)end++;
  const z0=points[0][1],edge=points[end];
  for(let i=1;i<end;i++){
   const t=i/end;
   points[i]=blend(points[i],[mix(center,edge[0],t),mix(z0,edge[1],smooth(t))+.0017*Math.sin(Math.PI*t)],smooth((h-.123)/.035));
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

// Work in the same normalized frame as the existing flat editor. The two
// pieces are separated by a gutter. Never sample the artwork in that gutter.
function piece(zone,right){
 const pair=shortsTemplatePolygons[zone];
 const all=pair.flat(),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
 const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0;
 const p=pair[right?1:0].map(([x,y])=>[(x-x0)/w,1-(y-y0)/h]);
 if(!right)p.forEach(pt=>{pt[0]=1-pt[0];});
 p.sort((a,b)=>a[1]-b[1]);
 const sortX=(a,b)=>a[0]-b[0];
 const [li,lo]=p.slice(0,2).sort(sortX),[hi,ho]=p.slice(-2).sort(sortX);
 const corner=p.length===5?p[2]:null;
 return (t,v)=>{
  let u=t;
  // Reserve enough width for undistorted lettering on the flatter thigh.
  const gain=(zone==='Front' ? .204 : .146)*smooth((v-.34)/.22);
  const anchor=.153;
  const taper=t<anchor?smooth(t/.132):smooth((1-t)/.54);
  u+=gain*(t-anchor)*taper;
  const out=corner?(v<corner[1]?mix(lo[0],corner[0],v/corner[1]):
   mix(corner[0],ho[0],(v-corner[1])/(1-corner[1]))):mix(lo[0],ho[0],v);
  const x=mix(mix(li[0],hi[0],v),out,.006+.988*u);
  const y=mix(mix(li[1],lo[1],u),mix(hi[1],ho[1],u),v);
  return [right?x:1-x,y];
 };
}

const cordX=y=>.048+.052*smooth((y-.781)/.056);
function shade(x,y,h,t,f){
 const d=Math.abs(x-center);
 const seam=.128*Math.exp(-(((1-t)/.008)**2))+.073*Math.exp(-((t/.009)**2));
 const channel=.14*Math.exp(-(((h-.783)/.004)**2))+.062*Math.exp(-(((h-.86)/.004)**2));
 const innerShade=.28*smooth((.085-d)/.078)*smooth((.2-y)/.236);
 const cord=f>0 ? .24*Math.exp(-(((d-cordX(y))/.015)**2))*smooth((y-.14)/.043)*smooth((.861-y)/.041):0;
 const hem=.13*Math.exp(-(((h+.857)/.004)**2));
 return Math.max(.42,1-seam-channel-innerShade-cord-hem);
}
function vertex(x,z,h,uv,brightness){
 const y=h-.064*z*smooth((h-.12)/.62)+(.0292*Math.abs(x)+.0102*z)*smooth((-.38-h)/.375);
 return [x,y,z,...uv,brightness];
}
function strip(curves,levels,s,f){
 const map=piece(f>0?'Front':'Back',s===f);
 const raw=curves.map((rings,r)=>quarter(rings,levels[r],s,f));
 // Where one contour forks into two, its arc length changes rapidly.
 // Keep corresponding columns at the same distance from the outseam.
 const span=raw.map(line=>{
  let d=0;
  for(let i=1;i<=steps;i++)d+=dist(line[i-1],line[i]);
  return d;
 });
 const lines=raw.map((line,r)=>{
  const h=levels[r],around=1-smooth((Math.abs(h-rise)-.035)/.102);
  if(!around)return line;
  let weights=0,weighted=0;
  for(let j=1;j<levels.length;j++){
   const gap=levels[j]-levels[j-1];
   const d=h-(levels[j]+levels[j-1])/2;
   const weight=gap*Math.exp(-((d/.047)**2));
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
 function row(line,h,drop=0,roll=0,brightness=1){
  const bottom=h<0;
  const y=drop?(bottom?-.9285:.9035):h;
  // Follow the print grain across the thigh with less vertical
  // foreshortening. Ease back to the original hem and waist anchors.
  const v=.012+.976*clamp((y+.934)/1.843)
   -.12*(y-.35)*smooth((y+.55)/.636)*smooth((.9-y)/.349)
   +(bottom?-1:1)*.0036*roll;
  // The rise grows rapidly in depth. Keep the grain stationary over
  // the quadriceps as the fabric turns to meet the inseam.
  let j=1;
  while(s*(line[j][0]-center)<.254)j++;
  const a=line[j-1][0],b=line[j][0],anchor=(j-1+(center+s*.254-a)/(b-a))/steps;
  const target=.354+.106*smooth((.08-h)/.50)+.048*smooth((h-.47)/.415);
  const shift=(target-anchor)/Math.sin(Math.PI*anchor);
  function samplePoint([x,z],t){
   if(drop){
    const dx=x-center-(bottom?s*.309:0),dz=z-(bottom ? .06 : .017);
    const length=axis(dx,dz);
    x-=dx/length*drop;z-=dz/length*drop;
   }
   const u=t+shift*Math.sin(Math.PI*t);
   const uv=map(u,v);
   // A narrow folded welt follows the measured pocket edge. Taper
   // it to nothing at the side seam so both colors still meet exactly.
   const offset=smooth((h-.383)/.206)*.025+.024*clamp((h-.402)/.387);
   const depth=z-side-offset;
   const amount=f>0?smooth((h-.398)/.042)*smooth((.786-h)/.023)*smooth((z-side)/.009)*smooth((t-.76)/.085):0;
   const welt=amount*Math.exp(-((depth/.0047)**2));
   x+=s*(.0018*amount*Math.exp(-(((depth-.006)/.005)**2))-.00125*welt);
   return vertex(x,z,h,uv,brightness*(1-.34*welt)*shade(x,h-.064*z,h,t,f));
  }
  const data=[];
  for(let i=0;i<=steps;i++){
   const n=i>=steps-12&&i<steps ? 3 : 1;
   for(let j=0;j<n;j++)data.push(samplePoint(j?blend(line[i],line[i+1],j/n):line[i],(i+j/n)/steps));
  }
  output.push(data);
 }
 // Continue the last separate leg sections past the fused end caps.
 // Turn the hems and the waistband back in with a small rounded edge.
 const base=lines[0];
 function leg(h){
  const a=clamp((-.801-h)/.126);
  const puff=.0041*Math.exp(-(((h+.891)/.022)**2))-.0016*Math.exp(-(((h+.857)/.005)**2));
  return base.map(([x,z])=>{
   const d=s*(x-center);
   return [x+s*((.0082*a+puff)*smooth(d/.54)+.005*a*(1-smooth(d/.14))),z+.0078*a*smooth((.313-z)/.52)+puff*(z-.06)/.315];
  });
 }
 const lip=[[.00045,.0024,.38,.968],[.0018,.0044,.83,.91],[.004,.0054,1.5,.84],[.006,.005,2.06,.79],[.008,.003,2.67,.7],[.0085,-.0016,3.11,.55]];
 const end=-.9285;
 for(const [inset,off,angle,light] of lip.slice().reverse())row(leg(end),end-off,inset,angle,light);
 for(let j=0;j<32;j++){const h=mix(end,levels[0],j/32);row(leg(h),h);}
 for(let j=0;j<levels.length;j++)row(lines[j],levels[j]);
 const band=lines.at(-1);
 row(band,.899);row(band,.9035);
 for(const [inset,off,angle,light] of lip)row(band,.9035+off,inset,angle,light);
 return output;
}
function cloth(THREE,outlines,limits){
 const panels=[],directions=new Map();
 let width;
 for(const f of [1,-1]){
  const p=[],uv=[],c=[],index=[];
  for(const s of [-1,1]){
   const grid=strip(outlines,limits,s,f);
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
  const mat=new THREE.MeshStandardMaterial({roughness:.87,vertexColors:true,side:THREE.FrontSide});
  const m=new THREE.Mesh(g,mat),lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({roughness:1,color:'#222735',side:THREE.BackSide,vertexColors:true}));
  m.name='Shorts_'+(f>0?'Front':'Back');lining.name=m.name+'_Lining';
  m.add(lining);panels.push(m);
 }
 for(const list of directions.values()){
  const n=new THREE.Vector3();
  for(const [normal,i] of list)n.add(new THREE.Vector3().fromBufferAttribute(normal,i));
  n.normalize();
  for(const [normal,i] of list)normal.setXYZ(i,n.x,n.y,n.z);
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
  mesh.name='Shorts_'+name;group.add(mesh);
  return mesh;
 }
 for(const s of [-1,1]){
  const side=s>0?'Left':'Right',eye=center+s*.099;
  const end=center+s*.048,tip=s>0 ? .166 : .164;
  const y=.828,z=.345;
  const ring=add(new T.TorusGeometry(.0126,.0039,16,56),steel,side+'_Eyelet',eye,y,z);
  ring.rotation.y=s*.095;
  const socket=add(new T.CylinderGeometry(.0106,.0106,.003,40),lining,side+'_Socket',eye,y,z+.0008);
  socket.rotation.x=Math.PI/2;socket.rotation.z=-s*.095;
  const path=new T.CatmullRomCurve3([
   [eye,y,z-.004],[eye,y,z+.008],[eye-s*.012,y-.005,z+.018],
   [center+s*.061,.807,.367],[center+s*.050,.783,.365],
   [end,.717,.36],[end+s*.002,.543,.362],[end,.414,.363],
   [end,.302,.357],[end,.275,.355]
  ].map(p=>new T.Vector3(...p)));
  const m=264,n=32,g=new T.TubeGeometry(path,m,.0068,n,false);
  const colors=[];
  for(let r=0;r<=m;r++)for(let j=0;j<=n;j++){
   const a=tau*6*j/n,phase=r*1.55;
   const k=.90+.052*Math.sin(phase+a)+.048*Math.cos(phase-a);
   colors.push(k,k,k);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  add(g,weave,side+'_Cord');
  const profile=[[0,0],[.009,0],[.012,.002],[.013,.006],[.013,.108],[.0134,.11],
   [.013,.113],[.0105,.114],[.008,.114],[.006,.112],[0,.112]];
  add(new T.LatheGeometry(profile.map(q=>new T.Vector2(...q)),36),steel,side+'_Tip',end,tip,.355);
 }
}

export function fitShorts(source,THREE){
 const g=source.geometry,position=g.attributes.position,index=g.index;
 if(position?.count!==287052||index?.count!==1500000||
    positionFingerprint(position.array)!==3829853879||positionFingerprint(index.array)!==1181301504)
  throw Error('Shorts scan differs from calibrated model');
 const levels=rows(),curves=sections(position,index,levels);
 const [front,back]=cloth(THREE,curves,levels);
 const group=new THREE.Group();group.name='MQD_Shorts_Panels';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 group.add(front,back);trim(group,THREE);
 source.parent.add(group);source.visible=false;group.updateMatrixWorld(true);
 return new Map([['Front',front],['Back',back]]);
}
