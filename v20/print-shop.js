import {teamForm} from './studio/team-form.js';
import {studioPlan,approvePrint} from './studio/studio.js';
import {hasShopScreens} from './studio/shop.js';
import {studioEnabled} from './studio/studio.js';
import {unpackTeamResponse} from '../supabase/functions/_shared/mqd-team-master-transport.js';
import {TEAM_3D_GARMENTS,ownerGarmentShop} from '../supabase/functions/_shared/mqd-team-garments.js';
import {checkoutProgress} from './checkout-progress.js';
import {TEAM_IMAGE_REFS,restoreTeamImages} from '../supabase/functions/_shared/mqd-team-image-refs.js';
import {loadSetupPreview} from './setup-preview-store.js';
import {placeTeamPrint} from './team-production-placement.js';
import {teamProductionFonts} from './team-production-fonts.js';
import {assertTeamMemberCopy} from '../supabase/functions/_shared/mqd-team-masters.js';
import {mountTeamMember} from './team-master-member.js?v=brand-controls-20261028';
import {mountMaterialControls} from './shop-material-controls.js';
import {shopColors,shopSizes,garmentLabel} from './shop-garments.js';
import { MAX_REQUEST_BYTES, PILOT_SHOP, requestEstimate, money, SHOP_PRINT_METHODS, methodNeedsQuote, validPhone, shopPrintZones,garmentLogo,garmentLogoPath,shop2dViews } from './print-shop-contract.js';
import { VIEWS, constrainPlacement, constrainImagePlacement } from './everyday-contract.js';
import { PRODUCTS, drawPreview, zoneFor, bitmap } from './shop-preview-renderer.js';
import { artworkLayers, artworkBounds, printArtwork, printMetadata, imageClipped } from './everyday-layers.js';
import { makeZip, safeArtworkName } from './everyday-zip.js';

