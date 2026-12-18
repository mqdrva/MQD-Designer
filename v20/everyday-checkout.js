import {studioPlan,approvePrint} from './studio/studio.js';
import { printArtwork,drawText,loadTextFonts } from './everyday-layers.js';
import { everydayClient } from './everyday-account.js';
import { VIEWS, PRINT_METHODS, orderSheet } from './everyday-contract.js?v=20261216-placement';
import { PRODUCTS, drawPreview, zoneFor } from './everyday-preview-renderer.js?v=20261216-placement';
import { EVERYDAY_RUNTIME } from './everyday-runtime.js';

const SUPABASE_URL = 'https://gsxuhpffgdffsqksrkrf.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
const SUBMIT_URL = SUPABASE_URL + '/functions/v1/' + EVERYDAY_RUNTIME.submitSlug;
const TEST_MODE = () => EVERYDAY_RUNTIME.testOnly || new URLSearchParams(location.search).get('mqdStripeTest') === '1';
const money = cents => '$' + (cents / 100).toFixed(2);
const shortMoney = cents => money(cents).replace(/\.00$/, '');

// Same image service and account limits as Premium. Only called on an explicit tap.
export async function removeEverydayBackground(file, { request = fetch, loadClient = everydayClient } = {}) {
  if (file.size > 15 * 1024 * 1024) throw new Error('Use an image under 15 MB for background removal.');
  const headers = { apikey: PUBLISHABLE_KEY };
  const client = await loadClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error('Could not check your account. Please try again.');
  if (data.session?.access_token) headers.Authorization = 'Bearer ' + data.session.access_token;
  const form = new FormData();
  form.append('image_file', file, file.name);
  const response = await request(SUPABASE_URL + '/functions/v1/mqd-remove-background', {
    method: 'POST', headers, body: form, signal: AbortSignal.timeout(90000)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Background removal is unavailable. Try again later.');
  }
  const png = await response.blob();
  if (png.type !== 'image/png' || !png.size) throw new Error('Background removal returned an invalid image.');
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 140) || 'artwork';
  return new File([png], name + '-no-background.png', { type: 'image/png' });
}

