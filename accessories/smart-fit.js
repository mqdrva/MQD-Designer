import {dimensions,panels,panelCap} from './catalog.js?v=metal1';
import {imageBounds} from './placement.js?v=fill2';
import {textLayout} from './art.js?v=all1';

const styleKeys=['image','file','sample','background','text','font','bold','italic','color',
  'letterSpacing','strokeColor','strokeWidth','align'];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

function panel(s){
  const [width,h]=dimensions(s),w=width*panels(s)[0][1];
  return {w,h,span:w*panelCap(s)}
}

// Use one actual print face, not the width of the whole mug template. Allow
// clearance around a key ring, natural edges, rounded corners and curved sides.
export function safeArea(s){
  const {w,h,span}=panel(s);
  const margin={slate:.06,keychain:.05,mousepad:.035,magnet:.03,mug:.05,tumbler:.05}[s.p.id]||0;
  const top=s.p.id==='keychain'?.17:margin;
  const face=s.p.round&&s.layout==='wrap'?(s.p.sideWidth||w*.275):span;
  return {w:face*(1-2*margin),h:h*(1-top-margin),x:0,y:h*(top-margin)/2}
}

function imageRatio(s){
  const im=s.image;
  return im?(im.naturalWidth||im.width)/(im.naturalHeight||im.height):0
}
function imageBox(s){
  const {span,w,h}=panel(s),ratio=imageRatio(s);
  const width=Math.min(span,h*ratio)*s.scale/100;
  return {x:s.x*w/100,y:s.y*h/100,w:width,h:width/ratio}
}

// Measure at print scale, with a small allowance for font rasterization.
export function textBox(g,s){
  const {w,h,span}=panel(s),dpi=300;
  const {px,tw,shift,stroke}=textLayout(g,s,span*dpi,h*dpi);
  const m=g.measureText(s.text);
  const half=Math.max(px*.57,m.actualBoundingBoxAscent||0,m.actualBoundingBoxDescent||0)+px*stroke/2;
  return {x:s.tx*w/100+shift/dpi,y:s.ty*h/100,w:tw/dpi,h:half*2/dpi,px,shift:shift/dpi}
}

function bounds(a,b){
  if(!b)return a;
  const left=Math.min(a.x-a.w/2,b.x-b.w/2),right=Math.max(a.x+a.w/2,b.x+b.w/2);
  const top=Math.min(a.y-a.h/2,b.y-b.h/2),bottom=Math.max(a.y+a.h/2,b.y+b.h/2);
  return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top}
}
function offset(value,extent,limit,center,span,shift=0){
  const room=Math.max(0,(limit-extent)/2);
  return clamp((clamp(value,center-room,center+room)-shift)*100/span,-45,45)
}

// Each candidate is a new draft. Only the immutable upload and its decoded
// image are shared. Never copy a product, paid upgrade, view, history or price.
export function fitDesign(source,target,mode,g){
  const s={...target,x:0,y:0,tx:0,ty:0,scale:100,size:100,lockWrap:false,view:'preview',angle:0};
  for(const key of styleKeys)s[key]=source[key];
  const hasText=!!s.text.trim();
  const words=hasText?textBox(g,source):null;
  const photo=s.image?imageBox(source):null;
  const fill=mode==='fill'&&!!photo;
  const group=fill?photo:photo?bounds(photo,words):null;
  // A single continuous wrap covers the printable area on drinkware.
  // The mug template still excludes the handle and rim clearances.
  if(fill&&s.p.round)s.layout='wrap';
  if(['canvas','metal','puzzle'].includes(s.p.id)){
    s.landscape=group?group.w>group.h:source.landscape
  }
  const {w,h}=panel(s),safe=safeArea(s);
  let tx=source.tx*safe.w/100,ty=safe.y+source.ty*safe.h/100,size=source.size;
  if(photo){
    if(fill){
      s.scale=imageBounds(s).minimum;
      const limit=imageBounds(s),placed=imageBox(s);
      // Retain the point the customer put in the center of the source.
      // Stop at the edge of the new crop, even with a very different shape.
      const pan=(value,room)=>{
        const max=s.p.id==='tumbler'?room:Math.min(45,room);
        return max ? clamp(Math.round(value*2)/2,-max,max) : 0
      };
      s.x=pan(100*photo.x/photo.w*placed.w/w,limit.x);
      s.y=pan(100*photo.y/photo.h*placed.h/h,limit.y);
      s.lockWrap=s.p.id==='tumbler'
    }else{
      const base=imageBox(s);
      // Scale the composition together, then keep both editable layers within
      // their limits even when the source had been dragged outside the panel.
      const k=Math.min(safe.w/group.w,safe.h/group.h);
      s.scale=clamp(Math.floor(100*photo.w*k/base.w+1e-8),10,100);
      const placed=imageBox(s);
      s.x=offset((photo.x-group.x)*k,placed.w,safe.w,0,w);
      s.y=offset(safe.y+(photo.y-group.y)*k,placed.h,safe.h,safe.y,h);
      if(words){
        tx=(words.x-group.x)*k;ty=safe.y+(words.y-group.y)*k;
        size=100*words.px*k/textBox(g,s).px
      }
    }
  }
  if(hasText){
    s.size=clamp(Math.round(size),25,220);
    let b=textBox(g,s);
    const factor=Math.min(1,safe.w*.97/b.w,safe.h*.97/b.h);
    if(factor<1){
      s.size=Math.max(25,Math.floor(s.size*factor));b=textBox(g,s)
    }
    if(!photo||mode==='fill')tx+=b.shift;
    s.tx=offset(tx,b.w,safe.w,0,w,b.shift);
    s.ty=offset(ty,b.h,safe.h,safe.y,h)
  }
  return s
}
export function fillsFace(s){
  return !!imageBounds(s)?.covered
}
