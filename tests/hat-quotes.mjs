import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
import {
  estimatePlacedStitches, fitEmbroideryFile, matchesEmbroideryPlacement, placedHatArtwork,
  prepareArtwork, priceEmbroidery, pricePrintedHat, readPesDesign,
} from '../hats/embroidery-calculator.js';
import rates from '../hats/settings.json' with {type:'json'};
import {rectanglePatchLayout} from '../hats/visual-patch.js';
import {HAT_ORIGIN} from '../supabase/functions/mqd-hat-quotes/contract.js';
import {recordHatPayment} from '../supabase/functions/mqd-hat-quotes/payment-event.js';

const rows = new Map();
const assets = new Map();
const sessionByKey = new Map();
const sessions = new Map();
const sent = [];
const trace = [];
let failNextEmail = false;
const ownerId = crypto.randomUUID();
const copy = value => structuredClone(value);

test('rectangle patches fit just inside the guide', () => {
  for (const artwork of [{artWidth:360,artHeight:80}, {artWidth:90,artHeight:280}, {artWidth:160,artHeight:160}]) {
    const placed = placedHatArtwork(artwork, 1);
    const patch = rectanglePatchLayout(placed, {width:4,height:2.25}, 1);
    assert.equal(patch.backing.width,4 * .94);
    assert.equal(patch.backing.height,2.25 * .94);
    assert.ok(patch.width < patch.backing.width && patch.height < patch.backing.height);
  }
});

class Query {
  constructor() {
    this.matches = [];
  }
  select() { return this; }
  order() { return this; }
  limit() { return this; }
  eq(key,value) { this.matches.push(row=>row[key] === value); return this; }
  is(key,value) { this.matches.push(row=>(row[key] ?? null) === value); return this; }
  not(key,_operator,value) { this.matches.push(row=>(row[key] ?? null) !== value); return this; }
  or(condition) {
    const timestamp = condition.split('lock_until.lt.')[1];
    this.matches.push(row=>!row.lock_until || row.lock_until < timestamp);
    return this;
  }
  upsert(row) {
    if (!rows.has(row.id)) rows.set(row.id,{
      ...copy(row), payment_token:crypto.randomUUID(), revision:0, notified_revision:0, checkout_attempt:0, paid_at:null,
    });
    return this;
  }
  update(values) { this.values = values; return this; }
  run() {
    const selected = Array.from(rows.values()).filter(row=>this.matches.every(match=>match(row)));
    if (this.values) for (const row of selected) Object.assign(row,copy(this.values));
    return {data:copy(selected),error:null};
  }
  then(resolve,reject) { return Promise.resolve(this.run()).then(resolve,reject); }
  async single() { return this.maybeSingle(); }
  async maybeSingle() { return {data:this.run().data[0] ?? null,error:null}; }
}

const db = {
  from(name) { assert.equal(name,'mqd_hat_quotes'); return new Query(); },
  rpc(name) { assert.equal(name,'mqd_consume_upload_budget'); return {data:true,error:null}; },
  auth:{
    getUser(token) {
      if (!['owner','customer','owner-aal1'].includes(token)) return {data:{user:null},error:true};
      return {data:{user:{id:ownerId,app_metadata:{role:token.startsWith('owner') ? 'admin' : 'customer'}}},error:null};
    },
    getClaims:token=>({data:{claims:{aal:token === 'owner' ? 'aal2' : 'aal1'}},error:null}),
  },
  storage:{
    from(bucket) {
      assert.equal(bucket,'mqd-hat-requests');
      return {
        async upload(path,file) { assets.set(path,await file.arrayBuffer()); return {error:null}; },
        createSignedUrl(path) {
          assert.ok(assets.has(path));
          return {data:{signedUrl:'https://storage.example/private/' + path},error:null};
        },
      };
    },
  },
};

