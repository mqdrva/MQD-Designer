import {remainingTemplateFields} from './template-contract.js';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.0/+esm';
import {garmentPrice,pricingEpoch} from './promotion-pricing.js?v=20261121-black-friday';

const SUPABASE_URL='https://gsxuhpffgdffsqksrkrf.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
const GUEST_SUBMIT_URL=SUPABASE_URL+'/functions/v1/submit-mqd-guest-design';
const GUEST_CHECKOUT_URL=SUPABASE_URL+'/functions/v1/create-mqd-guest-checkout';
const TEST_CHECKOUT_URL=SUPABASE_URL+'/functions/v1/create-mqd-test-checkout';
const GUEST_TOKEN_KEY='mqd-guest-order-token';
const CHECKOUT_STATE_KEY='mqd-checkout-request';
const TEST_MODE=new URLSearchParams(location.search).get('mqdStripeTest')==='1';
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});

const PRICES={
  'tshirt':50,
  'long-sleeve-tshirt':60,
  'short-sleeve-polo':60,
  'long-sleeve-polo':70,
  'fleece-hoodie':90,
  'lightweight-jacket':90,
  'mask':25,
  'hood-mask-shirt':70,
  'shorts':40,
  'sweat-pants':60,
  'hooded-long-sleeve':70,
  'hat':35
};
const STANDARD_SIZES=['S','M','L','XL','2XL','3XL','4XL','5XL'];
const SHORTS_SIZES=['S','M','L','XL','2XL','3XL'];
const NO_SIZE_PRODUCTS=new Set(['hat','mask']);

let currentSession=null;
let sessionResolved=false;
let passThroughAddOnce=false;
let addBusy=false;
let checkoutBusy=false;
const sessionReady=supabase.auth.getSession().then(({data})=>{
  currentSession=data.session||null;
  sessionResolved=true;
  return currentSession;
}).catch(()=>{sessionResolved=true;return null;});
supabase.auth.onAuthStateChange((_event,session)=>{currentSession=session||null;sessionResolved=true;});

