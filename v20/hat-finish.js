// Fitted preview for the catalog cap. Keep the scan, the two existing print
// canvases and the production cut files independent of the preview topology.
import {positionFingerprint} from './tshirt-surface-uv.js';

const rad=Math.PI/180, mix=(a,b,t)=>a+(b-a)*t;
function smooth(t){t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);}
function cubic(a,b,c,d,t){
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}

// Bilaterally averaged radius samples from the original crown, in 1/10000
// model units about (0,-.284,-.31). Columns run from front to rear every
// 7.5 degrees. The lowest ring follows the brim above the scan's head form.
const dome=[
 [7060,6930,6750,6660,6515,6370,6250,6180,6090,6010,6060,6100,6110,6130,6130,6150,6150,6150,6150,6160,6160,6155,6140,6130,6120],
 [6988,6850,6711,6574,6385,6267,6103,6003,5956,5913,5936,6008,6075,6115,6153,6147,6164,6153,6200,6218,6221,6206,6186,6168,6074],
 [7023,6869,6718,6576,6426,6311,6163,6062,6008,5982,5991,6042,6088,6128,6177,6191,6213,6183,6225,6246,6268,6265,6244,6227,6140],
 [7124,6951,6790,6646,6513,6389,6262,6159,6095,6091,6089,6118,6150,6185,6235,6264,6292,6250,6279,6307,6329,6329,6314,6304,6222],
 [7276,7094,6923,6779,6646,6525,6418,6310,6235,6222,6213,6230,6252,6285,6337,6371,6389,6361,6379,6399,6420,6420,6411,6406,6331],
 [7449,7275,7112,6970,6835,6714,6627,6520,6432,6389,6370,6375,6390,6421,6463,6487,6517,6493,6493,6498,6506,6512,6511,6508,6444],
 [7551,7445,7302,7191,7072,6942,6835,6733,6645,6574,6562,6540,6542,6559,6592,6613,6650,6632,6641,6628,6616,6613,6612,6609,6566],
 [7652,7579,7470,7362,7274,7171,7059,6940,6848,6765,6734,6688,6680,6686,6720,6751,6786,6791,6806,6767,6748,6734,6718,6712,6675],
 [7757,7677,7595,7500,7413,7323,7228,7107,6995,6906,6857,6822,6809,6814,6838,6867,6917,6933,6948,6912,6880,6849,6830,6819,6784],
 [7812,7776,7675,7591,7511,7417,7316,7220,7119,7043,6978,6933,6919,6921,6937,6965,7019,7035,7033,6988,6947,6922,6910,6905,6868],
 [7784,7834,7718,7625,7545,7456,7359,7275,7191,7125,7083,7025,7006,7006,7014,7037,7092,7096,7070,7020,6961,6934,6941,6940,6896],
 [7694,7801,7723,7610,7518,7442,7366,7294,7229,7180,7161,7099,7080,7071,7075,7092,7109,7107,7085,7044,7002,6973,6958,6963,6935],
 [7617,7720,7680,7582,7493,7418,7356,7299,7245,7202,7193,7174,7145,7127,7122,7126,7125,7128,7105,7065,7028,7000,6987,6985,6955],
 [7555,7626,7604,7528,7459,7398,7342,7295,7258,7227,7214,7212,7186,7170,7160,7162,7141,7158,7146,7117,7087,7061,7047,7036,7008],
 [7492,7533,7528,7484,7433,7390,7351,7316,7285,7246,7244,7244,7219,7217,7214,7220,7190,7190,7200,7183,7167,7153,7144,7139,7112],
 [7446,7474,7478,7460,7433,7405,7382,7361,7344,7318,7311,7316,7305,7305,7302,7307,7285,7283,7296,7291,7284,7280,7278,7273,7248],
 [7452,7470,7492,7494,7491,7481,7466,7456,7442,7427,7422,7434,7427,7427,7431,7427,7419,7431,7443,7446,7444,7442,7434,7414,7398],
 [7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410,7410]
];
const heights=[0,12,17,22,27,32,37,42,47,52,57,62,67,72,77,82,86,90];
function radius(row,theta){
 const a=dome[Math.max(0,Math.min(row,dome.length-1))],u=theta/7.5,i=Math.floor(u);
 // Reflect at the front and back for a smooth centerline.
 const at=k=>a[k<0?-k:k>24?48-k:k];
 return cubic(at(i-1),at(i),at(i+1),at(i+2),u-i)/10000;
}
function crown(panel,u,t){
 const split=61.5+12.5*smooth(t/.72);
 const angles=[0,split,121.5,180],theta=mix(angles[panel],angles[panel+1],u);
 const base=Math.asin(.082*(1-smooth(theta/80))/radius(0,theta))/rad;
 const a=mix(base,87.55,t);
 let k=0;
 while(heights[k+1]<a)k++;
 const start=k?heights[k]:base;
 const f=(a-start)/(heights[k+1]-start);
 const r=cubic(radius(k-1,theta),radius(k,theta),radius(k+1,theta),radius(k+2,theta),f);
 const arc=(angles[panel+1]-angles[panel])*rad*r*Math.cos(a*rad);
 const seam=Math.min(u,1-u)*arc;
 const depth=.0027*Math.exp(-((seam/.006)**2))-.001*Math.exp(-(((seam-.011)/.007)**2));
 const rho=(r-depth)*Math.cos(a*rad);
 return {x:Math.sin(theta*rad)*rho,y:-.284+(r-depth)*Math.sin(a*rad),z:Math.cos(theta*rad)*rho-.31,
  seam,theta:theta*rad,along:theta*rad*.64};
}