globalThis.hatQuotesTestDb = db;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('https://esm.sh/@supabase/supabase-js')) return {
      url:'data:text/javascript,export const createClient=()=>globalThis.hatQuotesTestDb',
      shortCircuit:true,
    };
    return nextResolve(specifier, context);
  },
});
globalThis.Deno = {serve(){}, env:{get:key=>({
  SUPABASE_URL:'https://storage.example',
  SUPABASE_SERVICE_ROLE_KEY:'fake-service-test-only',
  MQD_STRIPE_SECRET_KEY:'sk_live_simulated_never_sent',
  MQD_RESEND_API_KEY:'fake-outbox-test-only',
  MQD_OWNER_ORDER_EMAILS:'owner@example.com',
})[key]}};
globalThis.fetch = async (url, options)=>{
  const parsed = new URL(url);
  if (parsed.origin === 'https://api.resend.com') {
    if (failNextEmail) {
      failNextEmail = false;
      return Response.json({error:'Provider unavailable'},{status:502});
    }
    sent.push(JSON.parse(options.body));
    trace.push('email');
    return Response.json({id:'test-message'});
  }
  assert.equal(parsed.origin,'https://api.stripe.com');
  const path = parsed.pathname.split('/').slice(4);
  if (!path.length) {
    const key = options.headers['Idempotency-Key'];
    if (sessionByKey.has(key)) return Response.json(sessionByKey.get(key));
    const params = options.body;
    const id = 'cs_live_simulated_' + (sessions.size + 1);
    assert.equal(params.get('shipping_address_collection[allowed_countries][0]'),'US');
    const row = {
      id, mode:'payment', livemode:true, currency:'usd', status:'open', payment_status:'unpaid',
      amount_total:Number(params.get('line_items[0][price_data][unit_amount]')),
      metadata:{mqd_hat_quote:params.get('metadata[mqd_hat_quote]'),mqd_hat_revision:params.get('metadata[mqd_hat_revision]')},
      url:'https://checkout.stripe.com/c/pay/' + id,
    };
    sessionByKey.set(key,row);
    sessions.set(id,row);
    trace.push('checkout');
    return Response.json(row);
  }
  const session = sessions.get(path[0]);
  if (!session) return Response.json({error:'Unknown session'},{status:404});
  if (path[1] === 'expire') {
    if (session.payment_status === 'paid') return Response.json({error:'Already paid'},{status:400});
    session.status = 'expired';
    trace.push('expire');
  }
  return Response.json(session);
};

const {handler} = await import('../supabase/functions/mqd-hat-quotes/index.js');

async function call(action,{id,token,form,origin=HAT_ORIGIN} = {}) {
  const url = new URL('https://functions.example/mqd-hat-quotes');
  url.searchParams.set('action',action);
  if (id) url.searchParams.set('id',id);
  const headers = {Origin:origin};
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await handler(new Request(url,{method:'POST',headers,body:form}));
  return {status:response.status, body:await response.json()};
}

function submitForm(id, notes = '') {
  const form = new FormData();
  form.set('id',id);
  form.set('name','Hat Customer');
  form.set('email','customer@example.com');
  form.set('postalCode','32801');
  form.set('notes',notes);
  form.set('design',JSON.stringify({style:'standard',finish:'patch',quantity:12,size:100,
    color:'Black',patchPrint:'raised',patchBackground:'black'}));
  form.set('artwork',new File([Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,0)],'sample.png'));
  return form;
}

function approvalForm(total, revision, summary = '12 custom hats') {
  const form = new FormData();
  form.set('total',total);
  form.set('revision',String(revision));
  form.set('summary',summary);
  return form;
}

function pesFixture() {
  const pec = 16;
  const record = pec + 528;
  const commands = [
    0, 0,
    0x83, 0xf8, 0x82, 0x3b,
    0xfe, 0xb0, 2,
    0x94, 0, 0,
    0xac, 0x03, 0,
    0x7d, 0,
    ...Array((3752 - 3) * 2).fill(0),
    0xff,
  ];
  const data = new Uint8Array(record + commands.length + 8);
  const encoder = new TextEncoder();
  data.set(encoder.encode('#PES0001'));
  data[8] = pec;
  data.set(encoder.encode('LA:PES fixture'), pec);
  const length = commands.length + 16;
  data[pec+514] = length & 255;
  data[pec+515] = length >>> 8;
  data.set(commands, record);
  data.fill(255, record + commands.length);
  return data;
}

