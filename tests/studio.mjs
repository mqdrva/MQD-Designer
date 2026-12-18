import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
import {classifyOwnerOrder} from '../supabase/functions/_shared/mqd-owner-work-queue.js'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {memory} from './studio-memory.mjs'
import {createRequire} from 'node:module'
const sharp=createRequire(new URL('../studio-server/package.json',import.meta.url))('sharp')
import JSZip from 'jszip'
import {hashBytes,ownerStudioFiles,approvedStudio} from '../supabase/functions/_shared/mqd-studio.js'
import {studioZip,approvedFiles} from '../v20/studio/owner.js'
import {preview,imageLayer} from '../studio-server/render.mjs'
import {everydayRetailPricing} from '../supabase/functions/_shared/mqd-everyday.js'
import {buildEverydaySubmission} from '../v20/everyday-checkout.js'
import {randomUUID} from 'node:crypto'
globalThis.createImageBitmap=()=>{throw Error('Unexpected customer-side raster')}
const fixture=await sharp({create:{width:221,height:200,channels:4,background:'#000000'}}).composite([{input:Buffer.from('<svg width="221" height="200"><circle cx="110" cy="90" r="80" fill="#ef784d"/><circle cx="110" cy="110" r="56" fill="#969696"/></svg>')}]).png().toBuffer()
const graphic=new File([fixture],'logo.png',{type:'image/png'})
const request=(body,action='proof')=>new Request('https://test.invalid/studio-api/'+action,{method:'POST',body})
const {store,client,render,transfer,everyday,orders,objects}=memory()
const style={shirt:'#000000',method:'dtf'}
const box={x:0,y:0,width:4,height:3.62}
const png=await imageLayer(graphic,box,null,style,'dtf',style.shirt)
const test=await sharp(png).metadata()
assert.equal(test.width,1200);assert.equal(test.density,300)
const submit=async(form,kind)=>{
  const response=await render(request(form))
  const proof=await response.json()
  assert.equal(response.status,200,JSON.stringify(proof.error))
  assert(proof.proofs.length)
  assert(!JSON.stringify(proof).includes('image/png'))
  for(const {zone,image,width,height} of proof.proofs){
    assert.match(image,/^data:image\/webp;base64,/)
    const print=await store.read(proof.id+'/'+zone+'.png')
    assert(print)
    const source=Buffer.from(await print.arrayBuffer())
    const meta=await sharp(source).metadata()
    assert.equal(meta.density,300);assert(meta.hasAlpha)
    assert.equal(meta.width,width);assert.equal(meta.height,height)
    const previewMeta=await sharp(Buffer.from(image.split(',')[1],'base64')).metadata()
    assert(Math.max(previewMeta.width,previewMeta.height)<=900)
    assert.equal(image,await preview(source),'proof must come directly from the approved bytes')
  }
  const handler=kind==='transfers'?transfer:everyday
  assert.equal((await handler(request(form))).status,409,'no unapproved prints')
  const sign=new FormData()
  sign.set('id',proof.id);sign.set('fingerprint',proof.fingerprint);sign.set('guestToken',randomUUID())
  assert.equal((await render(request(sign,'approve'))).status,400)
  sign.set('guestToken',form.get('guestToken'))
  assert.equal((await render(request(sign,'approve'))).status,200)
  assert.notEqual((await render(request(sign,'approve'))).status,200,'cannot overwrite approval')
  form.set('studioApproval',proof.id)
  const raw=form.get('payload')
  const update=JSON.parse(raw)
  update.studio.version=2;form.set('payload',JSON.stringify(update))
  await assert.rejects(approvedStudio(form,client,kind))
  form.set('payload',raw)
  const changed=JSON.parse(raw)
  if(kind==='transfers')changed.sheets[0].layers[0].x+=.25
  else changed.everyday.color='Navy'
  form.set('payload',JSON.stringify(changed))
  assert.equal((await handler(request(form))).status,409,'order with changed color or position is held')
  form.set('payload',raw)
  const res=await handler(request(form))
  const ack=await res.json()
  assert.equal(res.status,200,JSON.stringify(ack));assert(!JSON.stringify(ack).includes(proof.id))
  const order=orders.at(-1)
  assert.equal(order.design_json.studio.id,proof.id)
  assert.deepEqual(await ownerStudioFiles(order,client),[])
  const paid={...order,status:'paid',payment_confirmed:true,stripe_payment_status:'paid'}
  for(const change of [{status:'refunded'},{payment_review_reason:'held'},{status:'cancelled'},{stripe_payment_status:'unpaid'},{id:randomUUID()}])assert.deepEqual(await ownerStudioFiles({...paid,...change},client),[])
  await ownerAccess(order)
  const files=await ownerStudioFiles(paid,client)
  assert.equal(files.length,proof.proofs.length)
  const get=async()=>({files})
  const zip=await JSZip.loadAsync(await (await studioZip(paid,get,store.read)).arrayBuffer(),{checkCRC32:true})
  for(const file of files){
    const bytes=await zip.file(file.zone+'.png').async('nodebuffer')
    assert.equal(await hashBytes(bytes),file.sha256)
    assert(bytes.equals(Buffer.from(await objects.get(file.url).arrayBuffer())))
    if(kind==='everyday' && JSON.parse(raw).everyday.printMethod==='dtf'){
      const pixels=source=>sharp(source).ensureAlpha().raw().toBuffer()
      assert((await pixels(bytes)).equals(await pixels(png)),'locked single-art print matches the standalone MQD screen')
    }
  }
  await assert.rejects(approvedFiles(paid,get,async()=>new Blob(['modified'])),/verification/)
  console.log('PASS',kind,files.map(f=>f.zone+' '+f.width+'×'+f.height).join(', '),'approval, changed design, payment and private archive')
}
const handlerSource=(await readFile(new URL('../supabase/functions/mqd-owner-orders/index.ts',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'')
async function ownerAccess(order){
  let handler,role='customer',mfa=false
  const auth={getUser:async()=>({data:{user:{app_metadata:{role}}}})}
  vm.runInNewContext(stripTypeScriptTypes(handlerSource),{Deno:{env:{get:()=> 'fixture'},serve:fn=>handler=fn},Request,Response,console,
    createClient:()=>({...client,auth}),hasAdminMfa:async()=>mfa,classifyOwnerOrder,ownerStudioFiles})
  const call=async(login=true)=>handler(new Request('https://test.invalid/owner',{method:'POST',headers:login?{Authorization:'Bearer fixture'}:{},
    body:JSON.stringify({id:order.id,action:'studio-files'})}))
  assert.equal((await call(false)).status,401)
  assert.equal((await call()).status,403)
  role='admin';assert.equal((await call()).status,403)
  mfa=true;assert.equal((await call()).status,403)
  Object.assign(order,{stripe_payment_status:'paid',status:'paid'})
  const response=await call()
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.equal((await response.json()).files.length,order.design_json.studio.files.length)
  order.stripe_payment_status='refunded';assert.equal((await call()).status,403)
}
const dtfForm=new FormData()
const multi={sku:'dtf-sheet',heightInches:16,submissionToken:randomUUID(),studio:{version:1,layers:[style,null,{...style,shirt:'#182644'}]},sheets:[
  {layers:[box,{...box,x:4.3,y:7,crop:{left:.1,top:.1,right:.2,bottom:.2}}]},{layers:[{...box,y:3}]}]}
dtfForm.set('payload',JSON.stringify(multi));dtfForm.set('guestToken',randomUUID())
for(let n=0;n<3;n++){dtfForm.append('asset',graphic);dtfForm.append('assetMeta','{}')}
await submit(dtfForm,'transfers')
const pricing=everydayRetailPricing(await readFile(new URL('../config/everyday-pricing.example.json',import.meta.url),'utf8'))
for(const method of ['dtf','dtg']){
  const draft={product:'everyday-tshirt',size:'L',quantity:1,printMethod:method,color:'Black',photos:{},
    artwork:{front:{file:graphic,name:graphic.name,studio:{...style,method},placement:{...box,x:.5,y:.5}}}}
  const {form}=await buildEverydaySubmission(draft,pricing,{render:()=>{},makeCanvas:()=>({toBlob:fn=>fn(graphic)})})
  form.set('guestToken',randomUUID())
  await submit(form,'everyday')
}
console.log('PASS receipt isolation, print density, derived proofs, two shirt methods and multi-sheet transfer')
