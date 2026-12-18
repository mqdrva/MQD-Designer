import {previewBitmap} from './studio/garment.js';
import { artworkLayers, drawText, loadTextFonts } from './everyday-layers.js';
import { zoneFor } from './everyday-contract.js?v=20261216-placement';
export { zoneFor };
export const PRODUCTS = {
  'everyday-tshirt': { name: 'Cotton T-shirt', model: 'tshirt' },
  'everyday-long-sleeve': { name: 'Cotton long sleeve', model: 'long-sleeve' },
  'everyday-hoodie': { name: 'Hoodie', model: 'hoodie' },
  'everyday-polo': { name: 'Polo', model: 'polo' },
};
// Display approximations only. Orders identify blanks by manufacturer color name.
export const COLOR_PREVIEW = { White: '#ffffff', Black: '#252525', Navy: '#26364c', Royal: '#2559ac', Red: '#c42a37', 'Sport Grey': '#b6b6b6', Charcoal: '#56565a', 'Dark Heather': '#606065', 'Forest Green': '#284b3b', Forest: '#284b3b', 'Light Blue': '#a8c8df', Sand: '#d2c4ad', Purple: '#563576', Gold: '#efb431' };
export function guideFor(draft, view) {
  const zone = zoneFor(draft, view), sleeve = view === 'left' || view === 'right';
  // Wearer's left is on the viewer's right in the front view.
  if (draft.product === 'everyday-polo' && view === 'front') return { x: 444, y: 235, scale: 26, width: 78, height: 78 };
  const calibration = {
    'everyday-tshirt': { bodyY: 180, bodyScale: 18, sleeveY: 225, sleeveScale: 26, sleeveLeftCenter: 425 },
    'everyday-long-sleeve': { bodyY: 210, bodyScale: 18, sleeveY: 270, sleeveScale: 24, sleeveLeftCenter: 440 },
    'everyday-hoodie': { bodyY: view === 'front' ? 210 : 240, bodyScale: 18, sleeveY: 280, sleeveScale: 24, sleeveLeftCenter: 400 },
    'everyday-polo': { bodyY: 200, bodyScale: 18, sleeveY: 235, sleeveScale: 26, sleeveLeftCenter: 415 },
  }[draft.product];
  const scale = sleeve ? calibration.sleeveScale : calibration.bodyScale;
  const center = sleeve ? (view === 'left' ? calibration.sleeveLeftCenter : 800 - calibration.sleeveLeftCenter) : 400;
  return { x: center - zone.width * scale / 2, y: sleeve ? calibration.sleeveY : calibration.bodyY, scale, width: zone.width * scale, height: zone.height * scale };
}
export function photoKey(draft, view) { return `${draft.product}:${draft.color}:${view}`; }
const bitmaps = new WeakMap(), models = new Map();
export async function bitmap(blob) { if (!bitmaps.has(blob)) bitmaps.set(blob, createImageBitmap(blob)); return bitmaps.get(blob); }
async function modelImage(product, view) {
  const url = `/assets/everyday/models/${PRODUCTS[product].model}-${view}.png`;
  if (!models.has(url)) models.set(url, fetch(url).then(response => { if (!response.ok) throw new Error('Garment image unavailable.'); return response.blob(); }).then(bitmap).catch(error => { models.delete(url); throw error; }));
  return models.get(url);
}
function surface(cache, key) {
  if (!cache[key]) {
    const layer = document.createElement('canvas');
    layer.width = 800; layer.height = 900;
    cache[key] = layer;
  }
  return cache[key];
}

// The interactive editor owns one scratch set. PNGs and checkout get isolated surfaces.
export async function drawPreview(canvas, draft, view, { guides = false, draftLabel = false, cache = {}, current = () => true } = {}) {
  const ctx = canvas.getContext('2d'), customPhoto = draft.photos[photoKey(draft, view)];
  const art = draft.artwork[view], items = artworkLayers(art), box = guideFor(draft, view);
  const [background, artwork] = await Promise.all([
    customPhoto ? bitmap(customPhoto) : modelImage(draft.product, view),
    art?.file ? previewBitmap(art,draft.printMethod,bitmap) : null,
    art?.texts?.length ? loadTextFonts(art) : null
  ]);
  // Do not touch shared surfaces until all asynchronous loads have finished.
  if (!current()) return;
  const base = surface(cache, 'base');
  if (cache.background !== background || cache.color !== draft.color) {
    const garment = base.getContext('2d');
    garment.fillStyle = '#f7f7f7'; garment.fillRect(0, 0, 800, 900);
    if (customPhoto) {
      const scale = Math.min(800 / background.width, 900 / background.height);
      garment.drawImage(background, (800 - background.width * scale) / 2, (900 - background.height * scale) / 2, background.width * scale, background.height * scale);
    } else {
      const shading = surface(cache, 'mask'), layer = shading.getContext('2d');
      layer.save();
      layer.fillStyle = COLOR_PREVIEW[draft.color]; layer.fillRect(0, 0, 800, 900);
      layer.globalCompositeOperation = 'multiply'; layer.drawImage(background, 0, 0);
      layer.globalCompositeOperation = 'destination-in'; layer.drawImage(background, 0, 0);
      layer.restore();
      garment.save(); garment.shadowColor = '#00000020'; garment.shadowBlur = 16; garment.shadowOffsetY = 10; garment.drawImage(shading, 0, 0); garment.restore();
    }
    cache.background = background; cache.color = draft.color;
  }
  ctx.drawImage(base, 0, 0);
  if (items.length) {
    const overlay = surface(cache, 'overlay'), layer = overlay.getContext('2d');
    layer.clearRect(0, 0, 800, 900);
    for (const item of items) {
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
      const mask = surface(cache, 'mask'), alpha = mask.getContext('2d');
      alpha.clearRect(0, 0, 800, 900); alpha.drawImage(overlay, 0, 0);
      layer.save();
      layer.globalCompositeOperation = 'multiply'; layer.drawImage(background, 0, 0);
      layer.globalCompositeOperation = 'destination-in'; layer.drawImage(mask, 0, 0);
      layer.drawImage(background, 0, 0);
      layer.restore();
    }
    ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.width, box.height); ctx.clip(); ctx.drawImage(overlay, 0, 0); ctx.restore();
  }
  if (guides) {
    ctx.save(); ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.strokeStyle = '#b94b00'; ctx.lineWidth = 2; ctx.strokeRect(box.x, box.y, box.width, box.height); ctx.restore();
  }
  if (draftLabel) { ctx.fillStyle = '#555'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DEVELOPMENT PREVIEW — blank fit and print placement require approval', 400, 875); }
}