test('private intake, approved revisions, Stripe retries, and verified payment', async ()=>{
  const id = crypto.randomUUID();
  const original = () => submitForm(id);
  assert.equal((await call('submit',{form:original(),origin:'https://example.com'})).status,403);
  assert.equal((await call('owner-list',{token:'customer'})).status,403);
  assert.equal((await call('owner-list',{token:'owner-aal1'})).status,403);
  const first = await call('submit',{form:original()});
  assert.equal(first.status,201);
  assert.match(first.body.reference,/^HAT-[A-F0-9]{8}$/);
  assert.equal((await call('submit',{form:original()})).status,201);
  assert.equal(rows.size,1);
  assert.equal((await call('submit',{form:submitForm(id,'Modified')})).status,409);
  const row = rows.get(id);
  const token = row.payment_token;
  assert.equal((await call('checkout',{token})).status,409);
  assert.equal((await call('owner-detail',{id,token:'owner'})).body.request.quantity,12);
  assert.equal((await call('owner-detail',{id,token})).status,401);
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('1.999',0)})).status,400);
  failNextEmail = true;
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('440.20',0)})).status,502);
  assert.equal(row.revision,1);
  assert.equal(row.notified_revision,0);
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('440.20',0)})).status,200);
  assert.equal(row.revision,1);
  assert.equal(row.notified_revision,1);
  const customerEmails = () => sent.filter(mail=>mail.to.includes('customer@example.com'));
  assert.equal(customerEmails().length,1);
  assert.ok(customerEmails()[0].text.includes('/hats/pay#' + token));
  const payment = await call('checkout',{token});
  assert.match(payment.body.url,/^https:\/\/checkout\.stripe\.com\//);
  const old = sessions.get(row.checkout_id);
  assert.equal(old.amount_total,44020);
  assert.equal((await call('checkout',{token})).body.url,payment.body.url);
  assert.equal(sessions.size,1);
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('430',0)})).status,409);
  assert.equal(old.status,'open');
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('430',1)})).status,200);
  assert.equal(old.status,'expired');
  assert.deepEqual(trace.slice(-2),['expire','email']);
  assert.ok(customerEmails()[1].text.includes('/hats/pay#' + token));
  assert.equal((await call('review',{token})).body.cents,43000);
  await call('checkout',{token});
  const current = sessions.get(row.checkout_id);
  assert.notEqual(current.id,old.id);
  assert.equal(current.amount_total,43000);
  assert.equal((await recordHatPayment(db,{...old,payment_status:'paid'},{created:1796444000})).status,409);
  assert.equal((await recordHatPayment(db,{...current,payment_status:'paid',amount_total:1},{created:1796444000})).status,409);
  current.payment_status = 'paid';
  current.status = 'complete';
  assert.equal((await recordHatPayment(db,current,{created:1796444000})).status,200);
  assert.equal((await recordHatPayment(db,current,{created:1796444000})).status,200);
  assert.equal((await call('review',{token})).body.paid,true);
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('400',2)})).status,409);
  assert.equal((await call('checkout',{token})).body.paid,true);
});

test('one artwork box fits every view and image complexity is rotation independent', ()=>{
  assert.deepEqual(placedHatArtwork({artWidth:160, artHeight:90},1),{width:4,height:2.25});
  assert.deepEqual(placedHatArtwork({artWidth:160, artHeight:160},1),{width:2.25,height:2.25});
  assert.deepEqual(placedHatArtwork({artWidth:160, artHeight:90},.5),{width:2,height:1.125});
  function stripes(horizontal) {
    const size = 80;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 8; y < 72; y++) {
      for (let x = 8; x < 72; x++) {
        const span = horizontal ? y : x;
        const ink = Math.floor(span / 4) % 2 ? [12,30,40,255] : [240,220,192,255];
        data.set(ink,(y * size + x) * 4);
      }
    }
    return prepareArtwork({data,width:size,height:size},'exclude');
  }
  assert.deepEqual(
    estimatePlacedStitches(stripes(true),2,2,'flat',rates).range,
    estimatePlacedStitches(stripes(false),2,2,'flat',rates).range,
  );
});

