import {maxZoneLayers} from './layer-capacity.js';
import {logoFitScale,isEditableTemplateLayer,isEmptyTemplateLogo} from './template-contract.js';
import {applyGarmentMappings} from './garment-mapping-catalog.js';
// @mapping-begin imports
import {renderDrawstrings,paintDrawstrings} from './drawstrings.js';
import {teamLogoImage,teamRenderZone} from './team-brand-render.js';
import {partitionTshirtBodyTriangle,tshirtSleeveArtworkBounds} from './tshirt-armhole-seams.js?v=2';
import {finishTshirtPreview,mapFrontShoulders} from './tshirt-finish.js?v=2';
import {tshirtBodyPlacementFrame,matchTshirtDuplicatePlacement} from './tshirt-duplicate-placement.js';
import {tshirtSeamFrame,renderTshirtSeamMirror} from './tshirt-seam-mirror.js';
import {createTshirtNeckInterior} from './tshirt-neck-interior.js?armhole=v2';
import {createTshirtCollarFrame} from './tshirt-collar-frame.js';
import {loadTshirtSurfaceUv,applyTshirtSurfaceUv} from './tshirt-surface-uv.js';
import {fitHoodMaskShirt} from './hood-mask-finish.js';
import {fitHoodedShirt} from './hooded-long-sleeve-finish.js';
import {buildShortPoloPreview,poloBackBase} from './short-polo-finish.js';
import {buildLongPoloPreview} from './long-polo-finish.js';
import {buildLongSleevePreview} from './long-sleeve-finish.js';
import {partitionLongSleeveTriangle,longSleevePanelUv} from './long-sleeve-panels.js';
import {bodyPatternUv} from './long-sleeve-pattern-uv.js';
import {createFittedJacket} from './lightweight-jacket-finish.js';
import {jacketProjection,setJacketPanelUvs} from './lightweight-jacket-renderer.js?v=surface-1';
import {jacketSplashPreviewFrame} from './jacket-splash-preview.js';
import {isJacketSplash5,drawJacketSplash5} from './jacket-splash-5.js?v=back-1';
import {hoodieFrontArtworkV} from './hoodie-front-calibration.js';
import {hoodieSplashPreviewFrame,hoodieArtworkBatches} from './hoodie-splash-preview.js?v=3';
import {shirtSplashPreviewFrame,clipShirtSplash,isShirtSplash,shirtSplashCutFrame} from './shirt-splash-preview.js?v=2';
import {isCutlineBottomArtwork,drawFittedSplash} from './water-splash-fit.js?v=grass-1';
import {finishHat,paintHat} from './hat-finish.js';
import {shortsTemplatePolygons} from './shorts-panels.js';
import {fitShorts} from './shorts-finish.js';
import {createSweatPanels,sweatTemplate} from './sweat-pants-panels.js';
import {finishSweatpants} from './sweat-pants-finish.js';
import {applyMaskTexture,MASK_MAPPING_CALIBRATION} from './mask-renderer.js';
import {finishFaceMask} from './face-mask-finish.js';
import {partitionLongSleevePoloTriangle} from './long-sleeve-polo-panels.js';
import {buildFleecePreview,paintFleecePanel} from './fleece-hoodie-finish.js';
import {partitionFleeceHoodieTriangle,hoodiePanelNames,HOODIE_WAISTBAND_TOP_Y} from './fleece-hoodie-panels.js';
import {panelNames, partitionTriangle, partitionBodyTriangle, panelUv} from './panels.js';
import {TSHIRT_FACE_COUNT,isTshirtCollarFace} from './tshirt-collar-mask.js';
import {POLO_FACE_COUNT,isPoloCollarFace} from './polo-collar-mask.js';
import {TSHIRT_BODY_ARTWORK_OFFSET_Y,tshirtBodyImageOffsetY} from './tshirt-artwork-calibration.js';
import {tshirtSideWrapUv,isTshirtCollarInterior} from './tshirt-side-wrap.js';
// @mapping-end imports







import {installFlatMockup} from './flat-mockup.js?v=2';
let flatMockup=null;

let hoodMaskPanels=null;

let hoodedLongSleevePanels=null;








let lightweightJacketZones=null;

let hatZoneMeshes=null;

let shortsPanelMeshes=null;

let sweatPanels=null;
const sweatTemplates=new Map();

let maskSurface=null;








import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

const seed=[
{id:'tshirt',name:'Short Sleeve T-Shirt',category:'T-Shirts',price:39,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/tshirt.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Collar'],templates:{'Front':{path:'/assets/templates/tshirt/front.png',width:3763,height:4992},'Back':{path:'/assets/templates/tshirt/back.png',width:3750,height:5011},'Left Sleeve':{path:'/assets/templates/tshirt/sleeve.png',width:2841,height:1702},'Right Sleeve':{path:'/assets/templates/tshirt/sleeve.png',width:2841,height:1702},'Collar':{path:'/assets/templates/tshirt/collar.png',width:3276,height:435}}},
{id:'long-sleeve-tshirt',name:'Long Sleeve T-Shirt',category:'Long Sleeve',price:49,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/long-sleeve-tshirt.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Collar'],templates:{'Front':{path:'/assets/templates/tshirt/front.png',width:3763,height:4992},'Back':{path:'/assets/templates/tshirt/back.png',width:3750,height:5011},'Left Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Right Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Collar':{path:'/assets/templates/tshirt/collar.png',width:3276,height:435}}},
{id:'short-sleeve-polo',name:'Short Sleeve Polo',category:'Polos',price:54,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/short-sleeve-polo.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Collar'],templates:{'Front':{path:'/assets/templates/polo/front.png',width:3730,height:4980},'Back':{path:'/assets/templates/polo/back.png',width:3730,height:5080},'Left Sleeve':{path:'/assets/templates/polo/sleeve.png',width:2930,height:1740},'Right Sleeve':{path:'/assets/templates/polo/sleeve.png',width:2930,height:1740},'Collar':{path:'/assets/templates/polo/collar.png',width:3180,height:1130}}},
{id:'long-sleeve-polo',name:'Long Sleeve Polo',category:'Polos',price:59,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/long-sleeve-polo.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Collar'],templates:{'Front':{path:'/assets/templates/polo/front.png',width:3730,height:4980},'Back':{path:'/assets/templates/polo/back.png',width:3730,height:5080},'Left Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Right Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Collar':{path:'/assets/templates/polo/collar.png',width:3180,height:1130}}},
{id:'fleece-hoodie',name:'Fleece Hoodie',category:'Hoodies',price:69,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/fleece-hoodie.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Hood'],templates:{'Front':{path:'/assets/templates/hoodie/front.png',width:3865,height:3884},'Back':{path:'/assets/templates/hoodie/back.png',width:3865,height:4006},'Left Sleeve':{path:'/assets/templates/hoodie/sleeve.png',width:3276,height:6124},'Right Sleeve':{path:'/assets/templates/hoodie/sleeve.png',width:3276,height:6124},'Hood':{path:'/assets/templates/hoodie/hood.png',width:4684,height:2073}}},
{id:'lightweight-jacket',name:'Lightweight Jacket',category:'Jackets',price:79,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/lightweight-jacket.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Hood'],templates:{'Front':{path:'/assets/templates/rain-jacket/front.png',width:4220,height:4740},'Back':{path:'/assets/templates/hoodie/back.png',width:3865,height:4006},'Left Sleeve':{path:'/assets/templates/hoodie/sleeve.png',width:3276,height:6124},'Right Sleeve':{path:'/assets/templates/hoodie/sleeve.png',width:3276,height:6124},'Hood':{path:'/assets/templates/hoodie/hood.png',width:4684,height:2073}}},
{id:'mask',name:'Mask',category:'Accessories',price:19,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/mask-v3.glb',zones:['Entire Mask'],templates:{'Entire Mask':{shape:'rectangle',width:3100,height:3110}}},
{id:'hood-mask-shirt',name:'Long Sleeve Shirt With Hood And Built-In Mask',category:'Long Sleeve',price:64,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/hood-mask-shirt.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Hood','Built-In Mask'],templates:{'Front':{path:'/assets/templates/tshirt/front.png',width:3763,height:4992},'Back':{path:'/assets/templates/tshirt/back.png',width:3750,height:5011},'Left Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Right Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Hood':{path:'/assets/templates/hoodie/hood.png',width:4684,height:2073},'Built-In Mask':{shape:'rectangle',width:3100,height:3110}}},
{id:'shorts',name:'Shorts',category:'Bottoms',price:44,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/shorts.glb',zones:['Front','Back'],templates:{'Front':{path:'/assets/templates/shorts/front.png',width:2145,height:3480},'Back':{path:'/assets/templates/shorts/back.png',width:2455,height:3650}}},
{id:'sweat-pants',name:'Sweat Pants',category:'Bottoms',price:54,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/sweat-pants.glb',zones:['Front','Back'],templates:{'Front':{path:'/assets/templates/sweat-pants/front.png',width:3670,height:5960},'Back':{path:'/assets/templates/sweat-pants/back.png',width:3670,height:5960}}},
{id:'hooded-long-sleeve',name:'Long Sleeve Shirt With Hood',category:'Long Sleeve',price:59,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/hooded-long-sleeve.glb',zones:['Front','Back','Left Sleeve','Right Sleeve','Hood'],templates:{'Front':{path:'/assets/templates/tshirt/front.png',width:3763,height:4992},'Back':{path:'/assets/templates/tshirt/back.png',width:3750,height:5011},'Left Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Right Sleeve':{path:'/assets/templates/long-sleeve/sleeve.png',width:2690,height:4120},'Hood':{path:'/assets/templates/hoodie/hood.png',width:4684,height:2073}}},
{id:'hat',name:'Hat',category:'Headwear',price:34,model:'https://gsxuhpffgdffsqksrkrf.supabase.co/storage/v1/object/public/garments/hat.glb',zones:['Front Panel','Top of Bill'],templates:{'Front Panel':{path:'/assets/templates/hat/front-panel.png',width:1151,height:1050},'Top of Bill':{path:'/assets/templates/hat/top-of-bill.png',width:1169,height:941}}}
];
const $=id=>document.getElementById(id);
// Every premium garment uses the shared model and artwork frames.
applyGarmentMappings(seed);
const editorParams=new URLSearchParams(location.search);
const ownerMode=editorParams.get('owner')==='1';
document.body.classList.toggle('owner-mode',ownerMode);
let catalog=seed;
try{
  const saved=JSON.parse(localStorage.getItem('mqd-catalog')||'null');
  if(Array.isArray(saved)&&saved.length&&saved.every(p=>p?.id&&p.name&&p.zones?.length&&p.templates))catalog=saved;
}catch{ /* A damaged or unavailable browser cache must not block the designer. */ }
applyGarmentMappings(catalog);
// Keep the approved Mask model current even when an older catalog remains in browser storage.
const seedMaskModel=seed.find(p=>p.id==='mask')?.model;
const catalogMask=catalog.find(p=>p.id==='mask');
if(catalogMask&&seedMaskModel)catalogMask.model=seedMaskModel;
const initialProduct=catalog.find(entry=>entry.id===editorParams.get('product'));
let product=initialProduct||catalog[0],activeZone=product.zones[0],activeLayerId=null,layerSeq=1;
const designs={};
const history=[],future=[];
function mobileEditorView(){return window.matchMedia('(max-width:850px)').matches;}
function defaultEditorZoom(){return mobileEditorView()?1.3:1;}
let scene,camera,renderer,controls,garment=null,decalGroup=null,editorZoom=defaultEditorZoom(),showGrid=true,dragState=null,cropMode=false;
let tshirtZoneGroup=null;
const tshirtZoneMeshes=new Map();
const tshirtInteriorMeshes=new Map();
let fleeceHoodieZoneGroup=null;
const fleeceHoodieZoneMeshes=new Map();
// @mapping-begin calibration
const MQD_TSHIRT_ZONE_CALIBRATION='v26-surface-uv-collar-strip';
// @mapping-end calibration
// LOCKED after renderer regression: do not alter the T-shirt GLB load/split path while adding editor UI features.
const MQD_TSHIRT_RENDERER_LOCK='stable-v1';
// LOCKED: 3D T-shirt zone textures must stay in the stable rectangular UV frame.
// 2D template clipping/cropping is editor-only and must not redefine the 3D UV texture frame.
const MQD_TSHIRT_TEXTURE_FRAME_LOCK='stable-a8bc447';
// LOCKED/APPROVED: the All-Over Print T-Shirt Front/Back 2D fill follows the
// production cutline. Do not change this mask while calibrating text/artwork.
const MQD_TSHIRT_2D_FILL_LOCK='cutline-v4-approved';
// T-shirt text/artwork uses one normalized coordinate frame in 2D and 3D.
// Front/Back are linear panel UVs; sleeve/collar orientation stays in panelUv().
const MQD_TSHIRT_TEXT_MAPPING_LOCK='front-back-text-up-9pct-v2';
// Keep movable customer artwork aligned with the same approved 2D frame while
// preserving separately calibrated locked MQD library backgrounds.
const MQD_TSHIRT_EDITABLE_ARTWORK_MAPPING_LOCK='front-back-editable-artwork-up-9pct-v3';
// Long Sleeve T-Shirt: all five zones use the same ordered artwork in 2D/3D.
// Production silhouettes are 2D guides, not additional 3D neckline masks.
const MQD_LONG_SLEEVE_TSHIRT_TEXT_MAPPING_LOCK='unified-five-zone-artwork-v2';
// Short Sleeve Polo Phase 1: use the proven short-sleeve isolated five-panel renderer.
// T-shirt and Long Sleeve T-shirt branches above remain unchanged/frozen.
const MQD_SHORT_SLEEVE_POLO_CALIBRATION='isolated-short-sleeve-exact-collar-v3-back-artwork-alignment';
// Long Sleeve Polo Phase 1: inherit the frozen long-sleeve isolation logic.
const MQD_LONG_SLEEVE_POLO_CALIBRATION='isolated-long-sleeve-polo-v2-exclusive-zones';
// Fleece Hoodie only: frozen garments above do not enter this renderer.
const MQD_FLEECE_HOODIE_CALIBRATION='isolated-fleece-hoodie-v7-reference-mockups-solid-back';
// Long Sleeve Shirt With Hood only: five exclusive printable surfaces plus
// untouched drawstrings/lining. Every previously approved renderer stays frozen.
const MQD_HOODED_LONG_SLEEVE_CALIBRATION='isolated-five-zone-v2-cutline-fill-text-stack';
let colorRaf=0;
let previewUpdateTimer=0;
let mobilePreviewDirty=false;
const mobileDesignerMedia=window.matchMedia('(max-width: 850px)');
function mobileDesignerMode(){return mobileDesignerMedia.matches;}
function previewTextureMax(){return mobileDesignerMode()?768:1600;}
function previewPaneVisible(){return !mobileDesignerMode()||document.querySelector('.preview-pane')?.classList.contains('mobile-active');}
function scheduleGarmentPreview(delay=110){
  clearTimeout(previewUpdateTimer);
  previewUpdateTimer=setTimeout(()=>{previewUpdateTimer=0;rebuildGarmentPreview();},delay);
}
const templateCache=new Map();
const editorCanvas=$('editorCanvas'),ctx=editorCanvas.getContext('2d');
import {TEXT_FONTS} from './text-fonts.js';
function textFontFamily(font='Inter'){
  return font==='Impact'?'Impact, Anton, sans-serif':`"${font}", sans-serif`;
}

function stateFor(pid=product.id){if(!designs[pid])designs[pid]={zones:{}};return designs[pid];}
function zoneState(zone=activeZone,render=false){const s=stateFor();if(!s.zones[zone])s.zones[zone]={background:'#FFFFFF',layers:[]};return render?teamRenderZone(s.zones[zone],s.teamBackground,zone):s.zones[zone];}
function activeLayer(){return zoneState().layers.find(l=>l.id===activeLayerId)||null;}
function isLockedLibraryLayer(layer=activeLayer()){if(layer?.templateRole)return !isEditableTemplateLayer(layer);return !!(layer?.templateLocked||(layer?.libraryAssetId&&layer.libraryLocked));}
function hasLibraryArtwork(){return Object.values(stateFor().zones||{}).some(z=>(z.layers||[]).some(l=>l.libraryAssetId));}
function templateFor(zone=activeZone){return product.templates?.[zone]||null;}
function normalizeHex(v){v=String(v||'').trim().toUpperCase();if(!v.startsWith('#'))v='#'+v;return /^#[0-9A-F]{6}$/.test(v)?v:null;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function cloneDesignState(source=designs){
  const out={};
  for(const [pid,ps] of Object.entries(source||{})){
    out[pid]={...ps,zones:{}};
    for(const [zone,z] of Object.entries(ps.zones||{})){
      out[pid].zones[zone]={...z,layers:(z.layers||[]).map(l=>({...l,crop:l.crop?{...l.crop}:l.crop,image:l.image||null}))};
    }
  }
  return out;
}
function restoreDesignState(state){
  Object.keys(designs).forEach(k=>delete designs[k]);
  Object.assign(designs,cloneDesignState(state));
  if(activeLayerId&&!activeLayer())activeLayerId=zoneState().layers.at(-1)?.id||null;
}
function snapshot(){history.push(cloneDesignState());if(history.length>30)history.shift();future.length=0;}
function undo(){if(!history.length)return;future.push(cloneDesignState());restoreDesignState(history.pop());renderAll();}
function redo(){if(!future.length)return;history.push(cloneDesignState());restoreDesignState(future.pop());renderAll();}
function repairImageObjects(){
  Object.values(designs).forEach(ps=>{const bg=ps.teamBackground;if(bg?.src&&!bg.image){bg.image=new Image();bg.image.onload=()=>renderAll();bg.image.src=bg.src;}});
  Object.values(designs).forEach(ps=>Object.values(ps.zones||{}).forEach(z=>z.layers?.forEach(l=>{
    if(l.type!=='image'||!l.src||l.image)return;
    const img=new Image();if(l.libraryAssetId)img.crossOrigin='anonymous';
    img.onload=()=>{if(isFullLockedLibraryBackground(l))l.libraryContentBounds=measureVisibleImageBounds(img);renderAll();};
    img.src=l.src;l.image=img;
  })));
}

// @mapping-begin ensureTemplateImage
function ensureTemplateImage(zone=activeZone){
  if(product.id==='sweat-pants'&&sweatTemplates.has(zone))return sweatTemplates.get(zone);
  const t=product.templates?.[zone];
  if(!t?.path)return null;
  const jacketSleeve=product.id==='lightweight-jacket'&&zone.includes('Sleeve');
  const jacketBack=product.id==='lightweight-jacket'&&zone==='Back';
  const jacketFront=product.id==='lightweight-jacket'&&zone==='Front';
  const hoodMaskBody=product.id==='hood-mask-shirt'&&['Front','Back','Left Sleeve','Right Sleeve'].includes(zone);
  const hoodedLongBody=product.id==='hooded-long-sleeve'&&['Front','Back','Left Sleeve','Right Sleeve'].includes(zone);
  const tshirtBody2d=product.id==='tshirt'&&(zone==='Front'||zone==='Back');
  const longSleeveTshirtBody2d=product.id==='long-sleeve-tshirt'&&(zone==='Front'||zone==='Back');
  const longSleeveTshirtSleeve2d=product.id==='long-sleeve-tshirt'&&zone.includes('Sleeve');
  const poloSleeve2d=product.id==='long-sleeve-polo'&&zone.includes('Sleeve');
  const solidBodyTemplate=hoodMaskBody||hoodedLongBody;
  const cacheKey=product.id==='tshirt'&&zone==='Collar'?'tshirt-collar-print-frame-v1:'+t.path:poloSleeve2d?'long-sleeve-polo-sleeve-v1:'+zone+':'+t.path:product.id==='long-sleeve-tshirt'&&zone==='Collar'?'long-sleeve-tshirt-collar-v2:'+t.path:tshirtBody2d?'tshirt-body-v4:'+zone+':'+t.path:longSleeveTshirtBody2d?'long-sleeve-tshirt-body-v1:'+zone+':'+t.path:longSleeveTshirtSleeve2d?'long-sleeve-tshirt-sleeve-v1:'+zone+':'+t.path:hoodMaskBody?'hood-mask-2d:'+t.path:hoodedLongBody?'hooded-long-2d:'+t.path:jacketSleeve||jacketBack?'jacket-panel:'+t.path:t.path;
  if(templateCache.has(cacheKey))return templateCache.get(cacheKey);
  if(product.id==='tshirt'&&zone==='Collar'){const rec=createTshirtCollarFrame(document,t);templateCache.set(cacheKey,rec);return rec;}
  const rec={img:null,maskCanvas:null,cutlineCanvas:null,bounds:null,status:'loading'};
  templateCache.set(cacheKey,rec);
  const img=new Image();
  img.onload=()=>{
    rec.img=img;
    try{
      let buildSource=img;
      if(mobileDesignerMode()&&product.id==='tshirt'){
        const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height,maxEdge=Math.max(sw,sh);
        if(maxEdge>1000){
          const scale=1000/maxEdge,small=document.createElement('canvas');
          small.width=Math.max(1,Math.round(sw*scale));small.height=Math.max(1,Math.round(sh*scale));
          const smallCtx=small.getContext('2d');smallCtx.imageSmoothingEnabled=true;smallCtx.imageSmoothingQuality='high';smallCtx.drawImage(img,0,0,small.width,small.height);
          buildSource=small;
        }
      }
      const built=buildTemplateMask(buildSource,zone,jacketSleeve,jacketBack,solidBodyTemplate,poloSleeve2d);
      if(jacketFront){
        // Trace the red perimeter, not the template's grid, pockets or zipper.
        // Only replace the flat clipping mask; keep approved artwork/3D bounds.
        const mask=document.createElement('canvas');
        mask.width=built.maskCanvas.width;mask.height=built.maskCanvas.height;
        const mx=mask.getContext('2d');
        mx.scale(mask.width/796,mask.height/878);
        mx.beginPath();mx.moveTo(138,125);mx.lineTo(300,62);
        mx.bezierCurveTo(316,121,346,142,413,151);
        mx.bezierCurveTo(480,142,510,121,527,62);
        mx.lineTo(689,125);
        mx.bezierCurveTo(666,201,660,265,688,297);
        mx.bezierCurveTo(704,314,729,319,756,320);
        mx.lineTo(756,812);
        mx.bezierCurveTo(543,820,282,820,69,812);
        mx.lineTo(69,320);
        mx.bezierCurveTo(96,319,121,314,138,297);
        mx.bezierCurveTo(166,265,160,201,138,125);
        mx.closePath();mx.fill();built.maskCanvas=mask;
      }
      if(poloSleeve2d){
        // Correct the flat silhouette without rescaling approved 3D artwork.
        const previous=buildTemplateMask(buildSource,zone).bounds;
        rec.artworkAspect=previous.w/Math.max(1,previous.h);
      }
      // On phones, keep only the compact T-shirt template canvas. The original
      // 4K template bitmap is not needed after its mask/cutline were built and
      // retaining it caused Android browsers to run out of memory after several zones.
      if(buildSource!==img&&product.id==='tshirt')rec.img=buildSource;
      if(hoodMaskBody){
        // Keep the approved 3D artwork proportions independent of the 2D fill.
        const previous=buildTemplateMask(img,zone,false,false,false).bounds;
        rec.artworkAspect=previous.w/Math.max(1,previous.h);
      }
      if(product.id==='tshirt'||product.id==='shorts'||product.id==='long-sleeve-tshirt'){
        const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
        // The PNG is a screen reference while the configured dimensions are
        // the production frame. This is the exact aspect shown in the 2D editor.
        rec.artworkAspect=(t.width/t.height)*(built.bounds.w/sw)/(built.bounds.h/sh);
      }
      rec.maskCanvas=built.maskCanvas;
      rec.cutlineCanvas=built.cutlineCanvas;
      rec.bounds=built.bounds;
      rec.status='ready';
      if(product.id==='tshirt'||product.id==='shorts'||product.id==='long-sleeve-tshirt'||zoneState(zone).layers.some(l=>isCutlineBottomArtwork(l)||isJacketSplash5(product.id,zone,l)))scheduleGarmentPreview(0);
    }catch(err){
      console.warn('Template mask build failed',t.path,err);
      rec.status='guide-only';
    }
    if(zone===activeZone)drawEditor();
  };
  img.onerror=()=>{rec.status='error';};
  img.src=t.path;
  return rec;
}
// @mapping-end ensureTemplateImage
// @mapping-begin templateImageFor
function templateImageFor(zone=activeZone){return ensureTemplateImage(zone)?.img||null;}
// @mapping-end templateImageFor
// @mapping-begin preloadTemplates
function preloadTemplates(){
 if(mobileDesignerMode()){ensureTemplateImage(activeZone);return;}
 product.zones.forEach(z=>ensureTemplateImage(z));
}
// @mapping-end preloadTemplates

// @mapping-begin buildTemplateMask
function buildTemplateMask(img,zone=null,jacketSleeve=false,jacketBack=false,solidBodyTemplate=false,poloSleeve2d=false){
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
  const src=document.createElement('canvas');src.width=w;src.height=h;
  const sx=src.getContext('2d',{willReadFrequently:true});sx.drawImage(img,0,0,w,h);
  const pixels=sx.getImageData(0,0,w,h).data;

  const blocked=new Uint8Array(w*h),outside=new Uint8Array(w*h),queue=new Int32Array(w*h);
  const cut=document.createElement('canvas');cut.width=w;cut.height=h;
  const cx=cut.getContext('2d'),cutData=cx.createImageData(w,h);

  for(let i=0,p=0;i<pixels.length;i+=4,p++){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3],lum=(r+g+b)/3;
    const redInk=a>15&&r>170&&g<145&&b<145&&r>g*1.35;

    // Any strong template ink counts as a possible outline candidate.
    blocked[p]=(a>15&&(lum<245||redInk))?1:0;

    if(redInk){
      cutData.data[i]=235;
      cutData.data[i+1]=35;
      cutData.data[i+2]=45;
      cutData.data[i+3]=255;
    }
  }
  cx.putImageData(cutData,0,0);

  // Shorts only: fill both supplied production pieces. The instruction circle
  // is deliberately ignored so it can never become a circular artwork mask.
  if(product.id==='shorts'&&shortsTemplatePolygons[zone]){
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');mx.fillStyle='#fff';
    let minX=w,minY=h,maxX=-1,maxY=-1;
    for(const polygon of shortsTemplatePolygons[zone]){
      mx.beginPath();polygon.forEach(([x,y],i)=>{const px=x*w,py=y*h;i?mx.lineTo(px,py):mx.moveTo(px,py);minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);});mx.closePath();mx.fill();
    }
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:minY,w:maxX-minX,h:maxY-minY}};
  }

  // Fill the complete production piece enclosed by its supplied perimeter.
  // This affects the 2D print canvas only; each garment's 3D split stays in
  // its product-specific renderer.
  if(solidBodyTemplate){
    const wall=new Uint8Array(w*h),exterior=new Uint8Array(w*h),pending=new Int32Array(w*h);
    for(let p=0;p<w*h;p++){const i=p*4;wall[p]=pixels[i+3]>15&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<180?1:0;}
    let head=0,tail=0;
    const visit=p=>{if(!wall[p]&&!exterior[p]){exterior[p]=1;pending[tail++]=p;}};
    for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
    for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
    while(head<tail){const p=pending[head++],x=p%w,y=Math.floor(p/w);if(x>0)visit(p-1);if(x<w-1)visit(p+1);if(y>0)visit(p-w);if(y<h-1)visit(p+w);}
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d'),data=mx.createImageData(w,h);let minX=w,minY=h,maxX=-1,maxY=-1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(exterior[p])continue;data.data.set([255,255,255,255],p*4);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    mx.putImageData(data,0,0);
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}};
  }

  // Trace the Back perimeter rather than flood-filling its instruction graphic.
  if(jacketBack){
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');mx.scale(w/660,h/708);mx.beginPath();
    mx.moveTo(276,57);mx.lineTo(398,57);mx.lineTo(513,144);
    mx.bezierCurveTo(559,177,552,209,571,256);
    mx.bezierCurveTo(582,281,597,292,621,299);
    mx.bezierCurveTo(602,432,601,486,616,650);mx.lineTo(58,650);
    mx.bezierCurveTo(72,485,73,421,53,301);
    mx.bezierCurveTo(98,286,104,265,115,218);
    mx.bezierCurveTo(129,162,126,170,276,57);mx.closePath();mx.fillStyle='#fff';mx.fill();
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:53*w/660,y:57*h/708,w:568*w/660,h:593*h/708}};
  }

  // Jacket sleeves: trace the supplied red perimeter, including the cuff.
  // The central instruction graphic hides the dashed outline in this PNG.
  if(jacketSleeve){
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');mx.scale(w/512,h/828);mx.beginPath();
    mx.moveTo(243,54);mx.bezierCurveTo(256,77,273,78,307,81);
    mx.bezierCurveTo(324,194,318,204,463,249);
    mx.lineTo(374,667);mx.lineTo(374,787);mx.lineTo(155,787);
    mx.lineTo(155,667);mx.lineTo(78,246);
    mx.bezierCurveTo(194,217,193,215,243,54);mx.closePath();mx.fillStyle='#fff';mx.fill();
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:78*w/512,y:54*h/828,w:385*w/512,h:733*h/828}};
  }

  // Fleece Hoodie sleeves: solid-fill the complete printable sleeve interior.
  if(product.id==='fleece-hoodie'&&(zone==='Left Sleeve'||zone==='Right Sleeve')){
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');
    mx.fillStyle='#fff';
    mx.beginPath();
    mx.moveTo(w*.315,h*.905);
    mx.lineTo(w*.205,h*.305);
    mx.bezierCurveTo(w*.31,h*.292,w*.415,h*.235,w*.455,h*.135);
    mx.lineTo(w*.485,h*.052);
    mx.lineTo(w*.605,h*.083);
    mx.bezierCurveTo(w*.615,h*.175,w*.665,h*.235,w*.845,h*.292);
    mx.lineTo(w*.758,h*.775);
    mx.lineTo(w*.758,h*.920);
    mx.lineTo(w*.330,h*.920);
    mx.closePath();
    mx.fill();

    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{
      x:w*.205,
      y:h*.052,
      w:w*(.845-.205),
      h:h*(.920-.052)
    }};
  }

  // T-Shirt Front/Back 2D calibration only. Both T-Shirt products use the
  // same supplied production templates, so they share this exact cutline fill.
  // Match the supplied red production cutline from shoulder to hem. This is
  // deliberately isolated from the locked T-shirt 3D renderer and from sleeves/collar.
  if(['tshirt','long-sleeve-tshirt'].includes(product.id)&&(zone==='Front'||zone==='Back')){
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');mx.fillStyle='#fff';mx.beginPath();
    const back=zone==='Back';

    // Left hem -> side seam -> armhole -> shoulder.
    mx.moveTo(w*.115,h*.905);
    mx.bezierCurveTo(w*.118,h*.74,w*.122,h*.54,w*.135,h*.385);
    mx.bezierCurveTo(w*.142,h*.345,w*.175,h*.335,w*.195,h*.300);
    mx.bezierCurveTo(w*.215,h*.265,w*.200,h*.225,w*.190,h*.180);
    mx.lineTo(w*.185,h*.085);
    mx.lineTo(w*.350,h*.040);

    // Neck opening follows the red front/back neckline.
    if(back){
      mx.bezierCurveTo(w*.372,h*.080,w*.390,h*.105,w*.420,h*.116);
      mx.bezierCurveTo(w*.455,h*.129,w*.545,h*.129,w*.580,h*.116);
      mx.bezierCurveTo(w*.610,h*.105,w*.628,h*.080,w*.650,h*.040);
    }else{
      mx.bezierCurveTo(w*.370,h*.085,w*.382,h*.145,w*.420,h*.176);
      mx.bezierCurveTo(w*.456,h*.205,w*.544,h*.205,w*.580,h*.176);
      mx.bezierCurveTo(w*.618,h*.145,w*.630,h*.085,w*.650,h*.040);
    }

    // Right shoulder -> armhole -> side seam -> hem.
    mx.lineTo(w*.815,h*.085);
    mx.lineTo(w*.810,h*.180);
    mx.bezierCurveTo(w*.800,h*.225,w*.785,h*.265,w*.805,h*.300);
    mx.bezierCurveTo(w*.825,h*.335,w*.858,h*.345,w*.865,h*.385);
    mx.bezierCurveTo(w*.878,h*.54,w*.882,h*.74,w*.885,h*.905);
    mx.lineTo(w*.115,h*.905);
    mx.closePath();
    mx.fill();

    // Extend the solid customer fill to the center of the dashed red bleed edge
    // so there is no white strip between the color and production cutline.
    mx.save();
    mx.lineJoin='round';mx.lineCap='round';
    mx.lineWidth=Math.max(8,Math.min(w,h)*.010);
    mx.strokeStyle='#fff';mx.stroke();
    mx.restore();

    return{
      maskCanvas:mask,
      cutlineCanvas:cut,
      bounds:{x:w*.11,y:h*.035,w:w*.78,h:h*.875}
    };
  }

  // Long Sleeve T-Shirt sleeves 2D only: reconstruct the full printable
  // silhouette from the left and right edges of the supplied dashed red
  // cutline. Interpolation bridges the dash gaps without treating the large
  // instruction circle as printable artwork. The Collar and every 3D renderer
  // remain untouched.
  if((product.id==='long-sleeve-tshirt'||poloSleeve2d)&&['Left Sleeve','Right Sleeve'].includes(zone)){
    const left=new Int32Array(h),right=new Int32Array(h);
    left.fill(-1);right.fill(-1);
    const middle=w/2;
    let yMin=h,yMax=-1;

    for(let y=0;y<h;y++){
      let lx=w,rx=-1;
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
        const redInk=a>15&&r>170&&g<145&&b<145&&r>g*1.35;
        if(!redInk)continue;
        if(x<middle)lx=Math.min(lx,x);
        if(x>middle)rx=Math.max(rx,x);
      }
      if(lx<w)left[y]=lx;
      if(rx>=0)right[y]=rx;
      if(left[y]>=0||right[y]>=0){yMin=Math.min(yMin,y);yMax=Math.max(yMax,y);}
    }

    const interpolate=arr=>{
      const nextIndex=new Int32Array(h);let next=-1;
      for(let y=h-1;y>=0;y--){if(arr[y]>=0)next=y;nextIndex[y]=next;}
      let previous=-1;
      for(let y=0;y<h;y++){
        if(arr[y]>=0){previous=y;continue;}
        const following=nextIndex[y];
        if(previous>=0&&following>=0){
          const amount=(y-previous)/(following-previous);
          arr[y]=Math.round(arr[previous]+(arr[following]-arr[previous])*amount);
        }else if(previous>=0)arr[y]=arr[previous];
        else if(following>=0)arr[y]=arr[following];
      }
    };
    interpolate(left);interpolate(right);

    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');mx.fillStyle='#fff';
    let minX=w,maxX=-1;
    for(let y=yMin;y<=yMax;y++){
      const lx=left[y],rx=right[y];
      if(lx<0||rx<0||rx<=lx)continue;
      mx.fillRect(lx,y,rx-lx+1,1);
      minX=Math.min(minX,lx);maxX=Math.max(maxX,rx);
    }
    if(maxX>=minX){
      return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:yMin,w:maxX-minX+1,h:yMax-yMin+1}};
    }
    console.warn('Long Sleeve T-Shirt sleeve cutline mask fallback used for',zone);
  }

  // All-Over Print T-Shirt sleeves 2D only: build the printable fill
  // from the supplied TRUE RED production cutline instead of helper artwork.
  // This prevents the instruction circle/text from becoming the customer fill mask.
  // The locked T-shirt 3D split/UV renderer is intentionally untouched.
  if(product.id==='tshirt'&&['Left Sleeve','Right Sleeve'].includes(zone)){
    let redBarrier=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
      if(a>15&&r>170&&g<145&&b<145&&r>g*1.35)redBarrier[y*w+x]=1;
    }
    // Close the dashed cutline just enough to make one sealed production silhouette.
    const passes=Math.max(7,Math.min(20,Math.round(Math.min(w,h)*.0065)));
    for(let pass=0;pass<passes;pass++){
      const next=redBarrier.slice();
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const idx=y*w+x;if(redBarrier[idx])continue;
        if(redBarrier[idx-1]||redBarrier[idx+1]||redBarrier[idx-w]||redBarrier[idx+w]||
           redBarrier[idx-w-1]||redBarrier[idx-w+1]||redBarrier[idx+w-1]||redBarrier[idx+w+1])next[idx]=1;
      }
      redBarrier=next;
    }

    // Flood from the canvas edge. Anything sealed by the red cutline is a candidate.
    const ext=new Uint8Array(w*h),q=new Int32Array(w*h);let qh=0,qt=0;
    const pushOutside=idx=>{if(idx<0||idx>=ext.length||ext[idx]||redBarrier[idx])return;ext[idx]=1;q[qt++]=idx;};
    for(let x=0;x<w;x++){pushOutside(x);pushOutside((h-1)*w+x);}
    for(let y=0;y<h;y++){pushOutside(y*w);pushOutside(y*w+w-1);}
    while(qh<qt){
      const idx=q[qh++],x=idx%w,y=(idx/w)|0;
      if(x>0)pushOutside(idx-1);if(x<w-1)pushOutside(idx+1);
      if(y>0)pushOutside(idx-w);if(y<h-1)pushOutside(idx+w);
    }

    // Keep only the largest enclosed region so small closed helper letters/icons
    // can never become printable areas.
    const seenInside=new Uint8Array(w*h),cq=new Int32Array(w*h);let best=[];
    for(let start=0;start<ext.length;start++){
      if(ext[start]||redBarrier[start]||seenInside[start])continue;
      let hq=0,tq=0;const pts=[];seenInside[start]=1;cq[tq++]=start;
      while(hq<tq){
        const idx=cq[hq++];pts.push(idx);const x=idx%w,y=(idx/w)|0;
        const add=n=>{if(n<0||n>=ext.length||ext[n]||redBarrier[n]||seenInside[n])return;seenInside[n]=1;cq[tq++]=n;};
        if(x>0)add(idx-1);if(x<w-1)add(idx+1);if(y>0)add(idx-w);if(y<h-1)add(idx+w);
      }
      if(pts.length>best.length)best=pts;
    }

    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d'),out=mx.createImageData(w,h);
    let minX=w,minY=h,maxX=-1,maxY=-1;
    for(const idx of best){
      const x=idx%w,y=(idx/w)|0,o=idx*4;
      out.data[o]=255;out.data[o+1]=255;out.data[o+2]=255;out.data[o+3]=255;
      minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
    }
    if(best.length){
      mx.putImageData(out,0,0);
      // Include the cutline itself in the printable fill so the customer color
      // reaches cleanly all the way to the bleed/cut boundary.
      mx.save();mx.globalCompositeOperation='source-over';mx.drawImage(cut,0,0);mx.restore();
      return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}};
    }
    console.warn('T-shirt 2D cutline mask fallback used for',zone);
  }

  // Fleece Hoodie Back: use the actual red production cutline as the authority.
  // For each template row, find the left/right red cutline edges, interpolate
  // across dashed gaps, then fill the full interior between them. This avoids
  // the old circular/blob mask and follows the supplied cutline shape.
  if(product.id==='fleece-hoodie'&&zone==='Back'){
    const left=new Int32Array(h),right=new Int32Array(h);
    left.fill(-1);right.fill(-1);
    let yMin=h,yMax=-1;

    for(let y=0;y<h;y++){
      let lx=w,rx=-1;
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
        const redInk=a>15&&r>170&&g<145&&b<145&&r>g*1.35;
        if(!redInk)continue;
        if(x<w*.52)lx=Math.min(lx,x);
        if(x>w*.48)rx=Math.max(rx,x);
      }
      if(lx<w)left[y]=lx;
      if(rx>=0)right[y]=rx;
      if(left[y]>=0||right[y]>=0){
        yMin=Math.min(yMin,y);
        yMax=Math.max(yMax,y);
      }
    }

    const interpolate=arr=>{
      const nextIndex=new Int32Array(h);
      let next=-1;
      for(let y=h-1;y>=0;y--){
        if(arr[y]>=0)next=y;
        nextIndex[y]=next;
      }
      let prev=-1;
      for(let y=0;y<h;y++){
        if(arr[y]>=0){prev=y;continue;}
        const n=nextIndex[y];
        if(prev>=0&&n>=0){
          const t=(y-prev)/(n-prev);
          arr[y]=Math.round(arr[prev]+(arr[n]-arr[prev])*t);
        }else if(prev>=0)arr[y]=arr[prev];
        else if(n>=0)arr[y]=arr[n];
      }
    };
    interpolate(left);interpolate(right);

    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d');
    mx.fillStyle='#fff';

    let minX=w,maxX=-1;
    if(yMax<yMin){yMin=0;yMax=h-1;}
    for(let y=yMin;y<=yMax;y++){
      const lx=left[y],rx=right[y];
      if(lx<0||rx<0||rx<=lx)continue;
      mx.fillRect(lx,y,rx-lx+1,1);
      minX=Math.min(minX,lx);maxX=Math.max(maxX,rx);
    }

    if(maxX<minX){
      minX=Math.round(w*.095);maxX=Math.round(w*.905);
      yMin=Math.round(h*.12);yMax=Math.round(h*.925);
      mx.beginPath();
      mx.moveTo(w*.095,h*.925);
      mx.lineTo(w*.105,h*.455);
      mx.bezierCurveTo(w*.110,h*.355,w*.170,h*.290,w*.395,h*.120);
      mx.lineTo(w*.605,h*.120);
      mx.bezierCurveTo(w*.830,h*.290,w*.890,h*.355,w*.895,h*.455);
      mx.lineTo(w*.905,h*.925);
      mx.closePath();
      mx.fill();
    }

    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{
      x:minX,y:yMin,w:maxX-minX+1,h:yMax-yMin+1
    }};
  }

  // Long Sleeve Polo Back: derive the fill only from the true red production
  // outline. Dilate the dashed cutline just enough to close dash gaps, then
  // flood-fill from the outside. This prevents helper text/graphics from becoming
  // the mask while preserving the neckline opening and full back silhouette.
  if(product.id==='long-sleeve-polo'&&zone==='Back'){
    let barrier=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
      if(a>15&&r>170&&g<145&&b<145&&r>g*1.35)barrier[y*w+x]=1;
    }
    const passes=Math.max(18,Math.min(42,Math.round(Math.min(w,h)*.008)));
    for(let pass=0;pass<passes;pass++){
      const next=barrier.slice();
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const idx=y*w+x;
        if(barrier[idx])continue;
        if(barrier[idx-1]||barrier[idx+1]||barrier[idx-w]||barrier[idx+w]||
           barrier[idx-w-1]||barrier[idx-w+1]||barrier[idx+w-1]||barrier[idx+w+1])next[idx]=1;
      }
      barrier=next;
    }
    const outSide=new Uint8Array(w*h),q=new Int32Array(w*h);let head=0,tail=0;
    const push=idx=>{if(idx<0||idx>=outSide.length||outSide[idx]||barrier[idx])return;outSide[idx]=1;q[tail++]=idx;};
    for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
    for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
    while(head<tail){const idx=q[head++],x=idx%w,y=(idx/w)|0;if(x>0)push(idx-1);if(x<w-1)push(idx+1);if(y>0)push(idx-w);if(y<h-1)push(idx+w);}
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d'),out=mx.createImageData(w,h);let minX=w,minY=h,maxX=-1,maxY=-1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const idx=y*w+x,o=idx*4;if(!outSide[idx]){out.data[o]=255;out.data[o+1]=255;out.data[o+2]=255;out.data[o+3]=255;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}}
    if(maxX<minX||maxY<minY){minX=0;minY=0;maxX=w-1;maxY=h-1;mx.fillStyle='#fff';mx.fillRect(0,0,w,h);}else mx.putImageData(out,0,0);
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}};
  }

  // Keep the Short Sleeve Polo Back exactly on its previously approved mask.
  // The newer silhouette-fill logic remains active for the zones that needed it.
  if(product.id==='short-sleeve-polo'&&zone==='Back'){
    let head=0,tail=0;
    const push=idx=>{if(idx<0||idx>=outside.length||outside[idx]||blocked[idx])return;outside[idx]=1;queue[tail++]=idx;};
    for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
    for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
    while(head<tail){
      const idx=queue[head++],x=idx%w,y=(idx/w)|0;
      if(x>0)push(idx-1);
      if(x<w-1)push(idx+1);
      if(y>0)push(idx-w);
      if(y<h-1)push(idx+w);
    }

    const mask=document.createElement('canvas');mask.width=w;mask.height=h;
    const mx=mask.getContext('2d'),out=mx.createImageData(w,h);
    let minX=w,minY=h,maxX=-1,maxY=-1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const idx=y*w+x,o=idx*4;
      if(!outside[idx]){
        out.data[o]=255;out.data[o+1]=255;out.data[o+2]=255;out.data[o+3]=255;
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
      }
    }
    if(maxX<minX||maxY<minY){
      minX=0;minY=0;maxX=w-1;maxY=h-1;mx.fillStyle='#fff';mx.fillRect(0,0,w,h);
    }else{
      mx.putImageData(out,0,0);
    }
    return{maskCanvas:mask,cutlineCanvas:cut,bounds:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}};
  }

  // Build the fill mask from the LARGEST connected outline component.
  // That gives us the sleeve/body silhouette instead of the helper text.
  const barrier=new Uint8Array(w*h);
  const seen=new Uint8Array(w*h);
  const componentQueue=new Int32Array(w*h);
  let largest=[];

  const neighbors=(idx)=>{
    const x=idx%w,y=(idx/w)|0,arr=[];
    for(let dy=-1;dy<=1;dy++){
      for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue;
        const nx=x+dx,ny=y+dy;
        if(nx<0||ny<0||nx>=w||ny>=h)continue;
        arr.push(ny*w+nx);
      }
    }
    return arr;
  };

  for(let i=0;i<blocked.length;i++){
    if(!blocked[i]||seen[i])continue;
    let head=0,tail=0;
    const points=[];
    seen[i]=1;
    componentQueue[tail++]=i;

    while(head<tail){
      const idx=componentQueue[head++];
      points.push(idx);
      for(const n of neighbors(idx)){
        if(blocked[n]&&!seen[n]){
          seen[n]=1;
          componentQueue[tail++]=n;
        }
      }
    }

    if(points.length>largest.length)largest=points;
  }

  largest.forEach(idx=>{barrier[idx]=1;});

  // Close outline gaps so the silhouette becomes one closed printable shape.
  const closePasses=Math.max(8,Math.min(18,Math.round(Math.min(w,h)*0.03)));
  for(let pass=0;pass<closePasses;pass++){
    const next=barrier.slice();
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const idx=y*w+x;
      if(barrier[idx])continue;
      let count=0;
      if(barrier[idx-1])count++;
      if(barrier[idx+1])count++;
      if(barrier[idx-w])count++;
      if(barrier[idx+w])count++;
      if(barrier[idx-w-1])count++;
      if(barrier[idx-w+1])count++;
      if(barrier[idx+w-1])count++;
      if(barrier[idx+w+1])count++;
      if(count>=3)next[idx]=1;
    }
    barrier.set(next);
  }

  let head=0,tail=0;
  const push=idx=>{if(idx<0||idx>=outside.length||outside[idx]||barrier[idx])return;outside[idx]=1;queue[tail++]=idx;};
  for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}
  for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
  while(head<tail){
    const idx=queue[head++],x=idx%w,y=(idx/w)|0;
    if(x>0)push(idx-1);
    if(x<w-1)push(idx+1);
    if(y>0)push(idx-w);
    if(y<h-1)push(idx+w);
  }

  const mask=document.createElement('canvas');mask.width=w;mask.height=h;
  const mx=mask.getContext('2d'),out=mx.createImageData(w,h);
  let minX=w,minY=h,maxX=-1,maxY=-1;

  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const idx=y*w+x,o=idx*4;
    if(!outside[idx]){
      out.data[o]=255;
      out.data[o+1]=255;
      out.data[o+2]=255;
      out.data[o+3]=255;
      minX=Math.min(minX,x);
      minY=Math.min(minY,y);
      maxX=Math.max(maxX,x);
      maxY=Math.max(maxY,y);
    }
  }

  if(maxX<minX||maxY<minY){
    minX=0;minY=0;maxX=w-1;maxY=h-1;
    mx.fillStyle='#fff';
    mx.fillRect(0,0,w,h);
  }else{
    mx.putImageData(out,0,0);
  }

  return {
    maskCanvas:mask,
    cutlineCanvas:cut,
    bounds:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}
  };
}
// @mapping-end buildTemplateMask
// @mapping-begin scaleBounds
function scaleBounds(b,sw,sh,dw,dh){return{x:b.x/sw*dw,y:b.y/sh*dh,w:b.w/sw*dw,h:b.h/sh*dh};}
// @mapping-end scaleBounds
// @mapping-begin isFullLockedLibraryBackground
function isFullLockedLibraryBackground(l){return !!(l?.type==='image'&&l.libraryAssetId&&l.libraryLocked&&l.libraryPreset==='full');}
// @mapping-end isFullLockedLibraryBackground
// @mapping-begin measureVisibleImageBounds
function measureVisibleImageBounds(img){
  if(!img)return{left:0,top:0,right:1,bottom:1};
  const fullW=Math.max(1,img.naturalWidth||img.width),fullH=Math.max(1,img.naturalHeight||img.height),maxSide=512,ratio=Math.min(1,maxSide/Math.max(fullW,fullH));
  const w=Math.max(1,Math.round(fullW*ratio)),h=Math.max(1,Math.round(fullH*ratio)),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  try{
    const x=canvas.getContext('2d',{willReadFrequently:true});x.clearRect(0,0,w,h);x.drawImage(img,0,0,w,h);
    const data=x.getImageData(0,0,w,h).data;let minX=w,minY=h,maxX=-1,maxY=-1;
    for(let py=0;py<h;py++)for(let px=0;px<w;px++){if(data[(py*w+px)*4+3]<=12)continue;minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);}
    if(maxX<minX||maxY<minY)return{left:0,top:0,right:1,bottom:1};
    const pad=1;return{left:Math.max(0,(minX-pad)/w),top:Math.max(0,(minY-pad)/h),right:Math.min(1,(maxX+pad+1)/w),bottom:Math.min(1,(maxY+pad+1)/h)};
  }catch(error){console.warn('Library background padding could not be measured',error);return{left:0,top:0,right:1,bottom:1};}
}
// @mapping-end measureVisibleImageBounds
// @mapping-begin normalizedLibraryContentBounds
function normalizedLibraryContentBounds(l){
  if(!isFullLockedLibraryBackground(l))return null;
  const measured=l.libraryContentBounds||measureVisibleImageBounds(l.image),left=Math.max(0,Math.min(.98,Number(measured?.left)||0)),top=Math.max(0,Math.min(.98,Number(measured?.top)||0)),right=Math.max(.02,Math.min(1,Number(measured?.right)||1)),bottom=Math.max(.02,Math.min(1,Number(measured?.bottom)||1));
  const bounds=right>left&&bottom>top?{left,top,right,bottom}:{left:0,top:0,right:1,bottom:1};l.libraryContentBounds=bounds;return bounds;
}
// @mapping-end normalizedLibraryContentBounds
function drawImageLayer(c,l,b){
 if(l.teamLogo)l={...l,image:teamLogoImage(l)};return drawMappedImageLayer(c,l,b);}