const teamService=document.body.dataset.teamService==='true';
const API = 'https://gsxuhpffgdffsqksrkrf.supabase.co/functions/v1/mqd-print-shop-pilot';
const ownerPaymentTest=new URLSearchParams(location.search).get('ownerTest')==='1';
const TEAM_API=API.replace('mqd-print-shop-pilot','mqd-team-service');
let paymentTestToken='';
const teamHeaders=()=>({apikey:KEY,...(paymentTestToken?{Authorization:'Bearer '+paymentTestToken}:{})});
const teamEndpoint=suffix=>TEAM_API+suffix+(ownerPaymentTest?(suffix.includes('?')?'&':'?')+'ownerTest=1':'');
let teamBatches=[],teamMode=null,teamMaster=null,reviewOnly=false;
const KEY = 'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
const $ = id => document.getElementById(id);
const engine = document.body.dataset.shopEngine;
const memberPreview=new URLSearchParams(location.search).get('memberPreview')==='1';
const marketingDemo = !teamService && new URLSearchParams(location.search).get('marketingDemo')==='1';
if(marketingDemo){document.body.classList.add('marketing-demo');const style=document.createElement('link');style.rel='stylesheet';style.href='/v20/print-shop-demo.css?v=20261118';document.head.append(style);}
const setupPreview = new URLSearchParams(location.search).get('setupPreview') === '1';
const slug = location.pathname.match(/^\/(?:shops|teams)\/([a-z0-9-]+)(?:\/3d)?\/?$/)?.[1] || new URLSearchParams(location.search).get('shop') || 'pilot';
let ownerWorkspaceData=null,garmentChoices=null,designSharing=null,materialControls=null;
const requestedGarment=new URLSearchParams(location.search).get('garment');
function mountGarmentDraftLinks(){if(!garmentChoices||Object.keys(garmentChoices).length<2)return;const nav=document.createElement('nav');nav.id='teamGarmentLinks';nav.style.cssText='display:flex;flex-wrap:wrap;gap:8px;padding:12px 20px';nav.setAttribute('aria-label','Team garment drafts');const title=document.createElement('strong');title.textContent=ownerWorkspaceData&&!memberPreview?'Separate private garment drafts: ':'Choose your garment: ';nav.append(title);for(const [product,label]of Object.entries(garmentChoices)){const link=document.createElement('a'),url=new URL(location.href);url.searchParams.set('garment',product);link.href=url.pathname+url.search;link.textContent=label;link.style.margin='0 10px';if(teamMaster&&product===teamMaster.payload.product.id||!teamMaster&&product===Object.keys(shop.garments)[0])link.setAttribute('aria-current','page');if(!ownerWorkspaceData)link.onclick=event=>{if(!confirm('Changing garments starts a separate personal copy. Save your current personalized design first if you want to keep it. Continue?'))event.preventDefault();};nav.append(link);}document.querySelector('.shop-intro').after(nav);}
let shop, getDraft, sending = false, cachedAttempt = null,checkoutFeedback;
const say = message => { $('shopStatus').textContent = message;checkoutFeedback?.update(message); };
const download = (blob, name) => { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
const blobFromCanvas = canvas => new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Preview could not export.')), 'image/png'));
function rows() {
  const extra = [...document.querySelectorAll('#shopSizes .size-line')].map(row => ({ size: row.querySelector('select').value, quantity: Number(row.querySelector('input').value) }));
  return engine === '2d' ? [{ size: getDraft().size, quantity: getDraft().quantity }, ...extra] : extra;
}
function availableSizes(){if(engine==='2d'&&getDraft){const d=getDraft();return shopSizes(shop,d.product,d.color);}return shop.garments?.[window.MQDDesigner?.getContext().productId]?.sizes||['XS','S','M','L','XL','2XL','3XL','4XL','5XL','6XL'];}
function syncRequestOptions(){
  materialControls?.sync();
  const sizes=availableSizes();for(const select of document.querySelectorAll('#shopSizes select')){const old=select.value;select.replaceChildren(...sizes.map(s=>new Option(s,s)));select.value=sizes.includes(old)?old:sizes.includes('L')?'L':sizes[0];}
  if(engine==='3d'&&window.MQDDesigner){const id=window.MQDDesigner.getContext().productId,select=$('shopGarmentColor');const colors=shop.garments?.[id]?.colors||['White','Black'];const old=select.value;select.replaceChildren(...colors.map(c=>new Option(c,c)));select.value=colors.includes(old)?old:colors[0];}
}
function addSize() {
  const row = document.createElement('div'); row.className = 'size-line';
  const size = document.createElement('select'); size.className = 'input'; size.setAttribute('aria-label','Additional size');
  for (const value of availableSizes()) size.add(new Option(value,value)); size.value = [...size.options].some(o=>o.value==='L')?'L':size.options[0]?.value;
  const quantity = document.createElement('input'); quantity.className = 'input'; quantity.type = 'number'; quantity.min = '1'; quantity.max = '99'; quantity.value = '1'; quantity.setAttribute('aria-label','Quantity for this size');
  const remove = document.createElement('button'); remove.className = 'btn'; remove.type = 'button'; remove.textContent = 'Remove'; remove.onclick = () => { row.remove(); refresh(); };
  row.append(size,quantity,remove); $('shopSizes').append(row); size.onchange = quantity.oninput = refresh;
}
function summary() {
  if (engine === '2d') {
    const d = getDraft();
    return { ...(!teamService?materialControls?.value():{}), engine, productId:d.product, productName:garmentLabel(shop,d.product,PRODUCTS[d.product].name), garment:shop.garments?.[d.product], color:d.color, printMethod:d.printMethod, locations:VIEWS.filter(v=>artworkLayers(d.artwork[v]).length||(v==='front'&&garmentLogo(shop,d.product).mode==='fixed')), orderOptions:rows() };
  }
  const d = window.MQDDesigner.getContext();
  if (!window.MQDDesigner.hasShopArtwork()) throw new Error('Add artwork, text, or a garment color before requesting an order.');
  const design=window.MQDDesigner.exportDesign(), zoneMap={'Front':'front','Back':'back','Left Sleeve':'left','Right Sleeve':'right'};
  const locations=Object.entries(design.design.zones||{}).filter(([,z])=>z.layers?.length||(z.background&&z.background.toLowerCase()!=='#ffffff')).map(([zone])=>zoneMap[zone]||zone.toLowerCase());
  return {...(!teamService?materialControls?.value():{}),printLimits:shopPrintZones(shop,d.productId),engine,productId:d.productId,productName:d.productName,garment:shop.garments?.[d.productId],color:$('shopGarmentColor').value,locations,printMethod:$('shopPrintMethod').value,orderOptions:rows()};
}
function protectedShop(){
  const method=$(engine==='2d'?'printMethod':'shopPrintMethod')?.value;
  return studioEnabled(method)
}
function refresh() {
  if($('saveDraft')){
    if(protectedShop()){$('saveDraft').hidden=true;$('saveDraft').dataset.studioHidden='true'}
    else if($('saveDraft').dataset.studioHidden){$('saveDraft').hidden=memberPreview;delete $('saveDraft').dataset.studioHidden}
  }
  if (!shop || (engine === '2d' && !getDraft)) return;
  syncRequestOptions();if(reviewOnly){for(const option of $('productSelect')?.options||[])option.textContent=option.textContent.replace(/ — \$[\d,.]+$/,'');$('shopEstimate').textContent='Design review only · Save your personal copy. Checkout is disabled.';$('shopSend').disabled=true;return;}if(engine==='3d'&&window.MQDDesigner){const mode=garmentLogo(shop,window.MQDDesigner.getContext().productId).mode;const button=$('shopAddBusinessLogo');if(button)button.hidden=mode!=='movable';}
  try { const estimate = requestEstimate(shop,summary()); $('shopEstimate').textContent = teamService?money(estimate.totalCents)+' garment subtotal · '+estimate.totalQuantity+' garment(s). Shipping is shown separately in checkout.':estimate.quoteRequired ? `Shop quote required · ${estimate.totalQuantity} garment(s).${summary().printMethod === 'sublimation' ? ' The shop must confirm a suitable garment and fabric for sublimation.' : ' The shop confirms artwork, setup and final pricing.'}` : `${money(estimate.totalCents)} estimated total · ${estimate.totalQuantity} garment(s). ${shop.pilot?'Sample pricing; ':''}shop approval, tax and shipping may change the final amount.${summary().printMethod==='sublimation'?' The shop must confirm a suitable garment and fabric.':''}`; $('shopSend').disabled = sending || setupPreview || marketingDemo || (teamService&&$('teamDelivery')?.value==='team'&&!$('teamBatch')?.value); }
  catch(error) { $('shopEstimate').textContent = error.message; $('shopSend').disabled = true; }
}
export function connectShopEveryday({ getDraft: getter }) {
  getDraft = getter;
  $('saveDraft').onclick = savePackage;
  $('addEverydayToCart').hidden = true;
  return { refresh };
}
function shopOrderSheet(d) {
  if (!Object.hasOwn(shop.printMethods || SHOP_PRINT_METHODS,d.printMethod)) throw new Error('Choose an available print method.');
  if(!shopColors(shop,d.product).includes(d.color)||!shopSizes(shop,d.product,d.color).includes(d.size))throw new Error('Choose an offered color and size.');
  return {schemaVersion:1,range:'print-shop',product:d.product,garment:shop.garments?.[d.product],color:d.color,size:d.size,quantity:d.quantity,units:'inches',printMethod:d.printMethod,printMethodLabel:SHOP_PRINT_METHODS[d.printMethod],status:'shop-review-required',printLimits:shopPrintZones(shop,d.product,d.size),locations:Object.fromEntries(shop2dViews(d.product).map(view=>[view,d.artwork[view]?printMetadata(d.artwork[view],view,zoneFor(d,view)):{status:'No print'}]))};
}
async function buildPackage(progress=()=>{},{checkout=false}={}) {
  progress('Saving your name and color choices…');
  await window.MQDTeamFlush?.();
  const entries = [], s = summary();
  const plan=checkout&&teamService&&engine==='2d'?studioPlan(getDraft()):null;
  if(!plan && protectedShop() && hasShopScreens(engine==='2d'?getDraft():window.MQDDesigner.exportDesign(),engine)){
    throw Error('Halftone is preview-only for this shop until payment verification is connected. Your design is still here.');
  }
  if(teamService&&teamMaster)assertTeamMemberCopy(window.MQDDesigner.exportDesign(),teamMaster);
  if (engine === '2d') {
    const d = structuredClone(getDraft()), persisted = structuredClone(d), files = {};
    persisted.photos = {};
    for(const [key,art] of Object.entries(persisted.artwork)){
      delete art.studioImage;delete art.studioKey;
      if(plan?.views[key])art.studio=plan.views[key].style;else delete art.studio;
    }
    if(teamService)entries.push(...await teamProductionFonts(Object.values(d.artwork).flatMap(a=>(a?.texts||[]).map(t=>({...t,type:'text'})))));
    for (const view of shop2dViews(d.product)) {
      const frame = document.createElement('canvas'); frame.width = 800; frame.height = 900;
      await drawPreview(frame,d,view); entries.push({ name:`previews/${view}.png`, data:await blobFromCanvas(frame) });
      const art = d.artwork[view];
      if(teamService&&(artworkLayers(art).length||view==='front'&&garmentLogo(shop,d.product).mode==='fixed')){
       const zone=zoneFor(d,view),canvas=document.createElement('canvas');canvas.width=Math.round(zone.width*300);canvas.height=Math.round(zone.height*300);const context=canvas.getContext('2d');
       const base=plan?.views[view]?{texts:art.texts}:art;
       if(artworkLayers(base).length){const image=await bitmap(await printArtwork(base,view,{zone}));placeTeamPrint(context,image,base,zone);image.close?.();}
       const preset=garmentLogo(shop,d.product);if(view==='front'&&preset.mode==='fixed'){const image=await bitmap(await(await fetch(shop.garmentLogo)).blob()),w=preset.width*300,h=preset.height*300,scale=Math.min(w/image.width,h/image.height);context.drawImage(image,(canvas.width-image.width*scale)/2,preset.top*300+(h-image.height*scale)/2,image.width*scale,image.height*scale);}
       entries.push({name:'production-zones/'+view+'.png',data:await blobFromCanvas(canvas)});
      }
      if (!art) continue;
      if (art.file) { const path = `originals/${view}-${safeArtworkName(art.name || 'artwork.png')}`; entries.push({name:path,data:art.file}); files[view] = { path, name:art.name, type:art.file.type }; delete persisted.artwork[view].file; }
      if (art.texts?.length || imageClipped(art,zoneFor(d,view))) entries.push({name:`print-references/${view}.png`,data:await printArtwork(art,view,{zone:zoneFor(d,view)})});
    }
    entries.push({name:'design.json',data:JSON.stringify({schema:'mqd-shop-design-v1',engine,shop:shop.slug,draft:persisted,files})});
    entries.push({name:'measurements.json',data:JSON.stringify(shopOrderSheet(d),null,2)});
  } else {
    const design = window.MQDDesigner.exportDesign();
    if(teamService){progress('Preparing your artwork and lettering…');entries.push(...await teamProductionFonts(Object.values(design.design.zones).flatMap(z=>z.layers||[])));}
    if(!window.MQDDesigner.shopPreviewReady())throw new Error('The 3D garment is still loading. Try saving again when the preview is ready.');
    window.dispatchEvent(new Event('mqd:show-preview'));
    window.MQDDesigner.refreshMobileWorkspace('preview');
    const packed=checkout&&teamService&&!!teamMaster,sources=new Map(),sourceTypes={};
    entries.push({name:'previews/3d.png',data:await window.MQDDesigner.captureShopPreview()});
    if(teamService){progress('Preparing the print files for your garment…');entries.push(...await window.MQDDesigner.exportShopProductionZones());}
    for (const [zone,state] of Object.entries(design.design.zones || {})) for (const [i,layer] of (state.layers || []).entries()) {
      if (layer.libraryAssetId) throw new Error('Shop packages support your own uploaded artwork only.');
      if (layer.type === 'image' && layer.src) {
        if(teamService&&!teamMaster&&garmentLogo(shop,s.productId).mode!=='none'&&layer.src===shop.garmentLogo)continue;
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(layer.src)) throw new Error('Upload the original artwork from your device.');
        let path=packed?sources.get(layer.src):null;
        if(!path){const response=await fetch(layer.src);path=`originals/${safeArtworkName(zone)}-${i}-${safeArtworkName(layer.filename || 'artwork.png')}`;entries.push({name:path,data:await response.blob()});if(packed){sources.set(layer.src,path);sourceTypes[path]=layer.src.match(/^data:(image\/(?:png|jpeg|webp));base64,/)[1];}}
        if(packed)layer.src='zip:'+path;
      }
    }
    const background=design.design.teamBackground;
    if(background){if(!/^data:image\/(png|jpeg|webp);base64,/.test(background.src))throw new Error('Upload an original background image.');const mime=background.src.match(/^data:(image\/(png|jpeg|webp));/)[1],ext=mime.split('/')[1],path='originals/member-background.'+ext;entries.push({name:path,data:await(await fetch(background.src)).blob()});if(packed){sourceTypes[path]=mime;background.src='zip:'+path;}}
    entries.push({name:'design.json',data:JSON.stringify({schema:'mqd-shop-design-v1',engine,shop:shop.slug,design,...(packed?{imageSourceFormat:TEAM_IMAGE_REFS,imageSourceTypes:sourceTypes}:{})})});
  }
  const preset=garmentLogo(shop,s.productId);
  if(preset.mode!=='none'&&!teamMaster){
   entries.push({name:garmentLogoPath(shop),data:await(await fetch(shop.garmentLogo)).blob()});
   entries.push({name:'brand/logo-placement.json',data:JSON.stringify({product:s.productId,preset,asset:garmentLogoPath(shop)})});
  }
  const estimate = requestEstimate(shop,s);
  entries.push({name:'order-request.json',data:JSON.stringify({shop:shop.name,...s,estimate,status:'design-only-unpaid'},null,2)});
  entries.push({name:'READ-ME.txt',data:'Saved design — not a paid order.\nKeep this ZIP to reopen the design using Load saved design on the same shop page.\nOriginal artwork and a mockup are included. The shop must verify print quality, placement and production preparation. Prices and availability may change.\n'});
  progress('Packaging your original artwork…');return { blob:await makeZip(entries), summary:s, ...(plan?{proofEntries:entries}:{}) };
}
async function savePackage() {
  if(protectedShop()||hasShopScreens(engine==='2d'?getDraft():window.MQDDesigner.exportDesign(),engine))return;
  if (sending) return;
  const button = $('saveDraft'); button.disabled = true;
  try { say('Preparing your design package…'); const {blob}=await buildPackage(); download(blob,`${shop.slug}-${engine}-design.zip`); say('Design saved to your device. Keep the ZIP to reopen it later. This is not an order or payment.'); }
  catch(error) { say(error.message); } finally { button.disabled = false; }
}
async function loadPackage(file,{waitForArtwork=false}={}) {
  if (!file || file.size > (teamService?50:32)*1024*1024) throw new Error('Choose a saved design ZIP under 32 MB.');
  const zip = await window.JSZip.loadAsync(file), entries = Object.values(zip.files).filter(f=>!f.dir);
  if (entries.length > (teamService?500:60) || entries.some(f=>f.name.includes('..') || f.name.startsWith('/')) || entries.reduce((n,f)=>n+(f._data?.uncompressedSize||0),0) > (teamService?128:64)*1024*1024) throw new Error('This saved design package is too large or invalid.');
  const entry=zip.file('design.json'); if (!entry) throw new Error('The ZIP does not contain a saved design.');
  if ((entry._data?.uncompressedSize || 0) > (teamService?48:24)*1024*1024) throw new Error('Saved design is too large.');
  const saved=await restoreTeamImages(JSON.parse(await entry.async('string')),zip);
  if(saved.schema!=='mqd-shop-design-v1'||saved.engine!==engine||saved.shop!==shop.slug) throw new Error('Open this design on its original shop and designer page.');
  if(engine==='2d') {
    const d=saved.draft;
    if(!PRODUCTS[d?.product]||!d.artwork||!Object.hasOwn(shop.pricing.baseCents,d.product)) throw new Error('This garment is unavailable.');
    d.photos={};
    for(const view of VIEWS) {
      const art=d.artwork[view]; if(!art)continue;
      const ref=saved.files?.[view];
      if(ref) { const entry=zip.file(ref.path); if(!entry||!['image/png','image/jpeg','image/webp'].includes(ref.type))throw new Error('Original artwork is missing or invalid.'); art.file=new File([await entry.async('uint8array')],safeArtworkName(ref.name),{type:ref.type}); }
      if(!shop2dViews(d.product).includes(view)){delete d.artwork[view];continue;}
      for(const layer of artworkLayers(art)) layer.data.placement=(layer.kind==='image'?constrainImagePlacement:constrainPlacement)(layer.data.placement,zoneFor(d,view));
    }
    shopOrderSheet(d); await window.MQDShopEveryday.loadDraft(d);
    if(waitForArtwork&&!$('emptyPhoto').hidden)throw new Error('The saved garment artwork could not render. Retry the customer link.');
  } else {
    const d=saved.design;
    if(!Object.hasOwn(shop.pricing.premiumCents,d?.product?.id)||!d.design?.zones)throw new Error('This garment is unavailable.');
    for(const state of Object.values(d.design.zones)) for(const layer of state.layers || []) {
      if(layer.libraryAssetId || (layer.type==='image'&&!/^data:image\/(png|jpeg|webp);base64,/.test(layer.src||''))) throw new Error('Saved packages must contain original uploaded artwork.');
    }
    if(teamService&&(teamMaster||d.design?.teamMaster)){
     const ref=d.design?.teamMaster;if(!ref)throw new Error('Open a saved member copy of this team master.');
     const response=await fetch(teamEndpoint('?team='+encodeURIComponent(slug)+'&version='+encodeURIComponent(ref.versionId)),{headers:teamHeaders()}),result=await response.json();
     if(!response.ok||!result.master)throw new Error('This team master version is unavailable.');
     assertTeamMemberCopy(d,result.master,{complete:false});teamMaster=result.master;await mountTeamMember(teamMaster,{payload:d});
    }else await window.MQDDesigner.loadDesign(d,{notify:false,waitForArtwork});
    if(waitForArtwork){const started=Date.now();while(!window.MQDDesigner.shopPreviewReady()){if(Date.now()-started>45000)throw new Error('The saved garment preview is still loading. Retry the link.');await new Promise(resolve=>setTimeout(resolve,100));}}
  }
  const requestEntry=zip.file('order-request.json');
  if(requestEntry) {
    const request=JSON.parse(await requestEntry.async('string'));
    requestEstimate(shop,request);
    materialControls?.restore(request);
    if(engine==='3d'){$('shopPrintMethod').value=request.printMethod;syncRequestOptions();if(request.color)$('shopGarmentColor').value=request.color;}
    $('shopSizes').replaceChildren();
    for(const item of request.orderOptions.slice(engine==='2d'?1:0)) {addSize();const row=$('shopSizes').lastElementChild;row.querySelector('select').value=item.size;row.querySelector('input').value=item.quantity;}
  }
  cachedAttempt=null; refresh(); say('Saved design reopened. Review prices, sizes and placement before requesting an order.');
}
async function send(event) {
  event.preventDefault(); if(marketingDemo){say('Product demo only. Request a pilot to set up your own shop.');return;} if(designSharing?.shopOwnerRequested){say('Use Save design and get customer link above.');return;} if(reviewOnly){say('Design review only. Checkout is disabled.');return;} if(setupPreview){say('This is a setup preview. Customer requests are available after shop activation.');return;} if(sending || !$('shopForm').reportValidity())return;
  try { materialControls?.validate(); } catch(error) { say(error.message); return; }
  sending=true;refresh();if(teamService){checkoutFeedback||=checkoutProgress();checkoutFeedback.start('Preparing your order…');}say('Preparing your order…');
  const controls=[...document.querySelectorAll('button,input,select,textarea')].filter(c=>!c.closest('#checkoutProgress')), disabled=controls.map(c=>c.disabled),buttonText=$('shopSend').textContent;controls.forEach(c=>c.disabled=true);$('shopSend').textContent=teamService?'Preparing checkout…':'Preparing request…';
  try {
    const customer={name:$('shopName').value.trim(),email:$('shopEmail').value.trim(),phone:$('shopPhone').value.trim(),notes:$('shopNotes').value.trim()};
    if(!validPhone(customer.phone))throw new Error('Enter a valid phone number with 7 to 15 digits.');
    await window.MQDTeamFlush?.();
    const current=engine==='2d'?getDraft():window.MQDDesigner.exportDesign();
    const fingerprintDesign=engine==='3d'?Object.fromEntries(Object.entries(current).filter(([key])=>!['savedAt','activeZone','designId'].includes(key))):current;
    const fileDigests=[];
    if(engine==='2d')for(const v of VIEWS)if(current.artwork[v]?.file)fileDigests.push(await digest(await current.artwork[v].file.arrayBuffer()));
    const delivery=teamService?$('teamDelivery').value:null,batchId=teamService&&delivery==='team'?$('teamBatch').value:null;
    const fingerprint=await digest(new TextEncoder().encode(JSON.stringify([fingerprintDesign,summary(),customer,fileDigests,delivery,batchId])));
    if(!cachedAttempt||cachedAttempt.fingerprint!==fingerprint) {
      const packet=await buildPackage(say,{checkout:true});
      if(packet.blob.size>(teamService?50*1024*1024:MAX_REQUEST_BYTES))throw new Error(teamService?'This original production package exceeds the 50 MB checkout limit. Keep the full artwork intact and contact MYMERCHNOW before ordering.':'This package exceeds the design-package limit. Keep the original artwork and contact MYMERCHNOW.');
      cachedAttempt={...packet,fingerprint,id:crypto.randomUUID(),customer};
    }
    const attempt=cachedAttempt, form=new FormData();
    let guestToken=sessionStorage.getItem('mqd-team-guest-token');if(teamService&&!guestToken){guestToken=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');sessionStorage.setItem('mqd-team-guest-token',guestToken);}
    form.append('payload',JSON.stringify({...(teamService?{action:'order-checkout',team:slug,guestToken,delivery,batchId}:{shop:slug,...(designSharing?.sharedSubmission()||{})}),requestId:attempt.id,summary:attempt.summary,customer:attempt.customer,website:$('shopWebsite').value,startedAt:Number($('shopStarted').value)}));
    form.append('package',attempt.blob,`${slug}-${engine}-design.zip`);
    if(attempt.proofEntries){
      const read=path=>attempt.proofEntries.find(entry=>entry.name===path).data;
      const token=crypto.randomUUID();
      const proof=await teamForm({requestId:attempt.id,team:slug,design:JSON.parse(read('design.json')),
        packageHash:await digest(await attempt.blob.arrayBuffer()),token,read});
      await approvePrint(proof,'Approve & continue');
      form.set('studioToken',token);form.set('studioApproval',proof.get('studioApproval'));
    }
    if(ownerPaymentTest){const {ownerAuth}=await import('./owner-team-workspace.js');const {ownerTestAccessToken}=await import('./owner-test-session.js');paymentTestToken=await ownerTestAccessToken(ownerAuth);}
    say(teamService?'Sending your artwork securely and opening checkout…':'Sending your design request to the shop…');
    const response=await fetch(teamService?teamEndpoint(''):API,{method:'POST',headers:teamHeaders(),body:form}),result=await response.json().catch(()=>({}));
    if(!response.ok){
      const retryMessage=teamService
        ? 'Checkout could not open. Your design is safe. Please retry; if it happens again, contact MYMERCHNOW.'
        : 'Your request could not be sent. Your design is still here. Retry or save your ZIP and contact the shop.';
      throw new Error(response.status>=500?retryMessage:result.error||'Your design is still here. Please review the order and retry.');
    }
    if(teamService){if(result.paid){location.href='/team-order.html?id='+result.id;return;}const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Secure checkout link unavailable.');location.assign(url.href);return;}
    const receipt=result.customerReceipt==='sent'?' A request receipt was accepted for your email address.':result.customerReceipt==='failed'?' Your email receipt could not be sent. Keep this reference; your request has still reached the shop.':'';
    say(`Request ${result.reference} accepted by the email service for ${shop.name}. No payment was collected. The shop will contact you to confirm the final quote.${receipt}`);
  }catch(error){const connectionMessage=teamService
    ? 'Checkout could not be reached or the request was interrupted. Your design is safe. Please retry; if this continues, contact MYMERCHNOW.'
    : 'The request was interrupted. Your design is still here. Retry or save your ZIP and contact the shop.';
    const message=error instanceof TypeError?connectionMessage:error.message;say(message);checkoutFeedback?.fail(message);}finally{controls.forEach((c,i)=>c.disabled=disabled[i]);$('shopSend').textContent=buttonText;sending=false;refresh();}
}
async function digest(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function mount() {
  if(!teamService)materialControls=mountMaterialControls({shop,form:$('shopForm'),getProduct:()=>engine==='2d'?getDraft?.().product:window.MQDDesigner?.getContext().productId,onChange:refresh});
  if(memberPreview){$('saveDraft').hidden=true;$('shopLoad').closest('label').hidden=true;}
  document.title=`${shop.name} · ${engine.toUpperCase()} shirt designer`;
  if(teamService&&engine==='3d'){$('shopGarmentColor').closest('label').hidden=true;const note=$('shopGarmentColor').closest('label').nextElementSibling;if(note)note.textContent='All-over garment colors come from your design. Review the artwork before ordering.';}
  if(engine==='3d'){const button=document.createElement('button');button.id='shopAddBusinessLogo';button.className='btn';button.type='button';button.textContent='Add business logo';button.hidden=true;button.onclick=()=>window.MQDDesigner.addShopLogo().catch(error=>say(error.message));$('shopBrand').after(button);}
  $('shopBrand').textContent=shop.name;$('shopLogo').src=shop.logo;$('shopLogo').alt=shop.name;
  $('shopSwitch').href=`/${teamService?'teams':'shops'}/${slug}${engine==='2d'?'/3d':''}`;$('shopSwitch').textContent=engine==='2d'?'Try 3D designer':'Use 2D designer';
  $('shopSwitch').hidden=!shop.engines.includes(engine==='2d'?'3d':'2d');
  document.querySelector('.shop-intro > strong').textContent=teamService?(teamMode==='sandbox'?'TEST TEAM · No real payments':'MYMERCHNOW Team apparel · secure checkout'):shop.pilot?'Print-shop pilot · sample prices · no checkout':'Shop order requests · final quote confirmed by the business';
  $('shopDescription').textContent=[shop.tagline,shop.requirements].filter(Boolean).join(' · ');
  const info=document.createElement('a');info.href=teamService?'/team-terms.html':'/print-shop-info.html';info.textContent=teamService?'Team ordering and delivery terms':'Request information and pilot details';const infoLine=document.createElement('p');infoLine.className='shop-download-note';infoLine.append(info);document.querySelector('.shop-intro').append(infoLine);
  if(teamService&&!reviewOnly){
    const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent='Delivery';group.append(legend);const label=document.createElement('label');label.textContent='How should we ship?';const choice=document.createElement('select');choice.id='teamDelivery';choice.add(new Option('Ship to me — regular shipping','individual'));choice.add(new Option('Ship together to the team — organizer pays shipping','team'));label.append(choice);group.append(label);const batchLabel=document.createElement('label');batchLabel.textContent='Choose your team batch';const select=document.createElement('select');select.id='teamBatch';for(const b of teamBatches)select.add(new Option('Orders close '+new Date(b.cutoff_at).toLocaleString()+' · up to '+b.max_quantity+' garments',b.id));if(!teamBatches.length)select.add(new Option('No open team batch — choose individual shipping',''));batchLabel.append(select);group.append(batchLabel);const note=document.createElement('p');note.textContent='Individual shipping: $10 for 1–9 garments, $15 for 10–19, $20 for 20+. Combined orders wait until the batch closes; late payments need review. The organizer receives and distributes the shipment.';group.append(note);$('shopForm').prepend(group);choice.onchange=()=>{batchLabel.hidden=choice.value!=='team';select.required=choice.value==='team';$('shopSend').disabled=setupPreview||choice.value==='team'&&!select.value;};choice.onchange();
  }
  if(marketingDemo){
    $('shopSwitch').href='/shop-'+(engine==='2d'?'3d':'2d')+'.html?marketingDemo=1';
    document.querySelector('.shop-intro > strong').textContent='Try the designer · Sample prices';
    $('shopDescription').textContent='Add artwork or text and explore your design. Request a pilot to create your own branded shop.';
    $('shopForm').hidden=true;$('shopSend').disabled=true;infoLine.hidden=true;
  }
  if(setupPreview){
    $('shopSwitch').href+='?setupPreview=1';
    const note=document.createElement('p');note.textContent='BUSINESS SETUP PREVIEW · Not a live shop. Customer requests and payments are disabled.';note.className='setup-note';
    const back=document.createElement('a');back.href=new URLSearchParams(location.search).has('ownerWorkspace')?'/team-setup.html?ownerWorkspace=1&workspaceId='+encodeURIComponent(new URLSearchParams(location.search).get('ownerWorkspace')):teamService?'/team-setup.html':'/print-shop-setup.html?configure=1';back.textContent='Return to business setup';note.append(' ',back);
    document.querySelector('.shop-intro').prepend(note);
    $('shopSend').textContent=teamService?'Checkout — available after Team activation':'Send order request — available after activation';
    const test=document.createElement('a');test.href='/shops/pilot';test.textContent='Use the pilot shop to send a test email request';if(!teamService)note.append(' · ',test);
    $('shopStatus').textContent='Review branding, print options and estimates. Return to setup to make changes or download your setup file.';
  }
  if(reviewOnly){document.querySelector('.shop-intro > strong').textContent='Design review · No checkout';$('shopDescription').textContent=shop.tagline||'';infoLine.hidden=true;const request=document.querySelector('.shop-request');request.querySelector('h2').textContent='Personalize your design review';for(const child of request.children)if(child.tagName==='P'&&child.id!=='shopEstimate'&&child.id!=='shopStatus')child.hidden=true;for(const child of $('shopForm').children)child.hidden=true;$('shopGarmentColor').closest('label').hidden=true;$('shopSend').disabled=true;}
  $('shopPhone').oninput=()=>{$('shopPhone').setCustomValidity(!$('shopPhone').value||validPhone($('shopPhone').value)?'':'Enter a phone number with 7 to 15 digits.');};
  $('shopForm').onsubmit=send;$('shopAddSize').onclick=()=>{addSize();refresh();};
  $('shopStarted').value=Date.now();
  $('shopLoad').onchange=async event=>{try{await loadPackage(event.target.files[0]);}catch(error){say(error.message);}finally{event.target.value='';}};
  $('saveDraft').onclick=savePackage;
  const methodSelect=$(engine==='2d'?'printMethod':'shopPrintMethod');
  methodSelect.replaceChildren();
  const offeredMethods=engine==='3d'?shop.printMethods3d || shop.printMethods:shop.printMethods;
  for(const [id,label] of Object.entries(offeredMethods || {}))methodSelect.add(new Option(`${label}${methodNeedsQuote(shop,engine,id)?' — shop quote required':''}`,id));
  if(teamService&&engine==='3d'&&methodSelect.options.length===1)methodSelect.closest('label').hidden=true;
  if(engine==='3d')addSize();
  document.addEventListener('change',refresh);
  window.addEventListener('mqd:shop-design-change',()=>{ if(window.MQDDesigner)refresh(); });
}
let ownerLoading=null;
if(setupPreview&&new URLSearchParams(location.search).get('ownerWorkspace')){ownerLoading=document.createElement('div');ownerLoading.id='ownerMasterLoading';ownerLoading.setAttribute('role','status');ownerLoading.style.cssText='position:fixed;inset:0;z-index:10000;background:#fff;display:grid;place-content:center;padding:30px;text-align:center;font:18px Arial,sans-serif';ownerLoading.textContent='Opening your saved owner draft and original artwork… Please wait. Do not upload again or save a blank canvas.';document.body.append(ownerLoading);document.body.setAttribute('aria-busy','true');}
try {
  if(!teamService&&(new URLSearchParams(location.search).has('design')||new URLSearchParams(location.search).get('shopOwner')==='1')){
    designSharing=await import('./print-shop-design-sharing.js');
    ownerLoading=document.createElement('div');ownerLoading.setAttribute('role','status');ownerLoading.style.cssText='position:fixed;inset:0;z-index:10000;background:#fff;display:grid;place-content:center;padding:24px;text-align:center';ownerLoading.textContent='Opening the saved customer design and original artwork…';document.body.append(ownerLoading);
  }
  if(ownerPaymentTest){const {ownerAuth}=await import('./owner-team-workspace.js');const {requireAdminMfa}=await import('./admin-security.js');await requireAdminMfa(ownerAuth);paymentTestToken=(await ownerAuth.auth.getSession()).data.session?.access_token;if(!paymentTestToken)throw new Error('Sign into the MQD owner workspace first.');}
  if(marketingDemo){
    if(engine==='3d'){const probe=document.createElement('canvas');const gl=probe.getContext('webgl2')||probe.getContext('webgl');if(!gl)throw new Error('3D graphics are unavailable in this browser.');gl.getExtension('WEBGL_lose_context')?.loseContext();}
    shop=structuredClone(PILOT_SHOP);
  }
  else if(setupPreview){
    const ownerId=new URLSearchParams(location.search).get('ownerWorkspace');
    let packet;
    if(teamService&&ownerId){
      const {ownerCall,ownerAuth}=await import('./owner-team-workspace.js');
      if(!(await ownerAuth.auth.getSession()).data.session){location.replace('/team-setup.html?ownerWorkspace=1&workspaceId='+encodeURIComponent(ownerId)+'&openStudio='+(memberPreview?'member':'editor')+(requestedGarment?'&garment='+encodeURIComponent(requestedGarment):''));throw new Error('Opening MQD owner sign-in.');}
      ownerWorkspaceData=await ownerCall('workspace-load',{id:ownerId});packet=ownerWorkspaceData.packet;
    }else packet=await loadSetupPreview();
    if(packet?.schema!=='mqd-business-setup-v1'||!packet.shop?.engines?.includes(engine))throw new Error('Complete business setup before opening this preview.');
    shop=packet.shop;if(ownerWorkspaceData){reviewOnly=true;if(ownerWorkspaceData.editingMode==='strict'){garmentChoices=TEAM_3D_GARMENTS;shop=ownerGarmentShop(shop,requestedGarment||Object.keys(shop.garments)[0]);ownerWorkspaceData.packet.shop=shop;}}
    if(memberPreview){if(!ownerId||!ownerWorkspaceData)throw new Error('Owner verification is required for this private preview.');const {ownerCall}=await import('./owner-team-workspace.js');const saved=await ownerCall('master-load',{id:ownerId,productId:requestedGarment||Object.keys(shop.garments)[0]});if(!saved.draft)throw new Error('Save the owner master draft before previewing member controls.');teamMaster={...saved.draft,id:crypto.randomUUID(),team_id:ownerId};reviewOnly=true;}
  }else{
    const response=designSharing?null:await fetch(teamService?teamEndpoint(`?compact=1&team=${encodeURIComponent(slug)}${requestedGarment?'&garment='+encodeURIComponent(requestedGarment):''}`):`${API}?shop=${encodeURIComponent(slug)}`,{headers:teamHeaders()}),result=designSharing?.sharingRequested?await designSharing.loadSharedShopDesign(slug,engine):designSharing?.shopOwnerRequested?await designSharing.loadOwnerShopDesign(slug,engine):await response.json();
    if(teamService&&response?.ok&&!result.shop?.engines?.includes(engine)&&result.shop?.engines?.length===1){location.replace('/teams/'+encodeURIComponent(slug)+(result.shop.engines[0]==='3d'?'/3d':''));throw new Error('Opening the selected team designer');}
    if(response&&!response.ok || !result.shop?.engines?.includes(engine))throw new Error('This shop page is not available.');
    if(teamService)unpackTeamResponse(result);shop=result.shop;teamBatches=result.batches||[];teamMode=result.mode;teamMaster=result.master||null;reviewOnly=result.reviewOnly===true;if(teamMaster)garmentChoices=Object.fromEntries(Object.keys(shop.garments).map(product=>[product,TEAM_3D_GARMENTS[product]||product]));
    if(teamMaster&&engine==='2d'){location.replace('/teams/'+encodeURIComponent(slug)+'/3d');throw new Error('Opening your team master in the 3D designer');}
  }
  window.MQDTeamStartup?.stage('Loading your garment preview…');window.MQDPrintShop=shop;window.MQDShopConnect=connectShopEveryday;mount();mountGarmentDraftLinks();
  if(engine==='2d')await import('./shop-everyday.js');
  else {await import('./shop-editor.js?v=mapping-632510f1f9b9f43b');await import('./mobile-workspace.js');if(teamMaster){window.MQDTeamStartup?.stage('Placing your team artwork and names…');await mountTeamMember(teamMaster);}else if(teamService)await(await import('./team-color-presets.js')).mountTeamColorPresets();refresh();$('productSelect').addEventListener('change',()=>setTimeout(refresh,0));}
  if(setupPreview&&!memberPreview&&new URLSearchParams(location.search).get('ownerWorkspace'))await(await import('./owner-workspace-editor.js')).mountOwnerWorkspaceEditor(new URLSearchParams(location.search).get('ownerWorkspace'),{workspace:ownerWorkspaceData,loadPackage});
  if(designSharing?.sharingRequested)await designSharing.mountSharedShopDesign({loadPackage});
  if(designSharing?.shopOwnerRequested){await designSharing.mountShopOwnerDesign({shop,engine,loadPackage,buildPackage});document.querySelector('.shop-request').hidden=true;}
  if(marketingDemo&&engine==='3d')document.querySelector('[data-mobile-pane="preview"]')?.click();
  document.body.dataset.ready='true';window.MQDTeamStartup?.ready();ownerLoading?.remove();document.body.removeAttribute('aria-busy');
} catch(error) {
  if(marketingDemo){
    document.querySelector('main')?.setAttribute('hidden','');
    const fallback=document.createElement('section');fallback.className='shop-failure';fallback.setAttribute('role','status');
    const title=document.createElement('h2');title.textContent='Try the 2D designer on this browser';
    const message=document.createElement('p');message.textContent='The 3D preview could not start here. Try the 2D designer, or open the demo on a device with 3D graphics enabled.';
    const link=document.createElement('a');link.href='/shop-2d.html?marketingDemo=1';link.textContent='Open the 2D demo';fallback.append(title,message,link);document.body.append(fallback);
  }
  window.MQDTeamStartup?.fail();$('shopSend').disabled=true;say(`The ${teamService?'team':'shop'} designer could not start: ${error.message}. Refresh to try again.`);if(ownerLoading){ownerLoading.textContent='The saved draft could not open: '+error.message+' No master changes have been saved. ';const back=document.createElement('a');back.href=teamService?'/team-setup.html?ownerWorkspace=1&workspaceId='+encodeURIComponent(new URLSearchParams(location.search).get('ownerWorkspace')):'/print-shop-designs.html';back.textContent=teamService?'Return to the existing owner setup':'Return to Print Shop designs';ownerLoading.append(back);}
}
