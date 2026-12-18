// Exchange this deployment's server identity for a single Storage operation.
// The gateway only issues read links for inputs and pending proofs.
import {createHash} from 'node:crypto'
const origin='https://gsxuhpffgdffsqksrkrf.supabase.co'
export function bridge(identity){
  if(!identity)throw Error('Missing workload identity')
  async function call(action,args){
    const r=await fetch(origin+'/functions/v1/mqd-studio-store',{method:'POST',redirect:'error',
      headers:{'content-type':'application/json','x-studio-identity':identity},body:JSON.stringify({action,...args})})
    if(!r.ok)throw Object.assign(Error('Store verification failed'),{status:r.status})
    return r.json()
  }
  async function access(path,body){
    const {url}=await call(body?'put':'read',{path})
    if(new URL(url).origin!==origin)throw Error('Wrong storage origin')
    const r=await fetch(url,{method:body?'PUT':'GET',redirect:'error',headers:body?{'content-type':body.type,'x-upsert':'false'}:{},body})
    if(!r.ok)throw Object.assign(Error('Storage operation failed'),{status:r.status})
    if(body){await r.body?.cancel();return}
    return r.blob()
  }
  return {put:access,read:path=>access(path),discard:path=>call('discard',{path}),
    budget:(ip,size)=>call('budget',{visitor:createHash('sha256').update(ip).digest('hex'),size})}
}