// @mapping-begin drawMappedImageLayer
function drawMappedImageLayer(c,l,b){
  if(!l.image)return;
  const fullW=Math.max(1,l.image.naturalWidth||l.image.width),fullH=Math.max(1,l.image.naturalHeight||l.image.height),content=normalizedLibraryContentBounds(l);
  if(content){
    const sx=fullW*content.left,sy=fullH*content.top,sw=Math.max(1,fullW*(content.right-content.left)),sh=Math.max(1,fullH*(content.bottom-content.top));
    const base=Math.max(b.w/sw,b.h/sh),scale=base*(l.scale||1),dw=sw*scale,dh=sh*scale;
    c.scale(l.flipX?-1:1,l.flipY?-1:1);c.drawImage(l.image,sx,sy,sw,sh,-dw/2,-dh/2,dw,dh);return;
  }
  const crop=l.crop||{left:0,top:0,right:0,bottom:0};
  const left=Math.max(0,Math.min(.45,Number(crop.left)||0)),top=Math.max(0,Math.min(.45,Number(crop.top)||0)),right=Math.max(0,Math.min(.45,Number(crop.right)||0)),bottom=Math.max(0,Math.min(.45,Number(crop.bottom)||0));
  const sx=fullW*left,sy=fullH*top,sw=Math.max(1,fullW*(1-left-right)),sh=Math.max(1,fullH*(1-top-bottom));
  const base=Math.max(b.w/fullW,b.h/fullH),scale=base*(l.scale||1),iw=fullW*scale,ih=fullH*scale;
  const dx=-iw/2+iw*left,dy=-ih/2+ih*top,dw=iw*(1-left-right),dh=ih*(1-top-bottom);
  c.scale(l.flipX?-1:1,l.flipY?-1:1);c.drawImage(l.image,sx,sy,sw,sh,dx,dy,dw,dh);
}
// @mapping-end drawMappedImageLayer
// @mapping-begin drawTextLayer
function drawTextLayer(c,l,b,zone=activeZone){
  // Keep the minimum glyph size in production units across editor and preview resolutions.
  const rec=product.id==='tshirt'?ensureTemplateImage(zone):null;
  const t=product.templates?.[zone];
  const printWidth=rec?.bounds&&t?.width?t.width*rec.bounds.w/(rec.img.naturalWidth||rec.img.width):0;
  const minimum=product.id==='tshirt'&&printWidth?18*b.w/printWidth:18;
  const fs=Math.max(minimum,b.w*.10*(l.scale||1));
  const font=l.font||'Inter',weight=l.bold===false?400:(l.weight||800),style=l.italic?'italic':'normal';
  c.font=`${style} ${weight} ${fs}px ${textFontFamily(font)}`;
  c.textAlign=l.align||'center';c.textBaseline='middle';
  if('letterSpacing' in c)c.letterSpacing=`${fs*((Number(l.letterSpacing)||0)/100)}px`;
  const text=l.text||'Text',maxWidth=b.w*.85,stroke=Math.max(0,Number(l.strokeWidth)||0);
  if(stroke>0){c.strokeStyle=l.strokeColor||'#FFFFFF';c.lineWidth=Math.max(1,fs*(stroke/100));c.lineJoin='round';c.strokeText(text,0,0,maxWidth);}
  c.fillStyle=l.color||'#111111';c.fillText(text,0,0,maxWidth);
}
// @mapping-end drawTextLayer
// @mapping-begin editorDesignBounds
function editorDesignBounds(zone,r,rec=ensureTemplateImage(zone)){
  let b={...r};
  if(rec?.img&&rec?.bounds){
    const sw=rec.img.naturalWidth||rec.img.width,sh=rec.img.naturalHeight||rec.img.height,sb=scaleBounds(rec.bounds,sw,sh,r.w,r.h);
    b={x:r.x+sb.x,y:r.y+sb.y,w:sb.w,h:sb.h};
  }
  return b;
}
// @mapping-end editorDesignBounds
// @mapping-begin drawEditorTextOverlay
function drawEditorTextOverlay(c,zone,r,rec){
  const b=editorDesignBounds(zone,r,rec),z=zoneState(zone);
  (z.layers||[]).forEach(l=>{if(l.visible===false||l.type!=='text')return;c.save();const cx=b.x+b.w/2+(l.x||0)*b.w/200,cy=b.y+b.h/2+(l.y||0)*b.h/200;c.translate(cx,cy);c.rotate((l.rotation||0)*Math.PI/180);drawTextLayer(c,l,b,zone);c.restore();});
}
// @mapping-end drawEditorTextOverlay
// @mapping-begin drawSafeAreaGuide
function drawSafeAreaGuide(c,zone,r,rec){
  const b=editorDesignBounds(zone,r,rec);
  // All-Over Print T-Shirt sleeve editor only: use a much larger safe-area frame.
  // This changes the 2D guide only; production cutlines and the locked 3D mapping stay untouched.
  const tshirtSleeve=product.id==='tshirt'&&(zone==='Left Sleeve'||zone==='Right Sleeve');
  const tshirtBody=product.id==='tshirt'&&(zone==='Front'||zone==='Back');
  const inset=tshirtSleeve?.025:tshirtBody?.045:.075,ix=Math.max((tshirtSleeve||tshirtBody)?4:9,b.w*inset),iy=Math.max((tshirtSleeve||tshirtBody)?4:9,b.h*inset),x=b.x+ix,y=b.y+iy,w=Math.max(10,b.w-ix*2),h=Math.max(10,b.h-iy*2);
  c.save();c.strokeStyle='#FF8A00';c.lineWidth=2;c.setLineDash([9,7]);c.strokeRect(x,y,w,h);c.setLineDash([]);c.fillStyle='#B85F00';c.font='700 10px Inter, sans-serif';c.textAlign='left';c.textBaseline='top';c.fillText('SAFE AREA',x+5,y+5);c.restore();
}
// @mapping-end drawSafeAreaGuide
function imageLayerEstimatedDpi(l,zone=activeZone){
  if(!l||l.type!=='image'||!l.image)return null;const t=product.templates?.[zone],rec=ensureTemplateImage(zone);let tw=t?.width||0,th=t?.height||0;
  if(rec?.bounds){tw=rec.bounds.w;th=rec.bounds.h;}if(!tw||!th)return null;
  const bounds=normalizedLibraryContentBounds(l),fullW=Math.max(1,l.image.naturalWidth||l.image.width),fullH=Math.max(1,l.image.naturalHeight||l.image.height),iw=bounds?fullW*(bounds.right-bounds.left):fullW,ih=bounds?fullH*(bounds.bottom-bounds.top):fullH,base=Math.max(tw/iw,th/ih)*Math.max(.01,Number(l.scale)||1);
  const dpi=300/Math.max(.0001,base);
  return Number.isFinite(l.mirrorSourceDpi)?Math.min(dpi,l.mirrorSourceDpi/Math.max(.01,Number(l.scale)||1)):dpi;
}
// @mapping-begin zoneQuality
function zoneQuality(zone=activeZone){
  const z=zoneState(zone),images=(z.layers||[]).filter(l=>l.visible!==false&&l.type==='image'&&l.image),texts=(z.layers||[]).filter(l=>l.visible!==false&&l.type==='text');
  if(!images.length){if(texts.length)return{tone:'good',label:'Text quality ✓',note:'Text is rendered at the production template resolution.'};return{tone:'neutral',label:'No image to check',note:'Add an image to see estimated print resolution.'};}
  const values=images.map(l=>imageLayerEstimatedDpi(l,zone)).filter(Number.isFinite);if(!values.length)return{tone:'neutral',label:'Resolution unavailable',note:'Source pixel dimensions could not be read.'};
  const dpi=Math.round(Math.min(...values));if(dpi>=240)return{tone:'good',label:`≈ ${dpi} DPI ✓`,note:'Good print resolution at the current design size.'};if(dpi>=150)return{tone:'warn',label:`≈ ${dpi} DPI`,note:'Usable, but increasing the image size further may soften the print.'};return{tone:'bad',label:`≈ ${dpi} DPI ⚠`,note:'Low resolution — this image may print blurry at the current size.'};
}
// @mapping-end zoneQuality
// @mapping-begin activeLayerSafeAreaStatus
function activeLayerSafeAreaStatus(){
  const l=activeLayer();
  if(!l)return{tone:'neutral',label:'No artwork selected',note:'Select a logo, image, or text layer to check its safe-area placement.'};
  if(l.visible===false)return{tone:'neutral',label:'Selected layer is hidden',note:'Show the layer to check its safe-area placement.'};
  if(isFullLockedLibraryBackground(l)||isCutlineBottomArtwork(l)||l.chatBackground)return{tone:'good',label:'Background placement ✓',note:'Full backgrounds are allowed to extend through the safe area to the cut line.'};
  const q=activeLayerScreenRect(l);
  if(!q?.b)return{tone:'neutral',label:'Placement check unavailable',note:'The selected artwork position could not be measured yet.'};
  const b=q.b;
  const tshirtSleeve=product.id==='tshirt'&&(activeZone==='Left Sleeve'||activeZone==='Right Sleeve');
  const tshirtBody=product.id==='tshirt'&&(activeZone==='Front'||activeZone==='Back');
  const inset=tshirtSleeve?.025:tshirtBody?.045:.075;
  const ix=Math.max((tshirtSleeve||tshirtBody)?4:9,b.w*inset),iy=Math.max((tshirtSleeve||tshirtBody)?4:9,b.h*inset);
  const safe={left:b.x+ix,top:b.y+iy,right:b.x+b.w-ix,bottom:b.y+b.h-iy};
  const g=selectionGeometry(l,q);
  const outside=g.corners.some(p=>p.x<safe.left||p.x>safe.right||p.y<safe.top||p.y>safe.bottom);
  return outside
    ?{tone:'warn',label:'Artwork crosses the safe area ⚠',note:'Keep important logos and text inside the orange safe-area guide. Decorative backgrounds may extend to the red cut line.'}
    :{tone:'good',label:'Inside safe area ✓',note:'The selected artwork is inside the recommended safe area.'};
}
// @mapping-end activeLayerSafeAreaStatus
function ensureCustomerUx(){
  if(!document.getElementById('mqdUxStyles')){const style=document.createElement('style');style.id='mqdUxStyles';style.textContent=`.zone-icon{position:relative}.zone-icon.complete::after{content:'✓';position:absolute;right:4px;top:4px;width:14px;height:14px;border-radius:50%;background:#18a558;color:#fff;font-size:9px;font-weight:900;display:grid;place-items:center;box-shadow:0 0 0 2px #fff}.guide-legend{font-size:9px;color:#777;text-align:center;margin-top:-2px;margin-bottom:7px}.guide-legend .cut{color:#EB232D;font-weight:800}.guide-legend .safe{color:#D66F00;font-weight:800}.quality-card{border:1px solid #e5e5e5;border-radius:8px;background:#fafafa;padding:9px;margin-top:8px}.quality-card .q-check+.q-check{margin-top:9px;padding-top:9px;border-top:1px solid #e8e8e8}.quality-card .q-label{font-size:9px;color:#888}.quality-card .q-value{font-size:12px;font-weight:800;margin-top:3px}.quality-card .q-note{font-size:9px;color:#777;line-height:1.35;margin-top:3px}.quality-card .q-check.good .q-value{color:#157c3f}.quality-card .q-check.warn .q-value{color:#9a6100}.quality-card .q-check.bad .q-value{color:#b42318}.quality-card .q-check.neutral .q-value{color:#666}`;document.head.appendChild(style);}
  if(!document.getElementById('guideLegend')){const title=document.querySelector('.zone-title');if(title){const d=document.createElement('div');d.id='guideLegend';d.className='guide-legend';d.innerHTML='<span class="cut">Red</span> = cut / bleed edge &nbsp;·&nbsp; <span class="safe">Orange</span> = keep important text & logos inside';title.insertAdjacentElement('afterend',d);}}
  if(!document.getElementById('printQualityCard')){const status=$('layerControls')?.closest('.section');if(status){const d=document.createElement('div');d.id='printQualityCard';d.className='section quality-card';d.innerHTML='<div id="resolutionCheck" class="q-check neutral"><div class="q-label">Image resolution</div><div id="printQualityValue" class="q-value">—</div><div id="printQualityNote" class="q-note">Select or add artwork to check resolution.</div></div><div id="safeAreaCheck" class="q-check neutral"><div class="q-label">Artwork placement</div><div id="safeAreaValue" class="q-value">—</div><div id="safeAreaNote" class="q-note">Select artwork to check the safe area.</div></div>';status.insertAdjacentElement('afterend',d);}}
}
function renderPrintQuality(){
  ensureCustomerUx();
  const q=zoneQuality(activeZone),resolution=$('resolutionCheck'),value=$('printQualityValue'),note=$('printQualityNote');
  if(resolution&&value&&note){resolution.className='q-check '+q.tone;value.textContent=q.label;note.textContent=q.note+' Estimated against a 300-DPI production target.';}
  const s=activeLayerSafeAreaStatus(),safe=$('safeAreaCheck'),safeValue=$('safeAreaValue'),safeNote=$('safeAreaNote');
  if(safe&&safeValue&&safeNote){safe.className='q-check '+s.tone;safeValue.textContent=s.label;safeNote.textContent=s.note;}
}

