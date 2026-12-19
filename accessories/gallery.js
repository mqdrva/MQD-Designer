import {priceLabel,printSize} from './catalog.js?v=metal1';
import {previewArt,surface,board,projection} from './art.js?v=all1';
import {fitDesign,fillsFace} from './smart-fit.js?v=fill2';

const $=id=>document.getElementById(id);
function element(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  if(text)el.textContent=text;
  return el
}
function thumbnail(canvas,draft){
  // Never allocate nine full print canvases or nine 3D contexts on a phone.
  const art=previewArt(draft,600).c;
  const g=canvas.getContext('2d');
  g.clearRect(0,0,canvas.width,canvas.height);
  (draft.p.round?projection:board)(g,draft,art,canvas.width,canvas.height);
  art.width=art.height=0
}

export function setupGallery({drafts,readyText,apply,loading,hasDesign}){
  const dialog=$('allAccessories'),confirm=$('replaceCopies'),grid=$('galleryGrid');
  const submit=$('copySelected'),select=$('selectCopies'),hint=$('galleryHint');
  const modes=$('copyModes'),measure=surface(1,1).getContext('2d');
  const chosen=new Set(),cards=new Map();
  let original,source,mode,paint,ready;

  function selection(){
    const n=chosen.size;
    submit.disabled=!ready||!n;
    submit.textContent=n?'Copy to '+n+(n===1?' product':' products'):'Choose products';
    select.disabled=!ready||!cards.size;
    select.textContent=n&&n===cards.size?'Clear selection':'Select all';
    for(const [target,card] of cards)card.button.setAttribute('aria-pressed',String(chosen.has(target)))
  }
  select.onclick=()=>{
    if(chosen.size===cards.size)chosen.clear();
    else for(const target of cards.keys())chosen.add(target);
    selection()
  };
  function card(target){
    const current=target===original,p=target.p;
    const button=element(current?'div':'button','gallery-item');
    const pic=surface(460,340),info=element('span','card-info'),label=element('small','');
    pic.setAttribute('aria-hidden','true');
    info.append(element('span','',p.name),element('span','card-price',priceLabel(p,target.raised)));
    info.append(label);label.hidden=true;
    button.append(pic,info);
    grid.append(button);
    if(current){
      info.append(element('span','original-label','Original'));
      thumbnail(pic,{...source,angle:0});
      return
    }
    button.type='button';button.disabled=true;button.dataset.product=p.id;
    const mark=element('span','choice-mark');mark.setAttribute('aria-hidden','true');
    button.append(mark);
    button.onclick=()=>{
      if(chosen.has(target))chosen.delete(target);else chosen.add(target);
      selection()
    };
    if(loading(target)){
      button.disabled=true;label.hidden=false;label.textContent='Photo opening. Try again shortly.';
      return
    }
    cards.set(target,{button,pic,label})
  }
  function fail(message){
    ready=false;selection();hint.textContent=message;
    for(const {button} of cards.values())button.disabled=true
  }
  function refresh(){
    cancelAnimationFrame(paint);
    ready=false;selection();
    for(const b of modes.children)b.setAttribute('aria-pressed',String(mode===b.dataset.fit));
    hint.textContent=source.sample?'Sample preview. Upload a photo or add text before ordering.':
      mode==='fill'?'Tap products to copy. Images fill the print area and may be cropped.':
      'Tap products to copy. Smart Fit keeps the full design visible.';
    const queue=[...cards];
    function step(){
      if(!dialog.open)return;
      try{
        const [target,entry]=queue.shift();
        const s=fitDesign(source,target,mode,measure);
        const notes=[];
        if(hasDesign(target))notes.push('Existing design');
        if(mode==='fill'&&!fillsFace(s))throw Error('Incomplete coverage');
        if(mode==='fill'&&s.p.round)notes.push(s.p.id==='mug'?'Wrap':'Full wrap');
        if(s.image&&printSize(s)<150)notes.push('Low resolution');
        if(s.raised)notes.push('Raised print');
        entry.label.textContent=notes.join(' · ');
        entry.label.hidden=!notes.length;
        thumbnail(entry.pic,s);
        entry.draft=s;entry.button.disabled=false;
        if(queue.length)paint=requestAnimationFrame(step);
        else{ready=true;selection()}
      }catch{fail('Could not fit this design. Close the preview and try a smaller photo.')}
    }
    if(queue.length)step()
  }
  for(const b of modes.children)b.onclick=()=>{
    if(mode!==b.dataset.fit){mode=b.dataset.fit;refresh()}
  };
  function commit(){
    if(!ready||!chosen.size||!dialog.open)return;
    const changes=[...chosen].map(target=>[target,cards.get(target).draft]);
    const from=original;
    if(confirm.open)confirm.close();
    dialog.close();apply(from,changes)
  }
  submit.onclick=()=>{
    const existing=[...chosen].filter(hasDesign);
    if(!existing.length)return commit();
    $('replaceList').textContent='This will replace your work on '+existing.map(d=>d.p.name).join(', ')+'.';
    confirm.showModal()
  };
  $('keepCopies').onclick=()=>confirm.close();
  $('confirmCopies').onclick=commit;
  $('galleryClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(dialog.open)return;
    cancelAnimationFrame(paint);
    for(const c of grid.querySelectorAll('canvas'))c.width=c.height=0;
    grid.replaceChildren();cards.clear();chosen.clear();source=original=null
  };
  return async draft=>{
    if(dialog.open)return;
    original=draft;source={...draft};mode=source.image?'fill':'smart';ready=false;
    const opening=source;
    grid.replaceChildren();cards.clear();chosen.clear();selection();
    modes.hidden=!source.image;
    for(const b of modes.children){
      b.disabled=true;b.setAttribute('aria-pressed',String(b.dataset.fit===mode))
    }
    hint.textContent='Preparing previews…';
    dialog.showModal();grid.scrollTop=0;
    try{await readyText(opening)}
    catch{
      if(source===opening)fail('This font is unavailable. Check your connection or choose another font.');
      return
    }
    if(source!==opening||!dialog.open)return;
    try{
      card(original);
      for(const target of drafts)if(target!==original)card(target);
      for(const b of modes.children)b.disabled=b.dataset.fit==='fill'&&!source.image;
      refresh()
    }catch{fail('Could not create previews. Please close and try again.')}
  }
}
