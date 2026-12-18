import {hatForm} from '../../../v20/studio/hat-form.js';
import {approvedStudio,ownerHatFiles} from '../_shared/mqd-studio.js';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.95.0';
import {boundedFormData, consumeBudget} from '../_shared/mqd-upload-guard.js';
import {hasAdminMfa} from '../_shared/mqd-admin-security.js';
import {emailConfig, mqdOwnerEmails} from '../_shared/mqd-email.js';
import {HAT_ORIGIN, QuoteError, UUID, artwork, checkoutMatches, intake, machineArtwork, mib, quoteEdits, quoteLink} from './contract.js';
import {isEmbroideredFinish, matchesEmbroideryPlacement, priceEmbroidery, pricePrintedHat, readEmbroideryDesign} from '../../../hats/embroidery-calculator.js';
import hatRates from '../../../hats/settings.json' with {type:'json'};

const TABLE = 'mqd_hat_quotes';
const BUCKET = 'mqd-hat-requests';
const text = new TextEncoder();
const hour = 3600_000;
const headers = {
  'Access-Control-Allow-Origin': HAT_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
  'Vary': 'Origin',
};
const json = (value, status = 200) => new Response(JSON.stringify(value), {status, headers});
const reference = id => 'HAT-' + id.slice(0,8).toUpperCase();
const currency = cents => (cents / 100).toLocaleString('en-US', {style:'currency', currency:'USD'});
const sameQuote = (a, b) => b && ['cents','summary','notes','proofPath'].every(key => a[key] === b[key]);

function database() {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
  return createClient(Deno.env.get('SUPABASE_URL'), key, {auth: {persistSession:false, autoRefreshToken:false}});
}

async function hash(value) {
  const bytes = typeof value === 'string' ? text.encode(value) : value;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2,'0')).join('');
}

async function authorizeOwner(db, req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i,'');
  if (!token) throw new QuoteError('Owner sign-in is required.', 401);
  const {data, error} = await db.auth.getUser(token);
  if (error || !data.user) throw new QuoteError('Your owner session has expired.', 401);
  if (data.user.app_metadata?.role !== 'admin' || !await hasAdminMfa(db, token)) {
    throw new QuoteError('A verified owner account is required.', 403);
  }
}

async function sendEmail(db, to, subject, body, key) {
  const {apiKey, from} = await emailConfig(db);
  if (!apiKey) throw new QuoteError('Email delivery is temporarily unavailable.', 503);
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST', signal:AbortSignal.timeout(12_000),
    headers:{Authorization:'Bearer ' + apiKey, 'Content-Type':'application/json', 'Idempotency-Key':key},
    body:JSON.stringify({from, to, subject, text:body}),
  });
  if (!response.ok) throw new QuoteError('Email delivery failed. Retry from the owner page.', 502);
}

async function upload(db, path, asset) {
  if (!asset) return;
  const {error} = await db.storage.from(BUCKET).upload(path, asset.file, {contentType:asset.type, upsert:true});
  if (error) throw new QuoteError('The artwork could not be saved. Please try again.', 502);
}

async function signedFile(db, path, filename) {
  if (!path) return null;
  const {data, error} = await db.storage.from(BUCKET).createSignedUrl(path, 900, filename ? {download:filename} : undefined);
  if (error) throw new QuoteError('The artwork link could not be opened. Refresh and try again.', 502);
  return data.signedUrl;
}