// @mapping-begin waterSplashCut
function waterSplashCut(zone,rec){
  const shirt=shirtSplashCutFrame(product.id,zone);if(shirt)return shirt;
  // These masks already use the full printable frame; ignore template annotations.
  if(['shorts','sweat-pants','mask'].includes(product.id))return {left:0,top:0,right:1,bottom:1};
  if(!rec?.bounds||!rec?.cutlineCanvas)return {left:0,top:0,right:1,bottom:1};
  if(rec.waterSplashCut)return rec.waterSplashCut;
  const cut=rec.cutlineCanvas,data=cut.getContext('2d').getImageData(0,0,cut.width,cut.height).data;
  let left=cut.width,right=-1,top=cut.height,bottom=-1;
  for(let y=0;y<cut.height;y++)for(let x=0;x<cut.width;x++)if(data[(y*cut.width+x)*4+3]>12){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  const r=rec.bounds;
  return rec.waterSplashCut=right>=left?{left:(left-r.x)/r.w,right:(right+1-r.x)/r.w,top:(top-r.y)/r.h,bottom:(bottom+1-r.y)/r.h}:{left:0,top:0,right:1,bottom:1};
}
// @mapping-end waterSplashCut
// @mapping-begin drawWaterSplash2
function drawWaterSplash2(c,zone,l,b,preview=false){
  if(!l.image)return;
  const rec=ensureTemplateImage(zone),t=product.templates?.[zone];
  const flatAspect=rec?.bounds&&rec.img&&t?.width?(t.width/t.height)*(rec.bounds.w/(rec.img.naturalWidth||rec.img.width))/(rec.bounds.h/(rec.img.naturalHeight||rec.img.height)):b.w/b.h;
  const content=l.waterSplashContentBounds||(l.waterSplashContentBounds=measureVisibleImageBounds(l.image));
  // Long-sleeve torso UVs already follow the flat pattern, not a projected frame.
  const patternUv=product.id==='long-sleeve-tshirt'&&['Front','Back'].includes(zone);
  drawFittedSplash(c,l.image,content,waterSplashCut(zone,rec),b,flatAspect,preview&&!patternUv,!!l.flipX,!!l.flipY);
}
// @mapping-end drawWaterSplash2
// @mapping-begin drawJacketSplash5Layer
function drawJacketSplash5Layer(c,zone,l,b,preview){
  const rec=ensureTemplateImage(zone),t=product.templates?.[zone];
  if(!l.image||rec?.status!=='ready')return;
  const flatAspect=(t.width/t.height)*(rec.bounds.w/(rec.img.naturalWidth||rec.img.width))/(rec.bounds.h/(rec.img.naturalHeight||rec.img.height));
  const content=l.waterSplashContentBounds||(l.waterSplashContentBounds=measureVisibleImageBounds(l.image));
  drawJacketSplash5(c,l,content,waterSplashCut(zone,rec),b,flatAspect,preview);
}
// @mapping-end drawJacketSplash5Layer
// @mapping-begin drawLayerStack
function drawLayerStack(c,zone,b,preview=false){
  const z=zoneState(zone,true);c.fillStyle=z.background||'#FFFFFF';c.fillRect(b.x,b.y,b.w,b.h);
  (z.layers||[]).forEach(l=>{if(l.visible===false)return;if(isJacketSplash5(product.id,zone,l)){drawJacketSplash5Layer(c,zone,l,b,preview);return;}if(isCutlineBottomArtwork(l)){drawWaterSplash2(c,zone,l,b,preview);return;}c.save();clipShirtSplash(c,product.id,zone,l,b);const cx=b.x+b.w/2+(l.x||0)*b.w/200,cy=b.y+b.h/2+(l.y||0)*b.h/200;c.translate(cx,cy);c.rotate((l.rotation||0)*Math.PI/180);
    if(l.type==='image'&&l.image){drawImageLayer(c,l,b);}
    else if(l.type==='text'){drawTextLayer(c,l,b,zone);}c.restore();});
}
// @mapping-end drawLayerStack
// @mapping-begin renderMaskedZoneCanvas
function renderMaskedZoneCanvas(zone,w,h,includeGuide=false){
  const out=document.createElement('canvas');out.width=w;out.height=h;const ox=out.getContext('2d'),rec=ensureTemplateImage(zone),t=product.templates?.[zone];
  if(product.id==='long-sleeve-tshirt'&&rec?.img&&rec?.maskCanvas&&rec?.bounds){
    const sw=rec.img.naturalWidth||rec.img.width,sh=rec.img.naturalHeight||rec.img.height;
    const b=scaleBounds(rec.bounds,sw,sh,w,h);
    ox.fillStyle=zoneState(zone).background||'#FFFFFF';ox.fillRect(b.x,b.y,b.w,b.h);
    // Use exactly the same artwork frame as the 3D texture, then apply the
    // production silhouette only to this flat panel preview/export.
    ox.drawImage(makeLongSleeveTshirtArtworkCanvas(zone,Math.max(w,h,1600)),b.x,b.y,b.w,b.h);
    ox.globalCompositeOperation='destination-in';ox.drawImage(rec.maskCanvas,0,0,w,h);
    ox.globalCompositeOperation='source-over';
    if(includeGuide){ox.save();ox.globalAlpha=.72;ox.globalCompositeOperation='multiply';ox.drawImage(rec.img,0,0,w,h);ox.restore();}
    return out;
  }
  if(rec?.img&&rec?.maskCanvas&&rec?.bounds){const sw=rec.img.naturalWidth||rec.img.width,sh=rec.img.naturalHeight||rec.img.height,b=scaleBounds(rec.bounds,sw,sh,w,h);drawLayerStack(ox,zone,b);ox.globalCompositeOperation='destination-in';ox.drawImage(rec.maskCanvas,0,0,w,h);ox.globalCompositeOperation='source-over';if(includeGuide){ox.save();ox.globalAlpha=.72;ox.globalCompositeOperation='multiply';ox.drawImage(rec.img,0,0,w,h);ox.restore();}return out;}
  if(t?.shape==='rectangle'||!t?.path){drawLayerStack(ox,zone,{x:0,y:0,w,h});return out;}
  ox.save();traceZonePath(ox,zone,w,h);ox.clip();drawLayerStack(ox,zone,{x:0,y:0,w,h});ox.restore();return out;
}
// @mapping-end renderMaskedZoneCanvas
// @mapping-begin zoneDesignAspect
function zoneDesignAspect(zone){const rec=ensureTemplateImage(zone),t=product.templates?.[zone];if(rec?.artworkAspect)return rec.artworkAspect;if(rec?.bounds)return rec.bounds.w/Math.max(1,rec.bounds.h);if(t?.width&&t?.height)return t.width/t.height;return 1;}
// @mapping-end zoneDesignAspect
// @mapping-begin makeCleanZoneDesignCanvas
function makeCleanZoneDesignCanvas(zone,maxSide=1600){const ratio=zoneDesignAspect(zone);let w,h;if(ratio>=1){w=maxSide;h=Math.max(256,Math.round(maxSide/ratio));}else{h=maxSide;w=Math.max(256,Math.round(maxSide*ratio));}const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';drawLayerStack(x,zone,{x:0,y:0,w,h},true);return c;}
// @mapping-end makeCleanZoneDesignCanvas
// @mapping-begin makeCleanZoneArtworkCanvas
function makeCleanZoneArtworkCanvas(zone,maxSide=1600,textMap={}){const minimum=product.id==='tshirt'&&zone==='Collar'?32:256;const ratio=zoneDesignAspect(zone);let w,h;if(ratio>=1){w=maxSide;h=Math.max(minimum,Math.round(maxSide/ratio));}else{h=maxSide;w=Math.max(minimum,Math.round(maxSide*ratio));}const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';const z=zoneState(zone,true),b={x:0,y:0,w,h};(z.layers||[]).forEach(l=>{if(l.visible===false||textMap.layerFilter&&!textMap.layerFilter(l))return;if(isJacketSplash5(product.id,zone,l)){drawJacketSplash5Layer(x,zone,l,b,textMap.flat!==true);return;}if(isCutlineBottomArtwork(l)){drawWaterSplash2(x,zone,l,b,textMap.flat!==true);return;}x.save();const imageFrame=l.type==='image'?textMap.imageFrame?.(l,b):null;if(imageFrame){x.translate(imageFrame.offsetX*b.w,imageFrame.offsetY*b.h);x.scale(imageFrame.scaleX,1);}else{clipShirtSplash(x,product.id,zone,l,b);}const imageOffset=typeof textMap.imageOffsetY==='function'?Number(textMap.imageOffsetY(l)):Number(textMap.imageOffsetY),layerY=(l.type==='text'?Number(textMap.offsetY):l.type==='image'?imageOffset:0)||0,cx=b.w/2+(l.x||0)*b.w/200,cy=b.h/2+(l.y||0)*b.h/200+layerY*b.h;x.translate(cx,cy);if(l.type==='text'&&textMap.flipX)x.scale(-1,1);x.rotate((l.rotation||0)*Math.PI/180);if(l.type==='text'&&textMap.textScaleY)x.scale(1,textMap.textScaleY);if(l.type==='image'&&l.image)drawImageLayer(x,l,b);else if(l.type==='text')drawTextLayer(x,textMap.textStyle?textMap.textStyle(l):l,b,zone);x.restore();});return c;}
// @mapping-end makeCleanZoneArtworkCanvas

// @mapping-begin makeLongSleeveTshirtArtworkCanvas
function makeLongSleeveTshirtArtworkCanvas(zone,maxSide=1600,preview=false){
  // No per-type shifts or second text pass: preserve layer order, spacing,
  // rotation and scale identically in every zone, including the Collar.
  // Avoid the generic 256px minimum stretching narrow collar textures.
  const ratio=zoneDesignAspect(zone);
  const size=Math.max(maxSide,Math.ceil(256*Math.max(ratio,1/ratio)));
  const artwork=makeCleanZoneArtworkCanvas(zone,size,preview?{imageFrame:(layer,b)=>shirtSplashPreviewFrame(product.id,zone,layer,b)}:{flat:true});
  const c=artwork.getContext('2d');
  // A transparent one-pixel border prevents texture-edge smearing. The same
  // border is present in the 2D artwork; geometry provides the 3D boundaries.
  c.clearRect(0,0,artwork.width,1);c.clearRect(0,artwork.height-1,artwork.width,1);
  c.clearRect(0,0,1,artwork.height);c.clearRect(artwork.width-1,0,1,artwork.height);
  return artwork;
}
// @mapping-end makeLongSleeveTshirtArtworkCanvas

// @mapping-begin editorRect
function editorRect(zone=activeZone,w=editorCanvas.width,h=editorCanvas.height){
  const t=product.templates?.[zone],padX=82,padY=68,maxW=Math.max(120,w-padX*2),maxH=Math.max(120,h-padY*2);
  const tw=t?.width||1000,th=t?.height||1000,scale=Math.min(maxW/tw,maxH/th),dw=Math.round(tw*scale),dh=Math.round(th*scale);
  return{x:Math.round((w-dw)/2),y:Math.round((h-dh)/2),w:dw,h:dh};
}
// @mapping-end editorRect
// @mapping-begin drawGridLines
function drawGridLines(c,r,viewport=r){
  // A single panel-centered lattice covers the entire visible editor. Four
  // minor squares per major square match the alignment guide reference.
  const step=Math.max(24,Math.round(Math.min(r.w,r.h)/14));
  const cx=r.x+r.w/2,cy=r.y+r.h/2;
  c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';
  const line=(x1,y1,x2,y2,major)=>{
    c.setLineDash(major?[]:[4,3]);
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);
    // A light under-stroke keeps the same grid legible on dark artwork as
    // well as white canvas, without changing any customer layer pixels.
    c.strokeStyle=major?'rgba(255,255,255,.48)':'rgba(255,255,255,.30)';
    c.lineWidth=major?2.5:1.5;c.stroke();
    c.strokeStyle=major?'rgba(100,100,100,.60)':'rgba(100,100,100,.34)';
    c.lineWidth=major?1.5:.75;c.stroke();
  };
  for(let i=Math.ceil((viewport.x-cx)/step);i<=Math.floor((viewport.x+viewport.w-cx)/step);i++){
    const x=cx+i*step;line(x,viewport.y,x,viewport.y+viewport.h,i%4===0);
  }
  for(let i=Math.ceil((viewport.y-cy)/step);i<=Math.floor((viewport.y+viewport.h-cy)/step);i++){
    const y=cy+i*step;line(viewport.x,y,viewport.x+viewport.w,y,i%4===0);
  }
  c.restore();
}
// @mapping-end drawGridLines
// @mapping-begin drawTemplateGuide
function drawTemplateGuide(c,zone,r,alpha=.46){
  const img=templateImageFor(zone);if(!img)return;c.save();c.globalAlpha=alpha;c.globalCompositeOperation='multiply';c.drawImage(img,r.x,r.y,r.w,r.h);c.restore();
}
// @mapping-end drawTemplateGuide
// @mapping-begin drawZoneLayersRect
function drawZoneLayersRect(c,zone,r){
  const z=zoneState(zone,true)||{background:'#FFFFFF',layers:[]};c.fillStyle=z.background||'#FFFFFF';c.fillRect(r.x,r.y,r.w,r.h);
  (z.layers||[]).forEach(l=>{if(l.visible===false)return;c.save();const cx=r.x+r.w/2+(l.x||0)*r.w/200,cy=r.y+r.h/2+(l.y||0)*r.h/200;c.translate(cx,cy);c.rotate((l.rotation||0)*Math.PI/180);
    if(l.type==='image'&&l.image){drawImageLayer(c,l,r);}
    else if(l.type==='text'){drawTextLayer(c,l,r);}c.restore();});
}
// @mapping-end drawZoneLayersRect
// @mapping-begin drawProductionZone
function drawProductionZone(c,zone,w,h){c.clearRect(0,0,w,h);const masked=renderMaskedZoneCanvas(zone,w,h,false);c.drawImage(masked,0,0,w,h);}
// @mapping-end drawProductionZone


// @mapping-begin traceZonePath
function traceZonePath(c,zone,w,h){
  c.beginPath();
  if(zone==='Front'||zone==='Back'){
    const back=zone==='Back';
    c.moveTo(w*.20,h*.08);c.lineTo(w*.35,h*.04);
    c.bezierCurveTo(w*.38,h*.10,w*.41,h*(back?.11:.17),w*.50,h*(back?.12:.20));
    c.bezierCurveTo(w*.59,h*(back?.11:.17),w*.62,h*.10,w*.65,h*.04);
    c.lineTo(w*.80,h*.08);c.lineTo(w*.82,h*.18);c.bezierCurveTo(w*.80,h*.24,w*.82,h*.28,w*.86,h*.31);
    c.lineTo(w*.80,h*.90);c.lineTo(w*.20,h*.90);c.lineTo(w*.14,h*.31);c.bezierCurveTo(w*.18,h*.28,w*.20,h*.24,w*.18,h*.18);c.closePath();
  }else if(zone==='Left Sleeve'||zone==='Right Sleeve'){
    c.moveTo(w*.14,h*.23);c.lineTo(w*.82,h*.12);c.lineTo(w*.90,h*.76);c.lineTo(w*.22,h*.90);c.closePath();
  }else if(zone==='Collar'){
    c.moveTo(w*.08,h*.30);c.bezierCurveTo(w*.27,h*.05,w*.73,h*.05,w*.92,h*.30);c.lineTo(w*.82,h*.72);c.bezierCurveTo(w*.66,h*.53,w*.34,h*.53,w*.18,h*.72);c.closePath();
  }else if(zone==='Hood'){
    c.moveTo(w*.12,h*.72);c.bezierCurveTo(w*.10,h*.18,w*.31,h*.07,w*.50,h*.10);c.bezierCurveTo(w*.69,h*.07,w*.90,h*.18,w*.88,h*.72);c.bezierCurveTo(w*.67,h*.88,w*.33,h*.88,w*.12,h*.72);c.closePath();
  }else if(zone==='Entire Mask'){
    c.rect(0,0,w,h);
  }else if(zone==='Built-In Mask'){
    c.roundRect(w*.10,h*.20,w*.80,h*.60,w*.12);
  }else if(zone==='Front Panel'){
    c.moveTo(w*.24,h*.88);c.lineTo(w*.15,h*.18);c.quadraticCurveTo(w*.50,h*.02,w*.85,h*.18);c.lineTo(w*.76,h*.88);c.closePath();
  }else if(zone==='Top of Bill'){
    c.ellipse(w*.50,h*.52,w*.41,h*.28,0,0,Math.PI*2);
  }else{
    c.roundRect(w*.12,h*.10,w*.76,h*.80,w*.05);
  }
}
// @mapping-end traceZonePath
// @mapping-begin fitRect
function fitRect(){const pad=58;const w=editorCanvas.width-pad*2,h=editorCanvas.height-pad*2;return{x:pad,y:pad,w,h};}
// @mapping-end fitRect

// @mapping-begin drawZoneComposite
function drawZoneComposite(targetCtx,w,h,includeGuides=false){
  const r=editorRect(activeZone,w,h),rec=ensureTemplateImage(activeZone);
  targetCtx.save();
  targetCtx.clearRect(0,0,w,h);
  targetCtx.translate(w/2,h/2);
  targetCtx.scale(editorZoom,editorZoom);
  targetCtx.translate(-w/2,-h/2);
  const drawAlignmentGrid=()=>{
    if(!showGrid||!includeGuides)return;
    // Undo the zoom only for the visible bounds, keeping the lattice anchored
    // to the same garment frame while it extends past every print-zone edge.
    const vw=w/editorZoom,vh=h/editorZoom;
    drawGridLines(targetCtx,r,{x:(w-vw)/2,y:(h-vh)/2,w:vw,h:vh});
  };

  if(rec?.img&&rec?.maskCanvas&&rec?.bounds){
    // Render the T-shirt editor at the same aspect as its print export.
    const t=product.templates?.[activeZone];
    const tshirtEditorScale=product.id==='tshirt'?Math.min(1,1600/Math.max(t.width,t.height)):null;
    const source=renderMaskedZoneCanvas(activeZone,tshirtEditorScale?Math.round(t.width*tshirtEditorScale):rec.img.naturalWidth||rec.img.width,tshirtEditorScale?Math.round(t.height*tshirtEditorScale):rec.img.naturalHeight||rec.img.height,false);
    targetCtx.drawImage(source,r.x,r.y,r.w,r.h);

    // Show the helper artwork only before the customer starts designing.
    // Once a zone has content, customer artwork/text gets visual priority.
    const solidBackground=(zoneState(activeZone).background||'#FFFFFF').toUpperCase()!=='#FFFFFF';
    if(!solidBackground&&!zoneHasContent(activeZone)){
      targetCtx.save();
      targetCtx.globalAlpha=.34;
      targetCtx.globalCompositeOperation='multiply';
      targetCtx.drawImage(rec.img,r.x,r.y,r.w,r.h);
      targetCtx.restore();
    }

    // The physical sleeve/collar masks can contain blank internal regions.
    // Redraw text in the editor design frame so it is always easy to see and edit,
    // while the 3D/production rendering remains unchanged.
    // Lightweight Jacket 2D editor only: render text once. The masked source
    // already contains the customer text, so the generic helper overlay would
    // draw a second copy on top. Other products keep their approved behavior.
    const hoodMaskSleeve=product.id==='hood-mask-shirt'&&activeZone.includes('Sleeve');
    const longPoloCollar=product.id==='long-sleeve-polo'&&activeZone==='Collar';
    // T-shirt text is already rendered inside the exact masked design frame above.
    // Do not paint a second editor-only copy; keeping one rendering path makes
    // Front/Back/Sleeves/Collar placement correspond to the same normalized
    // coordinates consumed by the locked 3D UV textures.
    if(product.id!=='sweat-pants'&&product.id!=='tshirt'&&product.id!=='long-sleeve-tshirt'&&product.id!=='lightweight-jacket'&&product.id!=='shorts'&&product.id!=='hooded-long-sleeve'&&!hoodMaskSleeve&&!longPoloCollar)drawEditorTextOverlay(targetCtx,activeZone,r,rec);
    drawAlignmentGrid();
    drawSafeAreaGuide(targetCtx,activeZone,r,rec);

    // Production cut/sew lines are always drawn last in true red so they stay
    // visible over black, white, artwork or any other customer background.
    if(rec.cutlineCanvas){
      targetCtx.save();
      targetCtx.globalAlpha=1;
      targetCtx.globalCompositeOperation='source-over';
      // Preserve true-red production cut/sew lines while keeping them readable over similar fill colors.
      targetCtx.shadowColor='rgba(255,255,255,.98)';
      targetCtx.shadowBlur=5;
      targetCtx.shadowOffsetX=0;
      targetCtx.shadowOffsetY=0;
      targetCtx.drawImage(rec.cutlineCanvas,r.x,r.y,r.w,r.h);
      targetCtx.shadowBlur=0;
      targetCtx.drawImage(rec.cutlineCanvas,r.x,r.y,r.w,r.h);
      targetCtx.restore();
    }
  }else{
    targetCtx.save();
    targetCtx.translate(r.x,r.y);
    traceZonePath(targetCtx,activeZone,r.w,r.h);
    targetCtx.clip();
    drawLayerStack(targetCtx,activeZone,{x:0,y:0,w:r.w,h:r.h});
    targetCtx.restore();
    drawAlignmentGrid();
    // Fallback red guide for zones without a production-template bitmap.
    targetCtx.save();
    targetCtx.translate(r.x,r.y);
    targetCtx.setLineDash([12,9]);
    targetCtx.strokeStyle='#EB232D';
    targetCtx.lineWidth=2;
    traceZonePath(targetCtx,activeZone,r.w,r.h);
    targetCtx.stroke();
    targetCtx.restore();
  }
  targetCtx.restore();
}
// @mapping-end drawZoneComposite
function activeLayerScreenRect(l=activeLayer()){
  if(!l||isEmptyTemplateLogo(l))return null;const r=editorRect(),rec=ensureTemplateImage(activeZone);let b=r;
  if(rec?.img&&rec?.bounds){const sw=rec.img.naturalWidth||rec.img.width,sh=rec.img.naturalHeight||rec.img.height,sb=scaleBounds(rec.bounds,sw,sh,r.w,r.h);b={x:r.x+sb.x,y:r.y+sb.y,w:sb.w,h:sb.h};}
  const cx=b.x+b.w/2+(l.x||0)*b.w/200,cy=b.y+b.h/2+(l.y||0)*b.h/200;
  if(l.type==='image'&&l.image){
    if(isFullLockedLibraryBackground(l))return{x:b.x,y:b.y,w:b.w,h:b.h,cx:b.x+b.w/2,cy:b.y+b.h/2,b,fullW:b.w,fullH:b.h,crop:{left:0,top:0,right:0,bottom:0}};
    const crop=l.crop||{left:0,top:0,right:0,bottom:0},left=Math.max(0,Math.min(.45,Number(crop.left)||0)),top=Math.max(0,Math.min(.45,Number(crop.top)||0)),right=Math.max(0,Math.min(.45,Number(crop.right)||0)),bottom=Math.max(0,Math.min(.45,Number(crop.bottom)||0));
    const fullW=Math.max(1,l.image.width),fullH=Math.max(1,l.image.height),base=Math.max(b.w/fullW,b.h/fullH),scale=base*(l.scale||1),iw=fullW*scale,ih=fullH*scale;
    const x=cx-iw/2+iw*left,y=cy-ih/2+ih*top,w=iw*(1-left-right),h=ih*(1-top-bottom);
    return{x,y,w,h,cx,cy,b,fullW:iw,fullH:ih,crop};
  }
  const fs=Math.max(18,b.w*.10*(l.scale||1));return{x:cx-b.w*.22,y:cy-fs*.75,w:b.w*.44,h:fs*1.5,cx,cy,b};
}
// @mapping-begin rotateSelectionPoint
function rotateSelectionPoint(x,y,cx,cy,a){const dx=x-cx,dy=y-cy,co=Math.cos(a),si=Math.sin(a);return{x:cx+dx*co-dy*si,y:cy+dx*si+dy*co};}
// @mapping-end rotateSelectionPoint
// @mapping-begin selectionGeometry
function selectionGeometry(l,q){
  const a=(Number(l.rotation)||0)*Math.PI/180,cx=q.cx,cy=q.cy;
  const raw=[[q.x,q.y],[q.x+q.w,q.y],[q.x+q.w,q.y+q.h],[q.x,q.y+q.h]];
  const corners=raw.map(([x,y])=>rotateSelectionPoint(x,y,cx,cy,a));
  const top=rotateSelectionPoint(q.x+q.w/2,q.y,cx,cy,a),rotateHandle=rotateSelectionPoint(q.x+q.w/2,q.y-34,cx,cy,a);
  const edgeRaw=[
    [q.x,q.y+q.h/2,'l'],
    [q.x+q.w,q.y+q.h/2,'r'],
    [q.x+q.w/2,q.y,'t'],
    [q.x+q.w/2,q.y+q.h,'b']
  ];
  const cropHandles=[
    {...corners[0],id:'tl'},{...corners[1],id:'tr'},{...corners[2],id:'br'},{...corners[3],id:'bl'},
    ...edgeRaw.map(([x,y,id])=>({...rotateSelectionPoint(x,y,cx,cy,a),id}))
  ];
  return{corners,top,rotateHandle,resizeHandles:corners,cropHandles};
}
// @mapping-end selectionGeometry
// @mapping-begin drawSelectionOverlay
function drawSelectionOverlay(){
  const l=activeLayer(),q=activeLayerScreenRect();if(!l||!q)return;ctx.save();
  if(mobileEditorView()){ctx.translate(editorCanvas.width/2,editorCanvas.height/2);ctx.scale(editorZoom,editorZoom);ctx.translate(-editorCanvas.width/2,-editorCanvas.height/2);}
  ctx.lineWidth=2;
  if(isLockedLibraryLayer(l)){
    const g=selectionGeometry(l,q);ctx.strokeStyle='#ff6b00';ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(g.corners[0].x,g.corners[0].y);for(let i=1;i<4;i++)ctx.lineTo(g.corners[i].x,g.corners[i].y);ctx.closePath();ctx.stroke();ctx.setLineDash([]);
    const memberRule=designs[product.id]?.teamMaster&&l.type==='text'?window.MQDTeamMaster?.rules.find(r=>r.zone===activeZone&&r.layerId===l.templateLayerId&&r.role==='text'):null;
    ctx.fillStyle='#ff6b00';ctx.font='700 13px Inter, sans-serif';ctx.fillText(memberRule?.allowMove?'Drag to move name':memberRule?'Edit name using its field':'Locked',g.corners[0].x,g.corners[0].y-9);
  }else if(cropMode&&l.type==='image'){
    const g=selectionGeometry(l,q);
    ctx.strokeStyle='#ff6b00';ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(g.corners[0].x,g.corners[0].y);for(let i=1;i<4;i++)ctx.lineTo(g.corners[i].x,g.corners[i].y);ctx.closePath();ctx.stroke();ctx.setLineDash([]);
    for(const handle of g.cropHandles){
      const side=handle.id.length===1,size=side?10:12;
      ctx.fillStyle='#fff';ctx.strokeStyle='#ff6b00';ctx.beginPath();ctx.rect(handle.x-size/2,handle.y-size/2,size,size);ctx.fill();ctx.stroke();
    }
  }else{
    const g=selectionGeometry(l,q);ctx.strokeStyle='#1b78ff';ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(g.corners[0].x,g.corners[0].y);for(let i=1;i<4;i++)ctx.lineTo(g.corners[i].x,g.corners[i].y);ctx.closePath();ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.moveTo(g.top.x,g.top.y);ctx.lineTo(g.rotateHandle.x,g.rotateHandle.y);ctx.stroke();
    ctx.fillStyle='#fff';ctx.strokeStyle='#1b78ff';
    for(const handle of g.resizeHandles){ctx.beginPath();ctx.rect(handle.x-6,handle.y-6,12,12);ctx.fill();ctx.stroke();}
    ctx.beginPath();ctx.arc(g.rotateHandle.x,g.rotateHandle.y,7,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  ctx.restore();
}
// @mapping-end drawSelectionOverlay
// @mapping-begin drawEditor
function drawEditor(){ctx.clearRect(0,0,editorCanvas.width,editorCanvas.height);drawZoneComposite(ctx,editorCanvas.width,editorCanvas.height,true);drawSelectionOverlay();flatMockup?.update();}
// @mapping-end drawEditor
// @mapping-begin makeZoneTextureCanvas
function makeZoneTextureCanvas(zone){return makeCleanZoneDesignCanvas(zone,1600);}
// @mapping-end makeZoneTextureCanvas
// @mapping-begin zoneHasContent
function zoneHasContent(zone){const z=zoneState(zone,true);return z&&((z.background||'#FFFFFF').toUpperCase()!=='#FFFFFF'||(z.layers||[]).length);}
// @mapping-end zoneHasContent
const MQD_BACKGROUND_REMOVAL_ENABLED=true;
const MQD_REMOVE_BACKGROUND_URL='https://gsxuhpffgdffsqksrkrf.supabase.co/functions/v1/mqd-remove-background';
const MQD_SUPABASE_PUBLISHABLE_KEY='sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
function blobDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error('Could not read the processed image.'));reader.readAsDataURL(blob);});}
function loadImageElement(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('The processed image could not be opened.'));image.src=src;});}
function noBackgroundFilename(filename='artwork.png'){const base=String(filename||'artwork').replace(/\.[^.]+$/,'')||'artwork';return base+'-no-background.png';}
async function removeBackgroundActive(){
 const layer=activeLayer();if(!layer||layer.type!=='image'||layer.libraryAssetId||layer.templateRole||!layer.src)return;
 const button=$('removeImageBackground'),restore=$('restoreImageBackground'),status=$('backgroundRemovalStatus');
 const old=button?.textContent||'Remove Background';
 if(button){button.disabled=true;button.textContent='Removing…';}
 if(restore)restore.disabled=true;
 if(status)status.textContent='AI is separating the logo from its background…';
 try{
   const source=await fetch(layer.src);if(!source.ok)throw new Error('The uploaded artwork could not be read.');
   const blob=await source.blob();
   const form=new FormData();form.append('image_file',blob,layer.filename||'artwork.png');
   const accessToken=await window.MQDCustomerAuth?.getAccessToken?.().catch?.(()=> '')||'';
   const headers={apikey:MQD_SUPABASE_PUBLISHABLE_KEY};
   if(accessToken)headers.Authorization='Bearer '+accessToken;
   const response=await fetch(MQD_REMOVE_BACKGROUND_URL,{method:'POST',headers,body:form});
   if(!response.ok){
     const result=await response.json().catch(()=>({}));
     throw new Error(result.error||'Background removal could not finish.');
   }
   const processed=await response.blob();
   if(!processed.size)throw new Error('Background removal returned an empty image.');
   const src=await blobDataUrl(processed),image=await loadImageElement(src);
   snapshot();
   if(!layer.backgroundRemoved){
     layer.backgroundOriginalSrc=layer.src;
     layer.originalFilename=layer.originalFilename||layer.filename||'artwork.png';
   }
   layer.src=src;layer.image=image;layer.backgroundRemoved=true;layer.backgroundRemovalProvider='photoroom';layer.backgroundRemovedFilename=noBackgroundFilename(layer.originalFilename||layer.filename);delete layer.storagePath;
   cropMode=false;renderAll();
   if(status)status.textContent='Background removed ✓  Restore Original is available below.';
 }catch(error){
   console.error('MQD background removal failed',error);
   if(status)status.textContent=error?.message||String(error);
   alert('Background removal could not finish: '+(error?.message||String(error)));
 }finally{
   if(button){button.disabled=false;button.textContent=old;}
   if(restore)restore.disabled=false;
 }
}
async function restoreBackgroundActive(){
 const layer=activeLayer();if(!layer||layer.type!=='image'||layer.libraryAssetId||layer.templateRole||!layer.backgroundOriginalSrc)return;
 try{
   const image=await loadImageElement(layer.backgroundOriginalSrc);
   snapshot();layer.src=layer.backgroundOriginalSrc;layer.image=image;layer.backgroundRemoved=false;delete layer.storagePath;cropMode=false;renderAll();
   const status=$('backgroundRemovalStatus');if(status)status.textContent='Original artwork restored.';
 }catch(error){console.error(error);alert('The original artwork could not be restored on this device.');}
}

