import {openStudio,refreshEffect} from '../v20/studio/studio.js';
import {
  HAT_LOGO_BOX, estimatePlacedStitches, fitEmbroideryFile, isEmbroideredFinish, isHatQuantity, matchesEmbroideryPlacement,
  placedHatArtwork, prepareArtwork, priceEmbroidery, pricePrintedHat, readEmbroideryDesign, validCalculatorSettings,
} from './embroidery-calculator.js';
import {EMBROIDERY_IMAGE_TYPES, EMBROIDERY_MAX_ARTWORK_BYTES, HAT_CROWN_CENTER_Y, HAT_PREVIEW_PANEL_INCHES} from './embroidery-estimate.js';
import {embroideryArtwork} from './embroidery-texture.js';
import {drawFlatGarment} from '../v20/flat-mockup.js?v=hat-launch1';
import {drawPrintedPatch, makePrintedPatch, makePrintEdge, rectanglePatchLayout} from './visual-patch.js?v=patch-fit1';
import {richardsonColors} from './richardson-112.js';
import {garmentPrice} from '../v20/promotion-pricing.js?v=20261121-black-friday';

const $ = id => document.getElementById(id);
const mockup = $('mockup');
const flatHat = makeCanvas(800, 900);
const flatPanels = new Map();
const colors = [...$('colors').querySelectorAll('button')];

