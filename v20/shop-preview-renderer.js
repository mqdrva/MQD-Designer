import {previewBitmap} from './studio/garment.js';
import {shopPrintZones,garmentLogo} from './print-shop-contract.js';
import { artworkLayers, drawText, loadTextFonts } from './everyday-layers.js';
import { ZONES } from './everyday-contract.js';
export const PRODUCTS = {
  'everyday-tshirt': { name: 'T-shirt', model: 'tshirt' },
  'everyday-long-sleeve': { name: 'Long-sleeve T-shirt', model: 'long-sleeve' },
  'everyday-hoodie': { name: 'Hoodie', model: 'hoodie' },
  'everyday-polo': { name: 'Polo', model: 'polo' },
  'shop-hat': {name:'Hat',model:'hat'},
};
// Display approximations only. Orders identify blanks by manufacturer color name.
export const COLOR_PREVIEW = { White: '#ffffff', Black: '#252525', Navy: '#26364c', Royal: '#2559ac', Red: '#c42a37', 'Sport Grey': '#b6b6b6', Charcoal: '#56565a', 'Dark Heather': '#606065', 'Forest Green': '#284b3b', Forest: '#284b3b', 'Light Blue': '#a8c8df', Sand: '#d2c4ad', Purple: '#563576', Gold: '#efb431' };
export function zoneFor(draft,view){const zones=shopPrintZones(window.MQDPrintShop,draft.product,draft.size);if(!zones[view])throw new Error('This print area is unavailable for this product.');return zones[view];}
export function guideFor(draft, view) {
  const zone = zoneFor(draft, view), sleeve = view === 'left' || view === 'right';
  if(draft.product==='shop-hat')return {x:310,y:330,width:180,height:180,scale:180/zone.width};
  // Wearer's left is on the viewer's right in the front view.
  if (draft.product === 'everyday-polo' && view === 'front') return {x:(zone.placement==='center'?400:483)-zone.width*26/2,y:235,scale:26,width:zone.width*26,height:zone.height*26};
  const calibration = {
    'everyday-tshirt': { bodyY: 180, bodyScale: 18, sleeveY: 225, sleeveScale: 26, sleeveLeftCenter: 425 },
    'everyday-long-sleeve': { bodyY: 210, bodyScale: 18, sleeveY: 270, sleeveScale: 24, sleeveLeftCenter: 440 },
    'everyday-hoodie': { bodyY: 240, bodyScale: 18, sleeveY: 280, sleeveScale: 24, sleeveLeftCenter: 400 },
    'everyday-polo': { bodyY: 200, bodyScale: 18, sleeveY: 235, sleeveScale: 26, sleeveLeftCenter: 415 },
  }[draft.product];
  const scale = sleeve ? calibration.sleeveScale : calibration.bodyScale;
  const center = sleeve ? (view === 'left' ? calibration.sleeveLeftCenter : 800 - calibration.sleeveLeftCenter) : 400;
  return { x: center - zone.width * scale / 2, y: sleeve ? calibration.sleeveY : calibration.bodyY, scale, width: zone.width * scale, height: zone.height * scale };
}
export function photoKey(draft, view) { return `${draft.product}:${draft.color}:${view}`; }
const bitmaps = new WeakMap(), models = new Map();
export async function bitmap(blob) { if (!bitmaps.has(blob)) bitmaps.set(blob, blob.type==='image/svg+xml'? (async()=>{const url=URL.createObjectURL(blob),image=new Image();try{image.src=url;await image.decode();return image;}finally{URL.revokeObjectURL(url);}})():createImageBitmap(blob)); return bitmaps.get(blob); }
async function modelImage(product, view) {
  const url = product==='shop-hat'?'/assets/print-shop/hat-front.svg':`/assets/everyday/models/${PRODUCTS[product].model}-${view}.png`;
  if (!models.has(url)) models.set(url, fetch(url).then(response => { if (!response.ok) throw new Error('Garment image unavailable.'); return response.blob(); }).then(bitmap).catch(error => { models.delete(url); throw error; }));
  return models.get(url);
}
export async function drawPreview(canvas, draft, view, { guides = false, draftLabel = false } = {}) {
  const ctx = canvas.getContext('2d'), customPhoto = draft.photos[photoKey(draft, view)];
  const background = customPhoto ? await bitmap(customPhoto) : await modelImage(draft.product, view);
  const art = draft.artwork[view], artwork = art?.file ? await previewBitmap(art,draft.printMethod,bitmap) : null, box = guideFor(draft, view);
  ctx.clearRect(0, 0, 800, 900); ctx.fillStyle = '#f7f7f7'; ctx.fillRect(0, 0, 800, 900);
  let shading;
  if (customPhoto) {
    const scale = Math.min(800 / background.width, 900 / background.height);
    ctx.drawImage(background, (800 - background.width * scale) / 2, (900 - background.height * scale) / 2, background.width * scale, background.height * scale);
  } else {
    shading = document.createElement('canvas'); shading.width = 800; shading.height = 900;
    const layer = shading.getContext('2d'); layer.fillStyle = COLOR_PREVIEW[draft.color]; layer.fillRect(0, 0, 800, 900);
    layer.globalCompositeOperation = 'multiply'; layer.drawImage(background, 0, 0);
    layer.globalCompositeOperation = 'destination-in'; layer.drawImage(background, 0, 0);
    ctx.save(); ctx.shadowColor = '#00000020'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 10; ctx.drawImage(shading, 0, 0); ctx.restore();
  }
  if (artworkLayers(art).length) {
    await loadTextFonts(art);
    const overlay = document.createElement('canvas'); overlay.width = 800; overlay.height = 900;
    const layer = overlay.getContext('2d');
    for (const item of artworkLayers(art)) {
      const p = item.data.placement, target = { x: box.x + p.x * box.scale, y: box.y + p.y * box.scale, width: p.width * box.scale, height: p.height * box.scale };
      if (item.kind === 'image') {
        if(art.studioImage && art.studio && ['dtf','dtg'].includes(draft.printMethod)){
          const left=Math.max(target.x,box.x),top=Math.max(target.y,box.y);
          layer.drawImage(artwork,left,top,Math.min(target.x+target.width,box.x+box.width)-left,Math.min(target.y+target.height,box.y+box.height)-top);
        }else layer.drawImage(artwork, target.x, target.y, target.width, target.height);
      }
      else drawText(layer, item.data, target);
    }
    if (!customPhoto) {
      const mask = document.createElement('canvas'); mask.width = 800; mask.height = 900; mask.getContext('2d').drawImage(overlay, 0, 0);
      layer.globalCompositeOperation = 'multiply'; layer.drawImage(background, 0, 0);
      layer.globalCompositeOperation = 'destination-in'; layer.drawImage(mask, 0, 0);
      layer.drawImage(background, 0, 0);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.width, box.height); ctx.clip(); ctx.drawImage(overlay, 0, 0); ctx.restore();
  }
  const preset=garmentLogo(window.MQDPrintShop,draft.product);
  if(view==='front'&&preset.mode==='fixed'){
    const logo=await bitmap(await(await fetch(window.MQDPrintShop.garmentLogo)).blob()),w=preset.width*box.scale,h=preset.height*box.scale,scale=Math.min(w/logo.width,h/logo.height);
    ctx.drawImage(logo,box.x+(box.width-logo.width*scale)/2,box.y+preset.top*box.scale+(h-logo.height*scale)/2,logo.width*scale,logo.height*scale);
  }
  if (guides) {
    ctx.save(); ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.strokeStyle = '#b94b00'; ctx.lineWidth = 2; ctx.strokeRect(box.x, box.y, box.width, box.height); ctx.restore();
  }
  if (draftLabel) { ctx.fillStyle = '#555'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DEVELOPMENT PREVIEW — blank fit and print placement require approval', 400, 875); }
}