// Follow the cut edges and the dart of the original Front Panel mask.
// Only the very top of the center seam is split in pattern space.
function curve(points,u){
 if(u<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
  const [x,b]=points[i];
  if(u<=x){const [p,a]=points[i-1];return mix(a,b,(u-p)/(x-p));}
 }
 return points.at(-1)[1];
}
const cut=[[0,.20],[.06,.245],[.13,.295],[.2,.338],[.3,.388],[.4,.429],[.5,.458],[.6,.479],[.7,.489],[.8,.495],[.9,.497],[.95,.492],[.98,.477]];
// Extend the actual dart edges behind the template's circular editor
// prompt. Treating the prompt as a cut line would pinch the print.
function frontUv(sign,u,t){
 const v=.036+.938*t+.042*Math.sin(Math.PI*t);
 const slope=.095*smooth(t/.27)*(1-smooth((t-.42)/.42))+.045*smooth((t-.6)/.16)*(1-smooth((t-.8)/.19));
 const center=.5+.012*smooth((t-.15)/.7);
 const outer=curve(cut,1-v+slope)-.008;
 const turn=Math.max(0,.152-.462*(1-v));
 const vertical=v-slope*u;
 return [center+sign*mix(turn,outer,u),vertical];
}
// Account for the extra fabric around the downward curl on each side.
// The inner edge crosses behind the circular prompt in this pattern too.
function billUv(x,z,q){
 const s=x*(.85+.15*x*x);
 return [.5+.5*s*(.936+.032*Math.sin(Math.PI*q)),.939-.922*(z+.093)/1.015+.061*(1-q)*(1-x*x)];
}

