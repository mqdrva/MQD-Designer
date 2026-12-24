import {moveDtf,scaleDtf,frameDtf,printWindow} from './dtf-placement.js';
import {openStudio,refreshEffect,approvePrint} from './studio/studio.js';
import { connectEverydayAccount, everydayClient } from './everyday-account.js';
import { onceTransferDraft, rememberTransferDraft } from './transfer-account-draft.js';
import { installArtworkPinch } from './artwork-pinch.js';
import { cartLineTotals, dtfCents, isTransfer } from './transfers-cart.js';
import { garmentPrice, pricingEpoch } from './promotion-pricing.js';
const products = {
  'dtf-sheet': { title:'DTF gang sheets', inches:12, heightInches:16 },
  'dtf-roll-special': { title:'DTF 10-foot special · 8 pre-cut sheets', inches:13, heightInches:16 },
  'sublimation-square': { title:'Sublimation square', inches:15 },
  'sublimation-all-over': { title:'Full-graphic sublimation', allOver:true }
};
const $ = id => document.getElementById(id);
const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents / 100);
const api = 'https://gsxuhpffgdffsqksrkrf.supabase.co/functions/v1/';
const key = 'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
const originIsLocal = ['localhost','127.0.0.1'].includes(location.hostname);
const apiBase = originIsLocal ? '/__review/' : api;
const query = new URLSearchParams(location.search);
const sandbox = query.get('mqdStripeTest') === '1';
const initialSku = query.get('product');
const cartKey = originIsLocal ? 'mqd-transfer-review-cart' : 'mqd-cart';
const cart = () => { try { const rows = JSON.parse(localStorage.getItem(cartKey) || '[]'); return Array.isArray(rows) ? rows.map(row => ({...row,price:isTransfer(row.productId) ? row.price : garmentPrice(row.productId,row.price)})) : []; } catch { return []; } };
const saveCart = rows => localStorage.setItem(cartKey,JSON.stringify(rows));
const newSheet = () => ({ layers:[] });
const state = Object.fromEntries(Object.keys(products).map(id => [id,{ sheets: id === 'sublimation-all-over' ? [newSheet(),newSheet()] : id==='dtf-roll-special' ? Array.from({length:8},newSheet) : [newSheet()], current:0, selected:null }]));
let dtfEnabled = false, rollEnabled = false;
let allOverLimits, printSize;
const measurementFields = ['torsoWidth', 'shirtHeight', 'sleeveSpan'];
const round = value => Math.round(value * 100) / 100;
let sku = Object.hasOwn(products, initialSku) ? initialSku : 'dtf-sheet', busy = false, decoding = false, drag, enabled = false, submissionToken = null;
const current = () => state[sku];
const layers = () => current().sheets[current().current].layers;
const info = () => products[sku];
const isRoll = () => sku==='dtf-roll-special';
const selected = () => layers().find(layer => layer.id === current().selected);
const extent = () => info().inches || printSize?.width || 100;
const verticalExtent = () => info().heightInches || (info().allOver && printSize?.height) || extent();

function shirtMeasurements() {
  const measurements = Object.fromEntries(measurementFields.map(field => [field, $(field).valueAsNumber]));
  const {torsoWidth, shirtHeight, sleeveSpan} = measurements;
  if (!Object.values(measurements).every(value => value > 0 && value === round(value)) || torsoWidth >= sleeveSpan || !allOverLimits) return null;
  const width = round(sleeveSpan + allOverLimits.bleed * 2);
  const height = round(shirtHeight + allOverLimits.bleed * 2);
  return width <= allOverLimits.maxWidth && height <= allOverLimits.maxHeight ? {measurements,width,height} : null;
}

function renderAllOverGuide() {
  const host = $('previewWrap');
  if (!info().allOver || !printSize) {
    host.style.removeProperty('--shirt-outline');
    return;
  }
  const {width,height,measurements:{torsoWidth,shirtHeight,sleeveSpan}} = printSize;
  const bleed = (width-sleeveSpan)/2;
  const inset = bleed/width*100, top = (height-shirtHeight)/2/height*100;
  const torso = (width-torsoWidth)/2/width*100;
  const points = [[inset,28],[torso,5],[42,0],[46,6],[54,6],[58,0],[100-torso,5],[100-inset,28],
    [100-inset,42],[100-torso,42],[100-torso,100],[torso,100],[torso,42],[inset,42]];
  host.style.setProperty('--shirt-outline','polygon('+points.map(([x,y])=>x+'% '+(top+y*(1-2*top/100))+'%').join(',')+')');
}

