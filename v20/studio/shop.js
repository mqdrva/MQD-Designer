import {openStudio,studioEnabled,refreshEffect} from './studio.js'
import {garmentInk} from './fabric.js'
import {shopPrintZones} from '../print-shop-contract.js'

export const shopMethod=()=>document.getElementById('shopPrintMethod')?.value
const decoded=new WeakMap()
export function mappedImage(layer,render){
  if(!studioEnabled(shopMethod())||!layer.studioImage?.startsWith('data:image/webp;base64,'))return layer.image
  let image=decoded.get(layer)
  if(!image||image.src!==layer.studioImage){
    image=new Image()
    decoded.set(layer,image)
    image.onload=render;image.src=layer.studioImage
  }
  return image.complete&&image.naturalWidth?image:layer.image
}
export function shopImage(layer,zone,product,render,snapshot,add,locked){
  const method=shopMethod(),label=document.getElementById('shopGarmentColor')?.value
  if(locked||!studioEnabled(method)||!layer.image?.width||layer.type!=='image'||!/^data:image\/(png|jpeg|webp);base64,/.test(layer.src||''))return
  const view={'Front':'front','Back':'back','Left Sleeve':'left','Right Sleeve':'right'}[zone]
  const limits=shopPrintZones(window.MQDPrintShop,product)[view]
  if(!limits)return
  const factor=Math.min(limits.width/layer.image.width,limits.height/layer.image.height)*Math.min(1,layer.scale||1)
  const box={x:0,y:0,width:layer.image.width*factor,height:layer.image.height*factor}
  const options={box,shirt:garmentInk(label),shirtName:garmentInk(label)?label:null,method}
  const error=e=>{document.getElementById('shopStatus').textContent=e}
  const original=async()=>new File([await (await fetch(layer.src)).blob()],layer.filename||'artwork.png',{type:layer.src.split(':')[1].split(';')[0]})
  add('MQD Halftone Studio',layer.studio?'Edit halftone':'Halftone',async()=>{
    try{
      const art={file:await original(),studio:layer.studio}
      await openStudio({art,...options,refresh:()=>{
        snapshot()
        layer.studio=art.studio;layer.studioImage=art.studioImage;layer.studioKey=art.studioKey
        render()
      }})
    }catch(e){error(e.message)}
  })
  if(!layer.studio)return
  const key=JSON.stringify([box,label,method,layer.src.length])
  if(layer.studioContext===key)return
  layer.studioContext=key
  original().then(file=>{
    if(layer.studioContext!==key)return
    const art={file,studio:layer.studio,studioKey:layer.studioKey}
    refreshEffect(art,options,()=>{
      if(layer.studioContext!==key||!layer.studio)return
      layer.studio=art.studio;layer.studioImage=art.studioImage;layer.studioKey=art.studioKey
      render()
    },error)
  }).catch(e=>error(e.message))
}
export function hasShopScreens(draft,engine){
  if(engine==='2d')return Object.values(draft.artwork||{}).some(art=>art?.file&&art.studio)
  return Object.values(draft.design?.zones||{}).some(z=>z.layers?.some(layer=>layer.studio))
}
