// Preview only, after the calibrated GLB split. Keep all original body attributes
// in order for the pattern, seam mirror and duplicate tools. Only the draw index
// changes, with clipped triangles appended inside the existing artwork frame.
import {tshirtSleeveArtworkBounds,tshirtArmholeInset} from './tshirt-armhole-seams.js';
import {panelUv} from './panels.js';
import {collarAt,refineTshirtCollar} from './tshirt-collar-shell.js';

const axisLength=Math.hypot(.25,.43);
const sleeveAxis=(x,y)=>((Math.abs(x)-.34)*.25-(y-.68)*.43)/axisLength;
const azimuth=(x,z)=>.5+Math.atan2(z,x)/(2*Math.PI);
const sleeveName=x=>x>0?'Left Sleeve':'Right Sleeve';

// The scan's end face starts at .511 along the sleeve axis. Its central
// depression reaches further up the sleeve, well inside the actual cuff.
function cuffDistance(x,y,z){
 const along=sleeveAxis(x,y);
 if(along>.47 && Math.hypot(((Math.abs(x)-.34)*.43+(y-.68)*.25)/axisLength+.05,z+.04)<.08)return -1;
 return .509-along;
}

// The approved upper cut drifts onto the cylinder below the arm. Continue it
// down the crease between the two surfaces, including the inward-facing fold.
const originalArm=y=>.445-.16*y+tshirtArmholeInset(y);
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// The front wraps over the shoulders to a seam behind their highest point.
// A height projection stalls there, then samples the same rows in reverse.
// Unroll that section around the shoulder axis fitted to the short-sleeve
// scan. Keep the calibrated U and fade back to the flat chest mapping.
export function mapFrontShoulders(geometry,pattern){
 const {position:p,uv}=geometry.attributes;
 const indices=geometry.index.array;
 // Use the pattern's own vertical scale, including its neckline/hem anchors.
 let low=0,high=0;
 for(let i=1;i<p.count;i++){
  if(p.getY(i)<p.getY(low))low=i;
  if(p.getY(i)>p.getY(high))high=i;
 }
 const height=p.getY(high)-p.getY(low);
 if(!(height>0))return;
 const scale=(pattern[2*high+1]-pattern[2*low+1])/height;
 const axisY=.64,axisZ=-.09,radius=.233;
 for(const i of indices){
  const y=p.getY(i),z=p.getZ(i);
  if(y<=.62||z>=.108)continue;
  const arc=radius*Math.atan2(y-axisY,z-axisZ);
  const blend=smooth((.108-z)/.08)*smooth((y-.62)/.06);
  uv.setY(i,pattern[2*i+1]+scale*(axisY+arc-y)*blend);
 }
}

const rearFold=(y,z)=>smooth((-z-.12)/.05)*smooth((y-.265)/.12)*smooth((.61-y)/.16);
function bodySide(x,y,z){
 const depth=Math.min(1,Math.abs(z+.05)/.145);
 const root=.385+.016*depth*depth+.34*Math.max(0,.222-y);
 // Follow the deep fold along the back instead of crossing it twice.
 const back=rearFold(y,z);
 const shoulder=originalArm(y)+.0005-.0285*smooth((.58-y)/.27)-.041*back;
 return shoulder+(root-shoulder)*smooth((.43-y)/.16)-Math.abs(x);
}

// Along the inward fold the surface runs almost directly toward the
// cylindrical UV axis. Continue U across that strip in local cloth units
// instead of projecting a single column. The correction is zero on the
// original sleeve edge. It never touches the sleeve's existing logo frame.
function sleevePoint(zone,bounds,[x,y,z,nx,ny,nz]){
 const [u,v]=panelUv(zone,x,y,z,bounds);
 const inset=Math.max(0,originalArm(y)-Math.abs(x));
 const circumference=2*Math.PI*.15;
 const extra=Math.sign(x)*inset*rearFold(y,z)/circumference;
 return [x,y,z,nx,ny,nz,u+extra,v];
}

function neckDistance(x,y,z){
 const [radius,height]=collarAt(azimuth(x,z+.07));
 return Math.hypot(x,z+.07)-radius+.65*(height-y)-.002;
}

// Follow the drape instead of slicing the hem with a horizontal plane.
function hemProfile(bodies){
 const n=96,low=new Float32Array(n),radius=new Float32Array(n);
 for(const {geometry:g} of bodies){
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getY(i)<-.78){
   const j=Math.round(azimuth(p.getX(i),p.getZ(i))*n)%n;
   low[j]=Math.min(low[j],p.getY(i));
   radius[j]=Math.max(radius[j],Math.hypot(p.getX(i),p.getZ(i)));
  }
 }
 const height=low.map((v,i)=>(low[(i+n-1)%n]+2*v+low[(i+1)%n])/4+.009);
 return (x,y,z)=>{
  const u=azimuth(x,z)*n,j=Math.floor(u);
  return y-Math.max(0,.935*radius[j%n]-Math.hypot(x,z))-height[j%n]-(u-j)*(height[(j+1)%n]-height[j%n]);
 };
}

