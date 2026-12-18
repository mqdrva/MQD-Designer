import {dimensions} from './catalog.js?v=metal1';

// In a full tumbler wrap x and y are percentages of the unrolled print area.
// The usable pan distance on each axis is half the surplus image on that axis.
// Round inward to a half-step so the last nudge cannot expose a strip.
export function wrapBounds(s){
  if(s.p.id!=='tumbler'||s.layout!=='wrap'||!s.image)return null;
  const [w,h]=dimensions(s);
  const iw=s.image.naturalWidth||s.image.width,ih=s.image.naturalHeight||s.image.height;
  const fit=Math.min(w/iw,h/ih);
  const minimum=Math.ceil(100*Math.max(w/iw,h/ih)/fit-1e-8);
  const room=ratio=>Math.max(0,Math.floor(ratio*s.scale-100+1e-8)/2);
  const x=room(fit*iw/w),y=room(fit*ih/h);
  return {minimum,x,y,covered:s.scale>=minimum&&Math.abs(s.x)<=x&&Math.abs(s.y)<=y}
}

export function confineWrap(s){
  let bounds=wrapBounds(s);
  if(!bounds){s.lockWrap=false;return}
  if(bounds.minimum>350)s.lockWrap=false;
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
