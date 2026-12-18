// Standalone mask only. The catalog scan is a gaiter with a solid base.
// Trace its original outer folds and retain the single front print.
import {positionFingerprint} from './tshirt-surface-uv.js';
import {createMaskSurface} from './mask-renderer.js';

// A vertical section follows the folds even where the fabric turns under
// itself. Ignore the center of the scan's solid base. The original UV
// islands duplicate vertices, so join coincident intersections explicitly.
const count=384,turn=2*Math.PI/count;
const mix=(a,b,t)=>a+t*(b-a);
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function contours(position,index){
 const p=position.array,ids=index.array;
 const bins=Array.from({length:count},()=>[]);
 const A=new Int16Array(position.count);
 for(let i=0;i<position.count;i++)A[i]=Math.floor(Math.atan2(p[3*i],p[3*i+2])/turn);
 for(let k=0;k<ids.length;k+=3){
  const a=A[ids[k]],b=A[ids[k+1]],c=A[ids[k+2]];
  const hi=Math.max(a,b,c),lo=Math.min(a,b,c);
  if(hi-lo>count/2){
   for(let j=1+Math.min(...[a,b,c].filter(x=>x>=0));j<=Math.max(...[a,b,c].filter(x=>x<0))+count;j++)bins[j].push(k);
  }else for(let j=lo+1;j<=hi;j++)bins[(j+count)%count].push(k);
 }
 return bins.map((bin,id)=>{
  const sin=Math.sin(id*turn),cos=Math.cos(id*turn),links=new Map();
  const side=i=>cos*p[3*i]-sin*p[3*i+2];
  function node(a,b){
   if(side(a)>0){const v=a;a=b;b=v;}
   const f=side(a)/(side(a)-side(b));
   const x=mix(p[3*a],p[3*b],f),z=mix(p[3*a+2],p[3*b+2],f);
   const r=sin*x+cos*z,h=mix(p[3*a+1],p[3*b+1],f);
   if(r<.15)return null;
   const key=r+','+h;
   if(!links.has(key))links.set(key,{v:[r,h],next:[]});
   return links.get(key);
  }
  for(const k of bin){
   const a=ids[k],b=ids[k+1],c=ids[k+2];
   const ab=(side(a)>0)!==(side(b)>0),bc=(side(b)>0)!==(side(c)>0);
   if(!ab&&!bc)continue;
   const v=ab?node(a,b):node(c,a),w=bc?node(b,c):node(c,a);
   if(!v||!w)continue;
   v.next.push(w);w.next.push(v);
  }
  let best=[];
  for(const start of links.values()){
   if(start.next.length!==1||start.used)continue;
   let cur=start;
   const path=[];
   while(cur&&!cur.used){
    cur.used=true;path.push(cur.v);
    cur=cur.next.find(n=>!n.used);
   }
   if(path.length>best.length)best=path;
  }
  if(!best.length)throw Error('No profile at '+id);
  if(best[0][1]>best.at(-1)[1])best.reverse();
  return best;
 });
}
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const between=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const rows=214,roll=7;
const edge=.009,anchor=.61,height=.1935;

// Select the edge where the scan turns into the flat cap. Its height
// varies with the drape, so cutting on a horizontal plane loses the hem.
function profile(path){
 const distance=[0];
 let first=0,last=0;
 for(let j=1;j<path.length;j++){
  const [r,y]=path[j];
  if(r-2.15*y>path[first][0]-2.15*path[first][1])first=j;
  if(y+.44*r>path[last][1]+.44*path[last][0])last=j;
  distance.push(distance[j-1]+gap(path[j-1],path[j]));
 }
 const start=distance[first]-.004,end=distance[last]-.011;
 let at=last;
 while(path[at][1]>height)at--;
 const t=(height-path[at][1])/(path[at+1][1]-path[at][1]);
 const mid=mix(distance[at],distance[at+1],t);
 // Match the original vertical position and scale across the flatter
 // face. Let the cloth below it take up the slack in the deeper folds.
 const samples=[];
 for(let j=0,k=1;j<=rows;j++){
  const v=mix(edge,1-edge,j/rows);
  const lower=v<anchor,limit=lower?start:end;
  const q=(v-anchor)/((lower?edge:1-edge)-anchor);
  const d=mix(mid,limit,q)+(1-q)*q*(1.759*((lower?edge:1-edge)-anchor)-(limit-mid));
  while(distance[k]<d)k++;
  samples.push(between(path[k-1],path[k],(d-distance[k-1])/(distance[k]-distance[k-1])));
 }
 return samples;
}
function relax(lines){
 // Keep the large, asymmetric folds. Relax only scan noise and isolated
 // razor edges where a section enters a tuck earlier than its neighbors.
 for(let pass=0;pass<6;pass++){
  lines=lines.map((line,i)=>line.map((p,j)=>{
   const a=lines[(i+count-1)%count][j],b=lines[(i+1)%count][j];
   const local=between(p,between(a,b,.5),.50);
   if(!j||j===rows)return local;
   return between(local,between(line[j-1],line[j+1],.5),.29);
  }));
 }
 return lines;
}

