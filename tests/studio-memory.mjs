import fs from 'node:fs'
import {transferHandler} from '../supabase/functions/_shared/mqd-transfer-submit.js'
import {everydayHandler} from '../supabase/functions/_shared/mqd-everyday-submit.js'
import {service} from '../studio-server/service.mjs'
import {bucketName} from '../supabase/functions/_shared/mqd-studio.js'
export function memory(){
  const objects=new Map(),orders=[],tables={mqd_orders:orders,mqd_order_assets:[],mqd_order_items:[]}
  let used=0
  const store={
    async read(key){return objects.get(key)},
    async put(key,blob){
      if(objects.has(key)||used+blob.size>512*1024**2)throw Error('Private preview storage limit')
      used+=blob.size;objects.set(key,blob)
    }
  }
  function query(table){
    const filters=[]
    return {
      eq(k,v){filters.push(row=>row[k]===v);return this},
      select(){return this},maybeSingle(){return this},single(){return this},
      insert(row){this.row=structuredClone(row);return this},
      update(values){this.values=values;return this},
      then(resolve,reject){
        let data=tables[table].find(row=>filters.every(f=>f(row)))||null
        if(this.row){
          data=this.row
          if(table==='mqd_orders')data.order_number='MQD-PREVIEW'+(orders.length+1)
          tables[table].push(data)
        }
        if(this.values)Object.assign(data,this.values)
        return Promise.resolve({data:structuredClone(data),error:null}).then(resolve,reject)
      }
    }
  }
  const client={from:query,rpc:async()=>({data:true}),storage:{from:bucket=>({
    upload:async(key,blob)=>{await store.put(key,blob);return {error:null}},remove:async()=>({error:null}),
    download:async k=>({data:bucket===bucketName?await store.read(k):null}),
    createSignedUrl:async k=>({data:{signedUrl:k}})
  })}}
  const config={SUPABASE_URL:'https://invalid.local',SUPABASE_SERVICE_ROLE_KEY:'test-only',
    MQD_EVERYDAY_PRICING:fs.readFileSync(new URL('../config/everyday-pricing.example.json',import.meta.url),'utf8')}
  const deps={createClient:()=>client,env:k=>config[k]}
  return {orders,assets:tables.mqd_order_assets,objects,store,client,render:service(store),transfer:transferHandler(deps),everyday:everydayHandler(deps)}
}