function hasGoogleIdentity(user){
  const providers=Array.isArray(user?.app_metadata?.providers)?user.app_metadata.providers.map(String):[];
  if(user?.app_metadata?.provider)providers.push(String(user.app_metadata.provider));
  return providers.includes('google');
}
function isOwnerAdmin(user){return user?.app_metadata?.role==='admin';}
function guestToken(){
  let token=localStorage.getItem(GUEST_TOKEN_KEY)||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)){
    token=crypto.randomUUID();
    localStorage.setItem(GUEST_TOKEN_KEY,token);
  }
  return token;
}
function withTimeout(promise,ms,message){
  let timer;
  return Promise.race([
    promise,
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})
  ]).finally(()=>clearTimeout(timer));
}
function cartItems(){
  try{const items=JSON.parse(localStorage.getItem('mqd-cart')||'[]');return Array.isArray(items)?items.map(item=>({...item,price:priceFor(item.productId,item.price)})):[];}catch{return[];}
}
function writeCart(items){
  localStorage.setItem('mqd-cart',JSON.stringify(items));
  localStorage.removeItem(CHECKOUT_STATE_KEY);
  updateCartButton(items);
}
function updateCartButton(items=cartItems()){
  const button=document.getElementById('cartButton');
  if(button)button.textContent='Cart ('+items.reduce((sum,item)=>sum+(Number(item.totalQuantity)||1),0)+')';
}
function priceFor(id,fallback=0){return garmentPrice(id,fallback);}
function sizesForProduct(id){if(NO_SIZE_PRODUCTS.has(id))return[];return id==='shorts'?SHORTS_SIZES:STANDARD_SIZES;}
function selectedOrderOptions(){
  const productId=document.getElementById('productSelect')?.value||'';
  const sized=sizesForProduct(productId).length>0;
  const rows=[...document.querySelectorAll('#orderOptionRows .order-option-row')];
  const options=rows.map(row=>({
    size:row.querySelector('.order-size')?.value||null,
    quantity:Math.max(1,Math.min(99,Number(row.querySelector('.order-qty')?.value)||1))
  }));
  if(!options.length)throw new Error('Add at least one quantity.');
  if(sized){
    const seen=new Set();
    for(const item of options){
      if(!item.size)throw new Error('Choose a size for each row.');
      if(seen.has(item.size))throw new Error('Each size only needs one row. Increase its quantity instead.');
      seen.add(item.size);
    }
  }
  return options;
}
function blobFromDataUrl(src){return fetch(src).then(response=>response.blob());}
function openGuestOriginalArtworkDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('mqd-upload-originals',1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('files'))req.result.createObjectStore('files');};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function guestOriginalArtworkBlob(filename){
  if(!filename)return null;
  try{
    const db=await withTimeout(openGuestOriginalArtworkDB(),4000,'Original artwork lookup timed out');
    return await withTimeout(new Promise((resolve,reject)=>{
      const tx=db.transaction('files','readonly'),req=tx.objectStore('files').get(filename);
      req.onsuccess=()=>resolve(req.result?.file||null);req.onerror=()=>reject(req.error);
    }),4000,'Original artwork read timed out');
  }catch(error){console.warn('Guest original artwork lookup skipped',error);return null;}
}
function mockupBlob(){
  return new Promise(resolve=>{
    // A mockup is optional. Encoding the WebGL canvas can stall Mobile Safari
    // before the design upload even starts, so skip it on narrow screens.
    if(needsMaterializedUpload())return resolve(null);
    const src=document.getElementById('webgl');
    if(!src)return resolve(null);
    let settled=false;
    const finish=blob=>{if(settled)return;settled=true;resolve(blob||null);};
    setTimeout(()=>finish(null),4000);
    try{
      const out=document.createElement('canvas');out.width=src.width;out.height=src.height;
      const context=out.getContext('2d');
      if(!context)return finish(null);
      context.fillStyle='#F7F7F7';context.fillRect(0,0,out.width,out.height);context.drawImage(src,0,0);
      out.toBlob(finish,'image/png');
    }catch(error){console.warn('Guest mockup capture skipped',error);finish(null);}
  });
}
function needsMaterializedUpload(){
  const nav=window.navigator;
  return !!window.matchMedia?.('(max-width: 560px)').matches||/iPhone|iPad|iPod/i.test(nav?.userAgent||'')||(nav?.platform==='MacIntel'&&nav?.maxTouchPoints>1);
}
async function encodeGuestForm(form){
  // Materialize every file before transmission. Safari may lose file-backed
  // FormData bodies (including IndexedDB originals) with both fetch and XHR.
  const boundary='----MQD'+crypto.randomUUID().replace(/-/g,'');
  const parts=[];
  const quote=value=>String(value).replace(/[\r\n]/g,' ').replace(/"/g,'%22');
  let size=0;
  for(const [name,value] of form.entries()){
    const file=value instanceof Blob;
    const header=`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"${file?`; filename="${quote(value.name||'artwork.png')}"`:''}\r\n${file?`Content-Type: ${value.type||'application/octet-stream'}\r\n`:''}\r\n`;
    const content=file?await value.arrayBuffer():String(value);
    if(file&&(!value.size||content.byteLength!==value.size))throw new Error('The artwork could not be read. Your design is still on this page; please try again.');
    parts.push(header,content,'\r\n');
    size+=new TextEncoder().encode(header).byteLength+(file?content.byteLength:new TextEncoder().encode(content).byteLength)+2;
    if(size>64*1024*1024)throw new Error('Design upload is too large. Maximum total upload is 64 MB.');
  }
  parts.push(`--${boundary}--\r\n`);
  const body=await new Blob(parts).arrayBuffer();
  if(body.byteLength>64*1024*1024)throw new Error('Design upload is too large. Maximum total upload is 64 MB.');
  return {body,contentType:`multipart/form-data; boundary=${boundary}`};
}
function submitGuestForm(upload,signal){
  if(upload instanceof FormData){
    return window.fetch(GUEST_SUBMIT_URL,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY},body:upload,signal});
  }
  const {body,contentType}=upload;
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    let settled=false;
    const finish=(error,response)=>{
      if(settled)return;
      settled=true;
      signal?.removeEventListener('abort',abort);
      if(error)reject(error);else resolve(response);
    };
    const abort=()=>xhr.abort();
    xhr.open('POST',GUEST_SUBMIT_URL,true);
    xhr.setRequestHeader('apikey',SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader('Content-Type',contentType);
    xhr.timeout=90000;
    xhr.onload=()=>finish(null,{
      ok:xhr.status>=200&&xhr.status<300,
      status:xhr.status,
      json:async()=>JSON.parse(xhr.responseText||'{}')
    });
    xhr.onerror=()=>finish(new Error('The design upload could not connect. Please try again.'));
    xhr.ontimeout=()=>finish(new DOMException('The design upload timed out.','AbortError'));
    xhr.onabort=()=>finish(new DOMException('The design upload was interrupted.','AbortError'));
    if(signal?.aborted)return finish(new DOMException('The design upload was interrupted.','AbortError'));
    signal?.addEventListener('abort',abort,{once:true});
    try{xhr.send(body);}catch(error){finish(error);}
  });
}
async function buildGuestSubmission(payload,{capturePreview=true}={}){
  const form=new FormData();
  for(const [zone,state] of Object.entries(payload.design?.zones||{})){
    for(const layer of state.layers||[]){
      if(layer.type!=='image'||layer.libraryAssetId||layer.templateAssetPath||!layer.src)continue;
      const filename=layer.filename||'artwork.png';
      const baseMeta={zone,layerId:layer.id,label:layer.label,x:layer.x||0,y:layer.y||0,scale:layer.scale||1,rotation:layer.rotation||0,visible:layer.visible!==false};
      if(layer.backgroundRemoved===true){
        const processed=await blobFromDataUrl(layer.src);
        const processedName=layer.backgroundRemovedFilename||((layer.originalFilename||filename).replace(/\.[^.]+$/,'')+'-no-background.png');
        form.append('asset',processed,processedName);
        form.append('assetMeta',JSON.stringify({...baseMeta,kind:'background-removed',sourceFilename:layer.originalFilename||filename,provider:layer.backgroundRemovalProvider||'photoroom'}));
        let original=await guestOriginalArtworkBlob(layer.originalFilename||filename);
        if(!original&&layer.backgroundOriginalSrc)original=await blobFromDataUrl(layer.backgroundOriginalSrc);
        if(original){
          form.append('asset',original,layer.originalFilename||filename);
          form.append('assetMeta',JSON.stringify({...baseMeta,kind:'original-source',processedFilename:processedName}));
        }
      }else{
        const original=layer.templateReplaced?null:await guestOriginalArtworkBlob(filename);
        const blob=original||await blobFromDataUrl(layer.src);
        form.append('asset',blob,filename);
        form.append('assetMeta',JSON.stringify({...baseMeta,kind:'artwork'}));
      }
    }
  }
  const mockup=capturePreview?await mockupBlob():null;
  if(mockup)form.append('mockup',mockup,(payload.product?.id||'product')+'-mockup.png');
  const clean=structuredClone(payload);
  delete clean.designId;
  if(TEST_MODE)clean.mqdSandboxTest=true;
  form.append('payload',JSON.stringify(clean,(key,value)=>key==='src'||key==='image'||key==='backgroundOriginalSrc'?undefined:value));
  form.append('guestToken',guestToken());
  return form;
}
async function addGuestToCart(button){
  if(addBusy)return;
  addBusy=true;
  const original=button.textContent;
  button.disabled=true;button.textContent='Preparing design…';
  try{
    if(!window.MQDDesigner?.exportDesign)throw new Error('The designer is still loading. Please try again.');
    const options=selectedOrderOptions();
    const payload=window.MQDDesigner.exportDesign();
    const remaining=remainingTemplateFields(payload);if(remaining.length)throw new Error('Replace sample details before checkout: '+remaining.join(', ')+'.');
    if(payload.design?.template?.demo)throw new Error('Unpublished demo designs cannot be ordered.');
    if(!payload?.product?.id||!payload?.design?.zones)throw new Error('The current design could not be read.');
    payload.product.price=priceFor(payload.product.id,payload.product.price);
    payload.orderOptions=options;
    payload.totalQuantity=options.reduce((sum,item)=>sum+item.quantity,0);
    const form=await withTimeout(buildGuestSubmission(payload),45000,'Preparing the artwork took too long. Your design is still on this page; please try again.');
    const upload=needsMaterializedUpload()?await withTimeout(encodeGuestForm(form),45000,'Reading the artwork took too long. Your design is still on this page; please try again.'):form;
    button.textContent='Uploading design…';
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),90000);
    let response;
    try{
      response=await submitGuestForm(upload,controller.signal);
    }finally{clearTimeout(timeout);}
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.ok||!result.orderNumber){
      const detail=[result.error||result.message,result.stage&&`stage: ${result.stage}`].filter(Boolean).join(' · ');
      throw new Error(detail||`Guest order submission failed (${response.status})`);
    }
    const draftKey='cart:'+crypto.randomUUID();await window.MQDShoppingDrafts?.save(draftKey,payload);
    const items=cartItems();
    items.push({
      designId:null,
      orderNumber:result.orderNumber,
      productId:payload.product.id,
      productName:payload.product.name,
      price:priceFor(payload.product.id,payload.product.price),
      orderOptions:options,
      totalQuantity:payload.totalQuantity,
      addedAt:new Date().toISOString(),
      pendingSync:false,
      guest:true,
      sandboxTest:TEST_MODE,
      draftKey,
      backendError:''
    });
    writeCart(items);window.mqdAnalytics?.track('Item Added',{product:payload.product.id,quantity:payload.totalQuantity,flow:'guest'});
    button.textContent='Added ✓';
    setTimeout(()=>{if(!button.disabled)button.textContent=original;},1200);
  }catch(error){
    window.mqdAnalytics?.track('Cart Add Failed',{flow:'guest'});console.error('MQD guest add-to-cart failed',error);
    button.textContent=original;
    alert('Could not add this design to the cart: '+(error?.name==='AbortError'?'The upload took too long. Your design is still on this page; check your connection and try again.':error?.message||String(error)));
  }finally{
    addBusy=false;
    button.disabled=false;
    if(button.textContent==='Preparing design…'||button.textContent==='Uploading design…')button.textContent=original;
  }
}
function checkoutFailureMessage(result,status){
  const detail=String(result?.error||'');
  if(/^Everyday|^Artwork exceeds|^Choose an approved Everyday/.test(detail))return detail+' Your cart is retained.';
  const reference=detail.match(/\bReference:\s*([0-9a-f-]{36})/i)?.[1]||'';
  const pendingApproval=status===503||/Checkout failed at stripe-session/i.test(detail);
  const base=TEST_MODE
    ?'Stripe sandbox checkout could not open. Your test cart is safe on this device. Please try again.'
    :pendingApproval
      ?'Payments are temporarily unavailable while Stripe completes account approval. Your cart is safe on this device. Please try again later.'
      :'Secure checkout could not open. Your cart is safe on this device. Please try again later.';
  return reference?`${base}\n\nSupport reference: ${reference}`:base;
}
async function runGuestCheckout(button){
  if(checkoutBusy||window.MQDShoppingCartBusy)return;
  checkoutBusy=true;
  const cartButton=document.getElementById('cartButton');
  const original=button.textContent;
  button.disabled=true;button.textContent=TEST_MODE?'Opening sandbox…':'Opening checkout…';
  if(cartButton)cartButton.disabled=true;
  try{
    const items=cartItems();
    if(!items.length)throw new Error('Your cart is empty.');
    if(items.some(item=>item.pendingSync))throw new Error('One or more older cart items still need to sync. Remove and re-add those items, then try checkout again.');
    if(items.some(item=>!/^MQD-[A-Z0-9]{6,20}$/.test(String(item.orderNumber||''))))throw new Error('One or more cart items need to be re-added before checkout.');
    if(TEST_MODE&&items.some(item=>item.sandboxTest!==true))throw new Error('Your cart contains regular checkout items. Clear the cart and add a fresh test item while the SANDBOX TEST banner is visible.');
    if(!TEST_MODE&&items.some(item=>item.sandboxTest===true))throw new Error('Your cart contains a Stripe sandbox test item. Remove it before using live checkout.');
    const signature=pricingEpoch()+'|'+items.map(item=>item.orderNumber).sort().join('|');
    let state={};
    try{state=JSON.parse(localStorage.getItem(CHECKOUT_STATE_KEY)||'{}');}catch{}
    if(state.signature!==signature||!/^[0-9a-f-]{36}$/i.test(String(state.token||''))){
      state={signature,token:crypto.randomUUID()};
      localStorage.setItem(CHECKOUT_STATE_KEY,JSON.stringify(state));
    }
    const session=(await supabase.auth.getSession()).data.session||currentSession;
    if(TEST_MODE&&(!session?.access_token||!isOwnerAdmin(session.user))){
      throw new Error('Owner admin sign-in is required for the Stripe sandbox test. Sign in at /owner in this browser, then return to this test page.');
    }
    const headers={apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'};
    if(session?.access_token)headers.Authorization=`Bearer ${session.access_token}`;
    const response=await fetch(TEST_MODE?TEST_CHECKOUT_URL:GUEST_CHECKOUT_URL,{
      method:'POST',headers,
      body:JSON.stringify({orderNumbers:items.map(item=>item.orderNumber),checkoutToken:state.token,guestToken:guestToken()})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.url||(TEST_MODE&&result.test!==true)){window.mqdAnalytics?.track('Checkout Failed',{stage:'response'});alert(checkoutFailureMessage(result,response.status));return;}
    window.mqdAnalytics?.track('Checkout Opened',{flow:'guest'});window.location.assign(result.url);
  }catch(error){
    window.mqdAnalytics?.track('Checkout Failed',{stage:'connection_or_validation',flow:'guest'});
    console.error(TEST_MODE?'MQD sandbox checkout failed':'MQD guest checkout failed',error);
    alert(error?.message||(TEST_MODE?'Stripe sandbox checkout could not connect.':'Secure checkout could not connect. Your cart is safe on this device.'));
  }finally{
    button.disabled=false;button.textContent=original;
    if(cartButton)cartButton.disabled=false;
    updateCartButton();
    checkoutBusy=false;
  }
}
function showTestModeUI(){
  if(!TEST_MODE||document.getElementById('mqdStripeTestBanner'))return;
  const banner=document.createElement('div');
  banner.id='mqdStripeTestBanner';
  banner.setAttribute('role','status');
  banner.textContent='STRIPE SANDBOX TEST — no real payment will be charged. Test orders are temporary.';
  Object.assign(banner.style,{position:'sticky',top:'0',zIndex:'99999',padding:'10px 16px',textAlign:'center',fontWeight:'800',fontFamily:'Inter,system-ui,sans-serif',background:'#fff3cd',color:'#5f4300',borderBottom:'1px solid #e6c76a'});
  document.body.prepend(banner);
  const checkout=document.getElementById('checkoutCart');
  if(checkout)checkout.textContent='Sandbox Checkout';
}

// Capture before the legacy account-only customer handlers. Signed-in Google
// customers keep the existing account flow; guests use the secure token flow.
// The owner-only mqdStripeTest=1 route deliberately forces the guest path so
// the production guest checkout can be tested against Stripe sandbox safely.
document.addEventListener('click',event=>{
  const addButton=event.target.closest?.('#addToCart');
  if(addButton){
    const payload=window.MQDDesigner?.exportDesign?.(),remaining=remainingTemplateFields(payload);
    if(remaining.length||payload?.design?.template?.demo){event.preventDefault();event.stopImmediatePropagation();alert(remaining.length?'Replace sample details before checkout: '+remaining.join(', ')+'.':'Unpublished demo designs cannot be ordered.');return;}
    if(TEST_MODE){
      event.preventDefault();event.stopImmediatePropagation();
      void addGuestToCart(addButton);
      return;
    }
    if(passThroughAddOnce){passThroughAddOnce=false;return;}
    if(!sessionResolved){
      event.preventDefault();event.stopImmediatePropagation();
      sessionReady.then(()=>{
        if(hasGoogleIdentity(currentSession?.user)){passThroughAddOnce=true;addButton.click();}
        else addGuestToCart(addButton);
      });
      return;
    }
    if(hasGoogleIdentity(currentSession?.user))return;
    event.preventDefault();event.stopImmediatePropagation();
    void addGuestToCart(addButton);
    return;
  }

  const checkoutButton=event.target.closest?.('#checkoutCart');
  if(checkoutButton){
    const items=cartItems();
    if(TEST_MODE){
      event.preventDefault();event.stopImmediatePropagation();
      void runGuestCheckout(checkoutButton);
      return;
    }
    if(!items.some(item=>item.guest===true))return;
    event.preventDefault();event.stopImmediatePropagation();
    void runGuestCheckout(checkoutButton);
  }
},true);

if(TEST_MODE){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',showTestModeUI,{once:true});
  else showTestModeUI();
}
window.MQDGuestCheckout={enabled:true,testMode:TEST_MODE};

// Reuse the existing authenticated guest submission contract; retain the old cart on failure.
window.MQDGuestCart={async replace(payload){
 const form=await buildGuestSubmission(payload,{capturePreview:false});
 const upload=needsMaterializedUpload()?await encodeGuestForm(form):form;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90000);
 try{const response=await submitGuestForm(upload,controller.signal),result=await response.json();if(!response.ok||!result.ok||!result.orderNumber)throw new Error('Cart changes could not be saved. Your previous item is retained.');return result;}finally{clearTimeout(timeout);}
}};
