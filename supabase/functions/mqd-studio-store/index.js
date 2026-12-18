// The renderer may create private objects and read one-use inputs and pending
// receipts. It can never retrieve an approved master, even with a valid token.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.95.0'
import {createRemoteJWKSet,decodeJwt,jwtVerify} from 'npm:jose@5.10.0'
import {consumeBudget} from '../_shared/mqd-upload-guard.js'
const deployments=new Set([]) // Exact reviewed preview deployment IDs only
const launch=true
const issuers=['https://oidc.vercel.com/mqd1','https://oidc.vercel.com']
const keysets=new Map()
const folder='mqd-studio-private'
const reply=(data={},status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}})
async function authorize(token){
  const {iss}=decodeJwt(token)
  if(!issuers.includes(iss))throw Error()
  if(!keysets.has(iss)){
    const meta=await fetch(iss+'/.well-known/openid-configuration',{redirect:'error'}).then(r=>r.json())
    const url=new URL(meta.jwks_uri)
    if(url.origin!=='https://oidc.vercel.com'||meta.issuer!==iss)throw Error()
    keysets.set(iss,createRemoteJWKSet(url))
  }
  const {payload:p}=await jwtVerify(token,keysets.get(iss),{
    issuer:iss,audience:'https://vercel.com/mqd1',algorithms:['RS256'],requiredClaims:['exp','iat','deployment_id']})
  if(p.owner_id!=='team_wEPrXwPEjROaecXpbrxzbhXg'||p.project_id!=='prj_s2IzWZbnIR32k7YrvJdTWbLDhTqo'||
    p.sub!=='owner:mqd1:project:mqd-designer-vercel:environment:'+p.environment)throw Error()
  if(p.environment==='production'&&launch)return 'production'
  if(p.environment==='preview'&&deployments.has(p.deployment_id))return 'preview'
  throw Error()
}
Deno.serve(async req=>{
  if(req.method!=='POST')return reply({},405)
  let env
  try{env=await authorize(req.headers.get('x-studio-identity')||'')}catch{return reply({},403)}
  try{
    if(!Number(req.headers.get('content-length'))||Number(req.headers.get('content-length'))>4096)return reply({},400)
    const {action,path,visitor,size}=await req.json()
    const db=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Deno.env.get('SUPABASE_SECRET_KEY'),{auth:{persistSession:false}})
    if(action==='budget'){
      if(!/^[a-f0-9]{64}$/.test(visitor)||!Number.isSafeInteger(size)||size<0||size>67108864)return reply({},400)
      await consumeBudget(db,'studio-'+env+'-'+visitor,800,size,2147483648)
      await consumeBudget(db,'studio-'+env+'-all',20000,size,42949672960)
      return reply({ok:true})
    }
    if(typeof path!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\/(chunk-\d{1,2}\.bin|pending\.json|approved\.json|(?:front|back|left|right|sheet-[1-9]\d?)\.png)$/.test(path))return reply({},400)
    const input=path.endsWith('.bin')
    const bucket=db.storage.from(folder)
    if(action==='discard'&&input){
      const {error}=await bucket.remove([path])
      return reply({},error?503:200)
    }
    const upload=action==='put'
    if(!upload && (action!=='read'||!(input||path.endsWith('/pending.json'))))return reply({},403)
    const {data,error}=upload ? await bucket.createSignedUploadUrl(path,{upsert:false}) : await bucket.createSignedUrl(path,90)
    if(error||!data?.signedUrl)return reply({},409)
    return reply({url:data.signedUrl})
  }catch(e){return reply({},e?.status===429?429:503)}
})
