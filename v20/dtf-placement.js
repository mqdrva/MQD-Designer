// All coordinates are in physical inches. The editor retains the full layer
// so it can be panned back into view without throwing away any source pixels.
export const dtfSize={width:12,height:16}

// Keep the existing production contract of at least 5% of each original
// dimension. No oversize pixels have to leave the sheet for printing.
const remaining=(p,axis)=>!p.crop?1:axis==='width'?1-p.crop.left-p.crop.right:1-p.crop.top-p.crop.bottom

export function moveDtf(p,x,y,source=p) {
  const overlap=(axis)=>Math.min(p[axis],Math.max(.1,p[axis]*.05/remaining(source,axis)))
  const ox=overlap('width'),oy=overlap('height')
  p.x=Math.max(ox-p.width,Math.min(dtfSize.width-ox,x))
  p.y=Math.max(oy-p.height,Math.min(dtfSize.height-oy,y))
  return p
}

export function scaleDtf(original,width,horizontal=0,vertical=0){
  const ratio=original.height/original.width
  const w=Math.min(Math.min(8,20*remaining(original,'width'))*dtfSize.width,
    Math.min(8,20*remaining(original,'height'))*dtfSize.height/ratio,Math.max(.12,width))
  const height=w*ratio
  return moveDtf({width:w,height},
    original.x+(original.width-w)*(1-horizontal)/2,
    original.y+(original.height-height)*(1-vertical)/2,original)
}

export function frameDtf(original,fill){
  const scale=(fill?Math.max:Math.min)(dtfSize.width/original.width,dtfSize.height/original.height)
  const size=scaleDtf(original,original.width*scale)
  return moveDtf(size,(dtfSize.width-size.width)/2,(dtfSize.height-size.height)/2,original)
}

// Compose any intentional source crop with the crop imposed by the sheet.
// Use this exact window for the preview and order. Never crop a proof twice.
export function printWindow({x,y,width,height,crop}) {
  const left=Math.max(0,x),top=Math.max(0,y)
  const right=Math.min(dtfSize.width,x+width),bottom=Math.min(dtfSize.height,y+height)
  if(!(right>left && bottom>top))throw Error('Move the artwork onto the sheet.')
  if(x>=0 && y>=0 && x+width<=dtfSize.width && y+height<=dtfSize.height)
    return {x,y,width,height,crop}
  const c=crop||{left:0,right:0,top:0,bottom:0}
  const sx=(1-c.left-c.right)/width,sy=(1-c.top-c.bottom)/height
  return {x:left,y:top,width:right-left,height:bottom-top,crop:{
    left:c.left+(left-x)*sx,top:c.top+(top-y)*sy,
    right:c.right+(x+width-right)*sx,bottom:c.bottom+(y+height-bottom)*sy
  }}
}
