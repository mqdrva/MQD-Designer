import {TEMPLATE_CATEGORIES} from './template-contract.js';
import {templateRequest} from './template-api.js';
const demo=new URLSearchParams(location.search).get('demo')==='1';
const $=id=>document.getElementById(id), PAGE_SIZE=8;
let designs=[],filter='All',page=0,side='Front',selected=0;
const visible=()=>designs.filter(d=>filter==='All'||d.categories.includes(filter));
function buildFilters(){
 const categories=['All',...TEMPLATE_CATEGORIES.filter(c=>designs.some(d=>d.categories.includes(c)))];
 $('filters').replaceChildren();
 for(const category of categories){
  const b=document.createElement('button'),count=document.createElement('span');
  b.textContent=category;
  count.className='count';
  count.textContent=category==='All'?designs.length:designs.filter(d=>d.categories.includes(category)).length;
  b.append(count);
  b.dataset.category=category;
  b.onclick=()=>{filter=category;page=0;render();};
  $('filters').append(b);
 }
}
function render(){
 for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b.dataset.category===filter));
 const matches=visible();
 page=Math.max(0,Math.min(page,Math.ceil(matches.length/PAGE_SIZE)-1));
 const start=page*PAGE_SIZE;
 $('gallery').replaceChildren();
 for(const [offset,design] of matches.slice(start,start+PAGE_SIZE).entries()){
  const card=document.createElement('article');card.className='card';const button=document.createElement('button');button.className='card-button';button.setAttribute('aria-label','Preview '+design.name);button.onclick=()=>{selected=start+offset;showPreview();$('designPreview').showModal();};
  const preview=document.createElement('div');preview.className='thumbnail';const image=document.createElement('img');image.src=design.previews[side];image.alt=design.name+' · '+side;image.loading='lazy';image.width=300;image.height=400;const badge=document.createElement('span');badge.className='view-badge';badge.textContent='View design ↗';preview.append(image,badge);
  const body=document.createElement('div');body.className='card-body';const category=document.createElement('small');category.textContent=design.categories[0];const title=document.createElement('h2');title.textContent=design.name.replace(/^.*? · /,'');const detail=document.createElement('p');detail.textContent='Add your logo & details';body.append(category,title,detail);button.append(preview,body);card.append(button);$('gallery').append(card);
 }
 $('galleryStatus').textContent=matches.length?`${start+1}–${Math.min(start+PAGE_SIZE,matches.length)} of ${matches.length} designs`:'No designs found';$('pageLabel').textContent=`Page ${page+1} of ${Math.max(1,Math.ceil(matches.length/PAGE_SIZE))}`;$('previousPage').disabled=page===0;$('nextPage').disabled=start+PAGE_SIZE>=matches.length;$('showFront').setAttribute('aria-pressed',String(side==='Front'));$('showBack').setAttribute('aria-pressed',String(side==='Back'));
}
function showPreview(){const matches=visible(),design=matches[selected];$('previewTitle').textContent=design.name;$('previewCategory').textContent=design.categories.join(' · ');$('largePreviews').replaceChildren();for(const view of ['Front','Back']){const figure=document.createElement('figure'),img=document.createElement('img'),label=document.createElement('figcaption');img.src=design.previews[view];img.alt=design.name+' · '+view;label.textContent=view;figure.append(img,label);$('largePreviews').append(figure);}$('customize').href=demo?'/index.html?templateDemo='+encodeURIComponent(design.id):'/index.html?template='+encodeURIComponent(design.id)+'&templateVersion='+encodeURIComponent(design.versionId);$('previousDesign').disabled=selected===0;$('nextDesign').disabled=selected===matches.length-1;$('designPosition').textContent=`${selected+1} / ${matches.length}`;}
$('previousPage').onclick=()=>{page--;render();$('galleryStatus').scrollIntoView({block:'center'});};$('nextPage').onclick=()=>{page++;render();$('galleryStatus').scrollIntoView({block:'center'});};$('showFront').onclick=()=>{side='Front';render();};$('showBack').onclick=()=>{side='Back';render();};$('closePreview').onclick=()=>$('designPreview').close();$('previousDesign').onclick=()=>{selected--;showPreview();};$('nextDesign').onclick=()=>{selected++;showPreview();};$('designPreview').addEventListener('click',event=>{if(event.target===$('designPreview')){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();}});

async function loadGallery(){
 const retry=$('retryGallery');
 const retrying=!retry.hidden;
 retry.hidden=true;
 $('gallery').setAttribute('aria-busy','true');
 $('galleryStatus').textContent='Loading designs…';
 const request=new AbortController();
 const timeout=setTimeout(()=>request.abort(),15000);
 try{
  if(demo){
   $('demoNotice').hidden=false;
   const {demoVersions}=await import('./template-demo.js');
   designs=demoVersions.map(v=>({id:v.template_id,name:v.name,categories:v.categories,previews:v.previews}));
  }else{
   const result=await templateRequest({action:'gallery'},undefined,request.signal);
   if(!Array.isArray(result.designs))throw new Error('Missing designs');
   designs=result.designs;
  }
  buildFilters();
  render();
  $('showFront').disabled=$('showBack').disabled=!designs.length;
  if(retrying)$('filters').firstElementChild?.focus();
 }catch{
  $('galleryStatus').textContent='Couldn’t load designs.';
  retry.hidden=false;
  if(retrying)retry.focus();
 }finally{
  clearTimeout(timeout);
  $('gallery').removeAttribute('aria-busy');
 }
}
$('retryGallery').onclick=loadGallery;
void loadGallery();