function renderProducts(){const sel=$('productSelect');sel.innerHTML='';catalog.forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=`${p.name} — $${Number(p.price).toFixed(2)}`;sel.appendChild(o);});sel.value=product.id;}
function zoneIconLabel(z){if(z==='Front')return'▰\nFront';if(z==='Back')return'▱\nBack';if(z.includes('Sleeve'))return'▭\n'+(z.startsWith('Left')?'L Sleeve':'R Sleeve');if(z==='Collar')return'⌒\nCollar';if(z==='Hood')return'◠\nHood';return z;}
function renderZones(){const rail=$('zoneRail');rail.innerHTML='';product.zones.forEach(z=>{const b=document.createElement('button');b.className='zone-icon'+(z===activeZone?' active':'')+(zoneHasContent(z)?' complete':'');b.innerHTML=escapeHtml(zoneIconLabel(z)).replace('\n','<br>');b.title=zoneHasContent(z)?z+' — design added':z+' — not designed yet';b.onclick=()=>selectZone(z);rail.appendChild(b);});}
// @mapping-begin maxLayerScale
function maxLayerScale(layer=activeLayer()){
  // Text can be scaled to twice its previous maximum without changing
  // image sizing limits or any garment mapping/calibration.
  if(layer?.type==='text'){
    if(product.id==='lightweight-jacket')return 5.2;
    if(product.id==='sweat-pants'&&(activeZone==='Front'||activeZone==='Back'))return 8;
    return 4.4;
  }
  if(product.id==='lightweight-jacket')return 2.6;
  return 2.2;
}
// @mapping-end maxLayerScale
function reorderLayer(id,targetId){
  const arr=zoneState().layers,from=arr.findIndex(l=>l.id===id),to=arr.findIndex(l=>l.id===targetId);
  if(arr.some(l=>l.templateRole))return;
  if(from<0||to<0||from===to)return;
  snapshot();
  const [layer]=arr.splice(from,1);arr.splice(to,0,layer);
  activeLayerId=id;renderAll();
}
function renderLayerPanel(){
  const wrap=$('layers'),empty=$('emptyLayers'),controlsEl=$('layerControls'),textControls=$('textControls');
  wrap.innerHTML='';const arr=zoneState().layers;empty.classList.toggle('hidden',arr.length>0);
  // The layer at the TOP of this list is also the layer visually rendered on top.
  const panelOrder=arr.filter(l=>!isEmptyTemplateLogo(l)).reverse();
  panelOrder.forEach((l,index)=>{const locked=isLockedLibraryLayer(l),d=document.createElement('div');d.className='layer'+(l.id===activeLayerId?' active':'')+(locked?' locked-library':'');d.draggable=true;d.dataset.layerId=l.id;d.title='Drag to change layer order. Top layer appears in front.';d.innerHTML=`<div class="layer-head"><div><div class="layer-name">${escapeHtml(l.label)}</div><div class="layer-meta">${escapeHtml(activeZone)} · ${l.type==='image'?'Image':'Text'}${locked?' · position locked':''}${l.visible===false?' · hidden':''}</div></div><span>${locked?'🔒':'↕'} ${l.type==='image'?'▧':'T'}</span></div>`;
    const actions=document.createElement('div');actions.className='layer-order-actions';
    for(const [offset,label] of [[-1,'Move up'],[1,'Move down']]){
      const button=document.createElement('button');button.type='button';button.textContent=offset<0?'↑':'↓';button.title=label;button.disabled=!!l.templateRole||!panelOrder[index+offset];button.setAttribute('aria-label',`${label}: ${l.label}`);
      button.onclick=e=>{e.stopPropagation();const target=panelOrder[index+offset];if(target)reorderLayer(l.id,target.id);};actions.appendChild(button);
    }
    d.appendChild(actions);
    const quick=document.createElement('div');quick.className='layer-inline-actions';
    const addQuick=(label,html,handler,{disabled=false,danger=false,iconOnly=false}={})=>{
      const button=document.createElement('button');button.type='button';button.className='layer-inline-action'+(danger?' danger':'')+(iconOnly?' icon-only':'');button.title=label;button.setAttribute('aria-label',label);button.disabled=disabled;button.innerHTML=html;
      button.onclick=e=>{e.stopPropagation();activeLayerId=l.id;handler();};quick.appendChild(button);return button;
    };
    addQuick('Fill layer','Fill',()=>{
      if(isLockedLibraryLayer(l))return;
      snapshot();l.x=0;l.y=0;l.scale=1;l.rotation=0;activeLayerId=l.id;renderAll();
    },{disabled:locked});
    const eye=l.visible===false
      ?'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.7a2 2 0 0 0 2.7 2.7"/><path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c5.5 0 9 5 9 5a17 17 0 0 1-2.4 2.9"/><path d="M6.6 6.7C4.3 8.2 3 10 3 10s3.5 5 9 5c1 0 1.9-.2 2.7-.4"/></svg>'
      :'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>';
    addQuick(l.visible===false?'Show layer':'Hide layer',eye,()=>{
      if(l.templateRole)return;snapshot();l.visible=l.visible===false;activeLayerId=l.id;renderAll();
    },{iconOnly:true,disabled:!!l.templateRole});
    addQuick('Delete layer','<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M7 7l1 13h8l1-13"/><path d="M10 10v7M14 10v7"/></svg>',()=>{
      if(l.templateRole)return;const layers=zoneState().layers,index=layers.findIndex(row=>row.id===l.id);if(index<0)return;
      snapshot();layers.splice(index,1);activeLayerId=layers.at(-1)?.id||null;renderAll();
    },{danger:true,iconOnly:true,disabled:!!l.templateRole});
    d.querySelector('.layer-head')?.appendChild(quick);
    d.onclick=()=>{activeLayerId=l.id;renderLayerPanel();renderPrintQuality();drawEditor();};
    d.ondragstart=e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',l.id);d.classList.add('dragging-layer');};
    d.ondragend=()=>d.classList.remove('dragging-layer');
    d.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';d.classList.add('layer-drop-target');};
    d.ondragleave=()=>d.classList.remove('layer-drop-target');
    d.ondrop=e=>{e.preventDefault();d.classList.remove('layer-drop-target');reorderLayer(e.dataTransfer.getData('text/plain'),l.id);};
    wrap.appendChild(d);});
  const l=isEmptyTemplateLogo(activeLayer())?null:activeLayer();controlsEl.classList.toggle('hidden',!l);
  window.dispatchEvent(new CustomEvent('mqd:selection-changed',{detail:mobileSelection()}));
  if(!l){textControls?.classList.add('hidden');return;}
  // Lightweight Jacket 2D editor gets a little more sizing range without
  // changing any garment geometry or any other product's controls.
  $('layerScale').max=String(Math.round(maxLayerScale(l)*100));
  const locked=isLockedLibraryLayer(l);$('selectedLayerLabel').textContent=l.label+(locked?' · Locked':'');$('layerX').value=l.x||0;$('layerY').value=l.y||0;$('layerScale').value=Math.round((l.scale||1)*100);$('layerRotation').value=l.rotation||0;$('layerXVal').textContent=l.x||0;$('layerYVal').textContent=l.y||0;$('layerScaleVal').textContent=Math.round((l.scale||1)*100);$('layerRotationVal').textContent=(l.rotation||0)+'°';$('toggleLayer').textContent=l.visible===false?'Show':'Hide';
  for(const id of['layerX','layerY','layerScale','layerRotation','fillLayer'])$(id).disabled=locked;
  for(const id of['flipXTool','flipYTool','alignTool','cropTool','resetTool'])$(id).disabled=locked;
  $('duplicateTool').disabled=!!(l.libraryAssetId&&!locked);
  const cloneAllButton=$('cloneAllTool');
  if(cloneAllButton){
    cloneAllButton.disabled=!!(l.libraryAssetId&&!locked);
    cloneAllButton.title=locked?'Duplicate this locked MQD artwork to every available print zone':'Duplicate the selected layer to every print zone';
  }
  $('deleteLayer').disabled=!!l.templateRole;$('toggleLayer').disabled=!!l.templateRole;
  $('duplicateTool').disabled=!!l.templateRole||$('duplicateTool').disabled;
  if(cloneAllButton&&l.templateRole)cloneAllButton.disabled=true;
  $('duplicateTool').title=locked?'Duplicate this locked MQD artwork to one selected print zone':'Duplicate the selected layer';
  let note=$('lockedLayerNote');if(locked&&!note){note=document.createElement('div');note.id='lockedLayerNote';note.className='locked-note';controlsEl.insertBefore(note,controlsEl.querySelector('.action-row'));}if(note){note.textContent=l.templateRole?'Use the Customize your look fields to replace this logo or edit business details. Approved artwork stays locked.':'This MQD artwork is locked to its approved position. You can change its layer order, add it to other print zones, hide it, or remove it.';note.classList.toggle('hidden',!locked);}
  let lockedActions=$('lockedLibraryDuplicateActions');
  if(locked&&!lockedActions){
    lockedActions=document.createElement('div');lockedActions.id='lockedLibraryDuplicateActions';lockedActions.className='locked-duplicate-actions';
    const title=document.createElement('div');title.className='locked-duplicate-title';title.textContent='Use this MQD background on more zones';
    const row=document.createElement('div');row.className='locked-duplicate-row';
    const select=document.createElement('select');select.id='lockedDuplicateZone';select.className='input';select.setAttribute('aria-label','Choose another print zone');
    const addOne=document.createElement('button');addOne.id='lockedDuplicateOne';addOne.type='button';addOne.className='btn';addOne.textContent='Add to Zone';
    const addAll=document.createElement('button');addAll.id='lockedDuplicateAll';addAll.type='button';addAll.className='btn orange';addAll.textContent='Add to All Other Zones';
    addOne.onclick=async()=>{const layer=activeLayer(),zone=select.value;if(!layer||!isLockedLibraryLayer(layer)||!zone)return;addOne.disabled=true;try{await duplicateLockedLibraryToZone(layer,zone);}finally{addOne.disabled=false;}};
    addAll.onclick=async()=>{const layer=activeLayer();if(!layer||!isLockedLibraryLayer(layer))return;addAll.disabled=true;try{await cloneLockedLibraryToAllZones(layer);}finally{addAll.disabled=false;}};
    row.append(select,addOne);lockedActions.append(title,row,addAll);controlsEl.insertBefore(lockedActions,controlsEl.querySelector('.action-row'));
  }
  if(lockedActions){
    lockedActions.classList.toggle('hidden',!!l.templateRole||!locked||product.zones.length<2);
    if(locked&&product.zones.length>1){
      const select=lockedActions.querySelector('#lockedDuplicateZone'),addOne=lockedActions.querySelector('#lockedDuplicateOne'),addAll=lockedActions.querySelector('#lockedDuplicateAll');
      const availableZones=product.zones.filter(zone=>zone!==activeZone&&!zoneState(zone).layers.some(layer=>layer.libraryAssetId===l.libraryAssetId));
      select.innerHTML='';
      for(const zone of availableZones){const option=document.createElement('option');option.value=zone;option.textContent=zone;select.appendChild(option);}
      addOne.disabled=!availableZones.length;
      addAll.disabled=!availableZones.length;
      if(!availableZones.length){const option=document.createElement('option');option.value='';option.textContent='Already added everywhere';select.appendChild(option);}
    }
  }

  // Mobile customer-uploaded images: show the same zone-copy controls directly
  // under the selected image after it has been added from the device.
  let customerImageActions=$('customerImageDuplicateActions');
  const customerImage=l.type==='image'&&!l.libraryAssetId&&!l.templateRole;
  if(customerImage&&!customerImageActions){
    customerImageActions=document.createElement('div');
    customerImageActions.id='customerImageDuplicateActions';
    customerImageActions.className='locked-duplicate-actions';
    const title=document.createElement('div');
    title.className='locked-duplicate-title';
    title.textContent='Use this picture on more zones';
    const row=document.createElement('div');
    row.className='locked-duplicate-row';
    const select=document.createElement('select');
    select.id='customerDuplicateZone';
    select.className='input';
    select.setAttribute('aria-label','Choose another print zone');
    const addOne=document.createElement('button');
    addOne.id='customerDuplicateOne';
    addOne.type='button';
    addOne.className='btn';
    addOne.textContent='Add to Zone';
    const addAll=document.createElement('button');
    addAll.id='customerDuplicateAll';
    addAll.type='button';
    addAll.className='btn orange';
    addAll.textContent='Add to All Other Zones';
    addOne.onclick=()=>{
      const layer=activeLayer(),zone=select.value;
      if(!layer||layer.type!=='image'||layer.libraryAssetId||!zone)return;
      duplicateActiveToZone(zone);
    };
    addAll.onclick=()=>{
      const layer=activeLayer();
      if(!layer||layer.type!=='image'||layer.libraryAssetId)return;
      cloneActiveToAllZones();
    };
    row.append(select,addOne);
    customerImageActions.append(title,row,addAll);
    controlsEl.insertBefore(customerImageActions,controlsEl.querySelector('.action-row'));
  }
  if(customerImageActions){
    const show=customerImage&&product.zones.length>1&&window.matchMedia('(max-width:850px)').matches;
    customerImageActions.classList.toggle('hidden',!show);
    if(show){
      const select=customerImageActions.querySelector('#customerDuplicateZone');
      const addOne=customerImageActions.querySelector('#customerDuplicateOne');
      const addAll=customerImageActions.querySelector('#customerDuplicateAll');
      const availableZones=product.zones.filter(zone=>zone!==activeZone&&zoneState(zone).layers.length<maxZoneLayers(product,zone));
      select.innerHTML='';
      for(const zone of availableZones){
        const option=document.createElement('option');
        option.value=zone;option.textContent=zone;select.appendChild(option);
      }
      addOne.disabled=!availableZones.length;
      addAll.disabled=!availableZones.length;
      if(!availableZones.length){
        const option=document.createElement('option');
        option.value='';option.textContent='No available zones';select.appendChild(option);
      }
    }
  }
  const isText=l.type==='text',imageQuick=$('imageQuickControls');textControls?.classList.toggle('hidden',!isText||(!!l.templateRole&&!isEditableTemplateLayer(l)));$('cropHint')?.classList.toggle('hidden',!(cropMode&&l.type==='image'));$('cropTool')?.classList.toggle('active-tool',cropMode&&l.type==='image');
  let bgTools=$('backgroundRemovalTools');
  if(!bgTools&&imageQuick){
    bgTools=document.createElement('div');bgTools.id='backgroundRemovalTools';bgTools.className='background-removal-tools';
    bgTools.innerHTML='<div class="background-removal-title">Logo background</div><div class="background-removal-actions"><button id="removeImageBackground" class="btn" type="button">Remove Background</button><button id="restoreImageBackground" class="btn" type="button">Restore Original</button></div><div id="backgroundRemovalStatus" class="subtle background-removal-status">AI removal works best on logos with a clear foreground.</div>';
    imageQuick.prepend(bgTools);
    $('removeImageBackground').onclick=removeBackgroundActive;$('restoreImageBackground').onclick=restoreBackgroundActive;
  }
  const bgEligible=MQD_BACKGROUND_REMOVAL_ENABLED&&l.type==='image'&&!l.libraryAssetId&&!l.templateRole;
  imageQuick?.classList.toggle('hidden',l.type!=='image'||(!bgEligible&&!(cropMode&&l.type==='image')));
  if(bgTools){
    bgTools.classList.toggle('hidden',!bgEligible);
    if(bgEligible){
      $('removeImageBackground').classList.toggle('hidden',!!l.backgroundRemoved);
      $('restoreImageBackground').classList.toggle('hidden',!l.backgroundRemoved);
      $('backgroundRemovalStatus').textContent=l.backgroundRemoved?'Background removed ✓':'AI removal works best on logos with a clear foreground.';
    }
  }
  imageQuick?.querySelectorAll('button').forEach(button=>button.disabled=locked);
  if(isText){$('textValue').value=l.text||'';$('textFont').value=l.font||'Inter';syncTextFontPreview(l.font||'Inter');$('textColor').value=(l.color||'#111111').toLowerCase();$('textStrokeColor').value=(l.strokeColor||'#FFFFFF').toLowerCase();$('textStrokeWidth').value=Number(l.strokeWidth)||0;$('textStrokeWidthVal').textContent=Number(l.strokeWidth)||0;$('textLetterSpacing').value=Number(l.letterSpacing)||0;$('textLetterSpacingVal').textContent=Number(l.letterSpacing)||0;$('textBold').classList.toggle('primary',l.bold!==false);$('textItalic').classList.toggle('primary',!!l.italic);$('textAlign').value=l.align||'center';}
}

