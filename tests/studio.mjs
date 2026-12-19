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
import {sheetPrintPlan} from '../v20/dtf-print-plan.js'
import {transferMeasurementsCsv} from '../v20/transfer-production-package.js'
import {preview,imageLayer} from '../studio-server/render.mjs'
import {everydayRetailPricing} from '../supabase/functions/_shared/mqd-everyday.js'
import {buildEverydaySubmission} from '../v20/everyday-checkout.js'
import {randomUUID} from 'node:crypto'
globalThis.createImageBitmap=()=>{throw Error('Unexpected customer-side raster')}
const fixture=await sharp({create:{width:221,height:200,channels:4,background:'#000000'}}).composite([{input:Buffer.from('<svg width="221" height="200"><circle cx="110" cy="90" r="80" fill="#ef784d"/><circle cx="110" cy="110" r="56" fill="#969696"/></svg>')}]).png().toBuffer()
const graphic=new File([fixture],'logo.png',{type:'image/png'})
const request=(body,action='proof')=>new Request('https://test.invalid/studio-api/'+action,{method:'POST',body})
const {store,client,render,transfer,everyday,orders,objects,assets}=memory()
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
  const saved=assets.filter(a=>a.order_id===paid.id).map(a=>({...a,download_url:a.storage_path}))
  const zip=await JSZip.loadAsync(await (await studioZip(paid,get,store.read,[...saved].reverse())).arrayBuffer(),{checkCRC32:true})
  const checkEntry=async (name,blob)=>{
    assert(zip.file(name),name)
    assert((await zip.file(name).async('nodebuffer')).equals(Buffer.from(await blob.arrayBuffer())),name)
  }
  if(kind==='everyday'){
    const sheet=JSON.parse(await zip.file('order-sheet.json').async('string'))
    const guide=await zip.file('placements.txt').async('string')
    for(const view of ['front','back','left','right']){
      const loc=sheet.locations[view],fromOrder=kind=>saved.find(a=>a.zone_name===view&&a.metadata.kind===kind)
      await checkEntry('previews/'+view+'.png',await store.read(fromOrder('mockup-view').storage_path))
      assert(guide.includes('previews/'+view+'.png'))
      if(loc.status==='No print'){assert(!zip.file(view+'.png'));continue}
      assert(guide.includes('Print '+view+'.png'))
      assert.equal(loc.printFile,view+'.png')
      assert.equal(loc.x,paid.design_json.everyday.locations[view].x)
      const source=fromOrder('upload-source')||fromOrder('original-source')
      assert(loc.uploadedFile.startsWith('originals/'+view+'-'))
      await checkEntry(loc.uploadedFile,await store.read(source.storage_path))
    }
    assert.equal(Object.keys(zip.files).filter(n=>n.startsWith('originals/')).length,files.length)
    await assert.rejects(studioZip(paid,get,store.read,saved.filter(a=>a.zone_name!=='back')),/back mockup-view/)
    await assert.rejects(studioZip(paid,get,async url=>url.includes('original-source')?new Blob(['changed']):store.read(url),saved),/verification failed/)
  }else{
    const originals=form.getAll('asset')
    assert.deepEqual(Object.keys(zip.files).sort(),[
      'approval.json','originals/sheet-1/artwork-1-logo.png','originals/sheet-1/artwork-2-logo.png',
      'originals/sheet-2/artwork-3-logo.png','sheet-1.png','sheet-2.png'
    ])
    await checkEntry('originals/sheet-1/artwork-1-logo.png',originals[0])
    await checkEntry('originals/sheet-1/artwork-2-logo.png',originals[1])
    await checkEntry('originals/sheet-2/artwork-3-logo.png',originals[2])
    const receipt=JSON.parse(await zip.file('approval.json').async('string'))
    assert.deepEqual(receipt.transfers,paid.design_json.transfers)
    assert.deepEqual(receipt.studio,paid.design_json.studio)
    const misplaced=saved.map(a=>a.layer_id==='3'?{...a,zone_name:'sheet-1'}:a)
    await assert.rejects(studioZip(paid,get,store.read,misplaced),/sheet-2 artwork 3/)
    const missing=structuredClone(paid)
    missing.design_json.transfers.sheets.pop()
    await assert.rejects(studioZip(missing,get,store.read,saved),/sheet count/)
    const wrongSize=structuredClone(paid)
    wrongSize.design_json.studio.files[1].height=3600
    await assert.rejects(studioZip(wrongSize,get,store.read,saved),/12 × 16 print for sheet-2/)
    const one=structuredClone(paid)
    one.design_json.transfers.sheets.pop()
    one.design_json.transfers.sources.pop()
    one.design_json.transfers.fileCount=2
    one.design_json.studio.files.pop()
    const single=await studioZip(one,async()=>({files:files.slice(0,1)}),store.read,saved.slice(0,2))
    const prior=await JSZip.loadAsync(await single.arrayBuffer(),{checkCRC32:true})
    assert(prior.file('originals/artwork-1-logo.png')&&prior.file('originals/artwork-2-logo.png'))

    // Sheet 3 repeats sheet 1 with new upload numbers and a different filename.
    const repeated=structuredClone(paid)
    const {studio:lock,transfers:layout}=repeated.design_json
    const copy=structuredClone(layout.sheets[0])
    const additional=copy.layers.map(layer=>{
      const original=layer.source
      const source=++layout.fileCount
      layer.source=source
      layout.sources.push({...layout.sources[original-1],source,originalFilename:'repeat.png'})
      lock.settings.layers.push(structuredClone(lock.settings.layers[original-1]))
      return {...saved.find(a=>a.layer_id===String(original)),layer_id:String(source),zone_name:'sheet-3'}
    })
    layout.sheets.push(copy)
    lock.files.push({...lock.files[0],zone:'sheet-3'})
    const getCopies=async()=>({files:[...files,{...files.find(f=>f.zone==='sheet-1'),zone:'sheet-3'}]})
    const pack=await studioZip(repeated,getCopies,store.read,[...saved,...additional])
    const archive=await JSZip.loadAsync(await pack.arrayBuffer(),{checkCRC32:true})
    assert(archive.file('sheet-1.png')&&archive.file('sheet-2.png'))
    assert(!Object.keys(archive.files).some(path=>path.includes('sheet-3')))
    const guide=await archive.file('PRINT-QUANTITIES.txt').async('string')
    assert.match(guide,/Print 2 copies for sheets 1, 3/)
    assert.match(guide,/Print 1 copy for sheet 2/)
    assert.equal(JSON.parse(await archive.file('approval.json').async('string')).studio.files.length,3)
    await assert.rejects(studioZip(repeated,getCopies,store.read,saved),/sheet-3 artwork/)
    const damaged=additional.map(row=>({...row,download_url:'damaged'}))
    await assert.rejects(studioZip(repeated,getCopies,url=>url==='damaged'?new Blob(['changed']):store.read(url),[...saved,...damaged]),/Original artwork verification failed/)
    const csv=transferMeasurementsCsv(layout)
    assert.match(csv,/"3","1".*"print\/individual\/sheet-1\/graphic-1.png","print\/sheet-1.png"/)
    assert(!csv.includes('sheet-3.png'))
    const pair={...layout,sheets:[layout.sheets[0],copy]}
    assert.deepEqual(sheetPrintPlan(pair).groups.map(g=>g.sheets),[[1,2]])
    assert.equal(sheetPrintPlan({...pair,sku:'other'}).groups.length,2)
    assert.equal(sheetPrintPlan({...pair,sources:[]}).groups.length,2)
    for(const change of [
      t=>{t.sheets[2].layers[0].x+=.001},
      t=>{t.sheets[2].layers[0].width+=.001},
      t=>{t.sheets[2].layers[1].crop.left+=.01},
      t=>{t.sheets[2].layers.reverse()},
      t=>{t.sources[3].sha256='0'.repeat(64)},
      t=>{delete t.sources[3].sha256},
      (t,s)=>{s.settings.layers[3].angle+=1},
      (t,s)=>{s.files[2].sha256='0'.repeat(64)}
    ]){
      const {transfers:t,studio:s}=structuredClone(repeated.design_json)
      change(t,s)
      assert.equal(sheetPrintPlan(t,s).groups.length,3,String(change))
    }
  }
  for(const file of files){
    const bytes=await zip.file(file.zone+'.png').async('nodebuffer')
    assert.equal(await hashBytes(bytes),file.sha256)
    if(kind==='transfers'){
      const {width,height,density,hasAlpha}=await sharp(bytes).metadata()
      assert.deepEqual([width,height,density,hasAlpha],[3600,4800,300,true])
    }
    assert(bytes.equals(Buffer.from(await objects.get(file.url).arrayBuffer())))
    if(kind==='everyday' && file.zone==='front' && JSON.parse(raw).everyday.printMethod==='dtf'){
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
for(let n=0;n<3;n++){
  const bytes=await sharp(fixture).rotate(n*90).png().toBuffer()
  dtfForm.append('asset',new File([bytes],graphic.name,{type:'image/png'}))
  dtfForm.append('assetMeta','{}')
}
await submit(dtfForm,'transfers')
const pricing=everydayRetailPricing(await readFile(new URL('../config/everyday-pricing.example.json',import.meta.url),'utf8'))
for(const method of ['dtf','dtg']){
  const draft={product:'everyday-tshirt',size:'L',quantity:1,printMethod:method,color:'Black',photos:{},
    artwork:{front:{file:graphic,name:graphic.name,studio:{...style,method},placement:{...box,x:.5,y:.5}}}}
  // Different placements and bytes, even when the source filenames are identical.
  const extra=method==='dtg'?['back']:['back','left','right']
  for(const [i,view] of extra.entries()){
    const bytes=await sharp(fixture).rotate((i+1)*90).png().toBuffer()
    const file=new File([bytes],graphic.name,{type:'image/png'})
    draft.artwork[view]={file,name:file.name,studio:{...style,method},placement:{x:.12+i*.15,y:.2,width:1.5,height:1.5}}
  }
  const {form}=await buildEverydaySubmission(draft,pricing,{render:(canvas,draft,view)=>{canvas.blob=draft.artwork[view]?.file||graphic},makeCanvas:()=>({toBlob(fn){fn(this.blob)}})})
  form.set('guestToken',randomUUID())
  await submit(form,'everyday')
}
console.log('PASS receipt isolation, print density, derived proofs, two shirt methods and multi-sheet transfer')