async function submit(db, req) {
  const form = await boundedFormData(req, 15 * mib + 8192);
  if (form.get('website')) throw new QuoteError('Please check your request.');
  const data = intake(form);
  const logo = await artwork(form.get('artwork'), true);
  const machine = isEmbroideredFinish(data.design.finish) ? machineArtwork(form.get('machine')) : null;
  const preview = await artwork(form.get('preview'));
  if (preview && preview.file.size > mib) throw new QuoteError('The hat preview is too large.', 413);
  const bytes = logo.file.size + (machine?.file.size || 0) + (preview?.file.size || 0);
  const ip = req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  await consumeBudget(db, 'hat-request:ip:' + await hash(ip), 20, bytes, 120 * mib);
  await consumeBudget(db, 'hat-request:email:' + await hash(data.email), 8, bytes, 70 * mib);
  await consumeBudget(db, 'hat-request:global', 250, bytes, 850 * mib);

  const logoDigest = await hash(await logo.file.arrayBuffer());
  const machineBytes = machine ? new Uint8Array(await machine.file.arrayBuffer()) : null;
  const machineDigest = machineBytes ? await hash(machineBytes) : null;
  const design=JSON.parse(form.get('design'))
  if(design.studio||form.has('studioApproval')){
    if(!design.studio||data.design.finish!=='dtf')throw new QuoteError('Review this DTF print again.',409)
    const proof=hatForm(data.id,design,logo.file,form.get('studioGuest'))
    proof.set('studioApproval',form.get('studioApproval'))
    try{data.design.studio=await approvedStudio(proof,db,'hats')}
    catch{throw new QuoteError('Your hat print changed. Review it again.',409)}
  }
  const identity = [data, logo.name, logoDigest, machine?.name, machineDigest];
  if (preview) identity.push(await hash(await preview.file.arrayBuffer()));
  const digest = await hash(JSON.stringify(identity));
  const artworkPath = data.id + '/original.' + logo.ext;
  const machinePath = machine ? data.id + '/machine.' + machine.ext : null;
  const previewPath = preview ? data.id + '/submitted-preview.' + preview.ext : null;
  const request = {...data.design};
  if (previewPath) request.previewPath = previewPath;
  if (machineBytes) {
    try {
      const parsed = readEmbroideryDesign(machineBytes, machine.ext);
      if (parsed) request.machineDesign = {...parsed, format:machine.ext.toUpperCase()};
    } catch {
      // Keep the uploaded file available for manual review.
    }
  }
  const {error:insertError} = await db.from(TABLE).upsert({
    id:data.id, name:data.name, email:data.email, request, intake_digest:digest,
    artwork_path:artworkPath, artwork_name:logo.name, machine_path:machinePath, machine_name:machine?.name || null,
  }, {onConflict:'id', ignoreDuplicates:true});
  if (insertError) throw insertError;
  const {data:stored, error:readError} = await db.from(TABLE).select('intake_digest,submitted_at').eq('id', data.id).single();
  if (readError) throw readError;
  if (stored.intake_digest !== digest) throw new QuoteError('This request changed during submission. Please send it again.', 409);
  if (!stored.submitted_at) {
    await upload(db, artworkPath, logo);
    await upload(db, machinePath, machine);
    await upload(db, previewPath, preview);
    const {error} = await db.from(TABLE).update({submitted_at:new Date().toISOString()}).eq('id',data.id).is('submitted_at',null);
    if (error) throw error;
  }
  try {
    const recipients = await mqdOwnerEmails(db);
    if (recipients.length) {
      await sendEmail(db, recipients, 'New custom hat request ' + reference(data.id),
        'A customer requested a quote for ' + data.design.quantity + ' hats. Review their order and artwork at ' +
        HAT_ORIGIN + '/hats/requests#' + data.id, 'hat-intake/' + data.id);
    }
  } catch {
    console.error('Owner notification requires review for ' + reference(data.id));
  }
  return {reference:reference(data.id)};
}

async function stripeRequest(db, path, method = 'GET', params = null, requestId = '') {
  let key = Deno.env.get('MQD_STRIPE_SECRET_KEY') || Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) {
    const {data} = await db.rpc('mqd_get_vault_secret', {secret_name:'mqd_stripe_secret_key'});
    key = String(data || '');
  }
  if (!/^(sk|rk)_live_/.test(key)) throw new QuoteError('Live Stripe payment is temporarily unavailable.', 503);
  const requestHeaders = {Authorization:'Bearer ' + key};
  if (requestId) requestHeaders['Idempotency-Key'] = requestId;
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions' + path, {
    method, headers:requestHeaders, body:params, signal:AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new QuoteError('Stripe checkout could not be updated. Try again.', 502);
  return response.json();
}

async function withLock(db, record, run) {
  const token = crypto.randomUUID();
  const {data:row, error} = await db.from(TABLE).update({
    lock_token:token, lock_until:new Date(Date.now() + 4 * 60_000).toISOString(),
  }).eq('id',record.id).or('lock_until.is.null,lock_until.lt.' + new Date().toISOString()).select('*').maybeSingle();
  if (error) throw error;
  if (!row) throw new QuoteError('This request is being updated. Try again in a moment.', 409);
  try { return await run(row); }
  finally {
    const {error:unlockError} = await db.from(TABLE).update({lock_token:null,lock_until:null}).eq('id',row.id).eq('lock_token',token);
    if (unlockError) console.error('Could not release hat quote update lock.');
  }
}

async function update(db, row, values) {
  const {data, error} = await db.from(TABLE).update(values).eq('id',row.id)
    .eq('lock_token',row.lock_token).is('paid_at',null).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new QuoteError('This request changed or has already been paid. Refresh it.', 409);
  return data;
}