// Each patch has its own UVs on the common seam. Winding is reversed on
// mirrored panels and the lining, keeping the opening visible from below.
function surface(T){
 const p=[],uv=[],sewing=[],index=[];
 function grid(w,h,reverse,sample){
  const base=p.length/3;
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
   const [xyz,coords=[0,0],details=[1,1,0,0]]=sample(i,j);
   p.push(...xyz);uv.push(...coords);sewing.push(...details);
   if(i&&j){
    const c=base+j*(w+1)+i,b=c-w-1,a=b-1,d=c-1;
    if(reverse)index.push(a,d,b,b,d,c);
    else index.push(a,b,d,b,c,d);
   }
  }
 }
 function geometry(){
  const g=new T.BufferGeometry();
  for(const [name,array,size] of [['position',p,3],['uv',uv,2],['sewing',sewing,4]])
   g.setAttribute(name,new T.Float32BufferAttribute(array,size));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
 }
 return {grid,geometry};
}
// Opposing seam vertices share smooth lighting while keeping independent
// print coordinates. Do not smooth the sharp joint between bill and crown.
function shadeSeams(T,patches){
 const edges=new Map();
 for(const {geometry:g,ends} of patches){
  const {position:p,normal:n}=g.attributes;
  for(const i of ends){
   const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e6)).join();
   if(!edges.has(key))edges.set(key,[]);
   edges.get(key).push([n,i]);
  }
 }
 for(const set of edges.values())if(set.length>1){
  const sum=new T.Vector3();
  for(const [n,i] of set)sum.add(new T.Vector3().fromBufferAttribute(n,i));
  sum.normalize();
  for(const [n,i] of set)n.setXYZ(i,sum.x,sum.y,sum.z);
 }
}
const width=96,rows=144,wing=108,reach=84;
function panels(T){
 const front=surface(T),back=surface(T),inside=surface(T),band=surface(T);
 const outerEnds=[],backEnds=[],linerEnds=[];
 // The sweatband rolls under the crown, then turns back up inside it.
 const roll=[[0,0],[.002,-.005],[.008,-.009],[.017,-.01],[.024,-.008],[.029,-.003]];
 const cuff=11;
 let panelCount=0,rearCount=0;
 for(const sign of [1,-1])for(let part=0;part<3;part++){
  const base=Array.from({length:width+1},(_,i)=>crown(part,i/width,0));
  const gridIndex=part?rearCount++:sign>0?0:1;
  const verts=(rows+1)*(width+1);
  for(let j=0;j<=rows;j++){
   const off=gridIndex*verts+j*(width+1);
   (part?backEnds:outerEnds).push(off,off+width);
   if(j>=cuff){
    const v=(panelCount*(rows+2-cuff)+j-cuff)*(width+1);
    linerEnds.push(v,v+width);
   }
  }
  panelCount++;
  const liner=[],rim=[];
  (part?back:front).grid(width,rows,sign<0,(i,j)=>{
   const u=i/width,t=j/rows;
   const {x,y,z,seam,along}=j?crown(part,u,t):base[i];
   if(j===rows)rim.push([[sign*x,y,z],undefined,[seam,t*1.14,along,2]]);
   const inner=1-.018/Math.hypot(x,z+.31,y+.284);
   liner.push([[sign*x*inner,(y+.284)*inner-.284,(z+.31)*inner-.31],undefined,[seam,t*1.14,along,2]]);
   return [[sign*x,y,z],part?undefined:frontUv(sign,u,t),[seam,t*1.14,along,0]];
  });
  // Close the edge of the cloth around the button stem, even where
  // both sides are hidden inside the fastener.
  inside.grid(width,rows+1-cuff,sign>0,(i,j)=>j+cuff>rows?rim[i]:liner[(j+cuff)*(width+1)+i]);
  band.grid(width,roll.length+cuff,sign>0,(i,j)=>{
   const {x,y,z,theta,along}=base[i];
   if(j>=roll.length){
    const row=j-roll.length;
    const [[a,b,c]]=liner[row*(width+1)+i];
    const offset=.012*(1-smooth((row-cuff+2)/2));
    return [[a-sign*offset*Math.sin(theta),b,c-offset*Math.cos(theta)],undefined,[1,row*.0075,along,3]];
   }
   const [inset,lift]=roll[j];
   return [[sign*(x-inset*Math.sin(theta)),y+lift,z-inset*Math.cos(theta)],undefined,[1,lift,along,3]];
  });
 }
 const face=front.geometry(),sides=back.geometry(),lining=inside.geometry();
 shadeSeams(T,[{geometry:face,ends:outerEnds},{geometry:sides,ends:backEnds}]);
 shadeSeams(T,[{geometry:lining,ends:linerEnds}]);
 return {face,sides,lining,band:band.geometry()};
}

