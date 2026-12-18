import {teamForm} from '../../../v20/studio/team-form.js'
import {approvedStudio,bucketName,hashBytes} from './mqd-studio.js'
export async function applyTeamPrints({form,body,zip,design,db,packageBytes}){
  const active=design.engine==='2d' && Object.values(design.draft.artwork||{}).some(a=>a?.studio)
  if(!active && !form.has('studioApproval'))return
  if(!active||!['dtf','dtg'].includes(design.draft.printMethod))throw Error('Invalid print method for studio approval.')
  const proof=await teamForm({requestId:body.requestId,team:body.team,design,packageHash:await hashBytes(packageBytes),
    token:form.get('studioToken'),read:path=>zip.file(path).async('uint8array')})
  if(!proof)throw Error('Review your team print again.')
  proof.set('studioApproval',form.get('studioApproval'))
  const lock=await approvedStudio(proof,db,'team')
  for(const f of lock.files){
    const data=await db.storage.from(bucketName).download(lock.id+'/'+f.zone+'.png')
    if(data.error||!data.data)throw Error('A print is unavailable. Please review the design again.')
    const bytes=new Uint8Array(await data.data.arrayBuffer())
    if(await hashBytes(bytes)!==f.sha256)throw Error('The approved print has changed.')
    zip.file('production-zones/'+f.zone+'.png',bytes)
  }
  zip.file('studio-approval.json',JSON.stringify(lock,null,2))
}
