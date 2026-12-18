import sharp from 'sharp'
import {randomUUID} from 'node:crypto'
import {boundedFormData,UploadError} from '../supabase/functions/_shared/mqd-upload-guard.js'
import {binding,bucketName,hashBytes} from '../supabase/functions/_shared/mqd-studio.js'
import {edit,finalPrints,preview,requireValid} from './render.mjs'

const json=(result,status=200)=>Response.json(result,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}})
const jsonBlob=value=>new Blob([JSON.stringify(value)],{type:'application/json'})
export function service(store) {
  let running=0
  return async function handle(request) {
    if(request.method!=='POST')return json({error:'POST required.'},405)
    const action=new URL(request.url).pathname.split('/').pop()
    if(!['edit','proof','approve'].includes(action))return json({error:'Invalid action.'},404)
    if(running>=2)return json({error:'The studio is busy. Try again in a moment.'},429)
    running++
    try {
      const form=await boundedFormData(request,action==='approve'?4096:action==='edit'?22*1024**2:64*1024**2)
      if(action==='edit'){
        const raw=form.get('options')
        requireValid(typeof raw==='string'&&raw.length<4000)
        return json(await edit(form.get('image'),JSON.parse(raw)))
      }
      if(action==='approve'){
        const id=form.get('id')
        requireValid(typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id))
        const doc=await store.read(id+'/pending.json')
        const ticket=doc&&JSON.parse(await doc.text())
        requireValid(ticket?.id===id && ticket.guest===await hashBytes(String(form.get('guestToken'))) &&
          ticket.expires>Date.now() && ticket.fingerprint===form.get('fingerprint'),'Review your design again to approve this print.')
        await store.put(id+'/approved.json',jsonBlob({...ticket,approvedAt:new Date().toISOString()}))
        return json({id})
      }
      const key=await binding(form),payload=JSON.parse(form.get('payload'))
      const id=randomUUID(),files=[],proofs=[]
      const range=payload.range==='team'?'team':payload.range==='hats'?'hats':payload.sku==='dtf-sheet'?'transfers':'everyday'
      let total=0
      for await (const {zone,png} of finalPrints(form,payload)) {
        const {width,height,density,hasAlpha}=await sharp(png).metadata()
        total+=png.length
        requireValid(density===300 && hasAlpha && total<=180*1024**2,'This print is too large. Split the order into fewer sheets.')
        const image=await preview(png)
        files.push({zone,sha256:await hashBytes(png),width,height,ppi:300})
        proofs.push({zone,image,width,height})
        await store.put(id+'/'+zone+'.png',new Blob([png],{type:'image/png'}))
      }
      requireValid(files.length)
      await store.put(id+'/pending.json',jsonBlob({id,...key,range,files,expires:Date.now()+1800000}))
      return json({id,fingerprint:key.fingerprint,proofs})
    }catch(e){
      if(e instanceof UploadError)return json({error:e.message},e.status)
      if(e instanceof SyntaxError)return json({error:'Check the order details.'},400)
      return json({error:'Could not prepare this print. Check your artwork and try again.'},422)
    }finally{ running-- }
  }
}
// Private object storage. The service role credential is never sent to a browser.
export function storage(env){
  const url=new URL(env.SUPABASE_URL),key=env.SUPABASE_SERVICE_ROLE_KEY
  if(!key||url.protocol!=='https:')throw Error('Private storage is required.')
  async function access(path,body) {
    if(!/^[a-f0-9-]{36}\/(pending\.json|approved\.json|(front|back|left|right|sheet-\d+)\.png)$/.test(path))throw Error('Invalid key.')
    const res=await fetch(new URL('/storage/v1/object/'+(body?'':'authenticated/')+bucketName+'/'+path,url),{
      method:body?'POST':'GET',redirect:'error',headers:{apikey:key,authorization:'Bearer '+key,...(body?{'content-type':body.type,'x-upsert':'false'}:{})},body})
    if(!res.ok)throw Error('Storage unavailable.')
    return res.blob()
  }
  return {read:path=>access(path),put:(path,data)=>access(path,data)}
}