// Least-squares fit of the scan's upper bill. Blend to the actual band
// vertices at the root so both curved corners meet the crown exactly.
function height(x,z){
 const a=x*x;
 return -.17432+.23174*a-2.12535*a*a-.13554*z+.04421*z*z-1.41684*z*a+.19854*z*z*a+2.80205*a*a*z;
}
function brim(T){
 const top=surface(T),bottom=surface(T),edge=surface(T);
 const start=Array.from({length:wing+1},(_,i)=>i<=width?crown(0,i/width,0):crown(1,(i-width)/width,0));
 const W=start[wing].x;
 const tips=start.map((_,i)=>{
  const a=i/wing*1.42;
  return [W*Math.sin(a),.38+.542*Math.pow(Math.cos(a),.76)];
 });

 const point=(i,j)=>{
  const sign=Math.sign(i-wing),k=Math.abs(i-wing),q=j/reach;
  const {x:x0,y:y0,z:z0}=start[k],[xt,zt]=tips[k];
  const x=mix(x0,xt,q),z=mix(z0,zt,q);
  const y=height(x,z)+(y0-height(x0,z0))*(1-smooth(q/.5));
  return [[sign*x,y,z],billUv(sign*x/W,z,q),[1,0,q,1]];
 };
 const points=Array.from({length:(reach+1)*(2*wing+1)},(_,i)=>point(i%(2*wing+1),Math.floor(i/(2*wing+1))));
 // Measure the stitch rows along the actual curve of the bill, including
 // the sides. The two halves share one continuous thread phase.
 const outline=points.slice(-wing-1).map(p=>p[0]);
 for(let j=reach-1;j>=0;j--)outline.push(points[j*(2*wing+1)+2*wing][0]);
 const segments=[];
 let along=0;
 for(let i=1;i<outline.length;i++){
  const [x,y,z]=outline[i-1],[a,b,c]=outline[i],dx=a-x,dy=b-y,dz=c-z;
  const length=Math.hypot(dx,dy,dz);
  segments.push({x,y,z,dx,dy,dz,length,along});along+=length;
 }
 top.grid(2*wing,reach,true,(i,j)=>{
  const v=points[j*(2*wing+1)+i],[[x,y,z],,detail]=v;
  let nearest=.13*.13;
  for(const s of segments){
   const dx=Math.abs(x)-s.x,dy=y-s.y,dz=z-s.z;
   if(dx*dx+dz*dz>.025)continue;
   const t=Math.min(1,Math.max(0,(dx*s.dx+dy*s.dy+dz*s.dz)/(s.length*s.length)));
   const d=(dx-s.dx*t)**2+(dy-s.dy*t)**2+(dz-s.dz*t)**2;
   if(d<nearest){nearest=d;detail[1]=Math.sign(x)*(s.along+s.length*t);}
  }
  detail[0]=Math.sqrt(nearest);
  return v;
 });
 const thickness=.022;
 bottom.grid(2*wing,reach,false,(i,j)=>{
  const [[x,y,z],,data]=points[j*(2*wing+1)+i];
  return [[x,y-thickness,z],undefined,data];
 });
 // A rounded bound edge wraps the sides, leading edge and inner return.
 const path=[];
 for(let i=0;i<wing*2;i++)path.push(i);
 for(let j=0;j<reach;j++)path.push(j*(2*wing+1)+2*wing);
 for(let i=wing*2;i>0;i--)path.push(reach*(2*wing+1)+i);
 for(let j=reach;j>0;j--)path.push(j*(2*wing+1));
 const count=path.length;
 edge.grid(count,8,false,(i,j)=>{
  const [x,y,z]=points[path[i%count]][0];
  const [ax,,az]=points[path[(i+count-1)%count]][0],[bx,,bz]=points[path[(i+1)%count]][0];
  const a=j*Math.PI/8,off=.005*Math.sin(a)/Math.hypot(bz-az,bx-ax);
  return [[x+(bz-az)*off,y-thickness*(1-Math.cos(a))/2,z+(ax-bx)*off]];
 });
 return {top:top.geometry(),bottom:bottom.geometry(),edge:edge.geometry()};
}