function renderStatus(){renderDrawstrings(product.id,stateFor,snapshot,()=>garment);const t=templateFor();$('zoneName').textContent=activeZone;$('zoneSize').textContent=t?.width&&t?.height?`${t.width.toLocaleString()} × ${t.height.toLocaleString()} px`:'Custom zone';const c=zoneState().background||'#FFFFFF';$('zoneColor').value=c.toLowerCase();$('zoneHex').value=c;}
function renderAll(){ensureCustomerUx();renderProducts();renderZones();renderLayerPanel();renderStatus();renderPrintQuality();renderGarmentCopyControl();drawEditor();rebuildGarmentPreview();}

// Copy design data only. Approved garment geometry and texture mapping stay intact.
// @mapping-begin garmentCopyFamily
function garmentCopyFamily(id){
  if(['shorts','sweat-pants'].includes(id))return 'bottoms';
  if(['tshirt','long-sleeve-tshirt','short-sleeve-polo','long-sleeve-polo','fleece-hoodie','lightweight-jacket','hood-mask-shirt','hooded-long-sleeve'].includes(id))return 'tops';
  return null;
}
// @mapping-end garmentCopyFamily
function garmentCopyTargets(){const family=garmentCopyFamily(product.id);return family?catalog.filter(p=>p.id!==product.id&&garmentCopyFamily(p.id)===family):[];}
function renderGarmentCopyControl(){
  let button=$('copyGarmentDesign');
  if(!button){
    button=document.createElement('button');button.id='copyGarmentDesign';button.type='button';button.textContent='Copy to Garment';
    button.title='Copy Design to Another Garment';button.onclick=openGarmentCopy;
    $('duplicateTool')?.parentElement?.appendChild(button);
  }
  button.hidden=!garmentCopyTargets().length;
  button.disabled=!!designs[product.id]?.template;
  button.title=hasLibraryArtwork()
    ?'Copy design to another garment. MQD Library artwork will use its approved destination placement.'
    :'Copy Design to Another Garment';
}
const garmentCopyLibraryCache=new Map();
async function directLibraryAssetsForZone(productId,zone){
  const key=productId+'::'+zone;
  if(garmentCopyLibraryCache.has(key))return garmentCopyLibraryCache.get(key);
  const promise=fetch('https://gsxuhpffgdffsqksrkrf.supabase.co/functions/v1/mqd-artwork-library',{
    method:'POST',
    headers:{
      apikey:'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4',
      'Content-Type':'application/json'
    },
    body:JSON.stringify({action:'catalog',productId,zone})
  }).then(async response=>{
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||'MQD Library request failed.');
    return Array.isArray(result.assets)?result.assets:[];
  }).catch(error=>{
    garmentCopyLibraryCache.delete(key);
    throw error;
  });
  garmentCopyLibraryCache.set(key,promise);
  return promise;
}
async function garmentCopyLibraryAsset(assetId,targetProduct,zone){
  const resolver=window.MQDArtworkLibrary?.assetForZone;
  if(typeof resolver==='function'){
    try{
      const asset=await resolver(assetId,targetProduct.id,zone);
      if(asset)return asset;
    }catch(error){
      console.warn('MQD Library shared resolver was unavailable; using direct catalog lookup.',error);
    }
  }
  const assets=await directLibraryAssetsForZone(targetProduct.id,zone);
  return assets.find(asset=>asset.id===assetId)||null;
}
async function garmentCopyLayer(layer,targetProduct,zone){
  if(!layer.libraryAssetId){
    return {...layer,id:'layer-'+layerSeq++,crop:layer.crop?{...layer.crop}:undefined};
  }
  const asset=await garmentCopyLibraryAsset(layer.libraryAssetId,targetProduct,zone);
  if(!asset)return null;
  if(asset.placementMode==='locked')return makeLockedLibraryCopy(layer,asset);
  return {
    ...layer,
    id:'layer-'+layerSeq++,
    src:asset.renderUrl||layer.src,
    libraryLocked:false,
    libraryCategory:asset.category||layer.libraryCategory||'artwork',
    libraryPreset:asset.placementPreset||layer.libraryPreset||'full',
    libraryStackOrder:Number(asset.stackOrder)||layer.libraryStackOrder||20,
    libraryPlacements:asset.placements||{},
    crop:layer.crop?{...layer.crop}:undefined
  };
}
function openGarmentCopy(){if(designs[product.id]?.template){alert('This look uses its approved garment. Start from scratch to choose another garment.');return;}
  const targets=garmentCopyTargets();if(!targets.length)return;
  const source=product,dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Copy Design to Another Garment');
  Object.assign(dialog.style,{width:'min(440px, calc(100vw - 40px))',boxSizing:'border-box',padding:'24px',border:'1px solid #ddd',borderRadius:'14px',fontFamily:'inherit'});
  const heading=document.createElement('h2');heading.textContent='Copy Design to Another Garment';heading.style.fontSize='20px';
  const label=document.createElement('label');label.textContent='Destination garment';label.htmlFor='copyGarmentTarget';
  const select=document.createElement('select');select.id='copyGarmentTarget';Object.assign(select.style,{display:'block',width:'100%',margin:'10px 0',padding:'10px',font:'inherit'});
  for(const p of targets){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;select.appendChild(o);}
  const details=document.createElement('p'),note=document.createElement('p');
  note.textContent='Your original design stays intact. Customer artwork and text copy proportionally. MQD Library artwork uses the approved placement for the destination garment when available.';
  const update=()=>{const target=targets.find(p=>p.id===select.value),matched=source.zones.filter(z=>target.zones.includes(z)),skipped=source.zones.filter(z=>!target.zones.includes(z)),empty=target.zones.filter(z=>!source.zones.includes(z));details.textContent='Copy: '+matched.join(', ')+'.'+(skipped.length?' Not transferred: '+skipped.join(', ')+'.':'')+(empty.length?' Starts blank: '+empty.join(', ')+'.':'');};select.onchange=update;update();
  const actions=document.createElement('div');Object.assign(actions.style,{display:'flex',gap:'12px',justifyContent:'flex-end',flexWrap:'wrap'});
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.onclick=()=>dialog.close();
  const copy=document.createElement('button');copy.type='button';copy.className='primary';copy.textContent='Copy & Preview';
  copy.onclick=async()=>{
    const target=targets.find(p=>p.id===select.value);
    if(product.id!==source.id||!target)return;
    const existing=designs[target.id];
    const hasDesign=Object.values(existing?.zones||{}).some(z=>(z.layers||[]).length||(z.background||'#FFFFFF').toUpperCase()!=='#FFFFFF');
    if(hasDesign&&!confirm('Replace the existing '+target.name+' design? Your '+source.name+' design will stay intact.'))return;
    const oldText=copy.textContent;copy.disabled=true;cancel.disabled=true;select.disabled=true;copy.textContent='Copying…';
    try{
      const sourceState=stateFor(source.id),zones={},skippedLibrary=[];
      for(const zone of target.zones){
        const original=source.zones.includes(zone)?sourceState.zones[zone]:null,layers=[];
        for(const layer of original?.layers||[]){
          const copied=await garmentCopyLayer(layer,target,zone);
          if(copied)layers.push(copied);
          else if(layer.libraryAssetId)skippedLibrary.push((layer.label||'MQD artwork')+' · '+zone);
        }
        zones[zone]={background:original?.background||'#FFFFFF',layers};
      }
      snapshot();designs[target.id]={zones};dialog.close();selectProduct(target.id,{preview:true,reason:'garment-copy'});
      if(skippedLibrary.length)alert('Design copied. These MQD Library items are not published for the destination garment/zone and were skipped: '+skippedLibrary.join(', ')+'.');
    }catch(error){
      console.error(error);
      alert('The design could not be copied yet: '+(error?.message||String(error)));
      copy.disabled=false;cancel.disabled=false;select.disabled=false;copy.textContent=oldText;
    }
  };
  actions.append(cancel,copy);dialog.append(heading,label,select,details,note,actions);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.appendChild(dialog);dialog.showModal();
}


function resize3DViewport(){
 const canvas=$('webgl');if(!renderer||!camera||!canvas)return false;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return false;
 camera.aspect=w/h;resizeGarmentView();camera.updateProjectionMatrix();renderer.setSize(w,h,false);return true;
}
function init3D(){const canvas=$('webgl');renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'default'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobileDesignerMode()?1.25:2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,.01,100);controls=new OrbitControls(camera,canvas);controls.enableDamping=true;scene.add(new THREE.HemisphereLight(0xffffff,0x777777,2));const key=new THREE.DirectionalLight(0xffffff,2.2);key.position.set(2,3,4);scene.add(key);decalGroup=new THREE.Group();scene.add(decalGroup);canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();mobilePreviewDirty=true;console.warn('MQD 3D preview context paused; waiting for browser restore.');});canvas.addEventListener('webglcontextrestored',()=>{console.info('MQD 3D preview context restored.');resize3DViewport();rebuildGarmentPreview();});addEventListener('resize',resize3DViewport);resize3DViewport();(function loop(){if(previewPaneVisible()){controls.update();renderer.render(scene,camera);}requestAnimationFrame(loop)})();}
// @mapping-begin fitGarment
// Keep the original elevation and distance whenever there is room. Narrow
// desktop columns must also fit the bill and sleeves as the user turns them.
function garmentViewDistance(size,radius,aspect,fov,heightFit){
 const slope=Math.tan(fov*Math.PI/360)*aspect*.91;
 const vertical=.45,forward=2.15,orbit=Math.hypot(vertical,forward);
 // Horizontal extent over a full turn, allowing for perspective and tilt.
 const widthFit=radius*Math.hypot(1/slope,forward/orbit)+size.y*.5*vertical/orbit;
 return Math.max(Math.max(size.x,size.y,size.z)*orbit,widthFit,heightFit);
}
function resizeGarmentView(){
 const fit=garment?.userData?.previewFit;
 if(!fit)return;
 const next=garmentViewDistance(fit.size,fit.radius,camera.aspect,camera.fov,fit.heightFit);
 if(fit.distance===next)return;
 // Preserve the customer's orbit direction, pan and relative zoom.
 camera.position.sub(controls.target).multiplyScalar(next/fit.distance).add(controls.target);
 camera.far=Math.max(fit.far,next*4);
 fit.distance=next;
}
function fitGarment(){
 const box=new THREE.Box3().setFromObject(garment);
 const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 const m=Math.max(size.x,size.y,size.z),v=new THREE.Vector3();
 const eye=new THREE.Vector3(0,.45,2.15).normalize();
 const verticalSlope=Math.tan(camera.fov*Math.PI/360)*.94;
 let radius=0,heightFit=0;
 // Measure the scan once. Using the corners of its box would leave large
 // margins on round products such as the face mask and hat.
 garment.traverseVisible(mesh=>{
  const p=mesh.isMesh&&mesh.geometry.getAttribute('position');
  if(!p)return;
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(center);
   const r=Math.sqrt(v.x*v.x+v.z*v.z);
   radius=Math.max(radius,r);
   // At this elevation the closest turn of a point limits its vertical fit.
   heightFit=Math.max(heightFit,v.y*eye.y+r*eye.z+Math.abs(v.y*eye.z-r*eye.y)/verticalSlope);
  }
 });
 garment.position.sub(center);
 controls.target.set(0,0,0);
 camera.position.set(0,m*.45,m*2.15);
 camera.near=m/100;camera.far=m*20;
 garment.userData.previewFit={size,radius,heightFit,distance:camera.position.length(),far:camera.far};
 resizeGarmentView();
 camera.updateProjectionMatrix();
 controls.update();
}
// @mapping-end fitGarment
function setProductionProofView(view){
 if(!camera||!controls||!renderer||!garment)return false;
 const target=controls.target.clone(),offset=camera.position.clone().sub(target),horizontal=Math.hypot(offset.x,offset.z);
 if(!horizontal)return false;
 const y=offset.y,positions={
  front:new THREE.Vector3(0,y,horizontal),
  'left-side':new THREE.Vector3(-horizontal,y,0),
  back:new THREE.Vector3(0,y,-horizontal),
  'right-side':new THREE.Vector3(horizontal,y,0)
 },next=positions[String(view||'').toLowerCase()];
 if(!next)return false;
 const damping=controls.enableDamping;
 controls.enableDamping=false;
 camera.position.copy(target).add(next);
 camera.lookAt(target);
 controls.update();
 renderer.render(scene,camera);
 controls.enableDamping=damping;
 return true;
}
function captureCurrent3DPreview(){
 return new Promise(resolve=>{
  if(!renderer||!garment)return resolve(null);
  renderer.render(scene,camera);
  const src=renderer.domElement,out=document.createElement('canvas');
  out.width=src.width;out.height=src.height;
  const c=out.getContext('2d');
  c.fillStyle='#F7F7F7';c.fillRect(0,0,out.width,out.height);
  c.drawImage(src,0,0,out.width,out.height);
  out.toBlob(resolve,'image/png');
 });
}
function savePreviewBlob(blob,filename){
 if(!blob)return;
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function downloadMockupPNG(){
 if(!flatMockup?.isActive()&&!previewPaneVisible())document.querySelector('[data-mobile-pane="preview"]')?.click();
 const blob=await captureVisiblePreview();
 savePreviewBlob(blob,product.id+'-mockup.png');
}
async function save3DScreenshot(){
 const button=$('saveScreenshot');
 if(button){button.disabled=true;button.textContent='Saving…';}
 try{
  const blob=await captureVisiblePreview();
  if(!blob)return;
  savePreviewBlob(blob,product.id+(flatMockup?.isActive()?'-flat-mockup.png':'-3d-screenshot.png'));
 }finally{
  if(button){button.disabled=false;button.textContent='⬇ Save PNG';}
 }
}
async function share3DScreenshot(){
 const button=$('shareScreenshot');
 if(button){button.disabled=true;button.textContent='Opening…';}
 try{
  const blob=await captureVisiblePreview();
  if(!blob)return;
  const filename=product.id+(flatMockup?.isActive()?'-flat-mockup.png':'-3d-screenshot.png');
  const file=new File([blob],filename,{type:'image/png'});
  if(navigator.share&&navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file],title:product.name+' Preview',text:'My MQD garment preview'});
    return;
  }
  alert('Sharing is not available on this device. Use Save PNG instead.');
 }catch(error){
  if(error?.name!=='AbortError'){console.warn('Screenshot share failed.',error);alert('Could not open sharing. Use Save PNG instead.');}
 }finally{
  if(button){button.disabled=false;button.textContent='↗ Share';}
 }
}
$('downloadMockup').onclick=downloadMockupPNG;
async function captureVisiblePreview(){
 if(flatMockup?.isActive())return flatMockup.capture();
 if(!await waitForPreview())return null;
 return captureCurrent3DPreview();
}
flatMockup=installFlatMockup({getProduct:()=>product,drawZone:zone=>{
 const canvas=document.createElement('canvas'),ratio=zoneDesignAspect(zone);
 const max=1000;canvas.width=ratio>=1?max:Math.max(1,Math.round(max*ratio));canvas.height=ratio>=1?Math.max(1,Math.round(max/ratio)):max;
 drawLayerStack(canvas.getContext('2d'),zone,{x:0,y:0,w:canvas.width,h:canvas.height});
 return canvas;
}});
$('saveScreenshot')?.addEventListener('click',save3DScreenshot);
$('shareScreenshot')?.addEventListener('click',share3DScreenshot);
// @mapping-begin clearDecals
function clearDecals(){while(decalGroup.children.length){const o=decalGroup.children[0];decalGroup.remove(o);o.geometry?.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{m.map?.dispose();m.dispose();});}}
// @mapping-end clearDecals
// @mapping-begin zonePlacement
function zonePlacement(zone){
  const box=new THREE.Box3().setFromObject(garment),size=box.getSize(new THREE.Vector3()),c=box.getCenter(new THREE.Vector3()),p=new THREE.Vector3(),r=new THREE.Euler(),d=new THREE.Vector3();
  const torso=/tshirt|polo|hooded-long-sleeve|hood-mask-shirt/.test(product.id),bottom=/shorts|sweat-pants/.test(product.id),longSleeveTshirt=product.id==='long-sleeve-tshirt';
  const bodyWidth=bottom?.76:(longSleeveTshirt?.69:torso?.61:.67),bodyHeight=bottom?.90:(longSleeveTshirt?.88:torso?.80:.76);
  if(zone==='Back'){p.set(c.x,c.y-size.y*(bottom?.01:.015),box.min.z-size.z*.04);r.set(0,Math.PI,0);d.set(size.x*bodyWidth,size.y*bodyHeight,size.z*1.35);}
  else if(zone==='Left Sleeve'){p.set(box.min.x,c.y+size.y*.17,c.z);r.set(0,-Math.PI/2,0);d.set(size.z*.96,size.y*(torso?.35:.40),size.x*.30);}
  else if(zone==='Right Sleeve'){p.set(box.max.x,c.y+size.y*.17,c.z);r.set(0,Math.PI/2,0);d.set(size.z*.96,size.y*(torso?.35:.40),size.x*.30);}
  else if(zone==='Collar'){p.set(c.x,box.max.y-size.y*.035,c.z+size.z*.10);r.set(-Math.PI/2,0,0);d.set(size.x*.34,size.z*1.0,size.y*.12);}
  else if(zone==='Hood'){p.set(c.x,c.y+size.y*.31,box.min.z);r.set(0,Math.PI,0);d.set(size.x*.58,size.y*.32,size.z*.92);}
  else if(zone==='Front Panel'){p.set(c.x,c.y+size.y*.14,box.max.z+size.z*.15);d.set(size.x*.44,size.y*.32,size.z*.72);}
  else if(zone==='Top of Bill'){p.set(c.x,c.y-size.y*.03,box.max.z+size.z*.20);r.set(-Math.PI/2,0,0);d.set(size.x*.48,size.z*.46,size.y*.14);}
  else if(zone==='Entire Mask'||zone==='Built-In Mask'){p.set(c.x,c.y,box.max.z+size.z*.06);d.set(size.x*.54,size.y*.30,size.z*.48);}
  else{p.set(c.x,c.y-size.y*(bottom?.01:.015),box.max.z+size.z*.04);d.set(size.x*bodyWidth,size.y*bodyHeight,size.z*1.35);}
  return{p,r,d};
}
// @mapping-end zonePlacement

// @mapping-begin findPrimaryMesh
function findPrimaryMesh(root=garment){let best=null,score=-1;root?.traverse(o=>{if(!o.isMesh||!o.geometry?.getAttribute('position'))return;const count=o.geometry.index?o.geometry.index.count:o.geometry.getAttribute('position').count;if(count>score){score=count;best=o;}});return best;}
// @mapping-end findPrimaryMesh
// @mapping-begin splitTshirtGeometry
function splitTshirtGeometry(sourceMesh){
 const longSleeve=product.id==='long-sleeve-tshirt';
 const longSleevePolo=product.id==='long-sleeve-polo';
 const shortPolo=product.id==='short-sleeve-polo';
 const geometry=sourceMesh.geometry;if(!geometry?.getAttribute('position')||!sourceMesh.parent)return false;
 if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
 if(longSleeve){
  const fitted=buildLongSleevePreview(sourceMesh,tshirtZoneMeshes,tshirtInteriorMeshes,THREE);
  if(fitted){
   sourceMesh.parent.add(fitted);tshirtZoneGroup=fitted;sourceMesh.visible=false;return true;
  }
 }
 if(shortPolo){
  const fitted=buildShortPoloPreview(sourceMesh,tshirtZoneMeshes,tshirtInteriorMeshes,THREE);
  if(fitted){
   sourceMesh.parent.add(fitted);tshirtZoneGroup=fitted;sourceMesh.visible=false;return true;
  }
 }
 if(longSleevePolo){
  const fitted=buildLongPoloPreview(sourceMesh,tshirtZoneMeshes,tshirtInteriorMeshes,THREE);
  if(fitted){
   sourceMesh.parent.add(fitted);tshirtZoneGroup=fitted;sourceMesh.visible=false;return true;
  }
 }
 const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),index=geometry.index;
 const buffers=panelNames.map(()=>({P:[],N:[],UV:[],min:{x:Infinity,y:Infinity,z:Infinity},max:{x:-Infinity,y:-Infinity,z:-Infinity}}));
 const sleeveInteriors=new Map();
 const count=index?index.count:pos.count,faceCount=(count/3)|0,useExactCollar=product.id==='tshirt'&&faceCount===TSHIRT_FACE_COUNT,useExactPoloCollar=shortPolo&&faceCount===POLO_FACE_COUNT;
 if(product.id==='tshirt'&&!useExactCollar)console.warn('MQD T-shirt collar topology mask disabled: expected',TSHIRT_FACE_COUNT,'faces but found',faceCount);
 if(shortPolo&&!useExactPoloCollar)console.warn('MQD Short Sleeve Polo collar topology mask disabled: expected',POLO_FACE_COUNT,'faces but found',faceCount);
 for(let t=0;t<count;t+=3){
  const faceIndex=(t/3)|0;
  const triangle=[0,1,2].map(k=>{const i=index?index.getX(t+k):t+k;return[pos.getX(i),pos.getY(i),pos.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)];});
  const parts=longSleevePolo?partitionLongSleevePoloTriangle(triangle):longSleeve?partitionLongSleeveTriangle(triangle):useExactPoloCollar?(isPoloCollarFace(faceIndex)?[[4,triangle]]:partitionBodyTriangle(triangle)):useExactCollar?(isTshirtCollarFace(faceIndex)?[[4,triangle]]:partitionTshirtBodyTriangle(triangle)):partitionTriangle(triangle);
  for(const [zi,poly] of parts){
   const out=buffers[zi];
   for(let k=1;k<poly.length-1;k++){
    const face=[poly[0],poly[k],poly[k+1]],interior=useExactCollar&&zi===4&&isTshirtCollarInterior(face);
    if(interior&&!sleeveInteriors.has(zi))sleeveInteriors.set(zi,{P:[],N:[]});
    const target=interior?sleeveInteriors.get(zi):out;
    for(const v of face){
     target.P.push(...v.slice(0,3));const length=Math.hypot(...v.slice(3))||1;target.N.push(...v.slice(3).map(n=>n/length));
     // Retain full panel bounds so the sleeve artwork keeps its approved frame.
     ['x','y','z'].forEach((axis,j)=>{out.min[axis]=Math.min(out.min[axis],v[j]);out.max[axis]=Math.max(out.max[axis],v[j]);});
    }
   }
  }
 }
 if(buffers.some(b=>!b.P.length))return false;
 const group=new THREE.Group();group.name='MQD_Tshirt_Zones';group.position.copy(sourceMesh.position);group.quaternion.copy(sourceMesh.quaternion);group.scale.copy(sourceMesh.scale);
 const base=Array.isArray(sourceMesh.material)?sourceMesh.material[0]:sourceMesh.material;
 buffers.forEach((b,zi)=>{
  const uvBounds=product.id==='tshirt'&&tshirtSleeveArtworkBounds[panelNames[zi]]||b;
  for(let i=0;i<b.P.length;i+=3)b.UV.push(...((longSleeve||longSleevePolo)?longSleevePanelUv:product.id==='tshirt'?tshirtSideWrapUv:panelUv)(panelNames[zi],...b.P.slice(i,i+3),uvBounds));
  // Unwrap triangles across the angular seam without stretching across the entire texture.
  if(zi>=2)for(let i=0;i<b.UV.length;i+=6){const us=[b.UV[i],b.UV[i+2],b.UV[i+4]];if(Math.max(...us)-Math.min(...us)>.5)for(let k=0;k<6;k+=2)if(b.UV[i+k]<.5)b.UV[i+k]+=1;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.UV,2));g.computeBoundingBox();g.computeBoundingSphere();
  if(product.id==='tshirt'&&(zi<2||zi===4))applyTshirtSurfaceUv(panelNames[zi],g);
  if(product.id==='tshirt'&&zi===0){const inner=createTshirtNeckInterior(g,THREE,zoneState('Front').background||'#FFFFFF');group.add(inner);tshirtInteriorMeshes.set('Front',inner);}
  const m=base?.clone?base.clone():new THREE.MeshStandardMaterial();m.color.set('#fff');m.vertexColors=false;
  for(const key of['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap','bumpMap','displacementMap'])if(key in m)m[key]=null;
  m.roughness=.88;m.metalness=0;m.needsUpdate=true;
  if(product.id==='tshirt'){m.side=THREE.FrontSide;m.depthTest=true;m.depthWrite=true;m.transparent=false;m.opacity=1;}
  const mesh=new THREE.Mesh(g,m);mesh.name='MQD_'+panelNames[zi].replace(/\s+/g,'_');group.add(mesh);tshirtZoneMeshes.set(panelNames[zi],mesh);
 });
 for(const [zi,interior] of sleeveInteriors){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(interior.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(interior.N,3));
  const zone=panelNames[zi],m=new THREE.MeshStandardMaterial({color:zoneState(zone).background||'#FFFFFF',roughness:1,metalness:0,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,m);mesh.name='MQD_Tshirt_'+zone.replace(/\s+/g,'_')+'_Interior';group.add(mesh);tshirtInteriorMeshes.set(zone,mesh);
 }
 if(product.id==='tshirt')finishTshirtPreview(tshirtZoneMeshes,tshirtInteriorMeshes,THREE,zoneState('Collar').background||'#FFFFFF');
 sourceMesh.parent.add(group);tshirtZoneGroup=group;sourceMesh.visible=false;return true;
}
// @mapping-end splitTshirtGeometry

// @mapping-begin splitFleeceHoodieGeometry
function splitFleeceHoodieGeometry(sourceMesh){
 const geometry=sourceMesh.geometry;if(!geometry?.getAttribute('position')||!sourceMesh.parent)return false;
 if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
 const fitted=buildFleecePreview(sourceMesh,fleeceHoodieZoneMeshes,THREE);
 if(fitted){
  sourceMesh.parent.add(fitted);fleeceHoodieZoneGroup=fitted;sourceMesh.visible=false;
  garment.updateMatrixWorld(true);return true;
 }
 const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),index=geometry.index;
 const buffers=hoodiePanelNames.map(()=>({P:[],N:[]}));
 const count=index?index.count:pos.count;
 for(let t=0;t<count;t+=3){
  const triangle=[0,1,2].map(k=>{const i=index?index.getX(t+k):t+k;return[pos.getX(i),pos.getY(i),pos.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i)];});
  const parts=partitionFleeceHoodieTriangle(triangle);
  for(const [zi,poly] of parts){
   const out=buffers[zi];
   for(let k=1;k<poly.length-1;k++)for(const v of[poly[0],poly[k],poly[k+1]]){
    out.P.push(v[0],v[1],v[2]);
    const length=Math.hypot(v[3],v[4],v[5])||1;out.N.push(v[3]/length,v[4]/length,v[5]/length);
   }
  }
 }
 if(buffers.some(b=>!b.P.length))return false;
 const group=new THREE.Group();group.name='MQD_Fleece_Hoodie_Zones';group.position.copy(sourceMesh.position);group.quaternion.copy(sourceMesh.quaternion);group.scale.copy(sourceMesh.scale);
 const base=Array.isArray(sourceMesh.material)?sourceMesh.material[0]:sourceMesh.material;
 buffers.forEach((b,zi)=>{
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.N,3));g.computeBoundingBox();g.computeBoundingSphere();
  const m=base?.clone?base.clone():new THREE.MeshStandardMaterial();
  for(const key of['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap','bumpMap','displacementMap'])if(key in m)m[key]=null;
  if(m.color)m.color.set(zoneState(hoodiePanelNames[zi]).background||'#FFFFFF');m.roughness=.88;m.metalness=0;m.transparent=false;m.opacity=1;m.needsUpdate=true;
  const mesh=new THREE.Mesh(g,m);mesh.name='MQD_Hoodie_'+hoodiePanelNames[zi].replace(/\s+/g,'_');group.add(mesh);fleeceHoodieZoneMeshes.set(hoodiePanelNames[zi],mesh);
 });
 sourceMesh.parent.add(group);fleeceHoodieZoneGroup=group;sourceMesh.visible=false;garment.updateMatrixWorld(true);return true;
}
// @mapping-end splitFleeceHoodieGeometry

