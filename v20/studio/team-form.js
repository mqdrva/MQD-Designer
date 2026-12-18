// Both the store and the order service reconstruct this request from the
// same team package. The private PNG never travels through the browser.
export async function teamForm({requestId,team,design,packageHash,token,read}){
  const draft=design.draft, views={}
  const form=new FormData()
  for(const zone of ['front','back','left','right']){
    const art=draft.artwork[zone]
    if(!art?.studio || !design.files[zone])continue
    const original=design.files[zone]
    const overlay=await read('production-zones/'+zone+'.png')
    const bytes=await read(original.path)
    views[zone]={style:art.studio,placement:art.placement}
    form.append('asset',new Blob([bytes],{type:original.type}),zone+'-original')
    form.append('assetMeta',JSON.stringify({zone,kind:'original'}))
    form.append('asset',new Blob([overlay],{type:'image/png'}),zone+'-overlay.png')
    form.append('assetMeta',JSON.stringify({zone,kind:'overlay'}))
  }
  if(!Object.keys(views).length)return null
  form.set('payload',JSON.stringify({submissionToken:requestId,range:'team',studio:{version:1,views},
    team,product:draft.product,method:draft.printMethod,color:draft.color,packageHash}))
  form.set('guestToken',token)
  return form
}