// Read and interpolate the same position, normal and UV at each crossing.
// Use the positive side for the existing panel and return the negative side
// to the receiving sleeve. Never classify an entire triangle by its centroid.
function cut(poly,distance,edge,onCross){
 const keep=[],other=[],crossings=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=distance(...a),db=distance(...b);
  (da>=0?keep:other).push(a);
  if((da>=0)!==(db>=0)){
   const t=da/(da-db),v=a.map((x,k)=>x+(b[k]-x)*t);
   onCross?.(a,b,v);
   keep.push(v);other.push(v);crossings[da>=0?0:1]=v;
  }
 }
 if(crossings.length===2)edge?.push(crossings);
 return [keep,other];
}

function triangles(poly,emit){
 for(let i=2;i<poly.length;i++)emit([poly[0],poly[i-1],poly[i]]);
}

// Turn the last few millimetres inward. The lip shares the edge of the
// printed cloth, including its UVs, and the unprinted side remains recessed.
function fold(edges,emit,cuff){
 function turn([x,y,z,nx,ny,nz,u,v],step){
  const sign=Math.sign(x),dx=cuff?sign*.25/axisLength:0,dy=cuff?-.43/axisLength:-1;
  const across=cuff?((Math.abs(x)-.34)*.43+(y-.68)*.25)/axisLength+.05:x;
  const depth=cuff?z+.04:z,scale=1/Math.hypot(across,depth);
  const rx=cuff?sign*.43/axisLength*across*scale:across*scale;
  const ry=cuff ? .25/axisLength*across*scale:0,rz=depth*scale;
  const [advance,inset,angle]=step;
  const a=Math.cos(angle),b=Math.sin(angle);
  return [x+dx*advance-rx*inset,y+dy*advance-ry*inset,z-rz*inset,
   rx*a+dx*b,ry*a+dy*b,rz*a,u,v];
 }
 for(let [a,b] of edges){
  const start=a,end=b;
  for(const step of [[.004,.0006,.44],[.0055,.002,1.55],[.004,.004,2.68]]){
   const c=turn(start,step),d=turn(end,step);
   emit([b,a,c]);emit([b,c,d]);a=c;b=d;
  }
 }
}

// Soft contact shading at sewn edges and in the recessed underarm. The
// color attribute modulates both plain colors and artwork without baking
// seam lines into any texture. Its values are in linear light.
function shade(mesh,THREE){
 const g=mesh.geometry,p=g.attributes.position,color=new Uint8Array(p.count*3).fill(255);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),width=Math.abs(x);
  let light=1;
  if(y>.61&&width<.23)light-=.16*(1-smooth(Math.abs(neckDistance(x,y,z))/.01));
  if(y>.12&&width>.3){
   const seam=Math.abs(Math.min(bodySide(x,y,z),originalArm(y)-width));
   light-=.105*(1-smooth(seam/.009));
   light-=.29*(1-smooth(Math.abs(width-.39)/.08))*(1-smooth(Math.abs(y-.26)/.21))
    *(1-smooth(Math.abs(z+.05)/.19));
  }
  if(width>.28)light-=.07*(1-smooth(Math.abs(z+.06+.12*Math.max(0,y))/.007))*(1-smooth((width-.4)/.04));
  color.fill(Math.round(light*255),3*i,3*i+3);
 }
 g.setAttribute('color',new THREE.BufferAttribute(color,3,true));
 mesh.material.vertexColors=true;
}

function surface(mesh){
 const g=mesh.geometry,{position:p,normal:n,uv}=g.attributes;
 const index=[],extra=[[],[],[]];
 const point=i=>[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)];
 function add(face){
  for(const v of face){
   index.push(p.count+extra[0].length/3);
   extra[0].push(v[0],v[1],v[2]);extra[1].push(v[3],v[4],v[5]);extra[2].push(v[6],v[7]);
  }
 }
 function visit(callback){
  const source=g.index?.array;
  for(let i=0;i<(source?.length??p.count);i+=3){
   const a=source?source[i]:i,b=source?source[i+1]:i+1,c=source?source[i+2]:i+2;
   if(!callback(p,a,b,c,()=>[point(a),point(b),point(c)]))index.push(a,b,c);
  }
 }
 function commit(THREE){
  for(const [i,key] of ['position','normal','uv'].entries()){
   const attribute=g.attributes[key],data=new Float32Array(attribute.array.length+extra[i].length);
   data.set(attribute.array);data.set(extra[i],attribute.array.length);
   g.setAttribute(key,new THREE.BufferAttribute(data,attribute.itemSize));
  }
  g.setIndex(index);g.computeBoundingBox();g.computeBoundingSphere();shade(mesh,THREE);
  // The same fabric viewed through an opening is unprinted. Share geometry
  // so the inner wall meets the edge exactly, even at grazing angles.
  const lining=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
   color:'#53535a',vertexColors:true,roughness:1,side:THREE.BackSide
  }));
  lining.name=mesh.name+'_Lining';mesh.add(lining);
 }
 return {visit,add,commit};
}

