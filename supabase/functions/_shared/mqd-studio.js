import { UploadError } from './mqd-upload-guard.js'
export const bucketName='mqd-studio-private'
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v)
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const assert = v => { if(!v) throw new UploadError('This proof has expired or changed. Review your print again.',409) }
export async function hashBytes(data) {
  const bytes = typeof data==='string' ? new TextEncoder().encode(data) : data
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
}
// Sign the same request on both sides of the handoff, including layer order,
// placement, original bytes and settings. Exclude multipart boundary and file
// names (browsers encode these differently). Ignore only the approval receipt.
export async function binding(form) {
  const token=form.get('guestToken'), raw=form.get('payload')
  assert(uuid(token) && typeof raw==='string' && raw.length<100001)
  const data=JSON.parse(raw)
  assert(uuid(data.submissionToken) && data.studio?.version===1)
  const files=[]
  for(const blob of form.getAll('asset')){
    assert(blob instanceof Blob && blob.size<=20*1024**2)
    files.push([blob.type,await hashBytes(await blob.arrayBuffer())])
  }
  return {guest:await hashBytes(token),order:data.submissionToken,
    fingerprint:await hashBytes(JSON.stringify([raw,form.getAll('assetMeta'),files]))}
}
export async function approvedStudio(form,client,range) {
  const data=JSON.parse(form.get('payload'))
  if(!data.studio && !form.has('studioApproval'))return null
  const id=form.get('studioApproval')
  assert(uuid(id))
  const record=await client.storage.from(bucketName).download(id+'/approved.json')
  assert(!record.error && record.data)
  const ticket=JSON.parse(await record.data.text())
  const expected=await binding(form)
  assert(ticket.id===id && ticket.range===range && ticket.order===expected.order &&
    ticket.guest===expected.guest && ticket.fingerprint===expected.fingerprint &&
    Date.parse(ticket.approvedAt)>Date.now()-86400000)
  const zones=range==='team'?Object.keys(data.studio.views):range==='hats'?['front']:range==='transfers'?data.sheets.map((_,i)=>'sheet-'+(i+1)):
    Object.keys(data.everyday.locations).filter(k=>data.everyday.locations[k].status!=='No print')
  assert(zones.length && zones.length===ticket.files?.length &&
    zones.every(zone=>ticket.files.filter(f=>f.zone===zone && digest(f.sha256)).length===1))
  // No signing key, bucket URL, or guest token in the order.
  return {id,order:ticket.order,approvedAt:ticket.approvedAt,files:ticket.files,
    version:1,settings:data.studio, fingerprint:ticket.fingerprint}
}
// Called only inside the owner function, after authenticated admin and MFA checks.
export async function ownerStudioFiles(order, client) {
  const lock=order.design_json?.studio
  if(!lock || !order.design_json.productionReady || !uuid(lock.id) || lock.order!==order.id ||
    order.stripe_payment_status!=='paid' || order.payment_confirmed!==true ||
    order.payment_review_reason || !['paid','production','shipped','completed'].includes(order.status)) return []
  return lockedDownloads(lock,order.id,client)
}
export async function ownerHatFiles(row,client){
  const lock=row.request?.studio
  if(!row.paid_at||!row.approved||row.request?.finish!=='dtf'||!uuid(lock?.id)||lock.order!==row.id)return []
  return lockedDownloads(lock,row.id,client)
}
async function lockedDownloads(lock,orderId,client){
  const bucket=client.storage.from(bucketName)
  const stored=await bucket.download(lock.id+'/approved.json')
  if(!stored.data || stored.error)return []
  const record=JSON.parse(await stored.data.text())
  if(record.order!==orderId || record.id!==lock.id || record.fingerprint!==lock.fingerprint ||
    record.files.length!==lock.files.length)return []
  const result=[]
  for(const f of record.files) {
    if(!/^(front|back|left|right|sheet-[1-9]\d*)$/.test(f.zone) || !digest(f.sha256) ||
      !lock.files.some(v=>v.zone===f.zone && v.sha256===f.sha256))return []
    const {data,error}=await bucket.createSignedUrl(lock.id+'/'+f.zone+'.png',90)
    if(error||!data?.signedUrl)return []
    result.push({...f,url:data.signedUrl})
  }
  return result
}
