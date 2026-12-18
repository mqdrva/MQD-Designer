import {collarContour} from './tshirt-collar-contour.js';

export function collarAt(u){
 const n=collarContour.length,s=u*n,i=Math.floor(s),t=s-i;
 const a=collarContour[i%n],b=collarContour[(i+1)%n];
 return a.map((v,k)=>v+(b[k]-v)*t);
}

// The upper edge follows the scanned contour. The lower edge uses the exact
// cut points on both body panels, so no bit of the lining can peek through.
export function refineTshirtCollar(outer,oldInterior,THREE,color='#FFFFFF',neck=[]){
 const positions=[],uv=[],outside=[],inside=[],thickness=.006;
 const samples=neck.length?neck.map(([p])=>({p,u:.5+Math.atan2(p[2]+.07,p[0])/(2*Math.PI)})).sort((a,b)=>a.u-b.u)
  :collarContour.map(([r,y],i)=>{const u=i/collarContour.length,a=2*Math.PI*(u-.5);return {u,p:[r*Math.cos(a),y,r*Math.sin(a)-.07]};});
 const n=samples.length;
 for(let i=0;i<=n;i++){
  const {u,p}=samples[i%n],a=2*Math.PI*(u-.5),[,,r,y]=collarAt(u);
  const c=Math.cos(a),s=Math.sin(a);
  positions.push(p[0],p[1],p[2],r*c,y,r*s-.07,(r-thickness)*c,y,(r-thickness)*s-.07,
   p[0]-thickness*c,p[1],p[2]-thickness*s);
  const t=i===n?1+u:u;
  uv.push(t,0,t,1,t,1,t,0);
 }
 for(let i=0;i<n;i++)for(let edge=0;edge<4;edge++){
  const a=i*4+edge,b=i*4+(edge+1)%4,c=(i+1)*4+edge,d=(i+1)*4+(edge+1)%4;
  (edge===0?outside:inside).push(a,b,c,b,d,c);
 }
 function geometry(indices){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  // The cut has irregularly spaced samples. Blend across the wrap and
  // adjacent faces so the rib doesn't catch light in narrow, bright streaks.
  const normal=g.attributes.normal,source=normal.clone();
  for(let i=0;i<=n;i++)for(let edge=0;edge<4;edge++){
   const sum=new THREE.Vector3(),v=new THREE.Vector3();
   for(let j=-4;j<=4;j++){
    const k=(i+j+n)%n;
    sum.addScaledVector(v.fromBufferAttribute(source,4*k+edge),5-Math.abs(j));
   }
   sum.normalize();
   normal.setXYZ(i*4+edge,sum.x,sum.y,sum.z);
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  return g;
 }
 outer.geometry.dispose();outer.geometry=geometry(outside);outer.material.side=THREE.DoubleSide;
 if(oldInterior)oldInterior.visible=false;
 const liner=new THREE.Mesh(geometry(inside),new THREE.MeshStandardMaterial({color,roughness:1,metalness:0,side:THREE.DoubleSide}));
 liner.name='MQD_Tshirt_Collar_Closed_Liner';liner.userData.neutralNeckInterior=true;
 outer.parent.add(liner);return liner;
}