const sublimation = $('hat-sublimation');
sublimation.textContent = 'Full Sublimation · ' + new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'}).format(garmentPrice('hat'));
const hatStyles = [...$('hat-styles').querySelectorAll('button')];
const finishes = [...$('finishes').querySelectorAll('button')];
const angles = [...$('angles').querySelectorAll('button')];
const patchPrints = [...$('patch-prints').querySelectorAll('button')];
const patchBackgrounds = [...$('patch-backgrounds').querySelectorAll('button')];
const patchShapes = [...$('patch-shapes').querySelectorAll('button')];
const machineInput = $('machine-input');
const machineStatus = $('machine-status');
const machineHint = machineStatus.textContent;
const machineExtensions = new Set(machineInput.accept.split(','));
const maxMachineBytes = 6 * 1024 * 1024;
const state = {
  color: colors[0].dataset.color, style: 'standard', mode: 'flat', scale: 1, angle: 0, detail: false,
  artRevision: 0, showGuide: true, patchBackground: 'black', patchPrint: 'flat', patchShape: 'logo', richardsonColor: richardsonColors[0],
};
let artwork, sourceArtworkFile, view, frameId, selectionId = 0;
let machineFile, machineRevision = 0;
let pricing, lastEstimate, lastQuoteKey, estimateSnapshot;
const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const money = cents => currency.format(cents / 100);
const priceRange = range => range[0] === range[1] ? money(range[0]) : range.map(money).join('–');

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Both the sample and a customer upload use the same placement and stitch
// pipeline. Only user-selected files can be included in quote requests.
function artworkPixels(image) {
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = makeCanvas(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function updateArtwork(pixels, keepMachineFile = false) {
  state.artRevision++;
  if (!keepMachineFile) clearMachineFile();
  const art = prepareArtwork(pixels, 'exclude');
  const status = $('art-status');
  status.textContent = status.dataset.filename;
  artwork = null;
  if (art.backgroundUnclear) {
    status.textContent += ' · Background needs review. Try a transparent PNG or send this file for review.';
  } else if (!(art.artWidth > 0 && art.artHeight > 0)) {
    status.textContent += ' · No visible logo was found. Try a transparent PNG or send this file for review.';
  } else {
    if (art.possibleBackground) status.textContent += ' · Solid background removed';
    const image = makeCanvas(art.width, art.height);
    image.getContext('2d').putImageData(new ImageData(art.data, art.width, art.height), 0, 0);
    artwork = {
      art,
      image,
      threads: embroideryArtwork(image)
    };
  }
  draw();
}

async function useSample() {
  const id = ++selectionId;
  sourceArtworkFile = undefined;
  $('upload').value = '';
  clearMachineFile();
  const revision = machineRevision;
  const status = $('art-status');
  status.textContent = 'Loading MQD logo…';
  const logo = $('mqd-logo');
  try {
    if (!logo.complete || !logo.naturalWidth) await logo.decode();
    if (id !== selectionId || revision !== machineRevision) return;
    const pixels = artworkPixels(logo);
    status.dataset.filename = 'MQD sample logo · PNG, JPG, or WebP up to 8 MB';
    if (Math.abs(state.angle) > 65) setAngle(0);
    updateArtwork(pixels, true);
  } catch {
    if (id !== selectionId || revision !== machineRevision) return;
    artwork = null;
    state.artRevision++;
    status.textContent = 'MQD logo could not load. Try again or upload your own logo.';
    draw();
  }
}

function logoPlacement() {
  const logo = placedHatArtwork(artwork?.art, state.scale);
  return logo && state.mode === 'patch' && state.patchShape === 'rectangle' ?
    rectanglePatchLayout(logo, HAT_LOGO_BOX, state.scale) : logo;
}
const inchesText = ({width, height}) => `${Number(width.toFixed(2))}″ × ${Number(height.toFixed(2))}″`;

let screened=null,decoded=null
function hatOptions(){
  const {width,height}=logoPlacement(),{left,top,artWidth,artHeight,width:w,height:h}=artwork.art
  const rich=state.style==='richardson'
  return {box:{x:0,y:0,width,height},method:'dtf',
    shirt:rich?state.richardsonColor.front:state.color, shirtName:rich?state.richardsonColor.name:$('color-name').textContent,
    crop:{left:left/w,top:top/h,right:Math.max(0,1-(left+artWidth)/w),bottom:Math.max(0,1-(top+artHeight)/h)}}
}
function updateStudio(){
  if(screened?.file!==sourceArtworkFile){screened={file:sourceArtworkFile,hat:true};decoded=null}
  const button=$('openStudio')
  if(!button)return
  button.hidden=state.mode!=='dtf'||!sourceArtworkFile||!artwork||!logoPlacement()
  if(button.hidden)return
  const options=hatOptions()
  button.textContent=screened.studio?'Edit halftone':'Halftone'
  const report=msg=>{$('art-status').textContent=msg}
  const refresh=()=>{
    if(!screened.studioImage){decoded=null;state.artRevision++;draw();return}
    const img=new Image();img.src=screened.studioImage
    img.onload=()=>{if(screened.studioImage===img.src){decoded=img;state.artRevision++;draw()}}
  }
  refreshEffect(screened,options,refresh,report)
  button.onclick=()=>openStudio({art:screened,...options,refresh}).catch(e=>report(e.message))
}
function paintArtwork(ctx, width, height, logo) {
  const {art, image, threads} = artwork;
  const pixelsPerInch = width / HAT_PREVIEW_PANEL_INCHES;
  const logoWidth = logo.width * pixelsPerInch, logoHeight = logo.height * pixelsPerInch;
  const x = (width - logoWidth) / 2, y = height * HAT_CROWN_CENTER_Y - logoHeight / 2;
  if (state.mode === 'patch') {
    const raised = state.patchPrint === 'raised';
    if (artwork.patch?.shape !== state.patchShape) artwork.patch = makePrintedPatch(art, state.patchShape, HAT_LOGO_BOX);
    if (raised) artwork.edge ??= makePrintEdge(art);
    const rectangle = logo.backing && {width:logo.backing.width * pixelsPerInch, height:logo.backing.height * pixelsPerInch};
    drawPrintedPatch(ctx, artwork, {x, y, width: logoWidth, height: logoHeight}, {
      background: state.patchBackground, depth: pixelsPerInch * .058, raised, rectangle
    });
    return;
  }

  if(state.mode==='dtf' && screened?.studio && decoded){ctx.drawImage(decoded,x,y,logoWidth,logoHeight);return}
  const source = state.mode === 'dtf' ? image : threads?.texture(state.mode) || image;
  const sx = source.width / art.width, sy = source.height / art.height;
  ctx.save();
  if (isEmbroideredFinish(state.mode)) {
    const raised = state.mode === 'puff';
    ctx.shadowColor = raised ? 'rgba(0, 0, 0, .58)' : 'rgba(0, 0, 0, .28)';
    ctx.shadowOffsetY = width * (raised ? .0035 : .0010);
    ctx.shadowBlur = width * (raised ? .0045 : .0020);
  }
  ctx.drawImage(source, art.left * sx, art.top * sy, art.artWidth * sx, art.artHeight * sy,
    x, y, logoWidth, logoHeight);
  ctx.restore();
}

function drawLogo(ctx, width, height, showGuide) {
  const logo = logoPlacement();
  if (logo) paintArtwork(ctx, width, height, logo);
  if (!showGuide) return;
  const pixelsPerInch = width / HAT_PREVIEW_PANEL_INCHES;
  const boxWidth = HAT_LOGO_BOX.width * pixelsPerInch;
  const boxHeight = HAT_LOGO_BOX.height * pixelsPerInch;
  ctx.save();
  ctx.setLineDash([width / 90, width / 130]);
  ctx.lineWidth = width / 320;
  ctx.strokeStyle = '#fff';
  ctx.shadowColor = '#171820';
  ctx.shadowBlur = width / 170;
  ctx.strokeRect((width - boxWidth) / 2, height * HAT_CROWN_CENTER_Y - boxHeight / 2, boxWidth, boxHeight);
  ctx.restore();
}

function drawFlat(showGuide) {
  drawFlatGarment(flatHat, 'hat', 'Front', (zone, aspect) => {
    const panel = flatPanels.get(zone) ?? makeCanvas(650, Math.round(650 / aspect));
    flatPanels.set(zone, panel);
    const ctx = panel.getContext('2d');
    ctx.fillStyle = state.style === 'richardson' ? state.richardsonColor.front : state.color;
    ctx.fillRect(0, 0, panel.width, panel.height);
    if (zone === 'Front Panel') drawLogo(ctx, panel.width, panel.height, showGuide);
    return panel;
  });
  const ctx = mockup.getContext('2d');
  ctx.clearRect(0, 0, mockup.width, mockup.height);
  if (state.detail) {
    ctx.drawImage(flatHat, 261, 320, 278, 185, 0, 0, mockup.width, mockup.height);
  } else {
    ctx.drawImage(flatHat, 110, 205, 580, 430, 51, 0, 618, 458);
  }
}

function matchingMachineCount() {
  if (machineFile?.mode !== state.mode) return null;
  const placement = sourceArtworkFile ? logoPlacement() : machineFile.design;
  return matchesEmbroideryPlacement(machineFile.design, placement) ? machineFile.design.stitches : null;
}

function clearMachineFile() {
  machineRevision++;
  machineFile = undefined;
  machineInput.value = '';
  machineStatus.textContent = machineHint;
  $('machine-remove').hidden = true;
  $('use-file-size').hidden = true;
}

function showQuote(unit, total, note, digitizing, source, quantity, quote) {
  estimateSnapshot = quote?.total ? {source, each:quote.each, total:quote.total, digitizing} : null;
  $('unit-price').textContent = unit;
  $('digitizing-price').textContent = money(digitizing);
  $('digitizing-label').textContent = !isEmbroideredFinish(state.mode) ? 'No digitizing needed' :
    source === 'machine' ? 'Waived pending file approval' : 'One-time artwork setup';
  $('quote-total').textContent = total;
  $('quote-note').textContent = note;
  $('mobile-quote-total').textContent = total;
  const [standard, bulk] = pricing.prices;
  const savings = standard.baseCents - bulk.baseCents;
  const hint = $('quantity-discount');
  hint.hidden = savings <= 0;
  if (savings <= 0) return;
  if (quantity === bulk.min - 1 && quote?.each) {
    const next = quote.each.map(price => Math.max(price - savings, 0) * bulk.min + digitizing);
    hint.textContent = `Add one more hat for bulk pricing. Estimated total for ${bulk.min}: ${priceRange(next)}.`;
  } else {
    hint.textContent = `Save ${money(savings)} per hat on orders of ${bulk.min} or more.`;
  }
}

function updateQuote() {
  if (!pricing) return;
  const quantity = $('quantity').valueAsNumber;
  const estimateKey = [state.artRevision, state.scale, state.mode].join('/');
  const quoteKey = [estimateKey, quantity, machineRevision, state.style, state.patchPrint].join('/');
  if (quoteKey === lastQuoteKey) return;
  lastQuoteKey = quoteKey;
  const embroidery = isEmbroideredFinish(state.mode);
  const actual = matchingMachineCount();
  const setup = embroidery && !actual ? pricing.digitizingCents : 0;
  if (!isHatQuantity(quantity)) {
    showQuote('—', 'Check quantity', 'Enter a whole quantity from 1 to 9,999.', setup, null, quantity);
    return;
  }
  if (!embroidery) {
    const quote = pricePrintedHat({quantity, finish:state.mode, style:state.style, patchPrint:state.patchPrint}, pricing);
    showQuote(priceRange(quote.each), priceRange(quote.total),
      'Final price confirmed after artwork review. Tax and shipping are separate.', 0, 'fixed', quantity, quote);
    return;
  }
  const logo = logoPlacement();
  if (!logo && !actual) {
    const review = sourceArtworkFile || machineFile;
    const note = review ? 'Upload a logo image or send the artwork for review.' : 'Upload a logo to get an estimate.';
    showQuote('—', review ? 'Review required' : 'Add a logo', note, setup, null, quantity);
    return;
  }
  if (!actual && estimateKey !== lastEstimate?.key) {
    const estimate = estimatePlacedStitches(artwork.art, logo.width, logo.height, state.mode, pricing);
    lastEstimate = {key: estimateKey, estimate};
  }
  const estimate = lastEstimate?.estimate;
  const quote = priceEmbroidery({
    quantity, finish: state.mode, style: state.style, estimate, approvedActual: actual, needsDigitizing: !actual, allowIndicative: true,
  }, pricing);
  const minimumUnit = quote.tier.baseCents + quote.upgrade + quote.puff;
  const minimumTotal = minimumUnit * quantity + quote.digitizing;
  const unit = quote.each ? priceRange(quote.each) : 'From ' + money(minimumUnit);
  const total = quote.total ? priceRange(quote.total) :
    !quote.each && Number.isSafeInteger(minimumTotal) ? 'From ' + money(minimumTotal) : 'Request a quote';
  let note = 'Final price confirmed after artwork review. Tax and shipping are separate.';
  if (actual) note = 'Price uses your ' + machineFile.format + ' file. We’ll confirm it matches your logo and finish. Tax and shipping are separate.';
  else if (!quote.each || estimate?.status === 'review') {
    note = 'Preliminary price. We’ll confirm what can be stitched after reviewing your artwork. Tax and shipping are separate.';
  }
  showQuote(unit, total, note, quote.digitizing, actual ? 'machine' : 'image', quantity, quote);
}

function renderHat(viewState) {
  if (view) view.draw(viewState, drawLogo);
  else drawFlat(viewState.showGuide);
}

function draw() {
  if (frameId) return;
  frameId = requestAnimationFrame(() => {
    frameId = 0;
    updateStudio();
    renderHat(state);
    const logo = logoPlacement() ?? (!sourceArtworkFile && matchingMachineCount() ? machineFile.design : null);
    const sizeText = logo ? inchesText(logo.backing ?? logo) : Math.round(state.scale * 100) + '%';
    $('size-label').textContent = logo?.backing ? 'Patch size' : 'Logo size';
    $('size-value').textContent = sizeText;
    $('size').setAttribute('aria-valuetext', sizeText);
    $('size').disabled = Boolean(machineFile?.design && !sourceArtworkFile);
    $('mobile-quote-label').textContent = sourceArtworkFile || matchingMachineCount() ? 'Estimated total' : 'Sample estimate';
    $('mobile-request-quote').textContent = sourceArtworkFile ? 'Request My Quote' : 'Upload logo';
    updateQuote();
  });
}

for (const swatch of colors) {
  swatch.addEventListener('click', () => {
    state.color = swatch.dataset.color;
    $('color-name').textContent = swatch.getAttribute('aria-label');
    for (const button of colors) button.setAttribute('aria-pressed', String(button === swatch));
    draw();
  });
}

function setFinish(mode) {
  state.mode = mode;
  $('machine-file').hidden = !isEmbroideredFinish(mode);
  $('patch-options').hidden = mode !== 'patch';
  $('stitch-detail').textContent = mode === 'patch' ? 'Patch close-up' : mode === 'dtf' ? 'Print close-up' : 'Stitch close-up';
  updateMachineStatus();
  for (const option of finishes) option.setAttribute('aria-pressed', String(option.dataset.mode === mode));
  draw();
}

for (const button of finishes) button.addEventListener('click', () => setFinish(button.dataset.mode));

function selectOption(buttons, option, valueKey) {
  state[option] = valueKey;
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.value === valueKey));
  draw();
}
for (const button of hatStyles) {
  button.addEventListener('click', () => {
    const richardson = button.dataset.value === 'richardson';
    $('standard-colors').hidden = richardson;
    $('richardson-colors').hidden = !richardson;
    selectOption(hatStyles, 'style', button.dataset.value);
    sublimation.hidden = state.style !== 'standard';
  });
}
const catalogButtons = richardsonColors.map((colorway, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', String(index === 0));
  const image = document.createElement('img');
  image.alt = '';
  image.loading = 'lazy';
  image.referrerPolicy = 'no-referrer';
  image.src = colorway.image;
  button.append(image, colorway.name);
  button.addEventListener('click', () => {
    state.richardsonColor = colorway;
    for (const option of catalogButtons) option.setAttribute('aria-pressed', String(option === button));
    draw();
  });
  return button;
});
$('richardson-options').replaceChildren(...catalogButtons);
for (const button of patchPrints) {
  button.addEventListener('click', () => selectOption(patchPrints, 'patchPrint', button.dataset.value));
}
for (const button of patchBackgrounds) {
  button.addEventListener('click', () => selectOption(patchBackgrounds, 'patchBackground', button.dataset.value));
}
for (const button of patchShapes) {
  button.addEventListener('click', () => selectOption(patchShapes, 'patchShape', button.dataset.value));
}