function coversPrintArea(layer) {
  return layer.x <= 1e-8 && layer.y <= 1e-8
    && layer.x + layer.width >= extent() - 1e-8 && layer.y + layer.height >= verticalExtent() - 1e-8;
}
const fullCrop = {left:0,top:0,right:0,bottom:0};
const cropBox = ({left,top,right,bottom}=fullCrop) => ({x:left,y:top,width:1-left-right,height:1-top-bottom});
const maxLayers = (sheet, design = current()) => sheet.length >= 24 || design.sheets.reduce((count, entry) => count + entry.layers.length,0) >= 64;
const node = (tag,text) => {const out=document.createElement(tag);if(text)out.textContent=text;return out;};
const button = (text,action) => { const b=node('button',text);b.type='button';b.addEventListener('click',action);return b; };
const report = message => { $('status').textContent = message; };
function guestToken() {
  const tokenKey='mqd-guest-order-token';
  let token=localStorage.getItem(tokenKey);
  if(!token){token=crypto.randomUUID();localStorage.setItem(tokenKey,token);}
  return token;
}
async function headers() {
  if (originIsLocal) return {};
  const result={apikey:key};
  try {
    const client=await everydayClient();
    const {data}=await client.auth.getSession();
    if(data.session?.access_token) result.Authorization='Bearer '+data.session.access_token;
  } catch {}
  return result;
}
function invalidate(){ submissionToken=null; }
const productChoices = document.querySelectorAll('[data-transfer-product]');
for (const choice of productChoices) {
  choice.addEventListener('click', () => {
    if (busy || decoding) return;
    const next = choice.dataset.transferProduct;
    if (next !== sku) {
      sku = next;
      invalidate();
      report('');
      render();
    }
    const editor = $('transferEditor');
    editor.focus({preventScroll:true});
    editor.scrollIntoView({block:'start'});
  });
}
function renderProducts() {
  for (const choice of productChoices) {
    choice.setAttribute('aria-pressed', String(choice.dataset.transferProduct === sku));
  }
  $('allOverProduct').textContent = allOverLimits ? 'Design a front-and-back set' : 'Preview full-graphic sublimation';
}
const workspace = $('workspace');
const rollViewport = $('previewWrap');
for(const [id,direction] of [['rollUp',-1],['rollDown',1]])$(id).onclick=()=>{
  rollViewport.scrollBy({top:direction*rollViewport.clientHeight*.8,behavior:'smooth'});
};
function revealRollLayer(layer) {
  if(!isRoll()||!layer)return;
  const top=layer.y/verticalExtent()*workspace.clientHeight;
  if(top<rollViewport.scrollTop||top+Math.min(layer.height/verticalExtent()*workspace.clientHeight,rollViewport.clientHeight*.75)>rollViewport.scrollTop+rollViewport.clientHeight)
    rollViewport.scrollTop=Math.max(0,top-12);
}
const transform = $('transform');
const handles = [...transform.querySelectorAll('.resize-handle')];
const percent = (value, size = extent()) => value / size * 100 + '%';

