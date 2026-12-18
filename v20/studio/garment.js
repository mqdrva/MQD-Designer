import {openStudio,studioEnabled,refreshEffect} from './studio.js'
import {garmentInk} from './fabric.js'
const images=new WeakMap()
export async function previewBitmap(art,method,bitmap){
  if(!studioEnabled(method)||!art?.studio||!art.studioImage?.startsWith('data:image/webp;base64,'))return bitmap(art.file)
  let entry=images.get(art)
  if(entry?.src!==art.studioImage){
    const image=new Image();image.src=art.studioImage
    entry={src:art.studioImage,decoded:image.decode().then(()=>image)}
    images.set(art,entry)
  }
  return entry.decoded
}
export function garmentStudio({draft,view,selected,refresh,status,zone,colors,locked=false}){
  const el=id=>document.getElementById(id)
  const art=draft.artwork[view]
  const method=draft.printMethod
  const enabled=studioEnabled(method)
  const eligible=enabled&&!!art?.file&&selected?.kind==='image'
  const download=el('downloadPreview')
  if(download)download.hidden=enabled||Object.values(draft.artwork).some(art=>art?.studio)
  let button=el('openStudio')
  if(!button){
    button=document.createElement('button');button.id='openStudio';button.className='btn';button.type='button'
    const anchor=el('removeImageBackground')||el('centerArtwork')
    if(!anchor?.after)return
    anchor.after(button)
  }
  button.hidden=!eligible;button.disabled=!eligible||locked
  button.textContent=art?.studio?'Edit halftone':'Halftone'
  if(!enabled||!art?.file)return
  const box=art.placement,clip={x:0,y:0,width:zone.width,height:zone.height}
  const options={method,shirt:garmentInk(draft.color)||colors?.[draft.color],shirtName:(garmentInk(draft.color)||colors?.[draft.color])?draft.color:null,box,clip}
  refreshEffect(art,options,refresh,status)
  button.onclick=async()=>{
    if(button.disabled||button.hidden)return
    try{
      await openStudio({art,...options,refresh:()=>{refresh();status(art.studio?'Halftone applied. Review your print before ordering.':'Original artwork restored.')}})
    }catch(e){status(e.message)}
  }
}