function setAngle(angle) {
  state.angle = angle;
  for (const option of angles) option.setAttribute('aria-pressed', String(Number(option.dataset.angle) === angle));
  draw();
}

for (const button of angles) button.addEventListener('click', () => setAngle(Number(button.dataset.angle)));
$('stitch-detail').addEventListener('click', event => {
  state.detail = !state.detail;
  if (state.detail && Math.abs(state.angle)>65) setAngle(0);
  event.currentTarget.setAttribute('aria-pressed', String(state.detail));
  draw();
});
function setSize(scale) {
  state.scale = scale;
  $('size').value = String(Math.round(scale * 100));
  updateMachineStatus();
  draw();
}

$('size').addEventListener('input', event => setSize(event.target.valueAsNumber / 100));

function setGuide(show) {
  state.showGuide = show;
  $('size-guide').setAttribute('aria-pressed', String(show));
  draw();
}

$('size-guide').addEventListener('click', () => setGuide(!state.showGuide));
$('mobile-request-quote').addEventListener('click', () => {
  if (!sourceArtworkFile) {
    $('upload').click();
    return;
  }
  const heading = $('request-heading');
  heading.focus({preventScroll: true});
  heading.scrollIntoView({block:'start'});
});

if ('IntersectionObserver' in window) {
  const quotePanel = $('hat-request').closest('.request-panel');
  const mobileBar = $('mobile-request-quote').closest('.mobile-quote-bar');
  const observer = new IntersectionObserver(([entry]) => {
    mobileBar.classList.toggle('quote-form-in-view', entry.isIntersecting);
  }, {rootMargin:'0px 0px -72px 0px'});
  observer.observe(quotePanel);
}

