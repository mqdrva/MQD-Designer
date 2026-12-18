import {dimensions,panels,wrapGeometry,panelCap,isMugWrap} from './catalog.js?v=metal1';
// Browsers normally tag PNGs at 96 ppi. Write actual panel density without
// re-encoding the image or changing even one print pixel.
export async function metalDensity(png){
  const scale=5906; // pixels per meter, 150 ppi rounded to the nearest integer
  const chunk=new Uint8Array(21),dv=new DataView(chunk.buffer);
  dv.setUint32(0,9);dv.setUint32(4,0x70485973); // pHYs
  dv.setUint32(8,scale);dv.setUint32(12,scale);chunk[16]=1;
  let crc=0xffffffff;
  for(const byte of chunk.subarray(4,17)){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  dv.setUint32(17,crc^0xffffffff);
  let pos=33;
  while(pos+12<=png.size){
    const header=new DataView(await png.slice(pos,pos+8).arrayBuffer());
    const size=header.getUint32(0),type=header.getUint32(4);
    if(type===0x70485973||type===0x49444154){
      const end=type===0x70485973?pos+size+12:pos;
      return new Blob([png.slice(0,pos),chunk,png.slice(end)],{type:'image/png'})
    }
    pos+=size+12
  }
  throw Error('Could not prepare the metal print. Please try again.')
}
export function accessoryFamily(name){
  return name==='Impact'?'Impact, Anton, sans-serif':'"'+name+'", sans-serif'
}
export function accessoryFont(s,px){
  return (s.italic?'italic ':'normal ')+(s.bold===false?400:800)+' '+px+'px '+accessoryFamily(s.font)
}
const tau=2*Math.PI;
export function surface(w,h){
  const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c;
}
// Share font measurement with Smart Fit so the copied text stays editable.
export function textLayout(g,s,spanX,H){
  const unit=Math.min(spanX,H);
  const stroke=(s.strokeWidth||0)/100;
  function measure(px){
    g.font=accessoryFont(s,px);
    if('letterSpacing' in g)g.letterSpacing=px*((s.letterSpacing||0)/100)+'px';
    const m=g.measureText(s.text);
    return Math.max(m.width,2*(m.actualBoundingBoxLeft||0),2*(m.actualBoundingBoxRight||0))+px*stroke
  }
  g.textAlign='center';g.textBaseline='middle';
  const base=unit*.135,available=spanX*.94;
  const px=base*Math.min(1,available/Math.max(1,measure(base)))*s.size/100;
  const tw=measure(px),gap=Math.max(0,available-tw)/2;
  const shift=s.align==='left'?-gap:s.align==='right'?gap:0;
  return {px,tw,shift,stroke}
}
export function flatArt(s,limit=1200){
  const [w,h]=dimensions(s),k=limit/Math.max(w,h),c=surface(w*k,h*k),g=c.getContext('2d');
  const W=c.width,H=c.height,boxes=[];
  // Fill only active print panels. The rest stays transparent, including the mug handle gap.
  // Paint contiguous panels in one pass so a full tumbler has no center seam.
  const parts=panels(s);
  if(s.background){
    g.fillStyle=s.background;
    if(s.p.id==='tumbler' && parts.length===2)g.fillRect(0,0,W,H);
    else for(const [mid,span] of parts)g.fillRect((mid-span/2)*W,0,span*W,H);
  }
  for(const [mid,span] of parts){
    const pw=span*W,cap=panelCap(s);
    // Track the visible part of each layer for selection. Never paint controls on print art.
    function record(layer,x,y,w,h){
      const left=Math.max(x-w/2,mid*W-pw/2),right=Math.min(x+w/2,mid*W+pw/2);
      const top=Math.max(y-h/2,0),bottom=Math.min(y+h/2,H);
      if(right>left&&bottom>top)boxes.push({layer,span,x:(left+right)/(2*W),y:(top+bottom)/(2*H),w:(right-left)/W,h:(bottom-top)/H})
    }
    const spanX=pw*cap;
    g.save();g.beginPath();g.rect(mid*W-pw/2,0,pw,H);g.clip();
    const image=s.image || (s.sample && document.getElementById('brandLogo'));
    if(image){
      // Use intrinsic image dimensions, independent of the header's CSS size.
      const iw=image.naturalWidth??image.width,ih=image.naturalHeight??image.height;
      if(iw && ih){
        const x=mid*W+pw*s.x/100, y=H*(.5+s.y/100);
        let width=spanX,height=H;
        if(!s.image){
          // Keep a wrap sample on the forward-facing arc and clear of the keychain hole.
          if(s.p.round && s.layout==='wrap')width=s.p.id==='mug'?W*s.p.sideWidth/dimensions(s)[0]:W*.275;
          width*=s.p.round?.95:.78;
          height*=.78;
        }
        const scale=Math.min(width/iw,height/ih)*s.scale/100;
        const a=iw*scale,b=ih*scale;
        record('art',x,y,a,b);g.drawImage(image,x-a/2,y-b/2,a,b)
      }
    }
    if(s.text){
      const x=mid*W+s.tx*pw/100,y=H*(.5+s.ty/100);
      const {px,tw,shift,stroke}=textLayout(g,s,spanX,H);
      const cx=x+shift;
      if(stroke){
        g.lineJoin='round';g.strokeStyle=s.strokeColor;g.lineWidth=px*stroke;
        g.strokeText(s.text,cx,y)
      }
      g.fillStyle=s.color;g.fillText(s.text,cx,y);
      record('text',cx,y,tw,px*(1+stroke))
    }
    g.restore()
  }
  return {c,boxes}
}
function shape(g,id,w,h,edge=false){
  g.beginPath();
  if(id==='keychain'){
    g.rect(-w/2,-h/2,w,h);g.moveTo(w*.04,-h*.405);g.arc(0,-h*.405,w*.04,0,tau,true)
  }else if(id==='slate'){
    for(let j=0;j<4;j++){
      for(let i=0;i<62;i++){
        let r=(Math.sin(j*50+i*451)*.4+Math.cos(i*11)*.35+1)*w*(edge?.008:.019);
        let t=i/62-.5;let x=[t*w,w/2-r,-t*w,-w/2+r][j],y=[-h/2+r,t*h,h/2-r,-t*h][j];
        if(i===0&&j===0)g.moveTo(x,y);else g.lineTo(x,y)
      }
    }g.closePath()
  }else g.roundRect(-w/2,-h/2,w,h,id==='mousepad'?w*.065:id==='magnet'?w*.042:1)
}
function puzzle(g,w,h){
  for(let axis=0;axis<2;axis++){
    g.save();if(axis)g.rotate(Math.PI/2);g.beginPath();
    let a=axis?h:w,b=axis?w:h,nx=a>b?6:5,ny=a>b?5:6,l=a/nx;
    for(let j=1;j<ny;j++){
      let y=-b/2+j*b/ny;g.moveTo(-a/2,y);
      for(let i=0;i<nx;i++){
        const x=-a/2+i*l,d=((j+i)%2?1:-1)*l*.24;
        g.lineTo(x+l*.4,y);g.bezierCurveTo(x+l*.58,y+d*.1,x+l*.15,y+d,x+l*.5,y+d);
        g.bezierCurveTo(x+l*.85,y+d,x+l*.42,y+d*.1,x+l*.6,y);g.lineTo(x+l,y)
      }
    }g.lineWidth=Math.max(.8,w/440);g.strokeStyle='#23324288';g.stroke();g.restore()
  }
}
// Render specular highlights in panel coordinates. They follow the viewing angle,
// never the customer's image, so neither the print nor the editing surface gets glare.
function metalSurface(g,w,h,angle,light){
  const x=-w/2,y=-h/2,u=Math.min(w,h);
  const gradient=(x1,y1,x2,y2,stops)=>{
    const paint=g.createLinearGradient(x1,y1,x2,y2);
    for(const [at,color] of stops)paint.addColorStop(at,color);
    return paint
  };
  g.fillStyle=gradient(x,y,-x,-y,[
    [0,'#233c5b29'],[.26,'#7d99ac0c'],[.47,'#ffffff00'],[.78,'#172f4d0d'],[1,'#0c203a35']]);
  g.fillRect(x,y,w,h);
  // A bank of diffuse strip lights, with a narrow catchlight at the polished edge.
  const sweep=(angle*.33+light)*w, tilt=.43+angle*.08;
  const span=(w+h*tilt)/(1+tilt*tilt);
  g.fillStyle=gradient(x+sweep,y,x+sweep+span,y+tilt*span,[
    [0,'#e1f4ff00'],[.085,'#daeaff28'],[.14,'#ffffff60'],[.144,'#ffffff0b'],
    [.159,'#ffffff05'],[.164,'#ffffff61'],[.2,'#ffffff39'],[.303,'#ffffff1d'],
    [.337,'#ffffff49'],[.341,'#ffffff03'],[.45,'#ffffff00'],[.75,'#ffffff00'],
    [.812,'#e6f5ff0c'],[.853,'#effaff34'],[.86,'#ffffff03'],[1,'#fff0']]);
  g.fillRect(x,y,w,h);
  const edge=Math.max(1,u*.0045);
  g.lineWidth=edge;
  g.strokeStyle=gradient(x,y,-x,-y,[
    [0,'#788591'],[.12,'#ffffff'],[.31,'#f1f7ff'],[.47,'#899299'],[.77,'#ffffff'],[1,'#707c8c']]);
  g.strokeRect(x+edge/2,y+edge/2,w-edge,h-edge);
}
export function board(g,s,art,W,H,edit=false,light=0){
  let id=s.p.id, metal=id==='metal', ratio=metal?dimensions(s)[0]/dimensions(s)[1]:art.width/art.height, key=id==='keychain',angle=edit?0:s.angle;
  const partial=edit&&isMugWrap(s);
  const factor=partial ? .84*dimensions(s)[1]/s.p.bodyHeight : key&&!edit ? .68 : .84;
  const w=Math.min(W*.85*(partial?dimensions(s)[0]/(2*Math.PI*s.p.radius):1),H*factor*ratio),h=w/ratio;
  const cx=W/2,cy=H/2+(key&&!edit?H*.096:0);
  const face={x:cx-w/2,y:cy-h/2,w,h};
  g.save();g.translate(cx,cy);
  if(!edit){
    let deep=metal?Math.max(1,Math.min(w,h)*.009):w*({canvas:.065,mousepad:.016,magnet:.02,slate:.046,keychain:.039,puzzle:.01}[id]||.01);
    g.transform(angle?.86:1,-angle*(metal?.065:.105),0,1,-angle*deep/2,0);
    let rim;
    if(metal){
      rim=g.createLinearGradient(0,-h/2,0,h/2);
      ['#5e6873','#cbd5db','#f5fbff','#83919b','#313e4d','#c4d1d9','#546173'].forEach((c,i)=>rim.addColorStop(i/6,c));
    }
    if(key){
      g.strokeStyle='#828b96';g.lineWidth=w*.027;g.beginPath();g.arc(0,-h*.61,w*.135,0,tau);g.stroke();
      g.strokeStyle='#eaf1f6';g.lineWidth=w*.01;g.stroke()
    }
    for(let i=Math.ceil(deep);i>=1;i--){
      g.save();g.translate(angle*i,i*.35);
      if(i===Math.ceil(deep)){g.shadowColor='#10182848';g.shadowBlur=w*.065;g.shadowOffsetY=w*.055}
      shape(g,id,w,h,true);g.fillStyle=metal?rim:['slate','mousepad','magnet'].includes(id)?'#272a30':'#b3bac5';g.fill('evenodd');g.restore()
    }
    if(id==='slate'){shape(g,id,w,h,true);g.fillStyle='#33353a';g.fill()}
  }
  if(partial){
    const marginX=w*s.p.handleGap/dimensions(s)[0],marginY=h*s.p.rimGap/dimensions(s)[1];
    g.fillStyle='white';g.fillRect(-w/2-marginX,-h/2-marginY,w+2*marginX,h+2*marginY)
  }
  if(edit){g.fillStyle='white';g.fillRect(-w/2,-h/2,w,h)}
  shape(g,id,w,h);g.save();g.clip('evenodd');g.fillStyle='white';g.fillRect(-w/2,-h/2,w,h);
  g.drawImage(art,-w/2,-h/2,w,h);
  if(!edit&&metal)metalSurface(g,w,h,angle,light);
  if(!edit&&id==='puzzle')puzzle(g,w,h);
  g.restore();
  if(edit){
    g.strokeStyle='#667085';g.lineWidth=1.5;g.stroke();
    g.setLineDash([6,5]);g.strokeStyle='#d21e3d';g.lineWidth=1.6;
    if(id==='mug'){
      for(const [mid,span] of panels(s))g.strokeRect((mid-.5-span/2)*w,-h/2,span*w,h);
    }else{
      if(key){
        g.beginPath();g.rect(-w*.45,-h*.45,.9*w,.9*h);
        g.moveTo(w*.063,-h*.405);g.arc(0,-h*.405,w*.063,0,tau);
      }else shape(g,id,w*.9,h*.9);
      g.stroke();
      if(s.p.round && s.layout!=='wrap'){
        for(let [m] of panels(s)){g.strokeRect((m-.5-.135)*w,-h*.44,.27*w,.88*h)}
      }
    }
  }else if(s.p.displayStand){
    // The two stand feet belong to the mockup only, never the printable design.
    g.save();
    for(const side of [-1,1]){
      g.save();g.translate(side*w*.275,h*.5);
      g.shadowColor='#18202b45';g.shadowBlur=w*.018;g.shadowOffsetY=w*.012;
      g.fillStyle='#171b20';g.beginPath();g.roundRect(-w*.074,0,w*.148,h*.053,w*.012);g.fill();
      g.shadowColor='transparent';
      const edge=g.createLinearGradient(-w*.04,0,w*.04,0);
      edge.addColorStop(0,'#101317');edge.addColorStop(.26,'#444a51');edge.addColorStop(1,'#16191e');
      g.fillStyle=edge;g.beginPath();g.roundRect(-w*.04,-h*.038,w*.08,h*.079,w*.013);g.fill();
      g.restore()
    }
    g.restore()
  }else if(key){
    g.beginPath();g.ellipse(0,-h*.492,w*.039,h*.096,0,0,tau);g.strokeStyle='#808995';g.lineWidth=w*.024;g.stroke();g.strokeStyle='#e9eff4';g.lineWidth=w*.009;g.stroke()
  }
  g.restore();return face
}
// The lightweight projection also supplies product thumbnails on devices without WebGL.
export function projection(g,s,art,W,H){
  const mug=s.p.id==='mug',geo=wrapGeometry(s),a=mug?s.p.bodyHeight/(2*geo.r):2.8;
  const w=Math.min(W*(mug?.55:.68),H*.78/a),h=w*a,r=w/2;
  g.save();g.translate(W/2-(mug?w*.095:0),H/2);
  g.fillStyle='#15203219';g.beginPath();g.ellipse(0,h*.52,r*.99,r*.13,0,0,tau);g.fill();
  function handle(){
    const sign=Math.cos(geo.spin)>0?1:-1;
    g.beginPath();g.ellipse(Math.cos(geo.spin)*r*.94,0,r*.62*Math.abs(Math.cos(geo.spin)),h*.34,sign>0?0:Math.PI,-Math.PI/2,Math.PI/2);
    g.strokeStyle='#bdc4ce';g.lineWidth=w*.115;g.stroke();g.strokeStyle='#fcfcfd';g.lineWidth=w*.088;g.stroke()
  }
  let near=mug&&Math.sin(geo.spin)<0;
  if(mug&&!near)handle();
  g.fillStyle="white";g.fillRect(-r,-h/2+r*.13,w,h);
  for(let i=0;i<Math.ceil(w);i++){
    const f=(i+.5)/Math.ceil(w)*2-1,v=(Math.asin(f)-geo.spin-geo.start+tau*3)%tau/geo.arc;
    let y=-h/2+r*.14*Math.sqrt(1-f*f);
    g.fillStyle='#fff';g.fillRect(i-r,y,1.2,h);
    const printHeight=mug?h*geo.height/s.p.bodyHeight:h;
    if(v<1)g.drawImage(art,Math.floor(v*art.width),0,1,art.height,i-r,y+(h-printHeight)/2,1.2,printHeight)
  }
  let grad=g.createLinearGradient(-r,0,r,0);
  ['#17223848','#ffffff29','#ffffff00','#1f355719','#23314b4c'].forEach((c,i)=>grad.addColorStop(i/4,c));
  g.fillStyle=grad;g.fillRect(-r,-h/2+r*.12,w,h);
  if(near)handle();
  for(let i=0;i<3;i++){
    g.beginPath();g.ellipse(0,-h/2-(mug?0:i*r*.04),r*(1-i*.055),r*.15,0,0,tau);
    g.fillStyle=(mug?['#d7dae0','#fff','#abb2bc']:['#596776','#a9b7c7','#e6eef7'])[i];g.fill()
  }g.restore()
}

// Keep the simulated raised edge out of the flat print artwork and original upload.
export function previewArt(s,limit=1200){
  const art=flatArt(s,limit);
  if(!s.raised||!s.p.raisedCents)return art;
  const face=flatArt({...s,background:null},limit).c;
  const c=art.c,g=c.getContext('2d'),offset=Math.max(1,Math.round(limit/440));
  const relief=surface(c.width,c.height),edge=relief.getContext('2d');
  g.save();g.beginPath();
  for(const [mid,span] of panels(s))g.rect((mid-span/2)*c.width,0,span*c.width,c.height);
  g.clip();
  // Offset the silhouette underneath, then highlight the top edge inside it.
  for(const sign of [1,-1]){
    edge.clearRect(0,0,c.width,c.height);edge.save();
    if(sign===1){
      edge.drawImage(face,offset,offset*1.5);
      edge.globalCompositeOperation='destination-out';edge.drawImage(face,0,0)
    }else{
      edge.drawImage(face,0,0);
      edge.globalCompositeOperation='destination-out';edge.drawImage(face,offset,offset)
    }
    edge.globalCompositeOperation='source-in';
    edge.fillStyle=sign===1?'rgba(12,18,22,.55)':'rgba(255,255,255,.65)';
    edge.fillRect(0,0,c.width,c.height);edge.restore();g.drawImage(relief,0,0)
  }
  g.restore();return art
}
