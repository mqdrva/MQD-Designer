import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {customerOrders,takeEverydayReturn,transferGoogleSignIn,transferEmailSignIn,transferReturnPath} from '../v20/everyday-account.js';
import {rememberTransferDraft,onceTransferDraft} from '../v20/transfer-account-draft.js';
const kv=new Map(), stored=new Map();
const storage={getItem:key=>kv.get(key),setItem:(key,value)=>kv.set(key,value),removeItem:key=>kv.delete(key)};
globalThis.indexedDB={open(){const request={};queueMicrotask(()=>{
 request.result={close(){},transaction(){const tx={};const complete=()=>queueMicrotask(()=>tx.oncomplete());return Object.assign(tx,{objectStore:()=>({
  put(row,key){stored.set(key,structuredClone(row));complete();},
  delete(key){stored.delete(key);complete();},
  get(key){const r={result:stored.get(key)};queueMicrotask(()=>r.onsuccess());return r;}
 })});}};request.onsuccess();});return request;}};
const draft={sku:'dtf-sheet',file:new Blob(['fixture'],{type:'image/png'}),position:{x:1.2,y:2.4}};
const oauth={auth:{signInWithOAuth:async request=>{
 assert.equal(stored.size,1);
 assert.deepEqual(request,{provider:'google',options:{redirectTo:'https://mymerchnow.app/'}});
 return {error:null};
}}};
await transferGoogleSignIn(oauth,()=>rememberTransferDraft(draft,storage,'draft'),storage,'https://mymerchnow.app');
assert.equal(takeEverydayReturn(storage),'/transfers.html');
let emailRequest;
const emailAuth={auth:{signInWithOtp:async r=>{emailRequest=r; assert.equal(stored.size,1); return {error:null};}}};
await transferEmailSignIn(emailAuth,' buyer@example.invalid ',()=>rememberTransferDraft(draft,storage,'draft'),'https://mymerchnow.app');
assert.equal(emailRequest.email,'buyer@example.invalid');
const callback=new URL(emailRequest.options.emailRedirectTo);
assert.equal(callback.origin,'https://mymerchnow.app');
const next=new URL(transferReturnPath(callback.search),'https://mymerchnow.app');
assert.equal(next.pathname,'/transfers.html');
assert.equal(transferReturnPath('?mqdAccountReturn=https://bad.invalid'),null);
assert.equal(transferReturnPath('?mqdAccountReturn=transfer&mqdTransferDraft=https://bad.invalid'),'/transfers.html');
const restored=await onceTransferDraft({getItem:()=>null,removeItem:()=>{}},'draft',next.searchParams.get('mqdTransferDraft'));
assert.equal(await restored.file.text(),'fixture');assert.deepEqual(restored.position,draft.position);
assert.equal(await onceTransferDraft(storage,'draft'),null);
const rows=[{kind:'DTF',user_id:'A',is_test:false,paid_at:'today'},{kind:'T-shirt',user_id:'A',is_test:false,stripe_payment_status:'paid'},{kind:'unpaid',user_id:'A',is_test:false},{kind:'private',user_id:'B',is_test:false,paid_at:'today'},{kind:'test',user_id:'A',is_test:true,paid_at:'today'}];
const client={from(table){
 assert.equal(table,'mqd_orders');
 let remaining=rows;
 return {select(){return this;},eq(field,value){remaining=remaining.filter(row=>row[field]===value);return this;},or(condition){assert.equal(condition,'paid_at.not.is.null,stripe_payment_status.eq.paid');remaining=remaining.filter(row=>row.paid_at||row.stripe_payment_status==='paid');return this;},order(){return this;},limit:async()=>({data:remaining})};
}};
assert.deepEqual((await customerOrders(client,{id:'A'},{paidOnly:true})).map(x=>x.kind),['DTF','T-shirt']);
assert.deepEqual((await customerOrders(client,{id:'B'},{paidOnly:true})).map(x=>x.kind),['private']);
await assert.rejects(customerOrders(client,{id:'guest',is_anonymous:true},{paidOnly:true}),/Sign in/);
const page=readFileSync(new URL('../transfers.html',import.meta.url),'utf8');
assert.match(page,/id="everydayAccount"/);assert.match(page,/id="everydayOrders"/);assert.match(page,/id="checkout"/);assert.match(page,/id="transferEmailForm"/);
const {isOrderAccount} = await import('../supabase/functions/_shared/mqd-customer-identity.js');
assert.equal(isOrderAccount({id:'A',email:'a@example.invalid',email_confirmed_at:'today',app_metadata:{provider:'email'}}),true);
assert.equal(isOrderAccount({id:'A',email:'a@example.invalid',app_metadata:{provider:'email'}}),false);
assert.equal(isOrderAccount({id:'A',is_anonymous:true,email:'a@example.invalid',email_confirmed_at:'today',app_metadata:{provider:'email'}}),false);
assert.equal(isOrderAccount({id:'A',email:'a@example.invalid',email_confirmed_at:'today',user_metadata:{provider:'email'}}),false);
console.log('PASS: transfer sign-in return, local artwork restore, paid transfer/shirt history, account separation, and guest checkout entry.');