function updateMachineStatus() {
  if (!machineFile) return;
  const {file, mode, design} = machineFile;
  $('use-file-size').hidden = mode !== state.mode || matchingMachineCount() || !fitEmbroideryFile(artwork?.art, design);
  if (mode !== state.mode) {
    machineStatus.textContent = file.name + ' was selected for a different finish. Choose a file for this finish.';
  } else if (matchingMachineCount()) {
    machineStatus.textContent = sourceArtworkFile ?
      file.name + ' fits the selected size. Digitizing is waived pending file review.' :
      file.name + ' measures ' + inchesText(design) + '. Upload a logo image for the hat preview and quote request.';
  } else if (design) {
    machineStatus.textContent = file.name + ' measures ' + inchesText(design) +
      '. Adjust the logo size or send the file for review.';
  } else {
    machineStatus.textContent = file.name + ' will be checked for a digitizing waiver during quote review.';
  }
}

$('use-file-size').addEventListener('click', () => {
  const scale = fitEmbroideryFile(artwork?.art, machineFile?.design);
  if (scale) setSize(scale);
});

$('machine-toggle').addEventListener('click', event => {
  const panel = $('machine-options');
  panel.hidden = !panel.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) machineInput.focus();
});
$('machine-remove').addEventListener('click', () => {
  if (!sourceArtworkFile && !artwork) useSample();
  else clearMachineFile();
  machineInput.focus();
  draw();
});
machineInput.addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  const extension = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
  const {mode} = state;
  clearMachineFile();
  const revision = machineRevision;
  if (!isEmbroideredFinish(mode) || !file.size || file.size > maxMachineBytes || !machineExtensions.has(extension)) {
    machineStatus.textContent = 'Choose a DST, PES, EXP, JEF, VP3, or EMB file up to 6 MB for your logo.';
    draw();
    return;
  }
  machineStatus.textContent = 'Checking file…';
  draw();
  try {
    const ext = extension.slice(1);
    const design = ['dst', 'pes'].includes(ext) ? readEmbroideryDesign(new Uint8Array(await file.arrayBuffer()), ext) : null;
    if (revision !== machineRevision) return;
    machineFile = {file, mode, design, format:ext.toUpperCase()};
    if (!sourceArtworkFile && design) {
      artwork = null;
      state.artRevision++;
    }
    $('machine-remove').hidden = false;
    const fittedSize = mode === state.mode && state.scale === 1 ? fitEmbroideryFile(artwork?.art, design) : null;
    if (fittedSize && !matchingMachineCount()) setSize(fittedSize);
    else updateMachineStatus();
  } catch {
    if (revision === machineRevision) machineStatus.textContent = 'This file’s stitches couldn’t be read. Choose a valid DST or PES file.';
  } finally {
    if (revision === machineRevision) {
      machineRevision++;
      draw();
    }
  }
});
$('quantity').addEventListener('input', draw);
$('sample').addEventListener('click', useSample);
$('upload').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  const pendingMachineFile = sourceArtworkFile ? null : machineFile;
  sourceArtworkFile = undefined;
  draw();
  const id = ++selectionId;
  event.target.value = '';
  const status = $('art-status');
  if (!EMBROIDERY_IMAGE_TYPES.includes(file.type) || !file.size || file.size > EMBROIDERY_MAX_ARTWORK_BYTES) {
    status.textContent = 'Choose a PNG, JPG, or WebP file up to 8 MB.';
    return;
  }
  status.textContent = 'Preparing logo…';
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (id !== selectionId) return;
    const pixels = artworkPixels(image);
    sourceArtworkFile = file;
    $('art-status').dataset.filename = file.name;
    setGuide(false);
    const keepFile = Boolean(pendingMachineFile && pendingMachineFile === machineFile);
    updateArtwork(pixels, keepFile);
    if (keepFile) {
      const fittedSize = state.scale === 1 ? fitEmbroideryFile(artwork?.art, machineFile.design) : null;
      if (fittedSize && !matchingMachineCount()) setSize(fittedSize);
      else updateMachineStatus();
    }
  } catch {
    if (id === selectionId) status.textContent = 'This image could not be opened. Choose a different logo file.';
  } finally {
    URL.revokeObjectURL(url);
  }
});

