import assert from 'node:assert/strict'
import {memory} from './studio-memory.mjs'
import {createRequire} from 'node:module'
const sharp=createRequire(new URL('../studio-server/package.json',import.meta.url))('sharp')
import JSZip from 'jszip'
import {ownerHatFiles,approvedStudio,hashBytes} from '../supabase/functions/_shared/mqd-studio.js'
import {hatForm} from '../v20/studio/hat-form.js'
import {teamForm} from '../v20/studio/team-form.js'
import {applyTeamPrints} from '../supabase/functions/_shared/mqd-team-studio.js'
const preview=memory()
const file=new File([await sharp({create:{width:180,height:140,channels:4,background:'#ee5c4a'}}).png().toBuffer()],'art.png',{type:'image/png'})
const box={x:0,y:0,width:3.6,height:2.8}
const style={method:'dtf',shirt:'#000000'}
async function approved(form,range){
  const request=(action,body)=>preview.render(new Request('https://review.invalid/'+action,{method:'POST',body}))
  const resp=await request('proof',form)
  const proof=await resp.json()
  assert.equal(resp.status,200,proof.error)
  const accept=new FormData()
  for(const key of ['id','fingerprint'])accept.set(key,proof[key])
  accept.set('guestToken',form.get('guestToken'))
  assert.equal((await request('approve',accept)).status,200)
  form.set('studioApproval',proof.id)
  return approvedStudio(form,preview.client,range)
}
const id=crypto.randomUUID()
const data=hatForm(id,{finish:'dtf',dimensions:{width:3.6,height:2.8},studio:{style,placement:box}},file,crypto.randomUUID())
const lock=await approved(data,'hats')
const request={id,request:{finish:'dtf',studio:lock},approved:{cents:100}}
assert.deepEqual(await ownerHatFiles(request,preview.client),[])
const [print]=await ownerHatFiles({...request,paid_at:new Date().toISOString()},preview.client)
assert.equal(print.width,1080)
assert.equal(print.height,840)
assert.equal(print.sha256,lock.files[0].sha256)
console.log('PASS DTF hat quote held until paid, approval and hash match')
const overlay=await sharp({create:{width:1500,height:1500,channels:4,background:'#00000000'}})
  .composite([{input:Buffer.from('<svg width="1500" height="1500"><rect x="60" y="60" width="85" height="85" fill="#ff00ff"/></svg>')}]).png().toBuffer()
const design={engine:'2d',draft:{color:'Black',printMethod:'dtg',product:'everyday-hoodie',artwork:{front:{studio:{...style,method:'dtg'},placement:{...box,x:.9,y:1}}}},files:{front:{type:'image/png',path:'originals/input.png'}}}
const bytes=new Uint8Array(await file.arrayBuffer())
const path='production-zones/front.png'
const zip=new JSZip().file(path,overlay).file('originals/input.png',bytes)
const packageBytes=await zip.generateAsync({type:'uint8array'})
const token=crypto.randomUUID(),body={requestId:crypto.randomUUID(),team:'preview'}
const team=await teamForm({...body,design,token,packageHash:await hashBytes(packageBytes),read:async path=>zip.file(path).async('uint8array')})
const receipt=await approved(team,'team')
const submission=new FormData()
submission.set('studioToken',token);submission.set('studioApproval',receipt.id)
const args={form:submission,body,design,zip,db:preview.client,packageBytes}
await assert.rejects(applyTeamPrints({...args,packageBytes:new Uint8Array(15)}))
await applyTeamPrints(args)
const png=await zip.file(path).async('nodebuffer')
assert.equal(await hashBytes(png),receipt.files[0].sha256)
assert.deepEqual([...(await sharp(png).extract({left:70,top:70,width:1,height:1}).raw().toBuffer())],[255,0,255,255])
console.log('PASS private team handoff preserves overlays, rejects changed packages, and includes exact approved PNG')