test('PES counts needle-down moves, checks physical fit, and prices immediately', ()=>{
  const file = readPesDesign(pesFixture());
  assert.equal(file.stitches,3752);
  assert.equal(file.width,4);
  assert.equal(file.height,571 / 254);
  assert.ok(matchesEmbroideryPlacement(file,{width:4,height:2.25}));
  assert.equal(fitEmbroideryFile({artWidth:160,artHeight:90},{...file,width:3,height:1.6875}),.75);
  assert.equal(matchesEmbroideryPlacement(file,{width:3,height:2.25}),false);
  assert.equal(matchesEmbroideryPlacement({...file,width:4.2},{width:4.2,height:2.25}),false);
  const price = priceEmbroidery({quantity:1,finish:'flat',style:'standard',approvedActual:file.stitches,needsDigitizing:false},rates);
  assert.deepEqual(price.total,[3657,3657]);
  assert.equal(price.digitizing,0);
  const invalid = pesFixture();
  invalid[8] = 250;
  assert.throws(()=>readPesDesign(invalid),/stitch block/);
  const noEnd = pesFixture();
  noEnd[noEnd.length-9] = 0;
  assert.throws(()=>readPesDesign(noEnd),/incomplete|complete stitch sequence/);
});

test('DTF is a payable finish with its own rate, an owner estimate, and a private proof', async ()=>{
  const quote = quantity => pricePrintedHat({finish:'dtf',style:'standard',quantity},rates);
  assert.deepEqual(quote(1).total,[2500,2500]);
  assert.deepEqual(quote(11).total,[27500,27500]);
  assert.deepEqual(quote(12).total,[24000,24000]);
  assert.deepEqual(pricePrintedHat({finish:'dtf',style:'richardson',quantity:1},rates).total,[3000,3000]);
  assert.equal(quote(1).digitizing,0);

  const id = crypto.randomUUID();
  const form = submitForm(id);
  form.set('design',JSON.stringify({style:'standard',finish:'dtf',quantity:12,size:100,
    color:'Black',dimensions:{width:4,height:2.25},
    estimate:{source:'fixed',each:[2000,2000],digitizing:0,total:[24000,24000]},
  }));
  form.set('preview',new File([Uint8Array.of(255,216,255,0,0,0,0,0,0,0,0,0)],'hat-preview.jpg'));
  assert.equal((await call('submit',{form})).status,201);
  const detail = await call('owner-detail',{id,token:'owner'});
  assert.deepEqual(detail.body.request.dimensions,{width:4,height:2.25});
  assert.deepEqual(detail.body.request.estimate.total,[24000,24000]);
  assert.equal(detail.body.suggestedSubtotal,24000);
  assert.match(detail.body.previewUrl,/submitted-preview\.jpg$/);
  assert.equal((await call('owner-detail',{id})).status,401);
  assert.equal((await call('owner-approve',{id,token:'owner',form:approvalForm('255',0,'12 custom DTF hats')})).status,200);
  const reviewed = await call('review',{token:rows.get(id).payment_token});
  assert.equal(reviewed.body.cents,25500);
  assert.equal(reviewed.body.proofUrl,detail.body.previewUrl);
});

test('owner gets file-based pricing from the validated file, while changed sizes need review', async ()=>{
  for (const width of [4,3.5]) {
    const id = crypto.randomUUID();
    const form = submitForm(id);
    form.set('design',JSON.stringify({style:'standard',finish:'flat',quantity:1,size:100,
      color:'Black',dimensions:{width,height:2.25},
      estimate:{source:'machine',each:[1,1],digitizing:0},
    }));
    form.set('machine',new File([pesFixture()],'logo.pes'));
    assert.equal((await call('submit',{form})).status,201);
    const detail = await call('owner-detail',{id,token:'owner'});
    assert.equal(detail.body.request.machineDesign.stitches,3752);
    assert.equal(detail.body.suggestedSubtotal,width === 4 ? 3657 : null);
  }
});