export function hatRequestDesign() {
  if (!sourceArtworkFile) throw new Error('Upload your own logo before sending a request.');
  const quantity = $('quantity').valueAsNumber;
  if (!isHatQuantity(quantity)) {
    throw new Error('Enter a whole quantity between 1 and 9,999.');
  }
  updateQuote();
  const placement = logoPlacement();
  return {
    artwork:sourceArtworkFile,
    machine:machineFile?.mode === state.mode ? machineFile.file : null,
    design:{
      ...(state.mode==='dtf'&&screened?.studio&&placement?{studio:{
        style:{...screened.studio,shirt:hatOptions().shirt},placement:hatOptions().box,crop:hatOptions().crop}}:{}),
      style:state.style, finish:state.mode, quantity, size:Math.round(state.scale * 100),
      color:state.style === 'richardson' ? state.richardsonColor.name : $('color-name').textContent,
      patchPrint:state.patchPrint, patchBackground:state.patchBackground,
      ...(state.mode === 'patch' ? {patchShape:state.patchShape} : {}),
      dimensions:placement && {width:placement.width, height:placement.height}, estimate:estimateSnapshot,
    },
  };
}

export async function captureHatPreview() {
  if (!artwork) return null;
  try {
    // Keep the artwork in the quote even after turning to inspect the mesh back.
    renderHat({...state, angle:Math.abs(state.angle)>65?0:state.angle, showGuide:false});
    const canvas = view?.canvas ?? mockup;
    const scale = Math.min(1, 720 / Math.max(canvas.width, canvas.height));
    const copy = makeCanvas(Math.max(1, Math.round(canvas.width * scale)), Math.max(1, Math.round(canvas.height * scale)));
    const context = copy.getContext('2d');
    context.fillStyle = '#f4f3ef';
    context.fillRect(0, 0, copy.width, copy.height);
    context.drawImage(canvas, 0, 0, copy.width, copy.height);
    return await new Promise(resolve => copy.toBlob(resolve, 'image/jpeg', .86));
  } catch {
    return null;
  } finally {
    draw();
  }
}