export function draftQuote(draft, pricing) {
  const locations = VIEWS.filter(v => draft.artwork[v]?.file || draft.artwork[v]?.texts?.length);
  const baseCents = pricing.baseCents[draft.product];
  const sizeCents = ['2XL', '3XL', '4XL', '5XL', '6XL'].includes(draft.size) ? pricing.sizeSurchargeCents : 0;
  const printMethod = draft.printMethod === undefined ? 'transfer' : draft.printMethod;
  if (!Object.hasOwn(PRINT_METHODS, printMethod)) throw new Error('Choose an approved print method.');
  const fees = pricing.methodCentsByProduct?.[draft.product] ?? pricing.methodCents;
  const methodCents = fees?.[printMethod] ?? (printMethod === 'transfer' ? 0 : undefined);
  const backCents = pricing.methodBackCents?.[printMethod] ?? (printMethod === 'transfer' ? pricing.printCents.back : undefined);
  if (!Number.isSafeInteger(methodCents) || !Number.isSafeInteger(backCents)) throw new Error('Print method prices are awaiting setup.');
  const secondSide = locations.includes('front') && locations.includes('back');
  const sleeves = locations.some(v => v === 'left' || v === 'right');
  const printCents = (secondSide ? backCents : 0) + (sleeves && locations.length > 1 ? pricing.sleeveCents : 0);
  return { baseCents, sizeCents, printCents, methodCents, printMethod, printMethodLabel: PRINT_METHODS[printMethod], unitCents: baseCents + sizeCents + printCents + methodCents, version: pricing.version, currency: 'usd', locations };
}
export function cartDestination(test = false) { return '/?everydayPreview=1&openCart=1' + (test ? '&mqdStripeTest=1' : ''); }
// Preserve browser typography as a transparent text overlay. The client never
// receives the screened layer, including while making text and image composites.
async function lettering(art,view,bounds,makeCanvas){
  await loadTextFonts(art)
  const canvas=makeCanvas()
  canvas.width=Math.round(bounds.width*300);canvas.height=Math.round(bounds.height*300)
  const ctx=canvas.getContext('2d')
  for(const text of art.texts){
    const p=text.placement
    drawText(ctx,text,{x:(p.x-bounds.x)*300,y:(p.y-bounds.y)*300,width:p.width*300,height:p.height*300})
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],view+'-print.png',{type:'image/png'})):reject(Error('The lettering could not be prepared.')),'image/png'))
}
export async function buildEverydaySubmission(draft, pricing, { makeCanvas = () => document.createElement('canvas'), render = drawPreview, test = false, submissionToken = crypto.randomUUID() } = {}) {
  if (!Object.values(draft.artwork).length) throw new Error('Upload artwork to at least one print area.');
  if (!Number.isInteger(draft.quantity) || draft.quantity < 1 || draft.quantity > 99) throw new Error('Each cart quantity must be from 1 to 99.');
  const sheet = orderSheet(draft); delete sheet.status;
  const quote = draftQuote(draft, pricing), form = new FormData();
  const payload = { schemaVersion: 1, submissionToken, range: 'everyday', product: { id: draft.product, name: PRODUCTS[draft.product].name }, quote, everyday: sheet, orderOptions: [{ size: draft.size, quantity: draft.quantity }], totalQuantity: draft.quantity, mqdSandboxTest: test };
  const plan=studioPlan(draft); if(plan)payload.studio=plan;
  form.append('payload', JSON.stringify(payload));
  for (const view of VIEWS) {
    const canvas = makeCanvas(); canvas.width = 800; canvas.height = 900;
    await render(canvas, draft, view);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('A garment preview could not export.')), 'image/png'));
    form.append('asset', blob, `${view}.png`); form.append('assetMeta', JSON.stringify({ zone: view, kind: 'mockup-view' }));
    const art = draft.artwork[view];
    if (art) { const file = plan?.views[view] && art.texts?.length ? await lettering(art,view,sheet.locations[view],makeCanvas) : await printArtwork(art, view, { makeCanvas, zone:zoneFor(draft,view) }); form.append('asset', file, file.name || art.name); form.append('assetMeta', JSON.stringify({ zone: view, kind: 'original-source' })); if (file !== art.file && art.file) { form.append('asset', art.file, art.name); form.append('assetMeta', JSON.stringify({ zone: view, kind: 'upload-source' })); } }
  }
  return { form, payload };
}
export async function submissionFingerprint(draft, pricing, test = false) {
  const hex = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(x => x.toString(16).padStart(2,'0')).join('');
  const hashes = [];
  for (const view of VIEWS) if (draft.artwork[view]?.file) hashes.push([view, draft.artwork[view].placement, await hex(await draft.artwork[view].file.arrayBuffer())]);
  return hex(new TextEncoder().encode(JSON.stringify([orderSheet(draft),studioPlan(draft), draftQuote(draft,pricing), test, hashes])));
}
export function appendEverydayCart(storage, draft, result, test = false) {
  if (!/^MQD-[A-Z0-9]{6,20}$/.test(result?.orderNumber || '') || !Number.isSafeInteger(result?.quote?.unitCents) || result.quote.unitCents < 50 || result.test !== test) throw new Error('The order confirmation was incomplete. Please try again.');
  let items;
  try { items = JSON.parse(storage.getItem('mqd-cart') || '[]'); } catch { throw new Error('Your existing cart could not be read. Please open it before adding this item.'); }
  if (!Array.isArray(items)) throw new Error('Your existing cart could not be read.');
  if (items.some(item => (item.sandboxTest === true) !== test)) throw new Error('Regular and sandbox items need separate carts. Open your cart to review its items.');
  if (!items.some(item => item.orderNumber === result.orderNumber)) items.push({ designId: null, range: 'everyday', orderNumber: result.orderNumber, productId: draft.product, productName: `${result.productName} · ${draft.color}`, color: draft.color, price: result.quote.unitCents / 100, pricingVersion: result.quote.version, orderOptions: [{ size: draft.size, quantity: draft.quantity }], totalQuantity: draft.quantity, addedAt: new Date().toISOString(), pendingSync: false, guest: result.guest === true, sandboxTest: test, draftKey: null, backendError: '' });
  storage.setItem('mqd-cart', JSON.stringify(items)); storage.removeItem('mqd-checkout-request');
  return items;
}
export function connectEverydayCheckout({ getDraft, saveDraft, status, editingImage = () => false }, dependencies = {}) {
  const button = document.getElementById('addEverydayToCart'), price = document.getElementById('everydayPrice'), cart = document.getElementById('everydayCart');
  if (!button || !price || !cart) return { refresh() {} };
  const message = document.getElementById('everydayCheckoutMessage'), signIn = document.getElementById('everydayTestSignIn'), headerCart = document.getElementById('everydayHeaderCart');
  const request = dependencies.fetch || fetch, storage = dependencies.storage || localStorage;
  const navigate = dependencies.navigate || (url => location.assign(url));
  const loadClient = dependencies.loadClient || everydayClient;
  let pricing = null, adding = false, sdk;
  function feedback(text, error = false) {
    status(text);
    if (message) { message.textContent = text; message.hidden = false; message.dataset.error = String(error); }
  }
  if (TEST_MODE()) {
    feedback('Sandbox checkout requires owner sign-in. Uploading artwork and downloading a draft ZIP work without signing in.');
    if (signIn) signIn.hidden = false;
  }
  if (signIn) signIn.onclick = async event => {
    event.preventDefault();
    try { getDraft(); await saveDraft(); navigate(signIn.href); }
    catch (error) { feedback(`Could not save your design before sign-in: ${error.message}`, true); }
  };
  const refresh = () => {
    cart.href = cartDestination(TEST_MODE());
    if (headerCart) {
      headerCart.href = cart.href;
      try { const items = JSON.parse(storage.getItem('mqd-cart') || '[]'); headerCart.textContent = `Cart (${Array.isArray(items) ? items.reduce((n, item) => n + (Number(item.totalQuantity) || 1), 0) : 0})`; }
      catch { headerCart.textContent = 'View cart'; }
    }
    button.textContent = adding ? 'Adding design…' : 'Add to cart';
    button.disabled = adding || !pricing;
    if (pricing) {
      try {
        const draft = getDraft(), quote = draftQuote(draft, pricing);
        const summary = document.getElementById('everydayPrintSummary');
        const preview = document.getElementById('placementPrice');
        const back = pricing.methodBackCents[quote.printMethod];
        const methodFees = pricing.methodCentsByProduct?.[draft.product] ?? pricing.methodCents;
        for (const method of Object.keys(PRINT_METHODS)) {
          const label = document.getElementById(method + 'Fee');
          if (label) label.textContent = shortMoney(quote.baseCents + methodFees[method] + quote.sizeCents);
        }
        if (summary) summary.textContent = `Second side +${shortMoney(back)} · Added sleeves +${shortMoney(pricing.sleeveCents)} total`;
        const parts = [quote.printMethodLabel + ' ' + shortMoney(quote.baseCents + quote.methodCents)];
        const zones = quote.locations;
        if (zones.includes('front') && zones.includes('back')) parts.push('Second side +' + shortMoney(back));
        if (zones.length > 1 && (zones.includes('left') || zones.includes('right'))) parts.push('Sleeves +' + shortMoney(pricing.sleeveCents));
        if (quote.sizeCents) parts.push(draft.size + ' +' + shortMoney(quote.sizeCents));
        const breakdown = parts.join(' · ');
        const sleevesOnly = quote.printMethod === 'dtg' && zones.length > 0 && !zones.includes('front') && !zones.includes('back');
        const warning = 'DTG needs a front or back design. For sleeves only, choose another print option.';
        price.textContent = sleevesOnly ? warning : `${money(quote.unitCents)} each · ${money(quote.unitCents * draft.quantity)} before shipping · ${breakdown}`;
        const selected = zones.map(v => zoneFor(draft, v).label).join(' + ');
        if (preview) preview.textContent = sleevesOnly ? warning : [shortMoney(quote.unitCents) + ' each', selected, ...parts.slice(1)].filter(Boolean).join(' · ');
        button.disabled = adding || editingImage() || !zones.length || sleevesOnly;
      } catch {
        button.disabled = true;
        price.textContent = 'Enter a valid quantity to see your total.';
        const preview = document.getElementById('placementPrice');
        if (preview) preview.textContent = price.textContent;
      }
    }
  };
  async function loadPricing() {
    try {
      const response = await request(SUBMIT_URL, { headers: { apikey: PUBLISHABLE_KEY } }), result = await response.json();
      if (!response.ok || !result.pricing) throw new Error(result.error || 'Everyday checkout is awaiting setup.');
      if (!result.pricing.firstPlacementIncluded) throw new Error('Please refresh to load current pricing.');
      pricing = result.pricing;
      refresh();
    } catch {
      pricing = null; button.disabled = true;
      price.textContent = 'Prices could not load. Save a draft and refresh to try again.';
      for (const id of ['placementPrice','everydayPrintSummary']) {
        const label = document.getElementById(id);
        if (label) label.textContent = price.textContent;
      }
    }
  }
  button.onclick = async () => {
    if (adding || !pricing || editingImage() || button.disabled) return;
    adding = true; refresh();
    const controls = [...document.querySelectorAll('button,input,select,textarea')].filter(node => node !== button), states = controls.map(node => node.disabled);
    controls.forEach(node => node.disabled = true);
    try {
      const snapshot = structuredClone(getDraft()), test = TEST_MODE();
      // Check cart compatibility before creating any order or uploading files.
      const existing = JSON.parse(storage.getItem('mqd-cart') || '[]');
      if (!Array.isArray(existing)) throw new Error('Your existing cart could not be read.');
      if (existing.length >= 20) throw new Error('Your cart can contain at most 20 designs.');
      if (existing.some(item => (item.sandboxTest === true) !== test)) throw new Error('Regular and sandbox items need separate carts.');
      if (Object.keys(snapshot.photos).length) throw new Error('Development photos cannot be ordered. Choose standard garment previews in Development photo setup.');
      await saveDraft();
      feedback('Preparing your design for the cart…');
      sdk ||= Promise.resolve().then(loadClient).catch(error => { sdk = null; throw error; });
      const client = await sdk, { data, error } = await client.auth.getSession();
      if (error) throw error;
      const session = data.session;
      if (test && session?.user?.app_metadata?.role !== 'admin') throw new Error('Your design is saved on this device. Sign in for test checkout using your owner account, then click Add to cart again. No item has been added yet.');
      if (signIn) signIn.hidden = true;
      let guestToken = storage.getItem('mqd-guest-order-token');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guestToken || '')) { guestToken = crypto.randomUUID(); storage.setItem('mqd-guest-order-token', guestToken); }
      const signature = await submissionFingerprint(snapshot, pricing, test);
      let pending;
      try { pending = JSON.parse(storage.getItem('mqd-everyday-pending') || '{}'); } catch { pending = {}; }
      if (pending.signature !== signature || !/^[0-9a-f-]{36}$/i.test(pending.token || '')) { pending = { signature, token: crypto.randomUUID() }; storage.setItem('mqd-everyday-pending', JSON.stringify(pending)); }
      const { form,payload } = await buildEverydaySubmission(snapshot, pricing, { test, submissionToken: pending.token }); form.append('guestToken', guestToken);
      if(payload.studio)await approvePrint(form);
      const headers = { apikey: PUBLISHABLE_KEY }; if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      feedback('Saving your design and original files…');
      const response = await request(SUBMIT_URL, { method: 'POST', headers, body: form, signal: AbortSignal.timeout(180000) }), result = await response.json();
      if (!response.ok || !result.ok) { if (response.status === 409) await loadPricing(); if (response.status !== 409) storage.removeItem('mqd-everyday-pending'); throw new Error(result.error || 'Your order could not be saved.'); }
      appendEverydayCart(storage, snapshot, result, test);
      storage.removeItem('mqd-everyday-pending');
      feedback('Design added. Opening your cart…');
      navigate(cartDestination(test));
    } catch (error) {
      feedback(`Could not add this design: ${error.message} Your design remains in this editor.`, true);
      if (signIn && TEST_MODE()) signIn.hidden = false;
      message?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }
    finally { adding = false; controls.forEach((node, i) => node.disabled = states[i]); refresh(); }
  };
  button.disabled = true; void loadPricing();
  return { refresh };
}
