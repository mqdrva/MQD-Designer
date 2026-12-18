import {SUPABASE_URL,PUBLISHABLE_KEY} from '../v20/everyday-account.js';
import {accessorySpec} from './catalog.js?v=metal1';

export function orderSpec(s,quantity){
  return accessorySpec({id:s.p.id,quantity,raised:s.raised,layout:s.layout,landscape:s.landscape,
    sample:s.sample,text:s.text,hasImage:Boolean(s.file&&s.image)})
}
export function cart(storage){
  const items=JSON.parse(storage.getItem('mqd-cart')||'[]');
  if(!Array.isArray(items))throw Error('Could not open your cart.');
  return items
}
export function canAppend(storage,test){
  const items=cart(storage);
  if(items.some(row=>Boolean(row.sandboxTest)!==test))throw Error('Keep test and regular carts separate. Open this preview in a separate browser profile.');
  if(items.length>=20)throw Error('Your cart already contains 20 designs.');
}
export function appendAccessory(storage,spec,result,test){
  if(!/^MQD-[A-Z0-9]{6,20}$/.test(result?.orderNumber||'')||result.sandboxTest!==test||result.productId!==spec.sku||
     result.quantity!==spec.quantity||Math.round(result.price*100)!==spec.unitCents)
    throw Error('The saved order could not be verified. Refresh and check the price.');
  const items=cart(storage);
  if(items.some(row=>row.orderNumber===result.orderNumber))return;
  canAppend(storage,test);
  items.push({...result,range:'accessories',totalQuantity:spec.quantity,orderOptions:[],guest:!result.accountLinked});
  storage.setItem('mqd-cart',JSON.stringify(items));storage.removeItem('mqd-checkout-request');
}
export async function submitAccessory({spec,print,preview,original,test,token,storage,request=fetch,client,accountTest=false}){
  canAppend(storage,test);
  let guest=storage.getItem('mqd-guest-order-token');
  if(!guest){guest=crypto.randomUUID();storage.setItem('mqd-guest-order-token',guest)}
  const {data,error}=await client.auth.getSession();
  if(error)throw Error('Check your MyMerchNow sign-in and try again.');
  const headers={apikey:PUBLISHABLE_KEY};
  if(data.session?.access_token)headers.Authorization='Bearer '+data.session.access_token;
  const form=new FormData();
  form.append('payload',JSON.stringify({...spec,submissionToken:token,sandbox:test,...(test&&accountTest?{accountTest:true}:{})}));
  form.append('guestToken',guest);
  for(const [kind,file] of Object.entries({print,preview,original})){
    if(!file)continue;
    const limit=kind==='print'&&spec.id==='metal'?38:20;
    if(file.size>limit*1024*1024)throw Error('This '+kind+' exceeds '+limit+' MB. Try a simpler image.');
    form.append('asset',file,file.name||kind+'.png');form.append('assetMeta',JSON.stringify({kind}));
  }
  const response=await request(SUPABASE_URL+'/functions/v1/submit-mqd-accessory',{
    method:'POST',body:form,headers,signal:AbortSignal.timeout(90000)
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Could not save this accessory.');
  appendAccessory(storage,spec,result,test);
  return result;
}