// @mapping-begin updateFleeceHoodieZoneColors
function updateFleeceHoodieZoneColors(){
 if(product.id!=='fleece-hoodie'||!fleeceHoodieZoneMeshes.size)return false;
 product.zones.forEach(zone=>{const mesh=fleeceHoodieZoneMeshes.get(zone);if(!mesh)return;if(mesh.material?.color)mesh.material.color.set(zoneState(zone).background||'#FFFFFF');mesh.material.needsUpdate=true;});
 return true;
}
// @mapping-end updateFleeceHoodieZoneColors
// @mapping-begin rebuildFleeceHoodiePreview
function rebuildFleeceHoodiePreview(){
 if(product.id!=='fleece-hoodie'||!fleeceHoodieZoneMeshes.size)return false;
 clearDecals();updateFleeceHoodieZoneColors();garment.updateMatrixWorld(true);
 const front=fleeceHoodieZoneMeshes.get('Front');
 if(front?.userData?.fleeceSurface){
  for(const zone of product.zones){
   const state=zoneState(zone,true),mesh=fleeceHoodieZoneMeshes.get(zone);
   const batches=hoodieArtworkBatches(zone,state.layers||[]);
   const draw=batch=>makeCleanZoneArtworkCanvas(zone,1600,{
    layerFilter:layer=>batch.layers.includes(layer),imageFrame:layer=>hoodieSplashPreviewFrame(zone,layer)
   });
   paintFleecePanel(THREE,mesh,zone,batches,draw,state.background||'#FFFFFF',renderer.capabilities.getMaxAnisotropy(),decalGroup);
  }
  return true;
 }
 product.zones.forEach(zone=>{
  const z=zoneState(zone,true);if(!z?.layers?.some(l=>l.visible!==false))return;
  const target=fleeceHoodieZoneMeshes.get(zone);if(!target)return;
  for(const [batchIndex,batch] of hoodieArtworkBatches(zone,z.layers).entries()){
  const canvas=makeCleanZoneArtworkCanvas(zone,1600,{layerFilter:layer=>batch.layers.includes(layer),imageFrame:layer=>hoodieSplashPreviewFrame(zone,layer)}),tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  // Hoodie sleeve zones use opposite X signs from the generic projector.
  // Size the projector from the actual sleeve so lower-arm artwork is included.
  const q=zonePlacement(zone);
  if(zone==='Left Sleeve'||zone==='Right Sleeve'){
    const sleeveBox=new THREE.Box3().setFromObject(target),sleeveSize=sleeveBox.getSize(new THREE.Vector3()),center=sleeveBox.getCenter(new THREE.Vector3());
    const side=zone==='Left Sleeve'?1:-1;
    q.p.copy(center);
    q.r.set(0,side*Math.PI/2,0);
    q.d.set(sleeveSize.z*1.02,sleeveSize.y*1.02,sleeveSize.x*1.02);
  }
  // The flat front sewing pattern ends at the body/waistband seam. Front
  // includes the ribbed band for coloring, but using its bottom as the artwork
  // anchor stretches the pattern downwards and lowers chest logos and names.
  // Transform the existing model seam into world space, just like the bounds.
  if(zone==='Front'&&!batch.splash){
    const frontBox=new THREE.Box3().setFromObject(target);
    const hem=new THREE.Vector3(0,HOODIE_WAISTBAND_TOP_Y,0).applyMatrix4(target.matrixWorld).y;
    q.p.y=(hem+frontBox.max.y)/2;
    q.d.y=Math.max(.001,frontBox.max.y-hem);
  }
  if(batch.splash){
    const box=new THREE.Box3().setFromObject(target),size=box.getSize(new THREE.Vector3());
    q.p.copy(box.getCenter(new THREE.Vector3()));
    q.r.set(0,zone==='Left Sleeve'?Math.PI/2:zone==='Right Sleeve'?-Math.PI/2:zone==='Back'||zone==='Hood'?Math.PI:0,0);
    q.d.set(zone.includes('Sleeve')?size.z:size.x,size.y,zone.includes('Sleeve')?size.x*2:size.z*2);
    q.d.max(new THREE.Vector3(.001,.001,.001));
  }
  try{const geo=new DecalGeometry(target,q.p,q.r,q.d);if(zone==='Front'&&!batch.splash){const uv=geo.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setY(i,hoodieFrontArtworkV(uv.getY(i)));uv.needsUpdate=true;}const mat=new THREE.MeshStandardMaterial({map:tex,transparent:true,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,roughness:.82,metalness:0});const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=10+batchIndex;decalGroup.add(mesh);}catch(e){tex.dispose();console.warn('Fleece Hoodie decal failed',zone,e);}
  }
 });
 return true;
}
// @mapping-end rebuildFleeceHoodiePreview

// @mapping-begin disposeZoneTexture
function disposeZoneTexture(mesh){const map=mesh?.material?.map;if(map){mesh.material.map=null;map.dispose();}}
// @mapping-end disposeZoneTexture
const opaqueImageEdgeCache=new WeakMap();
// @mapping-begin hasOpaqueImageEdges
function hasOpaqueImageEdges(image){
 if(!image?.complete||!(image.naturalWidth||image.width)||!(image.naturalHeight||image.height))return false;
 if(opaqueImageEdgeCache.has(image))return opaqueImageEdgeCache.get(image);
 let opaque=false;
 try{
  const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  for(let row=0;row<2;row++)for(let col=0;col<2;col++){
   const sx=Math.min(width-1,Math.floor(width*(col?.98:.02))),sy=Math.min(height-1,Math.floor(height*(row?.98:.02)));
   ctx.drawImage(image,sx,sy,1,1,col,row,1,1);
  }
  const pixels=ctx.getImageData(0,0,2,2).data;
  opaque=[3,7,11,15].every(index=>pixels[index]>=250);
 }catch(error){console.warn('Background coverage could not be checked',error);}
 opaqueImageEdgeCache.set(image,opaque);return opaque;
}
// @mapping-end hasOpaqueImageEdges
// @mapping-begin makeShirtPreviewArtwork
function makeShirtPreviewArtwork(zone,maxSide,options={}){
 // Correct the folded long-polo collar reading direction for text only.
 const longPoloCollar=product.id==='long-sleeve-polo'&&zone==='Collar';
 // The angular collar UV wraps a long circumference onto a narrow vertical band.
 // Restore glyph height without stretching images or moving the text anchor.
 const settings={...options,flipX:longPoloCollar?true:options.flipX,textScaleY:longPoloCollar?4:options.textScaleY,
  textStyle:longPoloCollar?layer=>({...layer,scale:(layer.scale||1)*1.5,bold:true,weight:layer.bold===false?700:900,
   ...(!Number(layer.strokeWidth)?{strokeWidth:layer.bold===false?.45:.8,strokeColor:layer.color||'#111111'}:{})}):options.textStyle,
  imageFrame:(layer,b)=>shirtSplashPreviewFrame(product.id,zone,layer,b)};
 const shiftedBack=!!options.poloBase||product.id==='short-sleeve-polo'&&zone==='Back'&&zoneState(zone,true).layers.some(layer=>layer.visible!==false&&(layer.teamMemberBackground||isShirtSplash(product.id,zone,layer)||isCutlineBottomArtwork(layer)));
 if(!shiftedBack)return makeCleanZoneArtworkCanvas(zone,maxSide,settings);
 // Preserve the approved back shift for every other layer. The water alone
 // reaches the hem, and is composited in its original stacking position.
 const layers=zoneState(zone,true).layers||[];
 const out=makeCleanZoneArtworkCanvas(zone,maxSide,{layerFilter:()=>false});
 const ctx=out.getContext('2d');
 const batches=[];
 for(const layer of layers){
  if(layer.visible===false)continue;
  const splash=(layer===options.poloBase||layer.teamMemberBackground||isShirtSplash(product.id,zone,layer)||isCutlineBottomArtwork(layer)),last=batches.at(-1);
  if(last&&last.splash===splash)last.layers.push(layer);else batches.push({splash,layers:[layer]});
 }
 for(const batch of batches){
  const artwork=makeCleanZoneArtworkCanvas(zone,maxSide,{...settings,layerFilter:layer=>batch.layers.includes(layer)});
  ctx.drawImage(artwork,0,batch.splash?0:-out.height*.08);
 }
 return out;
}
// @mapping-end makeShirtPreviewArtwork
// @mapping-begin updateTshirtZoneTextures
function updateTshirtZoneTextures(){
 if(!['tshirt','long-sleeve-tshirt','short-sleeve-polo','long-sleeve-polo'].includes(product.id)||!tshirtZoneMeshes.size)return false;
 for(const [zone,mesh] of tshirtInteriorMeshes)mesh.material.color.set(zoneState(zone,true).background||'#FFFFFF');
 const textureMax=previewTextureMax();
 product.zones.forEach(zone=>{
  const mesh=tshirtZoneMeshes.get(zone);if(!mesh)return;
  const state=zoneState(zone,true),hasArtwork=(state.layers||[]).some(layer=>layer.visible!==false);
  if(!hasArtwork){
    disposeZoneTexture(mesh);
    if(mesh.material?.color)mesh.material.color.set(state.background||'#FFFFFF');
    mesh.material.transparent=false;mesh.material.opacity=1;mesh.material.needsUpdate=true;
    return;
  }
  const accurateTshirtBody=product.id==='tshirt'&&(zone==='Front'||zone==='Back');
  // The fitted indexed long-sleeve panels already contain the complete
  // surface UVs. Only the fallback uses the original planar projection.
  if(accurateTshirtBody||product.id==='long-sleeve-tshirt'&&!mesh.userData.longSleeveSurface&&(zone==='Front'||zone==='Back')){
    const rec=ensureTemplateImage(zone);
    if(rec?.maskCanvas&&rec.bounds&&mesh.userData.patternMask!==rec.maskCanvas){
      const mask=rec.maskCanvas.getContext('2d').getImageData(0,0,rec.maskCanvas.width,rec.maskCanvas.height);
      const mapped=bodyPatternUv(mesh.geometry.getAttribute('position').array,zone,mask,rec.bounds);
      const uv=mesh.geometry.getAttribute('uv').array;
      if(accurateTshirtBody){
        // Match the actual 2D neckline and hem without changing the side wrap.
        for(let i=1;i<uv.length;i+=2)uv[i]=mapped[i];
        if(zone==='Front')mapFrontShoulders(mesh.geometry,mapped);
      }else uv.set(mapped);
      mesh.geometry.getAttribute('uv').needsUpdate=true;
      mesh.userData.patternMask=rec.maskCanvas;
    }
  }
  disposeZoneTexture(mesh);
  // Both T-shirt body panels now use the pattern neckline/hem frame.
  // All layers share that geometry mapping, without foreground-only offsets.
  const poloBase=product.id==='short-sleeve-polo'&&zone==='Back'&&mesh.userData.shortPoloSurface
    ?poloBackBase(state.layers,zoneDesignAspect(zone),hasOpaqueImageEdges):null;
  const artwork=product.id==='long-sleeve-tshirt'
    ?makeLongSleeveTshirtArtworkCanvas(zone,textureMax,true)
    :makeShirtPreviewArtwork(zone,textureMax,poloBase?{poloBase}:undefined),canvas=document.createElement('canvas');
  canvas.width=artwork.width;canvas.height=artwork.height;
  const paint=canvas.getContext('2d');paint.fillStyle=zoneState(zone,true).background||'#FFFFFF';paint.fillRect(0,0,canvas.width,canvas.height);
  const artworkY=product.id==='short-sleeve-polo'&&zone==='Back'?-canvas.height*.08:0;
  const splashBack=!!poloBase||product.id==='short-sleeve-polo'&&zone==='Back'&&state.layers.some(layer=>layer.visible!==false&&(layer.teamMemberBackground||isShirtSplash(product.id,zone,layer)||isCutlineBottomArtwork(layer)));
  paint.drawImage(artwork,0,splashBack?0:artworkY);
  const interior=tshirtInteriorMeshes.get(zone);
  if(interior&&!interior.userData.neutralNeckInterior){
    const samplePoints=[[.08,.08],[.92,.08],[.08,.92],[.92,.92]],rgb=[0,0,0];
    for(const [u,v] of samplePoints){
      const pixel=paint.getImageData(Math.floor(u*(canvas.width-1)),Math.floor(v*(canvas.height-1)),1,1).data;
      for(let channel=0;channel<3;channel++)rgb[channel]+=pixel[channel]/samplePoints.length;
    }
    interior.material.color.set(`rgb(${rgb.map(Math.round).join(',')})`);
  }
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=true;if(zone.includes('Sleeve')||zone==='Collar')tex.wrapS=THREE.RepeatWrapping;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  mesh.material.map=tex;mesh.material.transparent=false;mesh.material.opacity=1;if(mesh.material.color)mesh.material.color.set('#fff');mesh.material.needsUpdate=true;
 });
 return true;
}
// @mapping-end updateTshirtZoneTextures
// @mapping-begin findLargestMesh
function findLargestMesh(){let best=null,score=-1;garment?.traverse(o=>{if(!o.isMesh||!o.geometry)return;const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3()),v=s.x*s.y*s.z;if(v>score){score=v;best=o;}});return best;}
// @mapping-end findLargestMesh
// @mapping-begin rebuildDecals
function rebuildDecals(){if(!garment||!decalGroup)return;clearDecals();const target=findLargestMesh();if(!target)return;product.zones.forEach(zone=>{if(!zoneHasContent(zone))return;const canvas=makeZoneTextureCanvas(zone),tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();const q=zonePlacement(zone);try{const geo=new DecalGeometry(target,q.p,q.r,q.d);const mat=new THREE.MeshStandardMaterial({map:tex,transparent:true,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,roughness:.82,metalness:0});const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=10;decalGroup.add(mesh);}catch(e){console.warn('Decal failed',zone,e);}});}
// @mapping-end rebuildDecals
// @mapping-begin rebuildJacketPreview
function rebuildJacketPreview(){
 clearDecals();garment.updateMatrixWorld(true);
 for(const [zone,target] of lightweightJacketZones){
  // Each fitted panel carries its own continuous surface UVs. Preserve the
  // original projection fallback for any panel supplied without that fit.
  if(target.userData.jacketSurface){
   const state=zoneState(zone);
   if(!state.layers.some(l=>l.visible!==false)){
    target.material.map?.dispose();target.material.map=null;
    target.material.color.set(state.background||'#FFFFFF');target.material.needsUpdate=true;
    continue;
   }
  }
  if(zone==='Front'||target.userData.jacketSurface){
   const state=zoneState(zone),artwork=makeCleanZoneArtworkCanvas(zone,1600,{imageFrame:layer=>jacketSplashPreviewFrame(zone,layer)});
   const canvas=document.createElement('canvas');canvas.width=artwork.width;canvas.height=artwork.height;
   const ctx=canvas.getContext('2d');ctx.fillStyle=state.background||'#FFFFFF';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(artwork,0,0);
   if(!target.geometry.getAttribute('uv'))setJacketPanelUvs(target,zone);
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
   if(target.userData.jacketSurface&&(zone.includes('Sleeve')||zone==='Hood'))texture.wrapS=THREE.RepeatWrapping;
   target.material.map?.dispose();target.material.map=texture;target.material.color.set('#FFFFFF');target.material.needsUpdate=true;
   continue;
  }
  const state=zoneState(zone);
  if(target.material.map){target.material.map.dispose();target.material.map=null;}
  target.material.color.set(state.background||'#FFFFFF');target.material.needsUpdate=true;
  if(!state.layers.some(l=>l.visible!==false))continue;
  const canvas=makeCleanZoneArtworkCanvas(zone,1600,{imageFrame:layer=>jacketSplashPreviewFrame(zone,layer)}),tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  const q=jacketProjection(target,zone);
  try{
   const geometry=new DecalGeometry(target,q.p,q.r,q.d);
   const material=new THREE.MeshStandardMaterial({map:tex,transparent:true,depthTest:true,depthWrite:false,side:zone==='Back'?THREE.DoubleSide:THREE.FrontSide,polygonOffset:true,polygonOffsetFactor:-4,roughness:.82,metalness:0});
   const artwork=new THREE.Mesh(geometry,material);artwork.renderOrder=10;decalGroup.add(artwork);
  }catch(e){tex.dispose();console.error('Lightweight Jacket artwork projection failed',zone,e);}
 }
}
// @mapping-end rebuildJacketPreview
// @mapping-begin rebuildHoodMaskPreview
function rebuildHoodMaskPreview(){
 clearDecals();
 for(const [zone,mesh] of hoodMaskPanels){
  // The outside direction and height are set on the surface. Draw text and
  // images in the same frame, preserving layer order on all six panels.
  const artwork=makeCleanZoneArtworkCanvas(zone,1600,{
   imageFrame:(layer,b)=>shirtSplashPreviewFrame(product.id,zone,layer,b)
  });
  const canvas=document.createElement('canvas');
  canvas.width=artwork.width;canvas.height=artwork.height;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=zoneState(zone).background||'#FFFFFF';
  ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(artwork,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  if(zone.includes('Sleeve')||zone==='Hood')texture.wrapS=THREE.RepeatWrapping;
  disposeZoneTexture(mesh);mesh.material.map=texture;
  mesh.material.color.set('#FFFFFF');mesh.material.needsUpdate=true;
 }
}
// @mapping-end rebuildHoodMaskPreview
// @mapping-begin rebuildHoodedLongSleevePreview
function rebuildHoodedLongSleevePreview(){
 clearDecals();
 for(const [zone,mesh] of hoodedLongSleevePanels){
  disposeZoneTexture(mesh);
  // The corrected outside sleeve direction applies to images and text alike.
  // Keep layer order on the fabric and let the cords occlude it naturally.
  const artwork=makeCleanZoneArtworkCanvas(zone,1600,{
   imageFrame:(layer,b)=>shirtSplashPreviewFrame(product.id,zone,layer,b)
  });
  const canvas=document.createElement('canvas');
  canvas.width=artwork.width;canvas.height=artwork.height;
  const paint=canvas.getContext('2d');
  paint.fillStyle=zoneState(zone).background||'#FFFFFF';
  paint.fillRect(0,0,canvas.width,canvas.height);paint.drawImage(artwork,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=true;
  texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;
  if(zone.includes('Sleeve')||zone==='Hood')texture.wrapS=THREE.RepeatWrapping;
  texture.needsUpdate=true;
  mesh.material.map=texture;mesh.material.color.set('#ffffff');mesh.material.needsUpdate=true;
 }
 return true;
}
// @mapping-end rebuildHoodedLongSleevePreview
// @mapping-begin rebuildHatPreview
function rebuildHatPreview(){
 if(product.id!=='hat'||!hatZoneMeshes)return false;
 clearDecals();garment.updateMatrixWorld(true);
 return paintHat(hatZoneMeshes,THREE,zoneState,makeCleanZoneArtworkCanvas,renderer.capabilities.getMaxAnisotropy());
}
// @mapping-end rebuildHatPreview
// @mapping-begin rebuildShortsPreview
function rebuildShortsPreview(){
 if(product.id!=='shorts'||!shortsPanelMeshes?.size)return false;
 clearDecals();
 for(const [zone,mesh] of shortsPanelMeshes){
  disposeZoneTexture(mesh);
  const artwork=makeCleanZoneArtworkCanvas(zone,1600),canvas=document.createElement('canvas');canvas.width=artwork.width;canvas.height=artwork.height;
  const paint=canvas.getContext('2d');paint.fillStyle=zoneState(zone).background||'#FFFFFF';paint.fillRect(0,0,canvas.width,canvas.height);paint.drawImage(artwork,0,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.flipY=true;texture.anisotropy=renderer.capabilities.getMaxAnisotropy();texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  mesh.material.map=texture;mesh.material.color.set('#ffffff');mesh.material.transparent=false;mesh.material.opacity=1;mesh.material.needsUpdate=true;
 }
 return true;
}
// @mapping-end rebuildShortsPreview
// @mapping-begin rebuildMaskPreview
function rebuildMaskPreview(){
 if(product.id!=='mask'||!maskSurface)return false;
 clearDecals();
 const canvas=makeCleanZoneArtworkCanvas('Entire Mask',1600);
 const texture=new THREE.CanvasTexture(canvas);
 texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 return applyMaskTexture(maskSurface,texture,zoneState('Entire Mask').background,THREE);
}
// @mapping-end rebuildMaskPreview
// @mapping-begin rebuildGarmentPreview
function rebuildGarmentPreview(){
 if(!previewPaneVisible()){mobilePreviewDirty=true;return;}
 mobilePreviewDirty=false;
 paintDrawstrings(product.id,garment,stateFor().drawstringColor);
 if(product.id==='sweat-pants'&&sweatPanels){clearDecals();for(const [zone,mesh] of sweatPanels.panels){disposeZoneTexture(mesh);const canvas=makeCleanZoneDesignCanvas(zone,1600),tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();mesh.material.map=tex;mesh.material.needsUpdate=true;}return;}if(product.id==='mask'&&maskSurface){rebuildMaskPreview();return;}if(product.id==='hood-mask-shirt'&&hoodMaskPanels){rebuildHoodMaskPreview();return;}if(product.id==='hooded-long-sleeve'&&hoodedLongSleevePanels){rebuildHoodedLongSleevePreview();return;}if(product.id==='lightweight-jacket'&&lightweightJacketZones){rebuildJacketPreview();return;}if(product.id==='hat'&&hatZoneMeshes){rebuildHatPreview();return;}if(product.id==='shorts'&&shortsPanelMeshes?.size){rebuildShortsPreview();return;}if(['tshirt','long-sleeve-tshirt','short-sleeve-polo','long-sleeve-polo'].includes(product.id)&&tshirtZoneMeshes.size){clearDecals();updateTshirtZoneTextures();return;}if(product.id==='fleece-hoodie'&&fleeceHoodieZoneMeshes.size){rebuildFleeceHoodiePreview();return;}rebuildDecals();}
// @mapping-end rebuildGarmentPreview

let garmentLoadVersion=0;
// Keep the approved model loader intact. Only defer its first call while the
// shopper is in the phone's 2D workspace or has arrived directly in the cart.
let enteredCart=editorParams.get('openCart')==='1';
let previewState='idle',previewTimeout;
function previewStatus(state){
  previewState=state;
  clearTimeout(previewTimeout);
  // Let a slow response finish, but offer a retry if the network stalls.
  if(state==='loading')previewTimeout=setTimeout(()=>previewStatus('error'),30000);
  $('webgl').dataset.previewReady=String(state==='ready');
  const status=$('previewStatus');
  status.hidden=state==='ready';
  $('previewMessage').textContent=state==='loading'?'Loading 3D preview…':
    state==='error'?'3D preview unavailable. You can still design in 2D.':'';
  $('retryPreview').hidden=state!=='error';
}
window.addEventListener('mqd:garment-loading',()=>previewStatus('loading'));
for(const state of ['ready','error']){
  window.addEventListener('mqd:garment-'+state,event=>{
    if(event.detail.loadVersion===garmentLoadVersion)previewStatus(state);
  });
}
function startPreview(){
  try{loadGarment();}
  catch(error){
    window.dispatchEvent(new CustomEvent('mqd:garment-error',{detail:{productId:product.id,loadVersion:garmentLoadVersion,message:error.message}}));
  }
}
function loadVisibleProduct(){
  // Sweatpants derive their flat cutlines from the mesh. Once a model is in
  // flight, always switch through the loader so it can retire stale resources.
  if(garmentLoadVersion||editorParams.has('mqdCapture'))startPreview();
  else ensurePreview();
}
function ensurePreview(){
  if(previewState==='idle'&&!enteredCart&&(previewPaneVisible()||product.id==='sweat-pants'))startPreview();
}
function waitForPreview(){
  // A 2D front/back copy can need the mesh even with the preview hidden.
  if(previewState==='idle')startPreview();
  if(previewState!=='loading')return Promise.resolve(previewState==='ready');
  const version=garmentLoadVersion;
  return new Promise(resolve=>{
    const finish=event=>{
      if(event&&event.detail.loadVersion<version)return;
      clearTimeout(timeout);
      window.removeEventListener('mqd:garment-ready',finish);
      window.removeEventListener('mqd:garment-error',finish);
      resolve(event?.type==='mqd:garment-ready'&&version===garmentLoadVersion);
    };
    const timeout=setTimeout(finish,30000);
    window.addEventListener('mqd:garment-ready',finish);
    window.addEventListener('mqd:garment-error',finish);
  });
}
$('retryPreview').addEventListener('click',startPreview);
window.addEventListener('mqd:cart-closed',()=>{enteredCart=false;ensurePreview();});
mobileDesignerMedia.addEventListener('change',ensurePreview);
// @mapping-begin loadGarment
function loadGarment(){const loadVersion=++garmentLoadVersion;window.dispatchEvent(new CustomEvent('mqd:garment-loading',{detail:{productId:product.id,loadVersion}}));if(!renderer)init3D();if(garment){scene.remove(garment);garment.traverse(o=>{o.geometry?.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];ms.filter(Boolean).forEach(m=>{m.map?.dispose?.();m.dispose?.();});});garment=null;}lightweightJacketZones=null;hoodMaskPanels=null;hoodedLongSleevePanels=null;hatZoneMeshes=null;shortsPanelMeshes=null;sweatPanels=null;maskSurface=null;tshirtZoneMeshes.clear();tshirtInteriorMeshes.clear();tshirtZoneGroup=null;fleeceHoodieZoneMeshes.clear();fleeceHoodieZoneGroup=null;clearDecals();preloadTemplates();new GLTFLoader().load(product.model,async g=>{if(product.id==='tshirt'&&loadVersion===garmentLoadVersion){try{await loadTshirtSurfaceUv();}catch(error){g.scene.traverse(o=>{o.geometry?.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.filter(Boolean).forEach(m=>m.dispose?.());});if(loadVersion===garmentLoadVersion){console.error(error);window.dispatchEvent(new CustomEvent('mqd:garment-error',{detail:{productId:'tshirt',loadVersion,message:error.message}}));}return;}}if(loadVersion!==garmentLoadVersion){g.scene.traverse(o=>{o.geometry?.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.filter(Boolean).forEach(m=>{m.map?.dispose?.();m.dispose?.();});});return;}garment=g.scene;scene.add(garment);fitGarment();garment.traverse(o=>{if(!o.isMesh)return;const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{if(m.color)m.color.set('#f5f5f5');m.needsUpdate=true;});});if(['tshirt','long-sleeve-tshirt','short-sleeve-polo','long-sleeve-polo'].includes(product.id)){const source=findPrimaryMesh(garment);if(source)try{splitTshirtGeometry(source);}catch(error){
 for(const mesh of [...tshirtZoneMeshes.values(),...tshirtInteriorMeshes.values()]){mesh.geometry?.dispose();mesh.material?.dispose();}
 tshirtZoneMeshes.clear();tshirtInteriorMeshes.clear();tshirtZoneGroup=null;
 scene.remove(garment);garment.traverse(o=>{o.geometry?.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.filter(Boolean).forEach(m=>m.dispose?.());});garment=null;
 console.error(error);window.dispatchEvent(new CustomEvent('mqd:garment-error',{detail:{productId:product.id,loadVersion,message:error.message}}));return;
}}if(product.id==='fleece-hoodie'){const source=findPrimaryMesh(garment);if(source)splitFleeceHoodieGeometry(source);}if(product.id==='mask'){const source=findPrimaryMesh(garment);if(source)maskSurface=finishFaceMask(source,THREE);}if(product.id==='hood-mask-shirt'){const source=findPrimaryMesh(garment);if(source)hoodMaskPanels=fitHoodMaskShirt(source,THREE);}if(product.id==='hooded-long-sleeve'){const source=findPrimaryMesh(garment);if(source)hoodedLongSleevePanels=fitHoodedShirt(source,THREE);}if(product.id==='lightweight-jacket'){const source=findPrimaryMesh(garment);if(source)lightweightJacketZones=createFittedJacket(source,THREE);}if(product.id==='hat'){const source=findPrimaryMesh(garment);if(source)hatZoneMeshes=finishHat(source,THREE);}if(product.id==='sweat-pants'){const source=findPrimaryMesh(garment);if(source){sweatPanels=createSweatPanels(source,THREE);for(const [zone,mesh] of sweatPanels.panels)sweatTemplates.set(zone,sweatTemplate(mesh,sweatPanels.bounds));finishSweatpants(source,sweatPanels,THREE);drawEditor();}}if(product.id==='shorts'){const source=findPrimaryMesh(garment);if(source)shortsPanelMeshes=fitShorts(source,THREE);}rebuildGarmentPreview();window.dispatchEvent(new CustomEvent('mqd:garment-ready',{detail:{productId:product.id,loadVersion}}));},undefined,error=>{console.error(error);window.dispatchEvent(new CustomEvent('mqd:garment-error',{detail:{productId:product.id,loadVersion,message:error?.message||String(error)}}));});}
// @mapping-end loadGarment

function selectProduct(id,{preview=false,reason='product-select'}={}){
  cropMode=false;
  product=catalog.find(p=>p.id===id)||catalog[0];
  activeZone=product.zones[0];
  activeLayerId=zoneState().layers.at(-1)?.id||null;
  editorZoom=defaultEditorZoom();
  preloadTemplates();
  renderAll();
  window.dispatchEvent(new CustomEvent('mqd:product-changed',{detail:{productId:product.id,productName:product.name,reason}}));
  loadVisibleProduct();
  if(preview)requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('mqd:show-preview',{detail:{productId:product.id,reason}})));
}
function selectZone(z){cropMode=false;activeZone=z;activeLayerId=zoneState().layers.at(-1)?.id||null;editorZoom=defaultEditorZoom();ensureTemplateImage(z);renderAll();}
function canAddLayer(zone=activeZone){const z=zoneState(zone);if(z.layers.length>=maxZoneLayers(product,zone)){alert(`This print zone can have up to ${maxZoneLayers(product,zone)} layers.`);return false;}return true;}
function nextLabel(){return `Layer ${zoneState().layers.length+1}`;}
function addImage(src,filename){if(!canAddLayer())return;const img=new Image();img.onload=()=>{if(!canAddLayer())return;snapshot();const l={id:'layer-'+layerSeq++,type:'image',label:nextLabel(),filename:filename||'artwork',src,image:img,x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,crop:{left:0,top:0,right:0,bottom:0},visible:true};zoneState().layers.push(l);activeLayerId=l.id;renderAll();};img.src=src;}
function addLibraryAsset(asset){
  if(!asset?.id||!asset.renderUrl||!canAddLayer())return Promise.reject(new Error('This library artwork is unavailable.'));
  return new Promise((resolve,reject)=>{
    const img=new Image();img.crossOrigin='anonymous';
    img.onload=()=>{
      if(!canAddLayer())return reject(new Error('This print zone already has the maximum number of layers.'));
      snapshot();const placement=asset.placement||{},locked=asset.placementMode==='locked',stackOrder=Number(asset.stackOrder)||(locked?0:20);
      const l={id:'layer-'+layerSeq++,type:'image',label:asset.name||nextLabel(),filename:(asset.slug||'mqd-library-artwork')+'.png',src:asset.renderUrl,image:img,x:Number(placement.x)||0,y:Number(placement.y)||0,scale:Number(placement.scale)||1,rotation:Number(placement.rotation)||0,flipX:!!placement.flipX,flipY:!!placement.flipY,crop:placement.crop||{left:0,top:0,right:0,bottom:0},visible:true,libraryAssetId:asset.id,libraryLocked:locked,libraryCategory:asset.category||'artwork',libraryPreset:asset.placementPreset||'full',libraryStackOrder:stackOrder,libraryPlacements:asset.placements||{}};
      if(isFullLockedLibraryBackground(l))l.libraryContentBounds=measureVisibleImageBounds(img);
      const layers=zoneState().layers;if(locked){const index=layers.findIndex(row=>!row.libraryLocked||Number(row.libraryStackOrder)>stackOrder);if(index<0)layers.push(l);else layers.splice(index,0,l);}else layers.push(l);
      activeLayerId=l.id;cropMode=false;renderAll();resolve(l);
    };
    img.onerror=()=>reject(new Error('The library artwork could not be loaded.'));img.src=asset.renderUrl;
  });
}
function addText(){
  if(!canAddLayer())return;
  const dialog=$('addTextDialog');
  $('addTextForm').reset();
  $('addTextError').textContent='';
  dialog.showModal();
  $('newGarmentText').focus();
}
$('cancelAddText').onclick=()=>$('addTextDialog').close();
$('addTextDialog').addEventListener('close',()=>$('addTextBtn').focus());
$('addTextForm').addEventListener('submit',event=>{
  event.preventDefault();
  const text=$('newGarmentText').value.trim();
  if(!text){$('addTextError').textContent='Enter some text before adding it.';$('newGarmentText').focus();return;}
  try{
    if(!canAddLayer())return;
    createTextLayer(text);
    $('addTextDialog').close();
    window.dispatchEvent(new Event('mqd:text-added'));
  }catch(error){
    console.error('Could not add garment text',error);
    $('addTextError').textContent='Could not add your text. Please try again.';
  }
});
function createTextLayer(text){snapshot();const l={id:'layer-'+layerSeq++,type:'text',label:nextLabel(),text,x:0,y:0,scale:1,rotation:0,visible:true,color:'#111111',font:'Inter',strokeColor:'#FFFFFF',strokeWidth:0,letterSpacing:0,bold:true,italic:false,align:'center'};zoneState().layers.push(l);activeLayerId=l.id;renderAll();}
function updateLayer(prop,val){const l=activeLayer();if(!l||isLockedLibraryLayer(l))return;l[prop]=val;renderLayerPanel();renderPrintQuality();drawEditor();scheduleGarmentPreview();}
function setBackground(hex,record=true){if(designs[product.id]?.template)return;const v=normalizeHex(hex);if(!v)return;if(record)snapshot();zoneState().background=v;renderStatus();drawEditor();rebuildGarmentPreview();}
function applyBackgroundAll(){if(designs[product.id]?.template)return;const c=normalizeHex($('zoneHex').value);if(!c)return;snapshot();product.zones.forEach(z=>{const old=activeZone;activeZone=z;zoneState().background=c;activeZone=old;});renderAll();}

