import {dimensions,panels,panelCap} from './catalog.js?v=metal1';

// Use the same print face and contain scale as flatArt. Round travel inward
// to a half step so the last nudge cannot expose a strip.
export function imageBounds(s){
  if(!s.image)return null;
  const [width,h]=dimensions(s),w=width*panels(s)[0][1];
  const iw=s.image.naturalWidth||s.image.width,ih=s.image.naturalHeight||s.image.height;
  const fit=Math.min(w*panelCap(s)/iw,h/ih);
  const minimum=Math.ceil(100*Math.max(w/iw,h/ih)/fit-1e-8);
  const room=ratio=>Math.max(0,Math.floor(ratio*s.scale-100+1e-8)/2);
  const x=room(fit*iw/w),y=room(fit*ih/h);
  return {minimum,x,y,covered:s.scale>=minimum&&Math.abs(s.x)<=x&&Math.abs(s.y)<=y}
}

// A portrait on a wide mug wrap can need more than the usual 350%.
// Permit exactly enough extra zoom for coverage, including after a copy.
export function maxScale(s){
  return Math.max(350,imageBounds(s)?.minimum||0)
}
export function wrapBounds(s){
  return s.p.id==='tumbler'&&s.layout==='wrap'?imageBounds(s):null
}

export function confineWrap(s){
  let bounds=wrapBounds(s);
  if(!bounds){s.lockWrap=false;return}
  if(!s.lockWrap){
    // Zooming back out after a large pan must leave the image reachable.
    for(const axis of ['x','y']){
      const limit=Math.max(45,bounds[axis]);
      s[axis]=Math.max(-limit,Math.min(limit,s[axis]))
    }
    return
  }
  if(s.scale<bounds.minimum){
    s.scale=bounds.minimum;
    bounds=wrapBounds(s)
  }
  for(const key of ['x','y'])s[key]=Math.max(-bounds[key],Math.min(bounds[key],s[key]))
}
