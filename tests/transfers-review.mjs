import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import * as transfers from '../supabase/functions/_shared/mqd-transfers.js';
import * as promotion from '../supabase/functions/_shared/mqd-promotion-pricing.js';
import * as everyday from '../supabase/functions/_shared/mqd-everyday.js';
import * as shipping from '../supabase/functions/_shared/mqd-shipping.js';
import { isOrderAccount } from '../supabase/functions/_shared/mqd-customer-identity.js';
import { transferHandler } from '../supabase/functions/_shared/mqd-transfer-submit.js';
import { cartLineTotals } from '../v20/transfers-cart.js';
import { transferMeasurementsCsv } from '../v20/transfer-production-package.js';
import { classifyOwnerOrder } from '../supabase/functions/_shared/mqd-owner-work-queue.js';

const tables={mqd_orders:[],mqd_order_items:[],mqd_order_assets:[]};
const assets=new Map();
const base=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const env={MQD_TRANSFERS_ENABLED:'true',SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',MQD_STRIPE_SECRET_KEY:'sk_live_fixture'};
class Query {
  constructor(table){this.rows=tables[table];this.filters=[];}
  select(){return this;}
  eq(key,value){this.filters.push(row=>row[key]===value);return this;}
  in(key,values){this.filters.push(row=>values.includes(row[key]));return this;}
  or(expression){
    assert.equal(expression,'stripe_payment_status.is.null,stripe_payment_status.neq.paid');
    this.filters.push(row=>row.stripe_payment_status!=='paid');
    return this;
  }
  maybeSingle(){this.one=true;return this;}
  single(){return this.maybeSingle();}
  insert(value){this.added=structuredClone(value);return this;}
  update(value){this.updated=structuredClone(value);return this;}
  then(resolve,reject){
    return Promise.resolve().then(()=>{
      if(this.added){
        const row=this.added;
        row.id||=crypto.randomUUID();
        if(this.rows===tables.mqd_orders)row.order_number='MQD-TRANSFER'+(10+this.rows.length);
        this.rows.push(row);return {data:row,error:null};
      }
      const rows=this.rows.filter(row=>this.filters.every(fn=>fn(row)));
      if(this.updated)rows.forEach(row=>Object.assign(row,this.updated));
      return {data:this.one?rows[0]||null:structuredClone(rows),error:null};
    }).then(resolve,reject);
  }
}
const db={
  from:name=>new Query(name),
  rpc:async()=>({data:true}),
  auth:{getUser:async token=>({data:{user:token==='mqd-email-fixture'?{id:'acct-email',email:'buyer@example.invalid',email_confirmed_at:'2026-12-12',app_metadata:{provider:'email'}}:token==='mqd-google-fixture'?{id:'acct-a',email:'fixture@example.invalid',app_metadata:{provider:'google'}}:null}})},
  storage:{from:name=>{
    assert.equal(name,'mqd-production');
    return {upload:async(id,file)=>{assets.set(id,file);return{};},remove:async ids=>{ids.forEach(id=>assets.delete(id));return{};}};
  }}
};
const submit=transferHandler({createClient:()=>db,env:name=>env[name]});
let lastSession;
async function loadCheckout(Stripe) {
  const file=await fs.readFile(path.join(base,'supabase/functions/create-mqd-guest-checkout/index.ts'),'utf8');
  let checkout;
  vm.runInNewContext(stripTypeScriptTypes(file.replace(/^import .*\n/gm,'')),{
    ...transfers,...promotion,...everyday,...shipping,isOrderAccount,Stripe,createClient:()=>db,crypto,Request,Response,URL,TextEncoder,console,
    Deno:{env:{get:name=>env[name]},serve:handler=>{checkout=handler;}}
  });
  return checkout;
}
const checkout=await loadCheckout(class {
  static createFetchHttpClient(){return{};}
  checkout={sessions:{create:async data=>{
    const subtotal=data.line_items.reduce((sum,row)=>sum+row.quantity*row.price_data.unit_amount,0);
    lastSession={subtotal,data};
    return {id:'cs_live_mock_fixture',url:'/__review/checkout',payment_status:'unpaid'};
  }}};
});
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8B9fkAAAAASUVORK5CYII=','base64');
const guestToken=crypto.randomUUID();
const asset=new File([png],'fixture.png',{type:'image/png'});
const sheet={layers:[{x:0,y:0,width:3,height:3}]};
function upload(sku,count,opts={}) {
  const form=new FormData();
  form.append('payload',JSON.stringify({sku,sheets:Array.from({length:count},()=>opts.sheet||sheet),submissionToken:opts.submissionToken||crypto.randomUUID(),heightInches:opts.heightInches,measurements:opts.measurements}));
  form.append('guestToken',opts.guestToken||guestToken);
  for(let i=0;i<count;i++){form.append('asset',asset);form.append('assetMeta','{}');}
  return submit(new Request('https://test.invalid',{method:'POST',headers:opts.auth ? {Authorization:'Bearer '+opts.auth} : {},body:form}));
}
if(process.argv.includes('--serve')){
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp'};
  const server=http.createServer(async (req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(url.pathname==='/__review/checkout'){
        res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>Local test checkout</h1><p>Subtotal $'+(lastSession.subtotal/100).toFixed(2)+'</p><p>No payment is collected in this review.</p><a href="/transfers.html">Return to Transfers</a>');return;
      }
      if(url.pathname.startsWith('/__review/')){
        const action=url.pathname.split('/').at(-1);
        const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
        const response=action==='submit-mqd-transfer'?await submit(request):action==='create-mqd-guest-checkout'?await checkout(request):new Response('',{status:404});
        res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
      }
      const relative=url.pathname==='/'?'custom-apparel.html':url.pathname.slice(1);
      if(!/^(transfers\.html|custom-apparel\.html|(?:v20|assets)\/[a-zA-Z0-9_./-]+)$/.test(relative)||relative.split('/').some(ch=>ch==='..')){res.writeHead(404);res.end();return;}
      const file=path.join(base,relative);
      const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(body);
    }catch(error){res.writeHead(error.code==='ENOENT'?404:500);res.end();}
  });
  server.listen(Number(process.env.TRANSFERS_PORT||4316),'127.0.0.1',()=>console.log('Transfer review http://127.0.0.1:'+server.address().port+'/'));
}else{
  const submitSource=await fs.readFile(path.join(base,'supabase/functions/submit-mqd-transfer/index.ts'),'utf8');
  const checkEnabled=setup=>{
    let handler;
    vm.runInNewContext(stripTypeScriptTypes(submitSource.replace(/^import .*\n/gm,'')),{
      createClient:()=>db,transferHandler,Deno:{env:{get:name=>setup[name]},serve:fn=>{handler=fn;}}
    });
    return handler(new Request('https://test.invalid'));
  };
  const enabled=await checkEnabled({SUPABASE_URL:'https://gsxuhpffgdffsqksrkrf.supabase.co'});
  assert.equal(enabled.status,200);
  const capabilities = await enabled.json();
  assert.equal(capabilities.dtfSheetHeightInches,16);
  assert.deepEqual(capabilities.dtfRollSpecial,{inches:13,heightInches:16,sheetsPerPack:8,cents:6000});
  assert.deepEqual(capabilities.allOver,{maxWidth:50,maxHeight:36,bleed:.5});
  assert.equal((await (await checkEnabled({MQD_ALL_OVER_SUBLIMATION_ENABLED:'false'})).json()).allOver,null);
  assert.equal((await checkEnabled({SUPABASE_URL:'https://gsxuhpffgdffsqksrkrf.supabase.co',MQD_TRANSFERS_ENABLED:'false'})).status,503);
  assert.equal((await checkEnabled({SUPABASE_URL:'https://test.invalid',MQD_TRANSFERS_ENABLED:'false'})).status,503);
  const home=await fs.readFile(path.join(base,'custom-apparel.html'),'utf8');
  const storefront=await fs.readFile(path.join(base,'transfers.html'),'utf8');
  const navigation=home.match(/<nav aria-label="Main navigation">(.+?)<\/nav>/)?.[1]||'';
  assert.match(navigation,/<a [^>]*href="\/transfers\.html">Buy Transfers<\/a>/);
  const cards=storefront.match(/<div id="products"[^>]*>([\s\S]+?)<\/div>/)?.[1]||'';
  for(const sku of ['dtf-sheet','sublimation-square']){
    const product=transfers.TRANSFERS[sku];
    const card=cards.split('</article>').find(article=>article.includes('data-transfer-product="'+sku+'"'));
    assert.ok(card,sku+' appears among the current products');
    assert.ok(card.includes(product.inches+' × '+(product.heightInches??product.inches)+' in'));
    assert.ok(card.includes('$'+product.cents/100));
    assert.ok(home.includes('/transfers.html?product='+sku+'#transferEditor'));
  }
  assert.ok(cards.includes('3 for $'+transfers.dtfCents(3)/100));
  assert.match(cards,/data-transfer-product="sublimation-all-over"[^>]*>Preview full-graphic sublimation/);
  assert.match(cards,/Custom measurements · \$25 per front-and-back set/);
  assert.ok(home.includes('/transfers.html?product=sublimation-all-over#transferEditor'));
  for(const designer of ['index.html','everyday.html']){
    assert.match(await fs.readFile(path.join(base,designer),'utf8'),/href="\/transfers\.html">Buy Transfers<\/a>/);
  }
  assert.deepEqual([1,2,3,4,5,6,7].map(transfers.dtfCents),[1000,2000,2500,3500,4500,5000,6000]);
  assert.equal((await upload('sublimation-all-over',2)).status,400);
  assert.equal((await upload('dtf-sheet',1,{sheet:{layers:[]}})).status,400);
  assert.equal((await upload('dtf-sheet',1,{sheet:{layers:[{x:10,y:0,width:3,height:3}]}})).status,400);
  const tallSheet={layers:[{x:0,y:12,width:12,height:4}]};
  assert.equal((await upload('dtf-sheet',1,{sheet:tallSheet})).status,400);
  assert.equal((await upload('dtf-sheet',1,{heightInches:17,sheet:tallSheet})).status,400);
  assert.equal((await upload('sublimation-square',1,{heightInches:16})).status,400);
  assert.equal((await upload('dtf-sheet',1,{heightInches:16,sheet:{layers:[{x:0,y:13,width:12,height:4}]}})).status,400);
  const crop={left:.2,top:.1,right:.15,bottom:0};
  const croppedSheet={layers:[{...sheet.layers[0],crop}]};
  const invalidCrop={layers:[{...sheet.layers[0],crop:{...crop,right:.8}}]};
  assert.equal((await upload('dtf-sheet',1,{sheet:invalidCrop})).status,400);
  const id=crypto.randomUUID(), first=await upload('dtf-sheet',2,{sheet:croppedSheet,submissionToken:id});
  assert.equal(first.status,200,await first.clone().text());
  const firstOrder=await first.json();
  assert.deepEqual(tables.mqd_orders[0].design_json.transfers.sheets[0].layers[0].crop,crop);
  assert.deepEqual(tables.mqd_order_assets[0].metadata.crop,crop);
  assert.equal((await (await upload('dtf-sheet',2,{sheet:croppedSheet,submissionToken:id})).json()).orderNumber,firstOrder.orderNumber);
  assert.equal((await upload('dtf-sheet',2,{submissionToken:id})).status,409);
  assert.equal((await upload('dtf-sheet',2,{sheet:croppedSheet,submissionToken:id,guestToken:crypto.randomUUID()})).status,403);
  for(const [sku,count] of [['dtf-sheet',2],['sublimation-square',2]]) {
    const response=await upload(sku,count,sku==='dtf-sheet'?{heightInches:16,sheet:tallSheet}:{});
    assert.equal(response.status,200,await response.clone().text());
  }
  const good=tables.mqd_orders.map(row=>row.order_number);
  const request=(orderNumbers,token=guestToken)=>new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderNumbers,checkoutToken:crypto.randomUUID(),guestToken:token,price:1})});
  assert.equal((await checkout(request(good,crypto.randomUUID()))).status,403);
  const complete=await checkout(request(good));
  assert.equal(complete.status,200,await complete.clone().text());
  assert.equal(lastSession.subtotal,5500);
  assert.deepEqual(Array.from(lastSession.data.line_items,line=>line.price_data.unit_amount),[2000,1500,2000]);
  assert.equal(assets.size,6);
  assert.match(lastSession.data.line_items[0].price_data.product_data.name,/12 × 12 in/);
  assert.match(lastSession.data.line_items[1].price_data.product_data.name,/12 × 16 in/);
  assert.match(lastSession.data.line_items[2].price_data.product_data.name,/15 × 15 in/);
  assert.equal(tables.mqd_orders[1].design_json.transfers.heightInches,16);
  assert.match(tables.mqd_orders[1].product_name,/12 × 16 in/);
  assert.equal(tables.mqd_order_assets[1].zone_name,'sheet-2');
  assert.deepEqual(cartLineTotals(tables.mqd_orders.map((row,index)=>({orderNumber:row.order_number,productId:row.product_id,price:10,totalQuantity:tables.mqd_order_items[index].quantity}))),[2000,1500,2000]);
  tables.mqd_orders[0].design_json.productionReady=false;
  assert.equal((await checkout(request(good))).status,409);
  tables.mqd_orders[0].design_json.productionReady=true;

  const secret='local-mock-signing-secret';
  let webhook;
  const webhookSource=await fs.readFile(path.join(base,'supabase/functions/stripe-mqd-webhook/index.ts'),'utf8');
  vm.runInNewContext(stripTypeScriptTypes(webhookSource.replace(/^import .*\n/gm,'')),{
    ...transfers,...shipping,createClient:()=>db,crypto,Request,Response,TextEncoder,console,
    mqdOwnerEmails:async()=>['owner@example.invalid'],escapeMqdEmailHtml:String,queueMqdEmail:async()=>({status:'sent'}),
    Deno:{env:{get:name=>name==='MQD_STRIPE_WEBHOOK_SIGNING_SECRET'?secret:env[name]},serve:handler=>{webhook=handler;}}
  });
  const stamp=Math.floor(Date.now()/1000);
  const delivery=JSON.stringify({id:'evt_fixture',livemode:true,type:'checkout.session.completed',created:stamp,data:{object:{
    id:'cs_live_mock_fixture',payment_status:'paid',metadata:{order_numbers:good.join(',')},
    amount_subtotal:5500,amount_total:5500+shipping.shippingCentsForQuantity(6),
    total_details:{amount_shipping:shipping.shippingCentsForQuantity(6)}
  }}});
  const signature=createHmac('sha256',secret).update(stamp+'.'+delivery).digest('hex');
  const paid=await webhook(new Request('https://test.invalid',{method:'POST',headers:{'stripe-signature':'t='+stamp+',v1='+signature},body:delivery}));
  assert.equal(paid.status,200,await paid.clone().text());
  const paidOrder=tables.mqd_orders[0];
  assert.equal(classifyOwnerOrder(paidOrder).payment_confirmed,true);
  assert.deepEqual(paidOrder.design_json.transfers.sheets[0].layers[0],{source:1,x:0,y:0,width:3,height:3,crop});
  assert.match(transferMeasurementsCsv(paidOrder.design_json.transfers),/"1","1","fixture.png","3","3","0","0","print\/individual\/sheet-1\/graphic-1.png","print\/sheet-1.png"/);
  assert.match(transferMeasurementsCsv(paidOrder.design_json.transfers),/"2","1","fixture.png","3","3"/);
  assert.equal(classifyOwnerOrder(tables.mqd_orders[1]).payment_confirmed,true);
  const bundle=await upload('dtf-sheet',3,{heightInches:16,sheet:tallSheet});
  assert.equal(bundle.status,200);
  const bundleOrder=await bundle.json();
  assert.equal((await checkout(request([bundleOrder.orderNumber]))).status,200);
  assert.equal(lastSession.subtotal,2500);
  assert.match(lastSession.data.line_items[0].price_data.product_data.name,/12 × 16 in • 3 individual sheets/);
  const custom = 'sublimation-all-over';
  const measurements = {torsoWidth:24.25,shirtHeight:35,sleeveSpan:49};
  const edgeArtwork = {layers:[{x:-.5,y:0,width:51,height:36}]};
  assert.equal((await upload(custom,1,{measurements,sheet:edgeArtwork})).status,400);
  assert.equal((await upload(custom,2,{measurements})).status,400);
  for (const invalid of [
    {...measurements,torsoWidth:49},
    {...measurements,shirtHeight:35.01},
    {...measurements,sleeveSpan:49.01},
    {...measurements,torsoWidth:'24.25'}
  ]) assert.equal((await upload(custom,2,{measurements:invalid,sheet:edgeArtwork})).status,400);
  const customId=crypto.randomUUID();
  const customResponse=await upload(custom,2,{measurements,sheet:edgeArtwork,submissionToken:customId});
  assert.equal(customResponse.status,200,await customResponse.clone().text());
  const customCart=await customResponse.json();
  const customOrder=tables.mqd_orders.find(row=>row.id===customId);
  const customItem=tables.mqd_order_items.find(row=>row.order_id===customId);
  const layout=customOrder.design_json.transfers;
  assert.equal(customCart.quantity,1);
  assert.equal(customCart.price,25);
  assert.equal(customItem.quantity,1);
  assert.deepEqual(layout.measurements,measurements);
  assert.deepEqual([layout.inches,layout.heightInches,layout.bleed],[50,36,.5]);
  assert.deepEqual(layout.sheets.map(sheet=>sheet.side),['front','back']);
  assert.deepEqual(tables.mqd_order_assets.filter(asset=>asset.order_id===customId).map(asset=>asset.zone_name),['front','back']);
  assert.match(transferMeasurementsCsv(layout),/"front".*"print\/front.png"/);
  assert.match(transferMeasurementsCsv(layout),/"back".*"print\/back.png"/);
  assert.equal((await upload(custom,2,{measurements:{...measurements,torsoWidth:23},sheet:edgeArtwork,submissionToken:customId})).status,409);
  assert.equal((await checkout(request([customCart.orderNumber,bundleOrder.orderNumber]))).status,200);
  assert.equal(lastSession.subtotal,5000);
  assert.match(lastSession.data.line_items.find(line=>line.price_data.product_data.metadata.product_id===custom).price_data.product_data.name,/24\.25 in torso.*35 in height.*49 in sleeve span.*1 front-and-back set/);
  customItem.quantity=2;
  assert.equal((await checkout(request([customCart.orderNumber]))).status,409);
  customItem.quantity=1;
  assert.equal((await checkout(request([customCart.orderNumber]))).status,200);
  assert.equal(lastSession.subtotal,2500);
  const customDelivery=JSON.stringify({id:'evt_custom_fixture',livemode:true,type:'checkout.session.completed',created:stamp,data:{object:{
    id:'cs_live_mock_fixture',payment_status:'paid',metadata:{order_numbers:customCart.orderNumber},
    amount_subtotal:2500,amount_total:2500+shipping.shippingCentsForQuantity(1),
    total_details:{amount_shipping:shipping.shippingCentsForQuantity(1)}
  }}});
  const customSignature=createHmac('sha256',secret).update(stamp+'.'+customDelivery).digest('hex');
  const customPaid=await webhook(new Request('https://test.invalid',{method:'POST',headers:{'stripe-signature':'t='+stamp+',v1='+customSignature},body:customDelivery}));
  assert.equal(customPaid.status,200,await customPaid.clone().text());
  assert.equal(classifyOwnerOrder(customOrder).payment_confirmed,true);
  const signedUpload=await upload('dtf-sheet',1,{heightInches:16,auth:'mqd-google-fixture'});
  assert.equal(signedUpload.status,200,await signedUpload.clone().text());
  const signed=await signedUpload.json();
  assert.equal(signed.accountLinked,true);
  assert.equal(firstOrder.accountLinked,false);
  assert.equal(tables.mqd_orders.find(r=>r.order_number===signed.orderNumber).user_id,'acct-a');
  assert.equal((await checkout(request([signed.orderNumber],crypto.randomUUID()))).status,403);
  const signedCheckout=await checkout(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer mqd-google-fixture'},body:JSON.stringify({orderNumbers:[signed.orderNumber],checkoutToken:crypto.randomUUID(),guestToken:crypto.randomUUID()})}));
  assert.equal(signedCheckout.status,200,await signedCheckout.clone().text());
  assert.equal(lastSession.data.metadata.mqd_user_id,'acct-a');
  const emailUpload=await upload('dtf-sheet',1,{heightInches:16,auth:'mqd-email-fixture'});
  assert.equal(emailUpload.status,200,await emailUpload.clone().text());
  const emailOrder=await emailUpload.json();
  assert.equal(emailOrder.accountLinked,true);
  assert.equal(tables.mqd_orders.find(r=>r.order_number===emailOrder.orderNumber).user_id,'acct-email');
  const checkWith=token=>checkout(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({orderNumbers:[emailOrder.orderNumber],checkoutToken:crypto.randomUUID(),guestToken:crypto.randomUUID()})}));
  assert.equal((await checkWith('mqd-google-fixture')).status,403);
  assert.equal((await checkWith('mqd-email-fixture')).status,200);
  assert.equal(lastSession.data.metadata.mqd_user_id,'acct-email');
  const packId=crypto.randomUUID(), packSku='dtf-roll-special';
  assert.equal((await upload(packSku,7,{heightInches:16})).status,400);
  assert.equal((await upload(packSku,1,{heightInches:120})).status,400);
  const packResponse=await upload(packSku,8,{heightInches:16,submissionToken:packId});
  assert.equal(packResponse.status,200,await packResponse.clone().text());
  const packCart=await packResponse.json(), packOrder=tables.mqd_orders.find(row=>row.id===packId);
  assert.equal(packCart.quantity,1);assert.equal(packCart.price,60);
  assert.equal(packOrder.design_json.transfers.sheets.length,8);
  assert.deepEqual(tables.mqd_order_assets.filter(asset=>asset.order_id===packId).map(asset=>asset.zone_name),Array.from({length:8},(_,i)=>'sheet-'+(i+1)));
  assert.equal((await checkout(request([packCart.orderNumber]))).status,200);
  assert.equal(lastSession.subtotal,6000);
  assert.match(lastSession.data.line_items[0].price_data.product_data.name,/8 pre-cut 13 × 16 in sheets/);
  const packDelivery=JSON.stringify({id:'evt_pack_fixture',livemode:true,type:'checkout.session.completed',created:stamp,data:{object:{
    id:'cs_live_mock_fixture',payment_status:'paid',metadata:{order_numbers:packCart.orderNumber},
    amount_subtotal:6000,amount_total:6000+shipping.shippingCentsForQuantity(1),total_details:{amount_shipping:shipping.shippingCentsForQuantity(1)}
  }}});
  const packSignature=createHmac('sha256',secret).update(stamp+'.'+packDelivery).digest('hex');
  const packPaid=await webhook(new Request('https://test.invalid',{method:'POST',headers:{'stripe-signature':'t='+stamp+',v1='+packSignature},body:packDelivery}));
  assert.equal(packPaid.status,200,await packPaid.clone().text());
  assert.equal(classifyOwnerOrder(packOrder).payment_confirmed,true);
  const signedPack=await upload(packSku,8,{heightInches:16,auth:'mqd-google-fixture'});
  assert.equal(signedPack.status,200,await signedPack.clone().text());
  const signedPackCart=await signedPack.json();assert.equal(signedPackCart.accountLinked,true);
  assert.equal((await checkout(request([signedPackCart.orderNumber],crypto.randomUUID()))).status,403);
  assert.equal((await checkout(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer mqd-google-fixture'},body:JSON.stringify({orderNumbers:[signedPackCart.orderNumber],checkoutToken:crypto.randomUUID(),guestToken:crypto.randomUUID()})}))).status,200);
  assert.equal(lastSession.subtotal,6000);
  console.log('PASS transfer uploads, storage, mixed cart pricing, guest checkout, signed payment webhook, and paid order measurements including custom sublimation with mocked Stripe.');
}