function requireImageLayer(){const l=activeLayer();return l&&l.type==='image'?l:null;}
function flipActive(axis){const l=requireImageLayer();if(!l||isLockedLibraryLayer(l))return;snapshot();l[axis]=!l[axis];renderAll();}
function alignActive(){const l=activeLayer();if(!l||isLockedLibraryLayer(l))return;snapshot();l.x=0;l.y=0;renderAll();}
// @mapping-begin duplicateLayerIntoZone
function duplicateLayerIntoZone(source,zone,{offset=false}={}){
  const target=zoneState(zone);
  if(target.layers.length>=maxZoneLayers(product,zone))return false;
  const copy={...source,id:'layer-'+layerSeq++,label:'Layer '+(target.layers.length+1),crop:source.crop?{...source.crop}:undefined};
  if(product.id==='tshirt'&&activeZone!==zone&&['Front','Back'].includes(activeZone)&&['Front','Back'].includes(zone)&&!source.libraryLocked&&!source.chatBackground){
    const frame=z=>{
      const rec=ensureTemplateImage(z),mesh=tshirtZoneMeshes.get(z);
      if(!rec?.maskCanvas||!mesh)return null;
      const mask=rec.maskCanvas.getContext('2d').getImageData(0,0,rec.maskCanvas.width,rec.maskCanvas.height);
      return tshirtBodyPlacementFrame(mesh.geometry.getAttribute('position').array,z,mask,rec.bounds,zoneDesignAspect(z));
    };
    const from=frame(activeZone),to=frame(zone);
    if(from&&to)Object.assign(copy,matchTshirtDuplicatePlacement(source,from,to));
  }
  if(offset){copy.x=(source.x||0)+6;copy.y=(source.y||0)+6;}
  target.layers.push(copy);
  return copy;
}
// @mapping-end duplicateLayerIntoZone
// Front/back alignment uses both masks and the calibrated mesh. Wait only
// for those copies, and abandon the action if the shopper changes selection.
let preparingBodyCopy=false;
function deferBodyCopy(zones,repeat){
  const source=activeLayer(),from=activeZone,other=from==='Front'?'Back':'Front';
  if(!source||product.id!=='tshirt'||!['Front','Back'].includes(from)||!zones.includes(other)||source.libraryLocked||source.chatBackground)return false;
  const records=[ensureTemplateImage(from),ensureTemplateImage(other)];
  if(previewState==='ready'&&records.every(rec=>rec?.maskCanvas))return false;
  if(preparingBodyCopy)return true;
  preparingBodyCopy=true;
  const note=document.createElement('div');
  note.className='body-copy-progress';
  note.setAttribute('role','status');
  note.textContent='Preparing front and back alignment…';
  document.body.appendChild(note);
  const current=()=>activeZone===from&&activeLayer()===source;
  void (async()=>{
    try{
      const ready=await waitForPreview();
      const deadline=Date.now()+10000;
      while(ready&&current()&&records.some(rec=>rec?.status==='loading')&&Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,60));
      }
      if(!current())return;
      if(!ready||previewState!=='ready'||!records.every(rec=>rec?.maskCanvas)){
        alert('Could not load the shirt for alignment. Check 3D Preview and try again.');
        return;
      }
      repeat();
    }finally{note.remove();preparingBodyCopy=false;}
  })();
  return true;
}
function duplicateActive(){const l=activeLayer();if(!l||l.templateRole||l.libraryAssetId||!canAddLayer())return;snapshot();const copy=duplicateLayerIntoZone(l,activeZone,{offset:true});if(!copy)return;activeLayerId=copy.id;renderAll();}
let seamMirrorBusy=false;
async function mirrorActiveToBody(){
  const l=activeLayer(),fromZone=activeZone,toZone=fromZone==='Front'?'Back':'Front';
  if(seamMirrorBusy||product.id!=='tshirt'||!['Front','Back'].includes(fromZone)||l?.type!=='image'||!l.image||l.libraryAssetId)return;
  const target=zoneState(toZone),sourceProduct=product;
  if(target.layers.length>=maxZoneLayers(product,toZone)){alert(toZone+' is already at the '+maxZoneLayers(product,toZone)+'-layer limit.');return;}
  if(deferBodyCopy([toZone],mirrorActiveToBody))return;
  seamMirrorBusy=true;
  try{
    const frame=zone=>{
      const rec=ensureTemplateImage(zone),mesh=tshirtZoneMeshes.get(zone);
      if(!rec?.maskCanvas||!mesh)throw new Error('Wait for the shirt and both body templates to finish loading, then try again.');
      const mask=rec.maskCanvas.getContext('2d').getImageData(0,0,rec.maskCanvas.width,rec.maskCanvas.height);
      const placement=tshirtBodyPlacementFrame(mesh.geometry.getAttribute('position').array,zone,mask,rec.bounds,zoneDesignAspect(zone));
      return tshirtSeamFrame(mesh.geometry.getAttribute('position').array,mesh.geometry.getAttribute('uv').array,placement);
    };
    const canvas=zone=>{
      const rec=ensureTemplateImage(zone),t=product.templates[zone],c=document.createElement('canvas');
      c.height=Math.ceil(t.height*rec.bounds.h/(rec.img.naturalHeight||rec.img.height));c.width=Math.ceil(c.height*zoneDesignAspect(zone));return c;
    };
    const from=frame(fromZone),to=frame(toZone),source=canvas(fromZone),output=canvas(toZone),c=source.getContext('2d'),mirrorSourceDpi=imageLayerEstimatedDpi(l,fromZone);
    const b={x:0,y:0,w:source.width,h:source.height};
    c.translate(b.w/2+(l.x||0)*b.w/200,b.h/2+(l.y||0)*b.h/200);c.rotate((l.rotation||0)*Math.PI/180);drawImageLayer(c,l,b);
    renderTshirtSeamMirror(source,output,from,to);
    const src=output.toDataURL('image/png'),image=new Image();image.src=src;await image.decode();
    if(product!==sourceProduct||zoneState(toZone)!==target)throw new Error('The garment changed before the mirror was ready. Please try again on the short-sleeve shirt.');
    if(target.layers.length>=maxZoneLayers(product,toZone))throw new Error(toZone+' is already at the '+maxZoneLayers(product,toZone)+'-layer limit.');
    snapshot();
    target.layers.push({id:'layer-'+layerSeq++,type:'image',label:'Mirrored '+(l.label||'image'),filename:'mirrored-'+toZone.toLowerCase()+'.png',src,image,x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false,crop:{left:0,top:0,right:0,bottom:0},visible:true,mirrorSourceDpi});
    renderAll();
  }catch(error){console.error('Could not mirror shirt artwork',error);alert(error.message||'Could not mirror this image. Your artwork has not been changed.');}
  finally{seamMirrorBusy=false;}
}
function duplicateActiveToZone(zone){
  const l=activeLayer();
  if(!l||l.templateRole||!product.zones.includes(zone))return;
  if(l.libraryAssetId){
    if(isLockedLibraryLayer(l))return duplicateLockedLibraryToZone(l,zone);
    return;
  }
  const target=zoneState(zone);
  if(target.layers.length>=maxZoneLayers(product,zone)){alert(zone+' is already at the '+maxZoneLayers(product,zone)+'-layer limit.');return;}
  if(deferBodyCopy([zone],()=>duplicateActiveToZone(zone)))return;
  snapshot();
  const copy=duplicateLayerIntoZone(l,zone,{offset:zone===activeZone});
  if(zone===activeZone&&copy)activeLayerId=copy.id;
  renderAll();
}
function insertLockedLibraryLayer(target,layer){
  const index=target.layers.findIndex(row=>!row.libraryLocked||Number(row.libraryStackOrder)>Number(layer.libraryStackOrder));
  if(index<0)target.layers.push(layer);else target.layers.splice(index,0,layer);
}
function localLockedAssetForZone(source,zone){
  const placement=source.libraryPlacements?.[zone];
  if(!placement)return null;
  return{id:source.libraryAssetId,name:source.label,slug:source.filename,category:source.libraryCategory,placementMode:'locked',placementPreset:source.libraryPreset,stackOrder:source.libraryStackOrder,renderUrl:source.src,placement,placements:source.libraryPlacements};
}
async function resolveLockedAssetForZone(source,zone){
  const local=localLockedAssetForZone(source,zone);
  if(local)return local;
  const resolver=window.MQDArtworkLibrary?.lockedAssetForZone;
  if(typeof resolver!=='function')throw new Error('The MQD library is still loading.');
  return await resolver(source.libraryAssetId,product.id,zone);
}
function makeLockedLibraryCopy(source,asset){
  const placement=asset.placement||{},stackOrder=Number(asset.stackOrder)||0,preset=asset.placementPreset||source.libraryPreset||'full';
  const copy={...source,id:'layer-'+layerSeq++,label:asset.name||source.label,filename:(asset.slug||source.filename||'mqd-library-artwork').replace(/\.png$/i,'')+'.png',src:asset.renderUrl||source.src,image:source.image,x:Number(placement.x)||0,y:Number(placement.y)||0,scale:Number(placement.scale)||1,rotation:Number(placement.rotation)||0,flipX:!!placement.flipX,flipY:!!placement.flipY,crop:placement.crop?{...placement.crop}:{left:0,top:0,right:0,bottom:0},visible:true,libraryAssetId:asset.id,libraryLocked:true,libraryCategory:asset.category||source.libraryCategory||'artwork',libraryPreset:preset,libraryStackOrder:stackOrder,libraryPlacements:asset.placements||source.libraryPlacements||{}};
  if(preset==='full'&&source.libraryContentBounds)copy.libraryContentBounds={...source.libraryContentBounds};else delete copy.libraryContentBounds;
  return copy;
}
async function duplicateLockedLibraryToZones(source,zones){
  if(source.templateRole)return[];
  const requested=[...new Set(zones)].filter(zone=>product.zones.includes(zone));
  const targets=requested.filter(zone=>!zoneState(zone).layers.some(layer=>layer.libraryAssetId===source.libraryAssetId));
  if(!targets.length){alert(requested.length===1?'This locked artwork is already on '+requested[0]+'.':'This locked artwork is already on every available print zone.');return[];}
  let resolved;
  try{resolved=await Promise.all(targets.map(async zone=>({zone,asset:await resolveLockedAssetForZone(source,zone)})));}
  catch(error){console.error(error);alert('The approved placements could not be loaded. Please try again.');return[];}
  const available=resolved.filter(({zone,asset})=>asset&&zoneState(zone).layers.length<maxZoneLayers(product,zone)),skipped=resolved.filter(({zone,asset})=>!asset||zoneState(zone).layers.length>=maxZoneLayers(product,zone)).map(({zone})=>zone);
  if(!available.length){alert('No additional print zones are available for this locked artwork.');return[];}
  snapshot();
  for(const {zone,asset} of available){
    insertLockedLibraryLayer(zoneState(zone),makeLockedLibraryCopy(source,asset));
  }
  renderAll();
  const added=available.map(({zone})=>zone);
  alert('Locked artwork duplicated to: '+added.join(', ')+'.'+(skipped.length?' Skipped: '+skipped.join(', ')+'.':''));
  return added;
}
function duplicateLockedLibraryToZone(source,zone){
  return duplicateLockedLibraryToZones(source,[zone]);
}
function cloneLockedLibraryToAllZones(source){
  return duplicateLockedLibraryToZones(source,product.zones.filter(zone=>zone!==activeZone));
}
function cloneActiveToAllZones(){
  const l=activeLayer();if(!l)return;
  if(l.libraryAssetId){
    if(isLockedLibraryLayer(l))return cloneLockedLibraryToAllZones(l);
    return;
  }
  const available=product.zones.filter(z=>z!==activeZone&&zoneState(z).layers.length<maxZoneLayers(product,z));
  if(!available.length){alert('All print zones are already at their layer limit.');return;}
  if(product.id==='tshirt'&&deferBodyCopy(available,cloneActiveToAllZones))return;
  snapshot();
  for(const z of available)duplicateLayerIntoZone(l,z);
  renderAll();
}
function closeDuplicateMenu(){document.getElementById('duplicateZoneMenu')?.remove();}
function openDuplicateMenu(){if(activeLayer()?.templateRole)return;
  const l=activeLayer();if(!l)return;
  const locked=isLockedLibraryLayer(l);
  if(l.libraryAssetId&&!locked){alert('Editable MQD library artwork cannot be duplicated. Choose it from the library for the destination zone instead.');return;}
  const btn=$('duplicateTool');if(!btn)return;
  closeDuplicateMenu();
  const menu=document.createElement('div');menu.id='duplicateZoneMenu';
  Object.assign(menu.style,{position:'fixed',zIndex:'120',minWidth:'210px',padding:'8px',background:'#fff',border:'1px solid #e1e1e1',borderRadius:'12px',boxShadow:'0 12px 32px rgba(0,0,0,.16)'});
  const r=btn.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-226,r.left+r.width/2-105))+'px';menu.style.top=(r.bottom+8)+'px';
  const add=(label,handler,strong=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;Object.assign(b.style,{display:'block',width:'100%',border:'0',background:'#fff',padding:'11px 12px',borderRadius:'8px',textAlign:'left',cursor:'pointer',fontWeight:strong?'800':'500',color:'#222'});b.onmouseenter=()=>b.style.background='#f6f6f6';b.onmouseleave=()=>b.style.background='#fff';b.onclick=e=>{e.stopPropagation();closeDuplicateMenu();handler();};menu.appendChild(b);};
  if(!locked)add('Same Zone',()=>duplicateActive());
  for(const z of product.zones.filter(z=>z!==activeZone))add('To '+z,()=>duplicateActiveToZone(z));
  if(product.id==='tshirt'&&['Front','Back'].includes(activeZone)&&l.type==='image'&&!l.libraryAssetId){
    add('Mirror to '+(activeZone==='Front'?'Back':'Front')+' · align seams',()=>mirrorActiveToBody(),true);
    const note=document.createElement('div');note.textContent='Copies this image with side seams aligned. Lettering is reversed. Moving either copy later changes the alignment.';
    Object.assign(note.style,{fontSize:'12px',lineHeight:'1.4',padding:'4px 12px 8px',maxWidth:'230px',color:'#666'});menu.appendChild(note);
  }
  const line=document.createElement('div');Object.assign(line.style,{height:'1px',background:'#ececec',margin:'6px 4px'});menu.appendChild(line);
  add('To All Other Zones',()=>cloneActiveToAllZones(),true);
  document.body.appendChild(menu);
  menu.style.maxHeight='calc(100dvh - 16px)';
  menu.style.overflowY='auto';
  menu.style.top=Math.max(8,Math.min(r.bottom+8,innerHeight-menu.offsetHeight-8))+'px';
  setTimeout(()=>document.addEventListener('click',closeDuplicateMenu,{once:true}),0);
}
function cropActive(){const l=requireImageLayer();if(!l||isLockedLibraryLayer(l))return;cropMode=!cropMode;renderLayerPanel();drawEditor();}
function nudgeActive(dx,dy){const l=activeLayer();if(!l||isLockedLibraryLayer(l))return;snapshot();l.x=Math.max(-100,Math.min(100,(Number(l.x)||0)+dx));l.y=Math.max(-100,Math.min(100,(Number(l.y)||0)+dy));renderAll();}

function resetActive(){const l=activeLayer();if(!l||isLockedLibraryLayer(l))return;snapshot();Object.assign(l,{x:0,y:0,scale:1,rotation:0,flipX:false,flipY:false});if(l.type==='image')l.crop={left:0,top:0,right:0,bottom:0};renderAll();}
$('flipXTool')?.addEventListener('click',()=>flipActive('flipX'));
$('flipYTool')?.addEventListener('click',()=>flipActive('flipY'));
$('alignTool')?.addEventListener('click',alignActive);
$('cloneAllTool')?.addEventListener('click',cloneActiveToAllZones);
$('cropTool')?.addEventListener('click',cropActive);
$('duplicateTool')?.addEventListener('click',e=>{e.stopPropagation();openDuplicateMenu();});
$('resetTool')?.addEventListener('click',resetActive);
$('nudgeUp')?.addEventListener('click',()=>nudgeActive(0,-2));$('nudgeDown')?.addEventListener('click',()=>nudgeActive(0,2));$('nudgeLeft')?.addEventListener('click',()=>nudgeActive(-2,0));$('nudgeRight')?.addEventListener('click',()=>nudgeActive(2,0));$('nudgeCenter')?.addEventListener('click',alignActive);

function syncTextFontPreview(font='Inter'){
  const button=$('textFontPreviewButton');if(!button)return;
  button.textContent=font+'  ▾';
  button.style.fontFamily=textFontFamily(font);
}
function openTextFontPicker(){
  const layer=activeLayer();if(!layer||layer.type!=='text')return;
  document.getElementById('textFontPickerDialog')?.remove();
  const dialog=document.createElement('dialog');dialog.id='textFontPickerDialog';dialog.className='font-picker-dialog';dialog.setAttribute('aria-label','Choose a font');
  const head=document.createElement('div');head.className='font-picker-head';
  const title=document.createElement('div');title.innerHTML='<strong>Choose a font</strong><span>Each name is shown in that font.</span>';
  const close=document.createElement('button');close.type='button';close.className='font-picker-close';close.textContent='×';close.setAttribute('aria-label','Close font picker');close.onclick=()=>dialog.close();
  head.append(title,close);
  const search=document.createElement('input');search.type='search';search.className='input font-picker-search';search.placeholder='Search fonts';search.setAttribute('aria-label','Search fonts');
  const list=document.createElement('div');list.className='font-picker-list';
  const render=(query='')=>{
    const q=query.trim().toLowerCase();list.innerHTML='';
    for(const font of TEXT_FONTS.filter(name=>!q||name.toLowerCase().includes(q))){
      const button=document.createElement('button');button.type='button';button.className='font-picker-option';button.dataset.font=font;button.textContent=font;
      button.style.fontFamily=textFontFamily(font);
      if((layer.font||'Inter')===font)button.classList.add('selected');
      button.onclick=()=>{
        snapshot();
        $('textFont').value=font;
        syncTextFontPreview(font);
        updateTextProp('font',font);
        dialog.close();
      };
      list.appendChild(button);
      document.fonts?.load?.(`24px ${textFontFamily(font)}`).catch(()=>{});
    }
  };
  search.addEventListener('input',()=>render(search.value));
  dialog.append(head,search,list);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.appendChild(dialog);render();
  dialog.showModal();
  setTimeout(()=>search.focus(),0);
}
function initTextFonts(){
  const sel=$('textFont');if(!sel)return;
  sel.innerHTML='';
  for(const font of TEXT_FONTS){
    const option=document.createElement('option');option.value=font;option.textContent=font;option.style.fontFamily=textFontFamily(font);sel.appendChild(option);
  }
  sel.classList.add('font-native-select');
  let preview=$('textFontPreviewButton');
  if(!preview){
    preview=document.createElement('button');preview.id='textFontPreviewButton';preview.type='button';preview.className='input font-picker-trigger';preview.setAttribute('aria-haspopup','dialog');preview.setAttribute('aria-label','Choose font');preview.onclick=openTextFontPicker;sel.insertAdjacentElement('afterend',preview);
  }
  syncTextFontPreview(sel.value||'Inter');
}
function updateTextProp(prop,val){const l=activeLayer();if(!l||l.type!=='text'||(l.templateRole&&l.templateRole!=='text'))return;l[prop]=val;if(prop==='font'){syncTextFontPreview(val);if(document.fonts?.load)document.fonts.load(`32px ${textFontFamily(val)}`).finally(()=>renderAll());else renderAll();}else renderAll();}
$('textValue')?.addEventListener('input',e=>updateTextProp('text',e.target.value));
$('textFont')?.addEventListener('change',e=>updateTextProp('font',e.target.value));
$('textColor')?.addEventListener('input',e=>updateTextProp('color',e.target.value.toUpperCase()));
$('textStrokeColor')?.addEventListener('input',e=>updateTextProp('strokeColor',e.target.value.toUpperCase()));
$('textStrokeWidth')?.addEventListener('input',e=>updateTextProp('strokeWidth',Number(e.target.value)));
$('textLetterSpacing')?.addEventListener('input',e=>updateTextProp('letterSpacing',Number(e.target.value)));
$('textBold')?.addEventListener('click',()=>{const l=activeLayer();if(!l||l.type!=='text')return;snapshot();l.bold=l.bold===false;renderAll();});
$('textItalic')?.addEventListener('click',()=>{const l=activeLayer();if(!l||l.type!=='text')return;snapshot();l.italic=!l.italic;renderAll();});
$('textAlign')?.addEventListener('change',e=>updateTextProp('align',e.target.value));
initTextFonts();

