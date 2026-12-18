import {makeZip} from '../everyday-zip.js'
export async function approvedFiles(order,request,fetchBlob,zone){
  const {files}=await request({action:'studio-files',id:order.id})
  const approved=order.design_json.studio
  if(!files?.length||files.length!==approved.files.length || approved.order!==order.id)throw Error('Approved files unavailable.')
  const entries=[]
  for(const file of files){
    if(zone&&file.zone!==zone)continue
    if(!approved.files.some(v=>v.zone===file.zone&&v.sha256===file.sha256))throw Error('The order approval changed. Reload the order.')
    const blob=await fetchBlob(file.url)
    const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
    const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
    if(hex!==file.sha256)throw Error('Print held. The approved file failed verification.')
    entries.push({name:file.zone+'.png',data:blob})
  }
  if(!entries.length)throw Error('Print area missing.')
  return entries
}
export async function studioZip(order,request,fetchBlob){
  const entries=await approvedFiles(order,request,fetchBlob)
  const {studio,transfers,everyday}=order.design_json
  entries.push({name:'approval.json',data:JSON.stringify({studio,transfers,everyday},null,2)})
  return makeZip(entries)
}