// Keep stitching tone-on-tone with the user's ink. Filter the thread at
// grazing angles and at small preview sizes so it cannot turn into dots.
export function hatCloth(material){
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 sewing; varying vec4 vSew;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n vSew=sewing;');
  shader.fragmentShader=`
   varying vec4 vSew;
   float hatLine(float d,float radius){
    float aa=max(.00016,.65*fwidth(d));
    return (1.-smoothstep(max(0.,radius-aa),radius+aa,abs(d)))*min(1.,radius/aa);
   }
   float hatThread(float d,float along){
    float a=along*57.;
    float thread=1.-smoothstep(.29,.4,abs(fract(a)-.5));
    return hatLine(d,.00096)*mix(thread,.67,smoothstep(.16,.56,fwidth(a)));
   }
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    vec4 ink=texture2D(map,vMapUv);
    diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);
   #endif
   float dist=vSew.x, heightFromBand=vSew.y, arc=vSew.z;
   float seam=0.,thread=0.;
   if(vSew.w<.5){
    seam=.26*hatLine(dist,.0026)+.09*hatLine(heightFromBand-.012,.0027);
    thread=hatThread(dist-.012,heightFromBand)+hatThread(heightFromBand-.013,arc);
   }else if(vSew.w<1.5){
    for(int i=0;i<5;i++){
     float d=dist-(.018+.024*float(i));
     seam+=.105*hatLine(d,.0024);
     thread+=hatThread(d,heightFromBand);
    }
    seam+=.15*hatLine(dist,.004);
   }else if(vSew.w<2.5){
    seam=.37*hatLine(dist,.03);
    thread=hatThread(dist-.021,heightFromBand);
   }else{
    seam=.2*hatLine(heightFromBand-.059,.0025);
    thread=hatThread(heightFromBand-.059,arc);
   }
   diffuseColor.rgb=diffuseColor.rgb*(1.-seam+.21*thread)+vec3(.004)*thread;
  `);
 };
 return material;
}

export function finishHat(source,T){
 const pos=source.geometry?.attributes.position,idx=source.geometry?.index;
 if(!source.parent||pos?.count!==295786||idx?.count!==1500000||
    positionFingerprint(pos.array)!==3326373318||positionFingerprint(idx.array)!==1646225936){
  console.error('Hat model changed; fitted cap cannot be used');
  return null;
 }
 const group=new T.Group();
 group.name='MQD_Hat_Zones';
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 const {face,sides,lining,band}=panels(T),{top,bottom,edge}=brim(T);
 function add(name,geometry,hex,stitched=true){
  const m=new T.MeshStandardMaterial({roughness:.84,color:hex});
  const mesh=new T.Mesh(geometry,stitched?hatCloth(m):m);
  mesh.name='Hat_'+name;group.add(mesh);
  return mesh;
 }
 const front=add('Front_Panel',face,0xf5f5f5),bill=add('Top_of_Bill',top,0xf5f5f5);
 // Revolve the cap button and its underside around the original axis.
 function lathe(profile){
  const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),72);
  // Each cap ends in a fan. Omit the zero-area halves of the pole quads.
  const faces=[],n=profile.length;
  for(let i=0;i<72;i++)for(let j=0;j<n-1;j++){
   const a=i*n+j,b=a+n;
   if(j>0)faces.push(a,b,a+1);
   if(j<n-2)faces.push(b+1,a+1,b);
  }
  g.setIndex(faces);
  return g.translate(0,0,-.31);
 }
 const button=lathe([[0,.451],[.037,.451],[.043,.454],[.045,.459],[.044,.466],[.04,.472],[.034,.477],[.025,.481],[.014,.484],[0,.485]]);
 add('Trim',button,0xf5f5f5,false).material.color=front.material.color;
 add('Rest',sides,0x111111);
 add('Lining',lining,0x34343a).material.emissive.setHex(0x121216);
 add('Sweatband',band,0x19191d).material.emissive.setHex(0x0a0a0a);
 add('Underside',bottom,0x1b1b1e).material.emissive.setHex(0x0c0c0e);
 add('Binding',edge,0x111111,false);
 add('Fastener',lathe([[0,.426],[.025,.426],[.034,.428],[.039,.434],[.038,.453],[0,.454]]),0x19191d,false);
 source.parent.add(group);source.visible=false;group.updateMatrixWorld(true);
 return new Map([['Front Panel',front],['Top of Bill',bill]]);
}

export function paintHat(zones,T,stateFor,canvasFor,anisotropy){
 for(const [zone,{material}] of zones){
  const state=stateFor(zone);
  material.color.set(state.background||'#ffffff');
  material.map?.dispose();
  material.map=null;
  if(state.layers.some(layer=>layer.visible!==false)){
   const map=new T.CanvasTexture(canvasFor(zone,1600));
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=anisotropy;
   material.map=map;
  }
  material.needsUpdate=true;
 }
 return true;
}