function position(element, layer) {
  Object.assign(element.style, { left:percent(layer.x), top:percent(layer.y, verticalExtent()), width:percent(layer.width), height:percent(layer.height, verticalExtent()) });
}
function paint(container, list, interactive = false) {
  container.replaceChildren(...list.map(layer => {
    const div=node('div');
    div.className='layer';
    if(interactive)div.dataset.layer=layer.id;
    // A screened preview already contains only the visible part of the source.
    const window=sku==='dtf-sheet'?printWindow(layer):layer;
    const screened=layer.studioImage && layer.studioKey===JSON.stringify({...layerRequest(window),style:layer.studio});
    position(div,screened?window:layer);
    const img=node('img');
    img.src=screened?layer.studioImage:layer.url;
    img.alt='';
    img.draggable=false;
    if(layer.crop && !screened){
      const {x,y,width,height}=cropBox(layer.crop);
      Object.assign(img.style,{left:(-x/width*100)+'%',top:(-y/height*100)+'%',width:(100/width)+'%',height:(100/height)+'%'});
    }
    div.append(img);
    return div;
  }));
}
function renderTransform(layer) {
  transform.hidden=!layer;
  workspace.classList.toggle('has-artwork',layers().length > 0);
  if(!layer)return;
  position($('transformFrame'),layer);
  transform.classList.toggle('small-layer',Math.min(layer.width*workspace.clientWidth/extent(),layer.height*workspace.clientHeight/verticalExtent())<62);
  for(const handle of handles) {
    const x=layer.x+(Number(handle.dataset.x)>0?layer.width:0);
    const y=layer.y+(Number(handle.dataset.y)>0?layer.height:0);
    handle.style.left='clamp(21px, '+percent(x)+', calc(100% - 21px))';
    handle.style.top='clamp(21px, '+percent(y, verticalExtent())+', calc(100% - 21px))';
  }
}
function renderLayerList(layer) {
  const list=$('layers');
  const topFirst=[...layers()].reverse();
  const locked=busy||decoding;
  const index=layers().indexOf(layer);
  const choices=[...list.querySelectorAll('button')];
  if(choices.length!==topFirst.length||choices.some((choice,i)=>choice.dataset.id!==topFirst[i].id)) {
    list.replaceChildren(...topFirst.map(item=>{
      const choice=button('',()=>{
        if(busy||decoding)return;
        current().selected=item.id;
        renderLayers();revealRollLayer(item);
      });
      choice.className='layer-choice';
      choice.dataset.id=item.id;
      const image=node('img');
      image.src=item.studioImage||item.url;
      image.alt='';
      choice.append(image,node('span',item.label||item.file.name));
      const row=node('li');
      row.append(choice);
      return row;
    }));
  }
  for(const choice of list.querySelectorAll('button')) {
    choice.disabled=locked;
    choice.setAttribute('aria-pressed',String(choice.dataset.id===layer?.id));
  }
  $('emptyLayers').hidden=topFirst.length>0;
  $('layerActions').hidden=!layer;
  $('forward').disabled=locked||index===layers().length-1;
  $('backward').disabled=locked||index<=0;
  $('delete').disabled=locked||!layer;
  $('duplicate').disabled=locked||!layer||maxLayers(layers());
  $('openStudio').hidden=sku!=='dtf-sheet'||!layer;
  $('openStudio').disabled=locked||!layer;
  $('openStudio').textContent=layer?.studio?'Edit halftone':'Halftone';
  $('openCrop').disabled=locked||!layer;
  $('fitPrintArea').hidden=!info().allOver;
  $('fitPrintArea').disabled=locked||!layer;
}
const layerRequest=({x,y,width,height,crop})=>({box:{x,y,width,height},crop});
const layerOptions=layer=>({method:'dtf',...layerRequest(printWindow(layer))});
$('openStudio').onclick=async()=>{
  const art=selected();
  if(sku!=='dtf-sheet'||!art||busy||decoding)return;
  try{await openStudio({art,...layerOptions(art),refresh:()=>{invalidate();renderLayers();$('sheetTools').scrollIntoView({block:'start'});report(art.studio?'Halftone applied. Review the full sheet before ordering.':'Original artwork restored.')}})}
  catch(e){report(e.message)}
};
function renderLayers(refreshList = true) {
  if(sku==='dtf-sheet')for(const item of layers())refreshEffect(item,layerOptions(item),renderLayers,report);
  const allOver = Boolean(info().allOver);
  const showPrintArea = allOver && $('showPrintArea').checked;
  workspace.classList.toggle('full-print',showPrintArea);
  $('printArtwork').classList.toggle('shirt-print',allOver && !showPrintArea);
  paint($('printArtwork'),layers(),true);
  $('shirtSides').hidden=!allOver;
  if(allOver) {
    paint($('frontShirt'),current().sheets[0].layers);
    paint($('backShirt'),current().sheets[1].layers);
  }
  $('shirtPreview').hidden=sku!=='sublimation-square';
  if(sku==='sublimation-square') {
    const placement=node('div');
    placement.className='placement';
    $('shirt').replaceChildren(placement);
    paint(placement,layers());
  }
  const layer=selected();
  renderTransform(layer);
  const dtf=sku==='dtf-sheet';
  $('sheetTools').hidden=!dtf;
  $('fillSheet').disabled=$('fitSheet').disabled=busy||decoding||!layer;
  if(dtf){
    const visible=layer&&printWindow(layer);
    const trimmed=visible&&(visible.width<layer.width-1e-7||visible.height<layer.height-1e-7);
    $('printWindow').textContent=visible?'Prints '+round(visible.width)+' × '+round(visible.height)+' in'+(trimmed?' · Cropped':''):'Sheet size';
    const colors=layers().map(l=>l.studio?.shirt);
    workspace.style.backgroundColor='';
    workspace.style.backgroundImage='';
    if(colors[0]&&colors.every(c=>c===colors[0])){
      workspace.style.backgroundImage='none';workspace.style.backgroundColor=colors[0];
    }
  }else{workspace.style.backgroundColor='';workspace.style.backgroundImage='';}
  if(refreshList)renderLayerList(layer);
  $('controls').hidden=!layer;
  $('artwork').disabled=busy||decoding;
  if(layer)for(const field of ['x','y','width'])$(field).value=Number(layer[field].toFixed(2));
  const count=current().sheets.length;
  const covered = allOver && current().sheets.every(sheet => sheet.layers.some(coversPrintArea));
  $('quote').textContent=allOver? '1 front-and-back set · $25.00'
    : isRoll() ? '8 pre-cut sheets · '+money(6000) : count+' '+(count===1?'individual sheet':'individual sheets')+' · '+money(sku==='dtf-sheet'?dtfCents(count):1000*count);
  $('allOverOrderHelp').hidden = !allOver || !allOverLimits || !printSize || covered;
  for (const field of measurementFields) $(field).disabled = busy || decoding;
  $('add').disabled=busy||decoding||!enabled||(sku==='dtf-sheet'&&!dtfEnabled)||(isRoll()&&!rollEnabled)
    || (allOver ? !shirtMeasurements() || !covered : current().sheets.some(s=>!s.layers.length));
}
function render(){
  $('transferSizeStatus').hidden = !enabled||(sku==='dtf-sheet'?dtfEnabled:isRoll()?rollEnabled:true);
  $('rollNav').hidden=true;
  rollViewport.classList.remove('roll-preview');
  workspace.classList.remove('roll');
  rollViewport.scrollTop=0;
  workspace.classList.toggle('dtf',sku==='dtf-sheet');
  workspace.style.aspectRatio = extent() + " / " + verticalExtent();
  drag=null;
  renderProducts();
  $('editorTitle').textContent=info().title;
  const allOver = Boolean(info().allOver);
  $('shirtMeasurements').hidden=!allOver;
  $('printAreaToggle').hidden=!allOver || !allOverLimits;
  $('workspace').classList.toggle('garment',allOver);
  $('editorHelp').textContent=sku==='dtf-sheet'?'The $25 three-pack contains three separate cut sheets. Add and edit each sheet separately.'
    : isRoll() ? 'Special: eight separate 13 × 16 in sheets for $60, pre-cut free. Total 128 inches (10 ft 8 in), including 8 extra inches free. Add graphics to each sheet separately.' : allOver ? 'Design the front and back separately. Use the shirt outline to preview placement.' : 'Create a separate $10 transfer for each placement, including front and back.';
  if (allOver) {
    const dimensions = shirtMeasurements();
    const help = allOverLimits ? (dimensions
      ? dimensions.width+' × '+dimensions.height+' in per print, including '+allOverLimits.bleed+' in of bleed on each edge.'
      : 'Enter all three measurements in inches. The torso must be narrower than the sleeve span. Maximum shirt measurement is '
        +round(allOverLimits.maxWidth-allOverLimits.bleed*2)+' in across the sleeves by '+round(allOverLimits.maxHeight-allOverLimits.bleed*2)+' in tall.')
      : 'Preview only. Ordering is currently unavailable.';
    $('measurementHelp').textContent=help;
  }
  $('bounds').textContent=allOver ? (printSize ? 'Position and width are in inches. The printed transfer includes the full rectangular print area.' : 'Illustrative shirt outline, including sleeves. Enter measurements for an inch-scale preview.')
    : extent()+' × '+verticalExtent()+' in print boundary. Position and width are in inches.';
  if(sku==='dtf-sheet')$('bounds').textContent='Only artwork inside the 12 × 16 in sheet prints. Drag to change the crop.';
  for (const side of $('shirtSides').querySelectorAll('.side-preview')) side.style.aspectRatio = extent()+' / '+verticalExtent();
  renderAllOverGuide();
  $('sheets').replaceChildren(...current().sheets.map((_,index)=>{
    const b=button(info().allOver?['Front','Back'][index]:'Sheet '+(index+1),()=>{if(busy||decoding)return;current().current=index;current().selected=layers().at(-1)?.id;render();});
    b.setAttribute('aria-pressed',String(current().current===index));return b;
  }));
  if(!info().allOver&&!isRoll()){
    const add=button(sku==='dtf-sheet'?'Add Sheet':'Add transfer',()=>{if(busy||decoding)return;invalidate();current().sheets.push(newSheet());current().current=current().sheets.length-1;current().selected=null;render();});
    add.disabled=current().sheets.length>=20||busy;$('sheets').append(add);
  }
  $('removeSheet').hidden=info().allOver||isRoll()||current().sheets.length===1;
  renderLayers();
}
function move(layer, x, y) {
  if(sku==='dtf-sheet')return moveDtf(layer,x,y);
  const clamp=(value,gap)=>Math.max(Math.min(0,gap),Math.min(Math.max(0,gap),value));
  layer.x=clamp(x,extent()-layer.width);
  layer.y=clamp(y,verticalExtent()-layer.height);
}
function resizePlacement(original, width, horizontal = 0, vertical = 0) {
  if(sku==='dtf-sheet')return scaleDtf(original,width,horizontal,vertical);
  const size=extent(), heightLimit=verticalExtent();
  const ratio=original.height/original.width;
  const minimum=original.cover?Math.max(size,heightLimit/ratio):size/100;
  const anchorX=original.x+original.width*(1-horizontal)/2;
  const anchorY=original.y+original.height*(1-vertical)/2;
  let maximum;
  if(isRoll())maximum=Math.min(size,heightLimit/ratio);
  else if(original.cover)maximum=Math.max(minimum,size*4);
  else {
    const spaceX=horizontal===0?size:horizontal>0?size-anchorX:anchorX;
    const spaceY=vertical===0?heightLimit:vertical>0?heightLimit-anchorY:anchorY;
    maximum=Math.min(spaceX,spaceY/ratio);
  }
  const nextWidth=Math.min(maximum,Math.max(minimum,width));
  const height=nextWidth*ratio;
  const placement={width:nextWidth,height};
  move(placement,anchorX-nextWidth*(1-horizontal)/2,anchorY-height*(1-vertical)/2);
  return placement;
}
function updatePlacement(layer, placement) {
  invalidate();
  Object.assign(layer,placement);
  renderLayers(false);
}
for(const field of ['x','y','width'])$(field).addEventListener('change',event=>{
  if(busy||decoding)return renderLayers();
  const layer=selected();
  if(!layer||!event.target.value.trim())return renderLayers();
  const value=Number(event.target.value);
  if(!Number.isFinite(value))return renderLayers();
  if(field==='width')updatePlacement(layer,resizePlacement(layer,value));
  else {
    move(layer,field==='x'?value:layer.x,field==='y'?value:layer.y);
    updatePlacement(layer,{x:layer.x,y:layer.y});
  }
});
workspace.addEventListener('pointerdown',event=>{
  if(busy||decoding||event.button!==0)return;
  const handle=event.target.closest('.resize-handle');
  const image=event.target.closest('[data-layer]');
  if(!handle&&!image) {
    if(!isRoll()&&event.pointerType==='touch'&&selected())workspace.setPointerCapture(event.pointerId);
    return;
  }
  const layer=handle?selected():layers().find(item=>item.id===image.dataset.layer);
  if(!layer)return;
  event.preventDefault();
  current().selected=layer.id;
  workspace.setPointerCapture(event.pointerId);
  drag={pointer:event.pointerId,layer,original:{...layer},clientX:event.clientX,clientY:event.clientY,
    horizontal:Number(handle?.dataset.x)||0,vertical:Number(handle?.dataset.y)||0};
  renderLayers();
});
workspace.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.pointer||busy||decoding||selected()!==drag.layer)return;
  const {layer,original,clientX,clientY,horizontal,vertical}=drag;
  const dx=(event.clientX-clientX)*extent()/workspace.clientWidth;
  const dy=(event.clientY-clientY)*verticalExtent()/workspace.clientHeight;
  if(horizontal) {
    const ratio=original.height/original.width;
    const delta=(dx*horizontal+dy*vertical*ratio)/(1+ratio*ratio);
    updatePlacement(layer,resizePlacement(original,original.width+delta,horizontal,vertical));
  } else {
    move(layer,original.x+dx,original.y+dy);
    updatePlacement(layer,{x:layer.x,y:layer.y});
  }
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])workspace.addEventListener(type,event=>{
  if(drag?.pointer===event.pointerId)drag=null;
});
installArtworkPinch(workspace,{
  selection:()=>{
    const layer=selected();
    return !busy&&!decoding&&layer?{key:layer.id,placement:layer}:null;
  },
  resize:(original,factor)=>resizePlacement(original,original.width*factor),
  apply:(placement,key)=>{
    const layer=selected();
    if(layer?.id===key)updatePlacement(layer,placement);
  },
  cancelDrag:()=>{drag=null;}
});
workspace.addEventListener('keydown',event=>{
  const layer=selected();
  if(!layer||busy||decoding)return;
  if(['+','=','-'].includes(event.key)) {
    event.preventDefault();
    updatePlacement(layer,resizePlacement(layer,layer.width*(event.key==='-'?.9:1.1)));
  } else {
    const step=extent()*(event.shiftKey?.05:.01);
    const direction={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
    if(!direction)return;
    event.preventDefault();
    move(layer,layer.x+direction[0],layer.y+direction[1]);
    updatePlacement(layer,{x:layer.x,y:layer.y});
  }
});
for (const field of measurementFields) {
  $(field).addEventListener('input', () => {
    if (busy || decoding) return;
    const dimensions = shirtMeasurements();
    if (dimensions) {
      const oldWidth = extent(), oldHeight = verticalExtent();
      printSize = dimensions;
      const scaleX = extent()/oldWidth, scaleY = verticalExtent()/oldHeight;
      for (const sheet of current().sheets) {
        for (const layer of sheet.layers) {
          const anchorX = (layer.x+layer.width/2)*scaleX;
          const anchorY = (layer.y+layer.height/2)*scaleY;
          const size = resizePlacement({...layer,x:anchorX-layer.width/2,y:anchorY-layer.height/2},layer.width*scaleX);
          Object.assign(layer,size);
        }
      }
    }
    invalidate();
    render();
  });
}
for(const action of ['fillSheet','fitSheet'])$(action).addEventListener('click',()=>{
  const layer=selected();
  if(sku!=='dtf-sheet'||!layer||busy||decoding)return;
  updatePlacement(layer,frameDtf(layer,action==='fillSheet'));
});
$('showPrintArea').addEventListener('change',()=>renderLayers());
$('fitPrintArea').addEventListener('click',()=>{
  const layer = selected();
  if (!layer || !info().allOver || busy || decoding) return;
  layer.cover = true;
  updatePlacement(layer,resizePlacement(layer,layer.width));
  renderLayers();
});
function changeOrder(direction) {
  if(busy||decoding)return;
  const index=layers().indexOf(selected());
  const destination=index+direction;
  if(index<0||destination<0||destination>=layers().length)return;
  invalidate();
  const [layer]=layers().splice(index,1);
  layers().splice(destination,0,layer);
  renderLayers();
}
$('forward').addEventListener('click',()=>changeOrder(1));
$('backward').addEventListener('click',()=>changeOrder(-1));
$('duplicate').addEventListener('click',()=>{
  const layer=selected();
  if(busy||decoding||!layer||maxLayers(layers()))return;
  const number=1+Math.max(0,...layers().filter(item=>item.file===layer.file).map(item=>item.copyNumber||0));
  const copy={...layer,id:crypto.randomUUID(),url:URL.createObjectURL(layer.file),cover:false,copyNumber:number};
  copy.label=layer.file.name+(number===1?' (copy)':' (copy '+number+')');
  if(copy.width>extent()||copy.height>verticalExtent())Object.assign(copy,resizePlacement(copy,copy.width));
  move(copy,copy.x+extent()*.04,copy.y+extent()*.04);
  layers().splice(layers().indexOf(layer)+1,0,copy);
  current().selected=copy.id;
  invalidate();
  renderLayers();
});
const cropDialog=$('cropDialog');
const cropInputs=[...cropDialog.querySelectorAll('[data-crop-edge]')];
const oppositeEdge={left:'right',right:'left',top:'bottom',bottom:'top'};
let cropDraft, cropLayer;

function renderCrop() {
  for(const input of cropInputs) {
    const edge=input.dataset.cropEdge;
    input.max=95-Math.round(cropDraft[oppositeEdge[edge]]*100);
    input.value=Math.round(cropDraft[edge]*100);
    input.setAttribute('aria-valuetext',input.value+' percent trimmed');
  }
  $('cropBounds').style.inset=['top','right','bottom','left'].map(edge=>cropDraft[edge]*100+'%').join(' ');
}
$('openCrop').addEventListener('click',()=>{
  if(busy||decoding||!selected())return;
  cropLayer=selected();
  cropDraft={...(cropLayer.crop||fullCrop)};
  $('cropImage').src=cropLayer.url;
  cropDialog.returnValue='';
  renderCrop();
  cropDialog.showModal();
});
for(const input of cropInputs)input.addEventListener('input',()=>{
  cropDraft[input.dataset.cropEdge]=Number(input.value)/100;
  renderCrop();
});
$('resetCrop').addEventListener('click',()=>{cropDraft={...fullCrop};renderCrop();});
cropDialog.addEventListener('close',()=>{
  if(cropDialog.open)return;
  $('cropImage').removeAttribute('src');
  cropLayer=null;
});
cropDialog.querySelector('form').addEventListener('submit',event=>{
  event.preventDefault();
  const layer=cropLayer;
  cropDialog.close();
  if(event.submitter?.value!=='apply'||!layer||selected()!==layer)return;
  const previous=cropBox(layer.crop), next=cropBox(cropDraft);
  const sourceWidth=layer.width/previous.width, sourceHeight=layer.height/previous.height;
  const placement={
    cover:layer.cover,crop:cropDraft,
    x:layer.x+(next.x-previous.x)*sourceWidth,
    y:layer.y+(next.y-previous.y)*sourceHeight,
    width:next.width*sourceWidth,
    height:next.height*sourceHeight
  };
  const crop=Object.values(cropDraft).some(Boolean)?cropDraft:undefined;
  updatePlacement(layer,{...resizePlacement(placement,placement.width),crop});
});
$('delete').addEventListener('click',()=>{
  if(busy||decoding)return;
  const index=layers().indexOf(selected());
  if(index<0)return;
  invalidate();
  URL.revokeObjectURL(layers().splice(index,1)[0].url);
  current().selected=layers().at(Math.min(index,layers().length-1))?.id;
  renderLayers();
});
$('removeSheet').addEventListener('click',()=>{if(busy || decoding || current().sheets.length<2 || info().allOver || isRoll())return;invalidate();for(const l of current().sheets.splice(current().current,1)[0].layers)URL.revokeObjectURL(l.url);current().current=Math.min(current().current,current().sheets.length-1);current().selected=layers().at(-1)?.id;render();});
$('artwork').addEventListener('change',async event=>{
  if(busy||decoding)return;
  const target=layers(), selection=current();
  const files=[...event.target.files];event.target.value='';report('');
  decoding=true;renderLayers();
  for(const file of files){
    if(maxLayers(target,selection)){report('This design has reached the artwork limit.');break;}
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024**2){report('Use PNG, JPG, or WebP files up to 20 MB.');continue;}
    const url=URL.createObjectURL(file), img=new Image();img.src=url;
    try{
      await img.decode();
      const unit=extent(), vertical=verticalExtent();
      const fill=selection===state['sublimation-all-over']&&!target.length;
      const ratio=img.naturalHeight/img.naturalWidth;
      const width=fill ? Math.max(unit,vertical/ratio):isRoll()?Math.min(unit,vertical/ratio):Math.min(unit*.68,vertical*.68/ratio),height=width*ratio;
      const nextTop=isRoll()?Math.min(vertical-height,target.reduce((bottom,l)=>Math.max(bottom,l.y+l.height+.15),0)):(vertical-height)/2;
      const layer={ id:crypto.randomUUID(), file,url,cover:fill,x:(unit-width)/2,y:nextTop,width,height };
      target.push(layer);selection.selected=layer.id;invalidate();
    }catch{URL.revokeObjectURL(url);report('One image could not be read.');}
  }
  decoding=false;renderLayers();revealRollLayer(selected());
});
function renderCart(){
  const rows=cart(), cents=cartLineTotals(rows);
  $('cartRows').replaceChildren(...rows.map((row,index)=>{
    const li=node('li');
    const fields=(row.orderOptions||[]).map(x=>x.size+' × '+x.quantity).join(', ');
    const description=row.productId==='sublimation-all-over' ? '1 front-and-back set' : row.productId==='dtf-roll-special'?row.totalQuantity+(row.totalQuantity===1?' special pack':' special packs'):isTransfer(row.productId)?row.totalQuantity+(row.totalQuantity===1?' individual sheet':' individual sheets'):fields||row.totalQuantity+' items';
    li.append(node('strong',row.productName),node('span',description+' · '+money(cents[index])),button('Remove',()=>{if(busy)return;rows.splice(index,1);saveCart(rows);renderCart();}));
    return li;
  }));
  if(!rows.length)$('cartRows').append(node('li','Your cart is empty.'));
  const dtf=rows.filter(row=>row.productId==='dtf-sheet').reduce((sum,row)=>sum+Number(row.totalQuantity),0);
  $('subtotal').textContent='Subtotal '+money(cents.reduce((a,b)=>a+b,0))+(dtf>=3?' · DTF three-sheet savings '+money(dtf*1000-dtfCents(dtf)):'');
  $('cartLink').textContent='Cart ('+rows.reduce((sum,row)=>sum+(Number(row.totalQuantity)||1),0)+')';
  $('checkout').disabled=busy||!rows.length||!enabled;
}
$('add').addEventListener('click',async()=>{
  if($('add').disabled)return;
  const form=new FormData(), sheets=current().sheets.map(sheet=>({layers:sheet.layers.map(({file,x,y,width,height,crop})=>{
    form.append('asset',file);form.append('assetMeta','{}');
    const placement={x,y,width,height,crop};
    return sku==='dtf-sheet'?printWindow(placement):placement;
  })}));
  const total=current().sheets.flatMap(sheet=>sheet.layers).reduce((size,layer)=>size+layer.file.size,0);
  if(total>62*1024**2)return report('This batch is too large. Add fewer sheets at a time. The DTF discount still applies across the cart.');
  submissionToken ||= crypto.randomUUID();
  const styles=current().sheets.flatMap(s=>s.layers.map(l=>l.studio||null));
  const screened=sku==='dtf-sheet'&&styles.some(Boolean);
  form.append('payload',JSON.stringify({
    ...(screened?{studio:{version:1,layers:styles}}:{}),
    sku,sheets,submissionToken,sandbox,
    ...(info().heightInches ? {heightInches:info().heightInches} : {}),
    ...(info().allOver ? {measurements:shirtMeasurements().measurements} : {})
  }));
  form.append('guestToken',guestToken());
  busy=true;renderLayers();renderCart();report('Uploading your artwork…');
  try{
    if(sandbox&&!originIsLocal){
      const {ownerTestAccessToken}=await import('./owner-test-session.js');
      await ownerTestAccessToken(await everydayClient());
    }
    if(screened)await approvePrint(form);
    const response=await fetch(apiBase+'submit-mqd-transfer',{method:'POST',headers:await headers(),body:form,signal:AbortSignal.timeout(90000)});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Upload failed.');
    const rows=cart();
    if(!rows.some(row=>row.orderNumber===data.orderNumber))rows.push({...data,totalQuantity:data.quantity,orderOptions:[],guest:true});
    saveCart(rows);invalidate();report(data.accountLinked ? 'Added to cart and linked to your account.' : 'Added to cart as a guest. Sign in before adding artwork to save future purchases to your account.');
  }catch(error){report(error.name==='TimeoutError'?'The upload timed out. Your artwork is still here. Check your connection and try again.':error.message||'Could not add your artwork.');}
  finally{busy=false;renderLayers();renderCart();}
});
$('checkout').addEventListener('click',async()=>{
  const rows=cart();
  if($('checkout').disabled)return;
  if(rows.some(row=>row.pendingSync||!row.orderNumber||Boolean(row.sandboxTest)!==sandbox)){
    $('cartStatus').textContent='Remove or sync incompatible cart items before continuing.';return;
  }
  const orderNumbers=rows.map(row=>row.orderNumber).sort(),signature=pricingEpoch()+'|'+orderNumbers.join('|');
  const storageKey=originIsLocal?'mqd-transfer-review-checkout':'mqd-checkout-request';
  let previous;try{previous=JSON.parse(localStorage.getItem(storageKey));}catch{}
  const token=previous?.signature===signature?previous.token:crypto.randomUUID();
  localStorage.setItem(storageKey,JSON.stringify({signature,token}));
  busy=true;renderLayers();renderCart();$('cartStatus').textContent='Opening checkout…';
  try{
    const response=await fetch(apiBase+(sandbox?'create-mqd-test-checkout':'create-mqd-guest-checkout'),{method:'POST',headers:{...await headers(),'Content-Type':'application/json'},body:JSON.stringify({orderNumbers,checkoutToken:token,guestToken:guestToken()})});
    const data=await response.json();
    if(!response.ok||!data.url)throw new Error(data.error||'Checkout could not open.');
    location.assign(data.url);
  }catch(error){$('cartStatus').textContent=error.message;}
  finally{busy=false;renderLayers();renderCart();}
});
$('reviewBanner').hidden=!originIsLocal;
const transferAuthMarker = 'mqd-transfer-auth-draft';
async function saveTransferDraft() {
  if (busy || decoding) throw new Error('Wait for the current upload to finish before signing in.');
  const measurements = Object.fromEntries(measurementFields.map(field => [field, $(field).value]));
  const designs = Object.fromEntries(Object.entries(state).map(([id, design]) => [id, {
    current: design.current, selected: design.selected,
    sheets: design.sheets.map(sheet => ({layers:sheet.layers.map(({url,...layer}) => layer)}))
  }]));
  return rememberTransferDraft({sku,measurements,designs}, sessionStorage, transferAuthMarker);
}
if (!originIsLocal) {
  try {
    const callbackId = query.get('mqdTransferDraft');
    if (callbackId) {
      const clean = new URL(location.href);
      clean.searchParams.delete('mqdTransferDraft');
      history.replaceState(null, '', clean.pathname + clean.search + clean.hash);
    }
    const draft = await onceTransferDraft(sessionStorage, transferAuthMarker, /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(callbackId || '') ? callbackId : null);
    if (draft && Object.hasOwn(products,draft.sku)) {
      sku = draft.sku;
      for (const id of Object.keys(products)) {
        if(!draft.designs[id])continue;
        const {current,selected,sheets} = draft.designs[id];
        if(id==='dtf-roll-special'&&(sheets.length!==8||sheets.some(s=>s.layers.some(l=>l.y+l.height>16)))){report('The previous special layout needs to be redesigned as eight separate sheets.');continue;}
        state[id] = {current,selected,sheets:sheets.map(sheet=>({layers:sheet.layers.map(layer=>({...layer,url:URL.createObjectURL(layer.file)}))}))};
      }
      for (const field of measurementFields) $(field).value = draft.measurements[field];
      report('Your transfer artwork was restored.');
    }
  } catch { report('The saved transfer artwork could not be restored. Your cart is still available.'); }
  connectEverydayAccount({saveDraft:saveTransferDraft,status:report,transfer:true,test:sandbox});
}
render();renderCart();
try {
  const response=await fetch(apiBase+'submit-mqd-transfer',{headers:originIsLocal?{}:{apikey:key}});
  enabled=response.ok;
  if(enabled) {
    const catalog=await response.json();
    dtfEnabled=catalog.dtfSheetHeightInches===products['dtf-sheet'].heightInches;
    rollEnabled=catalog.dtfRollSpecial?.inches===13&&catalog.dtfRollSpecial?.heightInches===16&&catalog.dtfRollSpecial?.sheetsPerPack===8&&catalog.dtfRollSpecial?.cents===6000;
    allOverLimits=catalog.allOver;
    if (info().allOver && shirtMeasurements() && !printSize) $('sleeveSpan').dispatchEvent(new Event('input'));
  }
} catch {}
if(!enabled)report('Ordering is currently unavailable. You can still preview your design.');
render();renderCart();
