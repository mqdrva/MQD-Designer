import sharp from 'sharp'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import engine from './engine.cjs'
import {recipe,screenDefaults} from '../v20/studio/profiles.js'
import {garmentInk} from '../v20/studio/fabric.js'
import {transferLayout} from '../supabase/functions/_shared/mqd-transfers.js'
import {UploadError} from '../supabase/functions/_shared/mqd-upload-guard.js'

export const requireValid=(ok,reason='Check your print settings and try again.')=>{if(!ok)throw new UploadError(reason,400)}
const hex=v=>typeof v==='string' && /^#[a-f0-9]{6}$/i.test(v)
const range=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const px=v=>Math.max(1,Math.round(v*300))
const position=p=>p && range(p.x,-150,150) && range(p.y,-150,150) && range(p.width,.003,150) && range(p.height,.003,150)
function settings(style,width,method,shirt){
  requireValid(['dtf','dtg'].includes(method)&&hex(shirt)&&style.method===method && style.shirt===shirt)
  const overrides = Object.fromEntries(Object.keys(screenDefaults).map(k=>[k,style[k]]))
  const s=recipe(style.manual?'manual':method,shirt,{width,ppi:300},overrides)
  for(const [key,lo,hi] of [['floor',0,30],['angle',0,180],['lpi',6,65],['gain',-80,80],['contrast',-50,75]])requireValid(range(s[key],lo,hi))
  for(const [key,values] of Object.entries({shape:['round','diamond','ellipse','lines'],sampling:['cell','detail'],remove:['auto','black','white','shirt','none'],ink:['full','single']}))requireValid(values.includes(s[key]))
  requireValid(hex(s.color)&&typeof s.clean==='boolean'&&typeof s.autoInk==='boolean')
  return s
}
async function decode(file,crop){
  requireValid(file?.size && file.size<=20971520 && ['image/png','image/jpeg','image/webp'].includes(file.type),'Choose a PNG, JPEG or WebP up to 20 MB.')
  const bytes=Buffer.from(await file.arrayBuffer())
  const signatures={
    'image/png':bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),
    'image/jpeg':bytes[0]===255 && bytes[1]===216 && bytes[2]===255,
    'image/webp':bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP'
  }
  requireValid(signatures[file.type],'Choose a valid PNG, JPEG or WebP.')
  const source=sharp(bytes,{limitInputPixels:50000000,failOn:'error'})
  const meta=await source.metadata()
  requireValid(['png','jpeg','webp'].includes(meta.format) && !((meta.pages||1)>1),'Choose a single still image.')
  let image=source.rotate().toColourspace('srgb')
  if(crop){
    const {left,top,right,bottom}=crop
    requireValid([left,top,right,bottom].every(v=>range(v,0,.99999)) && left+right<1 && top+bottom<1)
    const {width:w,height:h}=meta.autoOrient||meta
    const l=Math.round(left*w),t=Math.round(top*h)
    image=image.extract({left:l,top:t,width:Math.max(1,Math.round(w*(1-right))-l),height:Math.max(1,Math.round(h*(1-bottom))-t)})
  }
  return image.png().toBuffer()
}
export async function imageLayer(file,box,crop,style,method,shirt){
  requireValid(position(box) && box.width<=20 && box.height<=24)
  const source=await decode(file,crop)
  const w=px(box.width),h=px(box.height)
  if(!style)return sharp(source).resize(w,h,{fit:'fill'}).png().toBuffer()
  const s=settings(style,box.width,method,shirt)
  let result
  const worker=engine(m=>{if(m.op!=='progress')result=m},createCanvas,loadImage)
  const meta=await sharp(source).metadata()
  const nativeH=Math.round(w*meta.height/meta.width)
  // Keep native pixels when possible. Adapt only a stretched or clipped layer.
  const input=Math.abs(nativeH-h)<=1?source:await sharp(source).resize(w,h,{fit:'fill'}).png().toBuffer()
  await worker({op:'open',id:1,file:input})
  requireValid(!result.error,'Could not decode this image.')
  await worker({op:'export',id:2,s,name:'artwork'})
  requireValid(result.blob,'This graphic could not be screened. Check the size and try again.')
  return Buffer.from(await result.blob.arrayBuffer())
}
export async function preview(png){
  const {width,height}=await sharp(png).metadata()
  const extent=Math.max(1,Math.min(900,Math.floor(Math.max(width,height)*.45)))
  const image=await sharp(png).resize(extent,extent,{fit:'inside'}).webp({quality:86,alphaQuality:88}).toBuffer()
  const stats=await sharp(image).stats()
  requireValid(stats.channels.length===3 || stats.channels[3]?.max>0,'No ink would print. Adjust the shirt color or knockout.')
  return 'data:image/webp;base64,'+image.toString('base64')
}
function clipped(p,box) {
  requireValid(position(p)&&position(box))
  const left=Math.max(box.x,p.x),top=Math.max(box.y,p.y),right=Math.min(p.x+p.width,box.x+box.width),bottom=Math.min(p.y+p.height,box.y+box.height)
  requireValid(left<right && top<bottom,'Move the artwork into its print area.')
  const crop={left:(left-p.x)/p.width,top:(top-p.y)/p.height,right:(p.x+p.width-right)/p.width,bottom:(p.y+p.height-bottom)/p.height}
  return {box:{x:left-box.x,y:top-box.y,width:right-left,height:bottom-top},crop:Object.values(crop).some(v=>v>1e-7)?crop:null}
}
export async function edit(file,{box,crop,style,clip}){
  const area=clip?clipped(box,clip):{box,crop}
  const png=await imageLayer(file,area.box,area.crop,style,style.method,style.shirt)
  return {image:await preview(png),width:px(area.box.width),height:px(area.box.height)}
}
async function compose(width,height,layers){
  const w=px(width),h=px(height)
  requireValid(w<=6000&&h<=7200)
  const canvas=createCanvas(w,h), ctx=canvas.getContext('2d')
  for(const layer of layers){
    const p=layer.box, data=await layer.render()
    const image=await loadImage(data)
    ctx.drawImage(image,Math.round(300*p.x),Math.round(300*p.y),px(p.width),px(p.height))
  }
  return sharp(await canvas.encode('png')).withMetadata({density:300}).png().toBuffer()
}
export async function* finalPrints(form,payload){
  const files=form.getAll('asset'), plan=payload.studio
  requireValid(plan?.version===1 && files.length<=64)
  if(payload.range==='team'){
    const zones=Object.entries(plan.views)
    requireValid(zones.length>0 && zones.length<=4 && files.length===2*zones.length)
    for(const [i,[zone,v]] of zones.entries()){
      requireValid(['front','back','left','right'].includes(zone))
      const overlay=await decode(files[2*i+1])
      const {width:w,height:h}=await sharp(overlay).metadata()
      requireValid(w<=4800 && h<=7200)
      const {box,crop}=clipped(v.placement,{x:0,y:0,width:w/300,height:h/300})
      const layer={box,render:()=>imageLayer(files[2*i],box,crop,v.style,payload.method,garmentInk(payload.color))}
      const over={box:{x:0,y:0,width:w/300,height:h/300},render:()=>overlay}
      yield {zone,png:await compose(w/300,h/300,[layer,over])}
    }
    return
  }
  if(payload.range==='hats'){
    const hat=payload.hat, layer=plan.views.front
    requireValid(files.length===1 && hat.finish==='dtf' && layer?.style?.method==='dtf' &&
      layer.placement.width===hat.dimensions.width && layer.placement.height===hat.dimensions.height &&
      layer.placement.width<=6 && layer.placement.height<=4)
    yield {zone:'front',png:await imageLayer(files[0],layer.placement,layer.crop,layer.style,'dtf',layer.style.shirt)}
    return
  }
  if(payload.sku==='dtf-sheet'){
    const layout=transferLayout(payload)
    requireValid(files.length===layout.fileCount&&plan.layers?.length===files.length && plan.layers.some(Boolean))
    for(const [i,sheet] of layout.sheets.entries()){
      const layers=sheet.layers.map(p=>{
        const style=plan.layers[p.source-1]
        return {box:p,render:()=>imageLayer(files[p.source-1],p,p.crop,style,'dtf',style?.shirt)}
      })
      yield {zone:'sheet-'+(i+1),png:await compose(layout.inches,layout.heightInches,layers)}
    }
    return
  }
  const sheet=payload.everyday, method=sheet?.printMethod
  requireValid(payload.range==='everyday' && ['dtf','dtg'].includes(method))
  const metadata=form.getAll('assetMeta').map(m=>JSON.parse(m))
  const src=(zone,kind)=>files[metadata.findIndex(m=>m.zone===zone&&m.kind===kind)]
  const shirt=garmentInk(sheet.color)
  requireValid(shirt && Object.values(plan.views).some(v=>v?.style))
  for(const zone of ['front','back','left','right']){
    const bounds=sheet.locations[zone]
    if(bounds?.status==='No print') continue
    requireValid(position(bounds)&&bounds.width<=12.001 && bounds.height<=15.001)
    const v=plan.views[zone]
    const original=src(zone,'original-source')
    if(!v?.style){
      yield {zone,png:await compose(bounds.width,bounds.height,[{box:{...bounds,x:0,y:0},render:()=>imageLayer(original,bounds,null,null)}])}
      continue
    }
    const {box,crop}=clipped(v.placement,bounds)
    const source=src(zone,'upload-source')||original
    const layer={box,render:()=>imageLayer(source,box,crop,v.style,method,shirt)}
    const layers=[layer]
    if(bounds.texts?.length){
      requireValid(src(zone,'upload-source') && original.type==='image/png')
      const overlay=await decode(original)
      const {width,height}=await sharp(overlay).metadata()
      requireValid(width===px(bounds.width) && height===px(bounds.height))
      layers.push({box:{...bounds,x:0,y:0},render:()=>overlay})
    }
    yield {zone,png:await compose(bounds.width,bounds.height,layers)}
  }
}