async function getRow(db, key, value) {
  if (!UUID.test(value)) throw new QuoteError('This request could not be found.', 404);
  const {data, error} = await db.from(TABLE).select('*').eq(key,value).not('submitted_at','is',null).maybeSingle();
  if (error) throw error;
  if (!data) throw new QuoteError('This request could not be found.', 404);
  return data;
}

async function currentSession(db, row) {
  if (!row.checkout_id || row.paid_at) return null;
  const session = await stripeRequest(db,'/' + encodeURIComponent(row.checkout_id));
  if (!checkoutMatches(session, row)) throw new QuoteError('The payment amount requires owner review.', 409);
  if (session.payment_status === 'paid') {
    const paid = {paid_at:new Date().toISOString(), paid_shipping:session.collected_information?.shipping_details || session.shipping_details || null};
    const {error} = await db.from(TABLE).update(paid).eq('id',row.id).eq('checkout_id',session.id).eq('revision',row.revision).is('paid_at',null);
    if (error) throw error;
    Object.assign(row, paid);
  }
  return session;
}

async function expireSession(db, row) {
  const session = await currentSession(db, row);
  if (row.paid_at || session?.status === 'complete') throw new QuoteError('Payment has been made or is being processed. Refresh the request.', 409);
  if (session?.status !== 'open') return;
  try {
    const expired = await stripeRequest(db,'/' + encodeURIComponent(session.id) + '/expire','POST',null,'hat-expire-' + session.id);
    if (expired.status !== 'expired') throw new QuoteError('The old checkout is still active.', 409);
  } catch {
    const checked = await currentSession(db, row);
    if (checked?.status !== 'expired') throw new QuoteError('The old checkout could not be closed. Refresh before changing the quote.', 409);
  }
}

async function approve(db, row, form) {
  const details = quoteEdits(form);
  const proof = await artwork(form.get('proof'));
  if(row.request?.studio && proof)throw new QuoteError('The customer approved this print. A replacement requires a new proof.',409);
  return withLock(db, row, async locked => {
    if (locked.paid_at) throw new QuoteError('This quote has already been paid.', 409);
    const proofPath = proof ? locked.id + '/proof-' + await hash(await proof.file.arrayBuffer()) + '.' + proof.ext :
      locked.approved?.proofPath || locked.request.previewPath || null;
    const approved = {...details, proofPath};
    if (!sameQuote(approved, locked.approved)) {
      if (String(form.get('revision')) !== String(locked.revision)) {
        throw new QuoteError('This quote changed while you were reviewing it. Refresh before approving.', 409);
      }
      await expireSession(db, locked);
      await upload(db, proofPath, proof);
      locked = await update(db, locked, {
        approved, revision:locked.revision + 1, checkout_id:null, checkout_attempt:0, checkout_started_at:null,
      });
    }
    if (locked.notified_revision !== locked.revision) {
      await sendEmail(db, [locked.email], 'Your MyMerchNow hat quote ' + reference(locked.id),
        'Hi ' + locked.name + ',\n\nYour hat quote is ready. Review your proof and approved price here:\n' +
        quoteLink(locked.payment_token) + '\n\nApproved total: ' + currency(locked.approved.cents) +
        '\nPayment is collected through Stripe after you review the quote.\n\nMyMerchNow',
        'hat-approved/' + locked.id + '/' + locked.revision);
      locked = await update(db, locked, {notified_revision:locked.revision});
    }
    return {sent:true, revision:locked.revision};
  });
}

async function checkout(db, row) {
  return withLock(db, row, async locked => {
    if (!locked.approved) throw new QuoteError('Your hat quote is still under review.', 409);
    if (locked.paid_at) return {paid:true};
    const old = await currentSession(db, locked);
    if (locked.paid_at) return {paid:true};
    if (old?.status === 'open') return {url:old.url};
    if (old?.status === 'complete') return {pending:true};
    if (!locked.checkout_started_at || old?.status === 'expired' ||
      Date.now() - Date.parse(locked.checkout_started_at) > 24 * hour) {
      locked = await update(db, locked, {
        checkout_id:null, checkout_attempt:locked.checkout_attempt + 1, checkout_started_at:new Date().toISOString(),
      });
    }
    const params = new URLSearchParams({
      mode:'payment', customer_email:locked.email,
      success_url:quoteLink(locked.payment_token), cancel_url:quoteLink(locked.payment_token),
      'shipping_address_collection[allowed_countries][0]':'US',
      'payment_method_types[0]':'card',
      'line_items[0][quantity]':'1',
      'line_items[0][price_data][currency]':'usd',
      'line_items[0][price_data][unit_amount]':String(locked.approved.cents),
      'line_items[0][price_data][product_data][name]':'MyMerchNow custom hats · ' + reference(locked.id),
      'line_items[0][price_data][product_data][description]':locked.approved.summary,
      'metadata[mqd_hat_quote]':locked.id,
      'metadata[mqd_hat_revision]':String(locked.revision),
    });
    const session = await stripeRequest(db,'','POST',params,
      'hat-checkout/' + locked.id + '/' + locked.revision + '/' + locked.checkout_attempt);
    if (!checkoutMatches(session, {...locked,checkout_id:session.id}) || !session.url) {
      throw new QuoteError('Stripe returned a mismatched checkout. Contact MyMerchNow.', 502);
    }
    await update(db, locked, {checkout_id:session.id});
    return {url:session.url};
  });
}