$('productSelect').onchange=e=>{
  if(e.target.value==='hat'&&!ownerMode){
    e.target.value=product.id;
    if(mobileEditorView()){
      location.assign('/hats');
      return;
    }
    window.open('/hats','_blank','noopener');
    return;
  }
  selectProduct(e.target.value);
};$('addImageBtn').onclick=()=>$('artUpload').click();$('artUpload').onchange=e=>{const f=e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>addImage(rd.result,f.name);rd.readAsDataURL(f);e.target.value='';};$('addTextBtn').onclick=addText;$('zoneColor').oninput=e=>{const v=e.target.value.toUpperCase();$('zoneHex').value=v;cancelAnimationFrame(colorRaf);colorRaf=requestAnimationFrame(()=>setBackground(v,false));};$('zoneColor').onchange=e=>setBackground(e.target.value.toUpperCase(),false);$('zoneHex').onchange=e=>{const v=normalizeHex(e.target.value);if(v)setBackground(v);else renderStatus();};$('applyAll').onclick=applyBackgroundAll;
[['layerX','x',Number],['layerY','y',Number],['layerScale','scale',v=>Number(v)/100],['layerRotation','rotation',Number]].forEach(([id,p,fn])=>$(id).oninput=e=>updateLayer(p,fn(e.target.value)));
function deleteActiveLayer(){const l=activeLayer();if(!l||l.templateRole)return false;const arr=zoneState().layers,index=arr.findIndex(x=>x.id===l.id);if(index<0)return false;snapshot();arr.splice(index,1);activeLayerId=arr.at(-1)?.id||null;renderAll();return true;}
function keyboardTargetIsEditable(target){const tag=String(target?.tagName||'').toUpperCase();return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||target?.isContentEditable===true;}
function handleLayerDeleteKey(e){if(!e||!['Delete','Backspace'].includes(e.key)||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey)return;if(keyboardTargetIsEditable(e.target)||!activeLayer())return;e.preventDefault();deleteActiveLayer();}
document.addEventListener('keydown',handleLayerDeleteKey);
$('fillLayer').onclick=()=>{const l=activeLayer();if(!l||isLockedLibraryLayer(l))return;snapshot();l.x=0;l.y=0;l.scale=1;l.rotation=0;renderAll();};$('toggleLayer').onclick=()=>{const l=activeLayer();if(!l||l.templateRole)return;snapshot();l.visible=l.visible===false;renderAll();};$('deleteLayer').onclick=deleteActiveLayer;$('undo').onclick=undo;$('redo').onclick=redo;$('gridToggle').onclick=()=>{showGrid=!showGrid;drawEditor();};$('zoomIn').onclick=()=>{editorZoom=Math.min(1.6,editorZoom+.1);drawEditor();};$('zoomOut').onclick=()=>{editorZoom=Math.max(.6,editorZoom-.1);drawEditor();};

function pointerToCanvas(e){
  const r=editorCanvas.getBoundingClientRect(),x=(e.clientX-r.left)*editorCanvas.width/r.width,y=(e.clientY-r.top)*editorCanvas.height/r.height;
  if(!mobileEditorView())return{x,y};
  return{x:editorCanvas.width/2+(x-editorCanvas.width/2)/editorZoom,y:editorCanvas.height/2+(y-editorCanvas.height/2)/editorZoom};
}
function layerAtCanvasPoint(p){
  for(const l of [...zoneState().layers].reverse()){
    if(l.visible===false)continue;
    const q=activeLayerScreenRect(l);if(!q)continue;
    const local=rotateSelectionPoint(p.x,p.y,q.cx,q.cy,-(Number(l.rotation)||0)*Math.PI/180);
    let x=q.x,y=q.y,w=q.w,h=q.h;
    if(l.type==='text'){
      const fs=Math.max(18,q.b.w*.10*(l.scale||1));
      ctx.save();ctx.font=`${l.italic?'italic':'normal'} ${l.bold===false?400:(l.weight||800)} ${fs}px ${textFontFamily(l.font||'Inter')}`;
      if('letterSpacing' in ctx)ctx.letterSpacing=`${fs*((Number(l.letterSpacing)||0)/100)}px`;
      w=Math.min(q.b.w*.85,ctx.measureText(l.text||'Text').width)+12;ctx.restore();
      h=fs*1.15+12;
      x=q.cx-(l.align==='left'?0:l.align==='right'?w:w/2);
      y=q.cy-h/2;
    }
    if(local.x>=x&&local.x<=x+w&&local.y>=y&&local.y<=y+h)return l;
  }
  return null;
}
function localDragDelta(dx,dy,rotation=0){
  const a=-(Number(rotation)||0)*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  return{x:dx*co-dy*si,y:dx*si+dy*co};
}
function clampCropValue(value,opposite){
  return Math.max(0,Math.min(.88-Math.max(0,Number(opposite)||0),value));
}
const editorTouches=new Map();
let layerPinch=null,waitForTouchRelease=false,gestureRenderFrame=0;
function queueGestureRender(){
  if(!mobileEditorView()){drawEditor();renderLayerPanel();renderPrintQuality();scheduleGarmentPreview();return;}
  if(gestureRenderFrame)return;
  gestureRenderFrame=requestAnimationFrame(()=>{gestureRenderFrame=0;drawEditor();});
}
function finishGestureRender(){
  if(gestureRenderFrame){cancelAnimationFrame(gestureRenderFrame);gestureRenderFrame=0;}
  drawEditor();renderLayerPanel();renderPrintQuality();scheduleGarmentPreview();
}
function resetEditorGesture(){
  const changed=Boolean(dragState||layerPinch||waitForTouchRelease);
  const ids=[...editorTouches.keys()];
  editorTouches.clear();layerPinch=null;waitForTouchRelease=false;dragState=null;
  for(const id of ids){try{editorCanvas.releasePointerCapture(id)}catch{}}
  editorCanvas.classList.remove('dragging');
  if(changed)finishGestureRender();
}
function touchPair(){return[...editorTouches.values()].slice(0,2);}
function beginLayerPinch(){
  const l=activeLayer(),q=activeLayerScreenRect(l),points=touchPair();
  if(!l||!q||l.visible===false||isLockedLibraryLayer(l)||cropMode||points.length!==2)return;
  const[a,b]=points,distance=Math.hypot(b.x-a.x,b.y-a.y);
  if(distance<16)return;
  // The first finger already captured undo when it started a drag.
  if(!dragState)snapshot();
  layerPinch={layer:l,distance,center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},x:Number(l.x)||0,y:Number(l.y)||0,scale:Number(l.scale)||1,bounds:q.b||editorRect()};
  dragState=null;waitForTouchRelease=true;
  editorCanvas.classList.add('dragging');
}
function updateLayerPinch(){
  const points=touchPair(),l=activeLayer();
  if(!layerPinch||points.length!==2||l!==layerPinch.layer||isLockedLibraryLayer(l))return;
  const[a,b]=points,distance=Math.hypot(b.x-a.x,b.y-a.y),center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  l.scale=Math.max(.05,Math.min(maxLayerScale(l),layerPinch.scale*distance/layerPinch.distance));
  l.x=Math.max(-100,Math.min(100,layerPinch.x+(center.x-layerPinch.center.x)/Math.max(1,layerPinch.bounds.w)*200));
  l.y=Math.max(-100,Math.min(100,layerPinch.y+(center.y-layerPinch.center.y)/Math.max(1,layerPinch.bounds.h)*200));
  queueGestureRender();
}
editorCanvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&window.matchMedia('(max-width:850px)').matches){
    // Recover if Safari dropped a capture without delivering pointerup.
    for(const id of editorTouches.keys()){
      if(editorCanvas.hasPointerCapture&&!editorCanvas.hasPointerCapture(id)){resetEditorGesture();break;}
    }
    editorTouches.set(e.pointerId,pointerToCanvas(e));
    editorCanvas.setPointerCapture(e.pointerId);
    if(editorTouches.size>1){
      e.preventDefault();
      if(editorTouches.size===2&&!waitForTouchRelease)beginLayerPinch();
      return;
    }
    if(waitForTouchRelease)return;
  }
  const p=pointerToCanvas(e),current=activeLayer(),currentRect=activeLayerScreenRect(),near=(x,y)=>Math.hypot(p.x-x,p.y-y)<=22;
  const currentGeometry=current&&currentRect?selectionGeometry(current,currentRect):null;
  const onHandle=currentGeometry&&!isLockedLibraryLayer(current)&&(cropMode&&current.type==='image'?currentGeometry.cropHandles.some(h=>near(h.x,h.y)):near(currentGeometry.rotateHandle.x,currentGeometry.rotateHandle.y)||currentGeometry.resizeHandles.some(h=>near(h.x,h.y)));
  const pointed=layerAtCanvasPoint(p);
  // A different foreground item takes precedence when it happens to overlap
  // the selected item's handle; a full background remains the fallback.
  const hit=onHandle&&(!pointed||pointed===current||pointed.chatBackground)?current:pointed;
  if(!hit)return;
  if(hit.id!==activeLayerId){activeLayerId=hit.id;cropMode=false;renderLayerPanel();renderPrintQuality();drawEditor();}
  const l=activeLayer(),q=activeLayerScreenRect();if(!l||!q||isLockedLibraryLayer(l))return;
  const g=selectionGeometry(l,q);
  snapshot();
  let mode='move',corner=null;
  if(cropMode&&l.type==='image'){
    const hit=g.cropHandles.find(h=>near(h.x,h.y));
    if(hit){mode='crop';corner=hit.id;}
  }else{
    if(near(g.rotateHandle.x,g.rotateHandle.y))mode='rotate';
    else{
      const hit=g.resizeHandles.find(h=>near(h.x,h.y));
      if(hit)mode='resize';
    }
  }
  dragState={pointerId:e.pointerId,mode,corner,start:p,x:Number(l.x)||0,y:Number(l.y)||0,scale:Number(l.scale)||1,rotation:Number(l.rotation)||0,startAngle:Math.atan2(p.y-q.cy,p.x-q.cx),crop:{...(l.crop||{left:0,top:0,right:0,bottom:0})},q};
  editorCanvas.setPointerCapture(e.pointerId);editorCanvas.classList.add('dragging');
});
editorCanvas.addEventListener('pointermove',e=>{
  if(editorTouches.has(e.pointerId)){
    editorTouches.set(e.pointerId,pointerToCanvas(e));
    if(layerPinch){e.preventDefault();updateLayerPinch();return;}
    if(editorTouches.size>1||waitForTouchRelease)return;
  }
  if(!dragState||dragState.pointerId!==e.pointerId)return;const l=activeLayer();if(!l)return;
  const p=pointerToCanvas(e),q=dragState.q,b=q.b||editorRect(),dx=p.x-dragState.start.x,dy=p.y-dragState.start.y;
  if(dragState.mode==='move'){
    l.x=Math.max(-100,Math.min(100,dragState.x+dx/Math.max(1,b.w)*200));l.y=Math.max(-100,Math.min(100,dragState.y+dy/Math.max(1,b.h)*200));
  }else if(dragState.mode==='resize'){
    const d0=Math.hypot(dragState.start.x-q.cx,dragState.start.y-q.cy)||1,d1=Math.hypot(p.x-q.cx,p.y-q.cy);
    l.scale=Math.max(.05,Math.min(maxLayerScale(l),dragState.scale*d1/d0));
  }else if(dragState.mode==='rotate'){
    const angle=Math.atan2(p.y-q.cy,p.x-q.cx),delta=(angle-dragState.startAngle)*180/Math.PI;let value=dragState.rotation+delta;
    if(e.shiftKey)value=Math.round(value/15)*15;l.rotation=Math.round(((value+180)%360+360)%360-180);
  }else if(dragState.mode==='crop'&&l.type==='image'){
    const c={...dragState.crop},local=localDragDelta(dx,dy,dragState.rotation),fx=local.x/Math.max(40,q.fullW||q.w),fy=local.y/Math.max(40,q.fullH||q.h),handle=dragState.corner||'';
    // Only the edge(s) represented by the handle move. The opposite crop
    // values stay untouched, so dragging one side never crops the other side.
    if(handle.includes('l'))c.left=clampCropValue((dragState.crop.left||0)+fx,dragState.crop.right);
    if(handle.includes('r'))c.right=clampCropValue((dragState.crop.right||0)-fx,dragState.crop.left);
    if(handle.includes('t'))c.top=clampCropValue((dragState.crop.top||0)+fy,dragState.crop.bottom);
    if(handle.includes('b'))c.bottom=clampCropValue((dragState.crop.bottom||0)-fy,dragState.crop.top);
    l.crop=c;
  }
  queueGestureRender();
});
function endEditorPointer(e){
  const changed=Boolean(dragState||layerPinch||waitForTouchRelease);
  editorTouches.delete(e.pointerId);
  if(layerPinch||waitForTouchRelease){layerPinch=null;dragState=null;if(!editorTouches.size)waitForTouchRelease=false;}
  else if(dragState?.pointerId===e.pointerId)dragState=null;
  try{editorCanvas.releasePointerCapture(e.pointerId)}catch{}
  if(!dragState&&!layerPinch){editorCanvas.classList.remove('dragging');if(changed)finishGestureRender();}
}
editorCanvas.addEventListener('pointerup',endEditorPointer);
editorCanvas.addEventListener('pointercancel',resetEditorGesture);
editorCanvas.addEventListener('lostpointercapture',e=>{
  if(editorTouches.has(e.pointerId)||dragState?.pointerId===e.pointerId)resetEditorGesture();
});
window.addEventListener('blur',resetEditorGesture);
window.addEventListener('pagehide',resetEditorGesture);

function designJSON(){
 const clean=JSON.parse(JSON.stringify(designs,function(k,v){if(k==='image'||k==='backgroundOriginalSrc')return undefined;if(k==='src'&&this?.libraryAssetId)return undefined;return v;}));
 const templates=Object.fromEntries(product.zones.map(z=>[z,product.templates?.[z]||null]));
 return{schema:'mqd-design-v1',engine:{calibration:product.id==='tshirt'?MQD_TSHIRT_ZONE_CALIBRATION:product.id==='mask'?MASK_MAPPING_CALIBRATION:'legacy-preview'},product:{id:product.id,name:product.name,category:product.category,price:product.price,model:product.model},activeZone,templates,design:clean[product.id]||{},savedAt:new Date().toISOString()};
}
function recomputeLayerSeq(){
 let max=0;
 Object.values(designs).forEach(ps=>Object.values(ps.zones||{}).forEach(z=>(z.layers||[]).forEach(l=>{const m=String(l.id||'').match(/^layer-(\d+)$/);if(m)max=Math.max(max,Number(m[1]));})));
 layerSeq=max+1;
}
function downloadJsonFile(name,data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('saveDesign').onclick=()=>downloadJsonFile(product.id+'-design.json',designJSON());
$('loadDesign').onclick=()=>$('designUpload').click();
async function loadDesignPayload(payload,{notify=true,deferHiddenPreview=false}={}){
 const pid=payload?.product?.id,p=catalog.find(x=>x.id===pid);
 if(!p)throw new Error('This design belongs to a product that is not in the current catalog.');
 if(!payload?.design||typeof payload.design!=='object')throw new Error('This is not a valid MQD design.');
 snapshot();designs[pid]={...payload.design};product=p;activeZone=p.zones.includes(payload.activeZone)?payload.activeZone:p.zones[0];activeLayerId=zoneState().layers.at(-1)?.id||null;
 recomputeLayerSeq();repairImageObjects();editorZoom=defaultEditorZoom();renderAll();
 if(deferHiddenPreview)loadVisibleProduct();else startPreview();
 if(notify)alert('Design loaded.');
}
function refreshMobileWorkspace(pane){
 if(pane==='canvas'){renderStatus();drawEditor();return true;}
 if(pane==='control'){renderStatus();renderLayerPanel();return true;}
 if(pane==='preview'){
   ensurePreview();
   const visible=resize3DViewport();
   if(mobilePreviewDirty||visible)rebuildGarmentPreview();
   if(visible&&renderer&&scene&&camera)renderer.render(scene,camera);
   return visible;
 }
 return false;
}
function mobileSelection(){
 const l=isEmptyTemplateLogo(activeLayer())?null:activeLayer();
 return{productId:product.id,zone:activeZone,id:l?.id||null,type:l?.type||null,label:l?.label||'',text:l?.text||'',filename:l?.filename||'',visible:l?.visible!==false,locked:isLockedLibraryLayer(l)};
}
function beginRevealCapture(){
 if(!renderer||!garment)throw new Error('Wait for the 3D garment to finish loading.');
 const position=camera.position.clone(),target=controls.target.clone(),enabled=controls.enabled,damping=controls.enableDamping;
 const offset=position.clone().sub(target),radius=Math.hypot(offset.x,offset.z),y=offset.y;
 controls.enabled=false;controls.enableDamping=false;
 let restored=false;
 return{
  frame(angle){if(restored)throw new Error('Reveal capture has ended.');camera.position.set(target.x+Math.sin(angle)*radius,target.y+y,target.z+Math.cos(angle)*radius);camera.lookAt(target);renderer.render(scene,camera);return renderer.domElement;},
  restore(){if(restored)return;restored=true;camera.position.copy(position);controls.target.copy(target);controls.enabled=enabled;controls.enableDamping=damping;controls.update();renderer.render(scene,camera);}
 };
}
window.MQDDesigner={templateSelectField,templateFieldEdit,templateFields,exportDesign:designJSON,loadDesign:loadDesignPayload,addLibraryAsset,setProductionProofView,beginRevealCapture,refreshMobileWorkspace,waitForPreview,getSelection:mobileSelection,getContext:()=>({productId:product.id,productName:product.name,zone:activeZone})};
$('designUpload').onchange=async e=>{
 const f=e.target.files?.[0];if(!f)return;
 try{
  await loadDesignPayload(JSON.parse(await f.text()));
 }catch(err){console.error(err);alert('Design could not be loaded: '+err.message);}finally{e.target.value='';}
};
function dataUrlBlob(dataUrl){const [h,b]=dataUrl.split(','),bin=atob(b),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);return new Blob([arr],{type:h.match(/data:(.*?);/)[1]});}
$('downloadPack').onclick=async()=>{
 const button=$('downloadPack');button.disabled=true;$('productSelect').disabled=true;
 const selected=product,oldZone=activeZone,zip=new JSZip(),root=zip.folder(selected.id+'-production');
 try{
  if(hasLibraryArtwork())throw new Error('MQD library masters are protected. Production files for these designs are created securely after the order is submitted.');
  const metadata=designJSON(),colors={};
  for(const [zoneIndex,z] of selected.zones.entries()){
   const folder=String(zoneIndex+1).padStart(2,'0')+'-'+z.toLowerCase().replace(/[^a-z0-9]+/g,'-');
   const state=zoneState(z);colors[z]=state.background||'#FFFFFF';
   root.file(`original-assets/${folder}/background-hex.txt`,colors[z]+'\n');
   const layers=[];
   for(const [i,l] of state.layers.entries()){
    const info=JSON.parse(JSON.stringify(l,(k,v)=>k==='image'||k==='src'?undefined:v));
    if(l.type==='image'&&l.src){
     const blob=l.src.startsWith('data:')?dataUrlBlob(l.src):await fetch(l.src).then(r=>{if(!r.ok)throw new Error('Unable to download original artwork');return r.blob();});
     const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'})[blob.type]||'bin';
     const name=String(i+1).padStart(2,'0')+'-'+(l.filename||l.label||'artwork').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/\.[^.]+$/,'')+'.'+ext;
     root.file(`original-assets/${folder}/${name}`,new Uint8Array(await blob.arrayBuffer()));info.originalFile=name;
    }
    layers.push(info);
   }
   root.file(`original-assets/${folder}/layers.json`,JSON.stringify(layers,null,2));
   const t=selected.templates?.[z];
   if(t?.path){const response=await fetch(t.path);if(!response.ok)throw new Error('Template could not be downloaded: '+z);root.file(`template-references/${folder}.png`,new Uint8Array(await response.arrayBuffer()));
    const rec=ensureTemplateImage(z);if(rec?.status==='loading')await new Promise((resolve,reject)=>{const started=Date.now();const timer=setInterval(()=>{if(rec.status!=='loading'){clearInterval(timer);resolve();}else if(Date.now()-started>15000){clearInterval(timer);reject(new Error('Template is still loading: '+z));}},50);});
    if(rec?.status!=='ready')throw new Error('Template is not ready: '+z);
   }
   const c=document.createElement('canvas');c.width=t?.width||2048;c.height=t?.height||2048;drawProductionZone(c.getContext('2d'),z,c.width,c.height);
   root.file(`zones/${folder}.png`,new Uint8Array(await dataUrlBlob(c.toDataURL('image/png')).arrayBuffer()));
  }
  const manifest={schema:'mqd-production-v1',generatedAt:new Date().toISOString(),engineCalibration:selected.id==='tshirt'?MQD_TSHIRT_ZONE_CALIBRATION:'legacy-preview',product:{id:selected.id,name:selected.name,category:selected.category,price:selected.price,model:selected.model},zones:selected.zones.map(z=>({name:z,template:selected.templates?.[z]||null,backgroundHex:colors[z]||'#FFFFFF'}))};
  root.file('manifest.json',JSON.stringify(manifest,null,2));
  root.file('background-colors.json',JSON.stringify(colors,null,2));
  root.file('background-colors.txt',Object.entries(colors).map(([z,c])=>z+': '+c).join('\n')+'\n');
  root.file('design.json',JSON.stringify(metadata,null,2));
  root.file('README.txt','Original uploaded files and per-zone HEX colors are in original-assets. Text, placement, visibility, scale and rotation are in each layers.json. Zone PNGs are design references for your manual print sizing and preparation. The 3D preview is a visual approximation.\n');
  const blob=await zip.generateAsync({type:'blob'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=selected.id+'-production.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(error){console.error(error);alert('Export could not finish: '+error.message);}
 finally{activeZone=oldZone;button.disabled=false;$('productSelect').disabled=false;}
};

function renderAdmin(){const list=$('adminList');list.innerHTML='';catalog.forEach(p=>{const d=document.createElement('div');d.className='product-row';d.innerHTML=`<div><strong>${escapeHtml(p.name)}</strong><div class="subtle">${escapeHtml(p.category)} · $${Number(p.price).toFixed(2)}</div></div><button class="btn">Edit</button>`;d.querySelector('button').onclick=()=>loadAdmin(p.id);list.appendChild(d);});}
function loadAdmin(id){const p=catalog.find(x=>x.id===id);if(!p)return;$('adminName').value=p.name;$('adminCategory').value=p.category;$('adminPrice').value=p.price;$('adminZones').innerHTML='';p.zones.forEach(z=>{const s=document.createElement('span');s.className='chip';s.textContent=z;$('adminZones').appendChild(s);});$('saveProductAdmin').dataset.id=id;}
$('openAdmin').onclick=()=>{$('adminOverlay').classList.remove('hidden');renderAdmin();loadAdmin(product.id);};$('closeAdmin').onclick=()=>$('adminOverlay').classList.add('hidden');$('adminOverlay').onclick=e=>{if(e.target===$('adminOverlay'))$('adminOverlay').classList.add('hidden');};$('saveProductAdmin').onclick=()=>{const p=catalog.find(x=>x.id===$('saveProductAdmin').dataset.id);if(!p)return;p.name=$('adminName').value.trim()||p.name;p.category=$('adminCategory').value.trim()||p.category;p.price=Number($('adminPrice').value)||p.price;localStorage.setItem('mqd-catalog',JSON.stringify(catalog));if(p.id===product.id)product=p;renderProducts();renderAdmin();alert('Product saved.');};$('addZone').onclick=()=>{const p=catalog.find(x=>x.id===$('saveProductAdmin').dataset.id);if(!p)return;const z=prompt('Zone name');if(!z)return;p.zones.push(z.trim());localStorage.setItem('mqd-catalog',JSON.stringify(catalog));loadAdmin(p.id);if(p.id===product.id){product=p;renderAll();}};

renderProducts();renderAll();
// A gallery selection supplies its own garment. Avoid a duplicate download
// of the default shirt while the selected design and fonts are arriving.
if(editorParams.has('template')){
  $('previewStatus').hidden=false;
  $('previewMessage').textContent='Loading selected design…';
  window.addEventListener('mqd:template-error',()=>{if(previewState==='idle')loadVisibleProduct();},{once:true});
}else loadVisibleProduct();

function templateFields(){
 const ref=designs[product.id]?.template;if(!ref)return null;
 return {...ref,fields:ref.fields.map(field=>{const l=designs[product.id].zones[field.zone]?.layers.find(l=>l.templateLayerId===field.layerId);return{...field,value:l?.text||'',replaced:!!l?.templateReplaced};})};
}
function templateSelectField(fieldId){
 const field=templateFields()?.fields.find(f=>f.layerId===fieldId);if(!field)return;
 const layer=designs[product.id].zones[field.zone]?.layers.find(l=>l.templateLayerId===fieldId);if(!layer)return;
 activeZone=field.zone;activeLayerId=layer.id;cropMode=false;renderAll();
}
async function templateFieldEdit(fieldId,value){
 const ref=designs[product.id]?.template,field=ref?.fields.find(f=>f.layerId===fieldId);if(!field)throw new Error('Choose an editable field.');
 const l=designs[product.id].zones[field.zone]?.layers.find(l=>l.templateLayerId===fieldId);if(!l)throw new Error('This field is unavailable.');
 if(field.role==='text'){
   const text=String(value).trim();if(text.length>180)throw new Error('Keep business details under 180 characters.');snapshot();l.text=text;
 }else{
   if(!(value instanceof File)||!['image/png','image/jpeg','image/webp'].includes(value.type)||value.size>20*1024*1024)throw new Error('Choose a PNG, JPEG or WebP logo under 20 MB.');
   const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Logo could not be read.'));r.readAsDataURL(value);});
   const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Logo could not be decoded.'));img.src=src;});
   if(!l.image?.width)throw new Error('Wait for the sample logo to load.');
   const t=product.templates[field.zone],slot=l.templateLogoSlot||{width:l.image.width,height:l.image.height,scale:l.scale,crop:{...l.crop}},scale=logoFitScale([slot.width,slot.height],[image.width,image.height],[t.width,t.height],slot.scale,slot.crop);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await value.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('');
   snapshot();l.src=src;l.image=image;l.filename=value.name;l.scale=scale;l.templateReplaced=true;l.templateReplacementHash=digest;l.templateLogoSlot=slot;
   for(const key of ['templateAssetPath','storagePath','originalStoragePath','libraryAssetId','libraryLocked','libraryPreset','libraryContentBounds'])delete l[key];
   l.crop={left:0,right:0,top:0,bottom:0};
 }
 activeZone=field.zone;activeLayerId=l.id;renderAll();
}

// Only the standard customer editor has this entry. Never export the mockup or hidden layers.
if(document.getElementById('accessoryEntry')){
  Promise.all([import('./accessory-bridge.js'),import('./template-contract.js')]).then(([{connectShirtArtwork,trimPrint},{remainingTemplateFields}])=>{
    connectShirtArtwork(()=>{
      const payload=designJSON();
      if(payload?.design?.template?.demo||remainingTemplateFields(payload).length)return [];
      const choices=[];
      const layer=activeLayer();
      const render=(zone,filter)=>{
        const visible=zoneState(zone,true).layers.filter(l=>l.visible!==false&&(!filter||filter(l)));
        const flat=makeCleanZoneArtworkCanvas(zone,3000,{flat:true,layerFilter:filter});
        if(!visible.every(l=>l.type==='text'))return trimPrint(flat);
        return trimPrint(flat,(context,bounds)=>{
          for(const text of visible){
            context.save();
            context.translate(bounds.w/2+(text.x||0)*bounds.w/200,bounds.h/2+(text.y||0)*bounds.h/200);
            context.rotate((text.rotation||0)*Math.PI/180);
            drawTextLayer(context,text,bounds,zone);
            context.restore();
          }
        });
      };
      if(layer&&layer.visible!==false&&['text','image'].includes(layer.type))
        choices.push({label:'Selected layer · '+activeZone,file:()=>render(activeZone,l=>l.id===layer.id)});
      for(const zone of [...new Set([activeZone,...product.zones])]){
        const layers=zoneState(zone,true).layers.filter(l=>l.visible!==false);
        if(layers.length)choices.push({label:zone+' · All visible artwork',file:()=>render(zone)});
      }
      return choices;
    });
  });
}