useSample();
fetch(new URL('./settings.json', import.meta.url))
  .then(response => {
    if (!response.ok) throw new Error('Pricing is unavailable');
    return response.json();
  })
  .then(settings => {
    if (!validCalculatorSettings(settings) || !settings.printCents) throw new Error('Pricing is unavailable');
    pricing = settings;
    if (pricing.richardsonCents) $('richardson-upgrade').textContent = ' (+' + money(pricing.richardsonCents) + ')';
    draw();
  })
  .catch(() => {
    $('unit-price').textContent = '—';
    $('quote-total').textContent = 'Unavailable';
    $('mobile-quote-total').textContent = 'Unavailable';
    $('quote-note').textContent = 'Pricing is temporarily unavailable.';
  });
const load3dButton = $('load-3d');
load3dButton.addEventListener('click', async () => {
  load3dButton.disabled = true;
  $('view-status').textContent = 'Loading 3D hat…';
  try {
    const {loadHatView} = await import('./visual-hat.js?v=fitted-cap-1');
    view = await loadHatView($('stage'), {setAngle, getAngle: () => state.angle, draw});
    mockup.hidden = true;
    load3dButton.hidden = true;
    $('angles').hidden = false;
    $('view-status').textContent = 'Drag to turn the hat';
    draw();
  } catch (error) {
    console.warn('3D cap unavailable', error.message);
    $('view-status').textContent = 'Front preview · 3D unavailable';
    load3dButton.disabled = false;
    load3dButton.textContent = 'Retry 3D';
  }
});
