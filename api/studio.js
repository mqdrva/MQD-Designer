import {Readable} from 'node:stream'
import {randomUUID} from 'node:crypto'
import {bridge} from '../studio-server/bridge.mjs'
import {service} from '../studio-server/service.mjs'
let active=0
const chunkLimit=3*1024*1024
const inputKey=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\/chunk-0\.bin$/
const json=(res,status,error)=>res.status(status).json({error})
export const config={api:{bodyParser:false}}
export default async function studio(req,res){
  res.setHeader('cache-control','private, no-store')
  res.setHeader('x-content-type-options','nosniff')
  const preview=process.env.VERCEL_ENV==='preview'
  const origin='https://'+req.headers.host
  const allowed=preview?origin==='https://'+process.env.VERCEL_URL:['https://mymerchnow.app','https://www.mymerchnow.app'].includes(origin)
  if(!allowed||origin!==req.headers.origin||req.method!=='POST')return res.status(403).end()
  const action=new URL(req.url,origin).searchParams.get('action')
  if(!['chunk','edit','proof','approve'].includes(action))return res.status(404).end()
  if(active>=2)return json(res,429,'The studio is busy. Try again in a moment.')
  active++
  const spent=[]
  let store
  try{
    const bytes=Number(req.headers['content-length'])
    if(!Number.isSafeInteger(bytes)||bytes<1||bytes>4*1024*1024)return json(res,413,'Check your upload size.')
    store=bridge(req.headers['x-vercel-oidc-token']||process.env.VERCEL_OIDC_TOKEN)
    await store.budget(String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'shared'),bytes)
    let body=Readable.toWeb(req),type=req.headers['content-type']||''
    if(action==='chunk'){
      if(type!=='application/octet-stream'||bytes>chunkLimit)return res.status(400).end()
      const key=randomUUID()+'/chunk-0.bin'
      const data=await new Response(body).arrayBuffer()
      if(data.byteLength!==bytes)return res.status(400).end()
      await store.put(key,new Blob([data],{type}))
      return res.status(200).json({key})
    }
    if(type==='application/json'&&action!=='approve'){
      if(bytes>4096)return res.status(400).end()
      const payload=await new Response(body).json()
      if(!Array.isArray(payload.parts)||payload.parts.length<1||payload.parts.length>22||
        !payload.parts.every(k=>typeof k==='string'&&inputKey.test(k))||new Set(payload.parts).size!==payload.parts.length||
        !/^[A-Za-z0-9_-]{1,100}$/.test(payload.boundary))return res.status(400).end()
      const parts=[]
      let total=0
      for(const path of payload.parts){
        const blob=await store.read(path)
        spent.push(path);total+=blob.size
        if(total>(action==='edit'?22:64)*1024**2)return res.status(413).end()
        parts.push(blob)
      }
      body=new Blob(parts).stream()
      type='multipart/form-data; boundary='+payload.boundary
    }
    const request=new Request(origin+'/studio-api/'+action,{method:'POST',body,headers:{'content-type':type},duplex:'half'})
    const reply=await service(store)(request)
    const output=Buffer.from(await reply.arrayBuffer())
    if(output.length>4200000)return json(res,413,'Split the sheets into smaller batches for review.')
    res.setHeader('content-type','application/json')
    res.status(reply.status).end(output)
  }catch(e){
    return json(res,e.status===429?429:503,e.status===429?'Studio limit reached. Please try again later.':'Could not prepare the print. Your design is still here.')
  }finally{
    if(spent.length)await Promise.allSettled(spent.map(path=>store.discard(path)))
    active--
  }
}