// A three-way junction must have the same vertex on all three pieces.
// Otherwise two short edges meet a single long one and can crack on zoom.
function sleeveJunctions(){
 const points=[];
 const onSeam=v=>Math.abs(Math.abs(v[0])-originalArm(v[1]))<.00002;
 function shoulder(v){
  if(onSeam(v)&&Math.abs(v[2]+.06+.12*v[1])<1e-7)points.push(v);
 }
 function lower(a,b,v){
  if(onSeam(a)&&onSeam(b))points.push(v);
 }
 function split(tri,emit){
  for(let i=0;i<3;i++){
   const a=tri[i],b=tri[(i+1)%3],c=tri[(i+2)%3];
   if(!onSeam(a)||!onSeam(b))continue;
   for(const v of points){
    if(v[0]*a[0]<0||Math.abs(v[2]-a[2])>.02)continue;
    const t=(v[1]-a[1])/(b[1]-a[1]);
    if(!(t>0&&t<1)||Math.abs(a[2]+t*(b[2]-a[2])-v[2])>1e-6)continue;
    const mid=[...v.slice(0,6),a[6]+(b[6]-a[6])*t,a[7]+(b[7]-a[7])*t];
    emit([a,mid,c]);emit([mid,b,c]);return true;
   }
  }
  return false;
 }
 return {shoulder,lower,split};
}

export function finishTshirtPreview(zones,interiors,THREE,collarColor){
 const bodies=[zones.get('Front'),zones.get('Back')],hemDistance=hemProfile(bodies);
 const sleeves=new Map(),neck=[],joins=sleeveJunctions();
 for(const zone of ['Left Sleeve','Right Sleeve']){
  sleeves.set(zone,surface(zones.get(zone)));
 }
 for(const body of bodies){
  const panel=surface(body),hem=[];
  panel.visit((p,a,b,c,face)=>{
   const x=Math.abs(p.getX(a)),y=p.getY(a);
   if(y>.72&&x>.3&&x<.35){
    face().forEach(joins.shoulder);
    return false;
   }
   if(y>.61&&x<.24){
    const f=face();
    if(f.every(v=>neckDistance(...v)>=0))return false;
    triangles(cut(f,neckDistance,neck)[0],panel.add);
   }else if(y<-.75){
    const f=face();
    if(f.every(v=>hemDistance(...v)>=0))return false;
    triangles(cut(f,hemDistance,hem)[0],panel.add);
   }else if(y>.09&&y<.635&&x>.316){
    const f=face();
    if(f.every(v=>bodySide(...v)>=0))return false;
    const [torso,arm]=cut(f,bodySide,null,joins.lower);
    triangles(torso,panel.add);
    const zone=sleeveName(f[0][0]),bounds=tshirtSleeveArtworkBounds[zone],rim=[];
    const mapSleeve=tri=>{
     const mapped=tri.map(v=>sleevePoint(zone,bounds,v));
     const us=mapped.map(v=>v[6]);
     if(Math.max(...us)-Math.min(...us)>.5)for(const v of mapped)if(v[6]<.5)v[6]++;
     sleeves.get(zone).add(mapped);
    };
    triangles(cut(arm,cuffDistance,rim)[0],mapSleeve);
    fold(rim,mapSleeve,true);
   }else return false;
   return true;
  });
  fold(hem,panel.add,false);
  panel.commit(THREE);
 }
 for(const sleeve of sleeves.values()){
  const ends=[];
  sleeve.visit((p,a,b,c,face)=>{
   if(p.getY(a)>.52&&Math.abs(p.getX(a))<.4)return joins.split(face(),sleeve.add);
   if(sleeveAxis(p.getX(a),p.getY(a))<.45)return false;
   const f=face();
   if(f.every(v=>cuffDistance(...v)>=0))return false;
   triangles(cut(f,cuffDistance,ends)[0],sleeve.add);
   return true;
  });
  fold(ends,sleeve.add,true);
  sleeve.commit(THREE);
 }
 const collar=refineTshirtCollar(zones.get('Collar'),interiors.get('Collar'),THREE,collarColor,neck);
 interiors.set('Collar',collar);
 interiors.get('Front').visible=false;
}