// Turn the two open edges in along the tangent of each fabric section.
function finishEdge(line){
 const data=line.map(([r,y],j)=>{
  const top=(rows-j)/rows,bot=j/rows;
  const binding=.14*Math.exp(-(((top-.033)/.0046)**2))+.09*Math.exp(-(((bot-.026)/.004)**2));
  return [r,y,mix(edge,1-edge,bot),1-binding];
 });
 function rim(upper){
  const j=upper?rows:0,p=line[j],q=line[upper?rows-3:3];
  const dir=upper?1:-1,L=gap(p,q),dr=(p[0]-q[0])/L,dy=(p[1]-q[1])/L;
  const radius=upper ? .009 : .007;
  const lip=[];
  for(let i=1;i<=roll;i++){
   const t=i/roll,a=t*Math.PI,d=radius*Math.sin(a),inset=dir*radius*(1-Math.cos(a));
   lip.push([p[0]+d*dr-inset*dy,p[1]+d*dy+inset*dr,upper?1-edge+.008*t:edge-.008*t,1-.36*t*t]);
  }
  return upper?lip:lip.reverse();
 }
 return [...rim(false),...data,...rim(true)];
}
function xyz(profile,i,j){
 const [r,y]=profile[j];
 return [Math.sin(turn*i)*r,y,Math.cos(turn*i)*r];
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

// Follow each side in order, including the portions whose normals point
// down or back. The outside color no longer depends on normal thresholds.
function artwork(grid){
 const u=grid.map(line=>new Float64Array(line.length).fill(.5));
 const half=count/4;
 for(const sign of [-1,1]){
  const id=i=>(count+sign*i)%count;
  for(let j=0;j<grid[0].length;j++){
   const s=[0];let prev=xyz(grid[0],0,j);
   for(let i=1;i<=half;i++){
    const next=xyz(grid[id(i)],id(i),j);
    s.push(s[i-1]+length(prev,next));prev=next;
   }
   const v=grid[0][j][2];
   const gain=Math.min(.319,Math.max(0,s[half]/.83-1))*smooth((v-.29)/.24);
   for(let i=1;i<=half;i++){
    const t=s[i]/s[half];
    const along=t+gain*Math.sin(Math.PI*t)/Math.PI;
    const fraction=mix(i/half,along,.29+.71*smooth((v-.29)/.26));
    u[id(i)][j]=.5+sign*.499*fraction;
   }
  }
 }
 // Where a tuck ends, adjacent profiles have different lengths.
 // Ease the printed grain across that change without crossing the hem.
 const kernel=Array.from({length:31},(_,k)=>Math.exp(-(((k-15)/8.5)**2)));
 const total=kernel.reduce((a,b)=>a+b);
 for(let i=0;i<count;i++){
  const line=grid[i];
  for(let j=0;j<line.length;j++){
   const v=line[j][2],weight=smooth((v-.012)/.081)*smooth((.51-v)/.123);
   if(!weight)continue;
   let avg=0;
   for(let k=0;k<kernel.length;k++)avg+=kernel[k]*grid[(i+k+count-15)%count][j][1];
   line[j][2]+=.31*weight*(line[j][1]-avg/total);
  }
 }
 return u;
}

function fabric(T,printed){
 const mat=new T.MeshStandardMaterial({roughness:.90,vertexColors:true,side:T.FrontSide});
 if(!printed)return mat;
 // Keep the designer's original transparent artwork texture. The selected
 // base color also fills unprinted areas and transparent parts of a logo.
 mat.onBeforeCompile=shader=>{
  shader.uniforms.mqdMaskBaseColor={value:mat.userData.maskBaseColor};
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nuniform vec3 mqdMaskBaseColor;')
   .replace('#include <map_fragment>',`#ifdef USE_MAP
     vec4 artwork=texture2D(map,vMapUv);
     diffuseColor.rgb*=mix(mqdMaskBaseColor,artwork.rgb,artwork.a);
    #endif`);
 };
 mat.customProgramCacheKey=()=> 'mask-printed-front-v2';
 return mat;
}
function build(grid,T){
 const n=grid[0].length,u=artwork(grid);
 const positions=[],colors=[],uv=[],sides=[[],[]],inside=[];
 for(let i=0;i<count;i++){
  const printed=i<count/4||i>=count*3/4;
  for(let j=0;j<n;j++){
   positions.push(...xyz(grid[i],i,j));
   const [,,v,light]=grid[i][j];
   uv.push(u[i][j],v);
   const k=Math.round(255*light);
   colors.push(k,k,k);
   if(j){
    const a=i*n+j-1,b=((i+1)%count)*n+j-1;
    sides[printed?0:1].push(a,b,b+1,a,b+1,a+1);
   }
  }
 }
 // Share positions and normals across the two side boundaries, with
 // different index ranges so each triangle receives exactly one material.
 const all=new T.BufferGeometry();
 all.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 all.setAttribute('color',new T.BufferAttribute(new Uint8Array(colors),3,true));
 all.setIndex(sides[0].concat(sides[1]));all.computeVertexNormals();
 const {position,normal,color}=all.attributes;
 function panel(printed){
  const g=new T.BufferGeometry();
  g.setAttribute('position',position);g.setAttribute('normal',normal);g.setAttribute('color',color);
  if(printed)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(sides[printed?0:1]);
  return new T.Mesh(g,fabric(T,printed));
 }
 const front=panel(true),back=panel(false);
 front.name='MQD_Mask_Print_Surface';back.name='MQD_Mask_Back';
 front.material.userData.maskBaseColor=back.material.color;
 // The lining is visible through both openings. Taper its thickness at
 // the rolled edges so the inner and outer boundaries meet precisely.
 const liningPosition=position.clone();
 for(let i=0;i<position.count;i++){
  const j=i%n,t=smooth((Math.min(j,n-1-j)-roll)/6);
  const depth=.0028*t;
  for(let k=0;k<3;k++)liningPosition.array[3*i+k]-=depth*normal.array[3*i+k];
  const shade=Math.round(mix(176,70,smooth(Math.min(j,n-1-j)/58)));
  inside.push(shade,shade,shade);
 }
 all.setAttribute('position',liningPosition);
 all.setAttribute('color',new T.BufferAttribute(new Uint8Array(inside),3,true));
 const lining=new T.Mesh(all,new T.MeshLambertMaterial({
  color:'#bec2cb',vertexColors:true,side:T.BackSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:4
 }));
 lining.name='MQD_Mask_Lining';
 front.add(back,lining);
 return front;
}

export function finishFaceMask(source,T){
 const {position}=source.geometry.attributes,index=source.geometry.index;
 // Preserve the original path for any future replacement scan.
 if(position.count!==297221||index?.count!==1500000||
   positionFingerprint(position.array)!==1285490245||positionFingerprint(index.array)!==2204131679)
  return createMaskSurface(source,T);
 const lines=contours(position,index).map(profile);
 const front=build(relax(lines).map(finishEdge),T);
 front.position.copy(source.position);front.quaternion.copy(source.quaternion);front.scale.copy(source.scale);
 source.parent.add(front);source.visible=false;front.updateMatrixWorld(true);
 return front;
}