function quoteStatus(row) {
  if (row.paid_at) return 'Paid';
  if (!row.approved) return 'Needs review';
  return row.notified_revision === row.revision ? 'Awaiting payment' : 'Payment email pending';
}

function suggestedHatSubtotal(request) {
  if (!isEmbroideredFinish(request.finish)) return pricePrintedHat(request, hatRates)?.total[0] ?? null;
  if (!matchesEmbroideryPlacement(request.machineDesign, request.dimensions)) return null;
  return priceEmbroidery({...request, approvedActual:request.machineDesign.stitches}, hatRates)?.total[0] ?? null;
}

async function ownerDetail(db, id) {
  const row = await getRow(db,'id',id);
  await currentSession(db,row);
  return {
    id:row.id, reference:reference(row.id), name:row.name, email:row.email, request:row.request,
    submittedAt:row.submitted_at, status:quoteStatus(row), approved:row.approved, revision:row.revision,
    paidAt:row.paid_at, shipping:row.paid_shipping, artworkName:row.artwork_name, machineName:row.machine_name,
    artworkUrl:await signedFile(db,row.artwork_path,row.artwork_name),
    machineUrl:await signedFile(db,row.machine_path,row.machine_name),
    previewUrl:await signedFile(db,row.request.previewPath,null),
    proofUrl:await signedFile(db,row.approved?.proofPath,null),
    suggestedSubtotal:suggestedHatSubtotal(row.request),
  };
}

export async function handler(req) {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (req.method !== 'POST') return json({error:'Method not allowed.'},405);
  if (origin !== HAT_ORIGIN) return json({error:'Unsupported origin.'},403);
  try {
    const action = new URL(req.url).searchParams.get('action');
    const db = database();
    if (action === 'submit') return json(await submit(db,req),201);
    if (action === 'review' || action === 'checkout') {
      const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i,'') || '';
      const row = await getRow(db,'payment_token',token);
      if (action === 'checkout') return json(await checkout(db,row));
      await currentSession(db,row);
      if (!row.approved) throw new QuoteError('Your hat quote is still under review.',409);
      return json({
        reference:reference(row.id), cents:row.approved.cents, summary:row.approved.summary, notes:row.approved.notes,
        paid:Boolean(row.paid_at), proofUrl:await signedFile(db,row.approved.proofPath,null),
      });
    }
    await authorizeOwner(db,req);
    if (action === 'owner-list') {
      const {data, error} = await db.from(TABLE).select('id,name,submitted_at,approved,paid_at,revision,notified_revision')
        .not('submitted_at','is',null).order('submitted_at',{ascending:false}).limit(100);
      if (error) throw error;
      return json({requests:data.map(row=>({
        id:row.id, reference:reference(row.id), name:row.name, submittedAt:row.submitted_at, status:quoteStatus(row),
      }))});
    }
    const id = new URL(req.url).searchParams.get('id') || '';
    if(action==='owner-print')return json({files:await ownerHatFiles(await getRow(db,'id',id),db)})
    if (action === 'owner-detail') return json(await ownerDetail(db,id));
    if (action === 'owner-approve') {
      const row = await getRow(db,'id',id);
      let form;
      try { form = await boundedFormData(req, 8 * mib + 8192); }
      catch (error) { if (error.status === 413) throw new QuoteError('The updated proof must be 8 MB or less.',413); throw error; }
      return json(await approve(db,row,form));
    }
    return json({error:'Unsupported action.'},400);
  } catch (error) {
    if (Number.isInteger(error.status) && error.status >= 400 && error.status <= 599) return json({error:error.message},error.status);
    console.error('Hat quote operation failed.',error?.code || error?.name);
    return json({error:'The hat request could not be processed. Please try again.'},500);
  }
}

Deno.serve(handler);
