import {wrapBounds,confineWrap} from './placement.js?v=move1';
import {setupGallery} from './gallery.js?v=all1';
import {preparePhoto} from './photo.js?v=phone1';
import {TEXT_FONTS} from '../v20/text-fonts.js';
import {accessoryNavigation} from './navigation.js';
import {products,priceLabel,unitPriceCents,isMugWrap,mugPrintSpec,dollars,initial,dimensions,panels,printSize,printPixels,allowedLayout,panelCap} from './catalog.js?v=metal1';
import {accessoryFamily,accessoryFont,surface,flatArt,previewArt,board,projection,metalDensity} from './art.js?v=all1';
import {createViewer} from './drinkware.js';
const $=id=>document.getElementById(id),proof=$('proof'),stage=$('stage');
const availableFonts=document.body.id==='standaloneProof'?['Arial','Georgia','Courier New']:TEXT_FONTS;
const textDefaults={font:availableFonts[0],bold:true,italic:false,strokeWidth:0,strokeColor:'#ffffff',letterSpacing:0,align:'center'};
const drafts=products.map(p=>({...initial(p),...textDefaults,lockWrap:false}));
const keys=['text','color','size','scale','ty','strokeWidth','strokeColor','letterSpacing','align'];
function styleText(prop,value){
  if(state[prop]===value)return;
  action(()=>{state[prop]=value;ui().layer='text'})
}
for(const prop of ['bold','italic'])$(prop).onclick=()=>styleText(prop,!state[prop]);
function listFonts(){
  const query=$('searchFonts').value.trim().toLowerCase();
  const list=$('fontList'),matches=availableFonts.filter(name=>name.toLowerCase().includes(query));
  list.replaceChildren();
  for(const name of matches){
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.style.fontFamily=accessoryFamily(name);
    b.setAttribute('aria-pressed',String(name===state.font));
    b.onclick=()=>{$('fontPicker').close();styleText('font',name)};
    list.append(b)
  }
  $('fontCount').textContent=matches.length?matches.length+(matches.length===1?' font':' fonts'):'No matching fonts. Try a different name.';
  list.scrollTop=0
}
$('font').onclick=()=>{
  $('searchFonts').value='';listFonts();$('fontPicker').showModal();
  $('fontList').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
};
$('closeFonts').onclick=()=>$('fontPicker').close();
$('searchFonts').oninput=listFonts;

// A canvas does not repaint when a web font arrives. Wait before exporting and
// refresh the affected product only if it still uses this exact style.
async function readyText(s){
  if(!s.text.trim()||!document.fonts?.load||!TEXT_FONTS.includes(s.font))return;
  const faces=await document.fonts.load(accessoryFont(s,32),s.text+'Aa');
  if(!faces.length)throw Error('Font unavailable')
}
const fontLoads=new WeakMap();
const fontMessage='Font unavailable. Choose another font or check your connection.';
function syncText(){
  const draft=state;
  $('fontName').textContent=draft.font;
  $('fontName').style.fontFamily=accessoryFamily(draft.font);
  for(const prop of ['bold','italic'])$(prop).setAttribute('aria-pressed',String(draft[prop]));
  $('outlineVal').textContent=draft.strokeWidth;
  $('spacingVal').textContent=draft.letterSpacing;
  const key=JSON.stringify([draft.font,draft.bold,draft.italic,draft.text]);
  let load=fontLoads.get(draft);
  if(load?.key!==key){
    load={key,message:''};fontLoads.set(draft,load);
    if(draft.text.trim()&&document.fonts?.load){
      load.message='Loading font…';
      readyText(draft).then(()=>{
        if(fontLoads.get(draft)!==load)return;
        load.message='';productCards.get(draft)();
        if(state===draft){$('fontStatus').textContent='';dirty=true;redraw()}
      },()=>{
        if(fontLoads.get(draft)!==load)return;
        load.message=fontMessage;
        if(state===draft)$('fontStatus').textContent=fontMessage
      })
    }
  }
  $('fontStatus').textContent=load.message
}

let refreshShop=()=>{},restoring=false;
const requestedProduct=typeof location==='undefined'?null:new URLSearchParams(location.search).get('product');
let state=drafts.find(d=>d.p.id===requestedProduct)||drafts[0],art,area,viewer,grab=null,frame,dirty=true;
// Background color is part of the design, independent of the product blank and text color.
const palette=[
  ['No fill',null],['White','#ffffff'],['Black','#121212'],['Navy','#13294b'],
  ['Royal blue','#1d53b9'],['Sky blue','#a8dafa'],['Teal','#008c90'],['Green','#198754'],
  ['Gold','#ffcf55'],['Red','#cb2234'],['Pink','#ffb9d8'],['Lavender','#c8b8fa']
];
const swatches=palette.map(([title,color])=>{
  const b=document.createElement('button');
  b.type='button';b.title=title;b.setAttribute('aria-label',title);
  if(color)b.setAttribute('style','--shade:'+color);
  else b.className='blank';
  b.onclick=()=>applyBackground(color);
  $('swatches').append(b);
  return {b,color}
});
function showBackground(){
  const color=state.background;
  for(const sw of swatches)sw.b.setAttribute('aria-pressed',String(sw.color===color));
  $('backgroundPicker').value=color||'#ffffff';
  $('backgroundHex').value=color?color.toUpperCase():'';
  $('backgroundHex').setAttribute('aria-invalid','false');
  $('clearBackground').disabled=!color;
  $('backgroundNote').textContent=!color?'No fill. The product shows through transparent areas.':
    isMugWrap(state)?'Color fills the rectangle only. The rim, base and handle stay white.':
    state.p.id==='mug'?'Color applies to the selected sides only. The handle area stays white.':
    'Color prints behind your design. Opaque areas of a photo cover it.';
}
let pickerEdit=null;
function finishPicker(){
  if(!pickerEdit)return;
  remember(pickerEdit.before,pickerEdit.owner);pickerEdit=null;quick()
}
function applyBackground(color){
  finishPicker();
  const before=snapshot();state.background=color;
  remember(before);ui().show=false;showBackground();update()
}
$('clearBackground').onclick=()=>applyBackground(null);
$('backgroundPicker').oninput=e=>{
  if(!pickerEdit)pickerEdit={owner:state,before:snapshot()};
  state.background=e.target.value.toLowerCase();ui().show=false;
  showBackground();update()
};
$('backgroundPicker').onchange=e=>{
  const color=e.target.value.toLowerCase();
  if(state.background!==color)applyBackground(color);
  else finishPicker()
};
$('backgroundPicker').onblur=finishPicker;
function commitHex(){
  const v=$('backgroundHex').value.trim().replace(/^#/,'');
  if(!v){applyBackground(null);return}
  if(!/^([a-f0-9]{3}|[a-f0-9]{6})$/i.test(v)){
    $('backgroundHex').setAttribute('aria-invalid','true');
    $('backgroundNote').textContent='Use 3 or 6 hex digits, like #247ABC. Your previous color is unchanged.';
    return
  }
  const expanded=v.length===3?[...v].map(c=>c+c).join(''):v;
  applyBackground('#'+expanded.toLowerCase())
}
$('backgroundHex').onchange=commitHex;
$('backgroundHex').onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();commitHex()}
  if(e.key==='Escape'){e.preventDefault();showBackground()}
};
function choose(parent,attr,value){
  for(let b of $(parent).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attr]===String(value)))
}
let light=0;
function render(g,s,t,W,H,editing,reflection=0){
  g.clearRect(0,0,W,H);
  if(!s.p.round||editing)return board(g,s,t.c,W,H,editing,reflection);
  try{
    if(viewer===undefined)viewer=createViewer();
    if(viewer){
      const gl=viewer(s,t.c,W,H);
      g.save();g.beginPath();g.ellipse(W*.5,H*.919,Math.min(H*.16,W*.22),H*.024,0,0,Math.PI*2);
      g.filter='blur('+H*.017+'px)';g.fillStyle='#23364c30';g.fill();g.restore();
      g.drawImage(gl,0,0,W,H);return null
    }
  }catch(e){console.warn('Using rotating preview',e);viewer=null}
  projection(g,s,t.c,W,H);return null
}
function draw(){
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(stage.clientWidth*dpr),h=Math.round(stage.clientHeight*dpr);
  if(!w||!h)return;
  if(proof.width!==w||proof.height!==h){proof.width=w;proof.height=h}
  if(dirty){art=state.view==='edit'?flatArt(state):previewArt(state);dirty=false}
  const edit=state.view==='edit';
  area=render(proof.getContext('2d'),state,art,w,h,edit,light);
  overlay(proof.getContext('2d'),dpr);
  $('mode').textContent=edit?'Print area':state.p.round?(viewer?'3D · Drag to turn':'Drag to turn'):state.p.id==='metal'?'Glossy metal':'Angle preview';
  proof.setAttribute('aria-label',state.p.name+' '+$('mode').textContent+' '+state.text)
}
function redraw(){
  cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)
}
function update(){
  dirty=true;
  const ppi=printSize(state);
  $('quality').className=state.image&&ppi<150?'warn':'';
  $('quality').textContent=state.image?(ppi+(state.p.id==='metal'?' ppi at print size':' ppi at sample size')+(ppi<150?' · Low resolution. Try a larger image.':'')):state.sample?'Morales sample logo · Upload your own to replace it.':'JPG, PNG, HEIC, WebP or AVIF · Up to 50 MB';
  showPhotoStatus();
  $('percent').textContent=state.scale+'%';
  $('type').hidden=!state.text;
  syncText();
  $('clear').hidden=!state.text;
  $('position').hidden=$('remove').hidden=!state.sample&&!state.image;
  $('sample').hidden=state.sample;
  quick();
  $('png').disabled=state.sample?!$('brandLogo').naturalWidth:!state.background&&!state.image&&!state.text.trim();
  $('result').textContent='';
  refreshShop();
  redraw()
}
function sync(){
  const s=state,p=s.p,edit=s.view==='edit',dim=dimensions(s).join(' × ')+' in';
  s.layout=allowedLayout(p,s.layout);
  for(const b of $('layouts').querySelectorAll('button')){
    b.hidden=b.disabled=allowedLayout(p,b.dataset.layout)!==b.dataset.layout;
    if(b.dataset.layout==='wrap')b.textContent=p.id==='mug'?'Wrap':'Full wrap';
  }
  $('name').textContent=p.id==='tumbler'?'20 oz skinny tumbler':p.name;
  if(!p.raisedCents)s.raised=false;
  $('finish').hidden=$('raised').disabled=!p.raisedCents;
  $('raised').checked=s.raised;
  $('finishNote').hidden=!s.raised;
  $('unitPrice').textContent=priceLabel(p,s.raised);
  $('wrapNote').hidden=!isMugWrap(s);
  $('wrapNote').textContent=isMugWrap(s)?'White margins · 1¼ in on each side of the handle and ½ in at the top and bottom.':'';
  $('details').textContent=p.id==='canvas'?dim+' · White cotton canvas':p.label+' · Sample print area '+dim;
  if(p.id==='slate'||p.id==='mousepad')$('details').textContent=dim+' · '+p.label+(p.displayStand?' · Display stand included':'');
  if(p.id==='mug')$('details').textContent=p.label+(isMugWrap(s)?' · Sample wrap '+dim:' · Sample area per side '+p.sideWidth+' × '+p.h+' in');
  $('metalShipping').hidden=p.id!=='metal';
  if(p.id==='metal')$('details').textContent=dim+' · Glossy metal';
  if(p.id==='puzzle')$('details').textContent=dim+' · Basic personalized photo puzzle';
  $('hint').textContent=isMugWrap(s)?'One continuous rectangle. Rotate the mug to check both ends near the handle.':p.hint;
  $('orientation').hidden=!['canvas','puzzle','metal'].includes(p.id);$('layouts').hidden=!p.round;
  $('rotation').hidden=edit||!p.round;$('angles').hidden=edit||p.round;
  proof.classList.toggle('drag',p.round||direct());
  choose('tabs','mode',s.view);choose('orientation','wide',Number(s.landscape));choose('layouts','layout',s.layout);
  choose('angles','angle',s.angle);choose('products','id',p.id);
  $('spin').value=s.angle;
  $('scale').min=s.lockWrap?wrapBounds(s)?.minimum||10:10;
  for(let key of keys)$(key).value=s[key];
  showBackground();showReview();
  update()
}
// Browse first, then commit just the selected drafts, with one Undo per product.
let review=null;
function showReview(){
  const index=review?review.items.indexOf(state):-1;
  $('copyReview').hidden=index<0;
  if(index<0)return;
  $('copyName').textContent=(review.items.length>1?(index+1)+' / '+review.items.length+' · ':'Copied · ')+state.p.name;
  $('copyNext').hidden=review.items.length<2
}
function switchProduct(draft,reveal=false){
  finishGesture();finishPicker();light=0;productCards.get(state)();state=draft;sync();
  const nav=$('products'),card=nav.querySelector('[aria-pressed="true"]');
  if(card&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=card.getBoundingClientRect().left-
    nav.getBoundingClientRect().left-(nav.clientWidth-card.clientWidth)/2;
  if(reveal){
    proof.focus({preventScroll:true});
    $('productPreview').scrollIntoView({block:'start'})
  }
}
$('copyBack').onclick=()=>switchProduct(review.original,true);
$('copyNext').onclick=()=>switchProduct(review.items[(review.items.indexOf(state)+1)%review.items.length],true);
const openGallery=setupGallery({
  drafts,readyText,
  loading:d=>ui(d).photo?.mode==='loading',
  hasDesign:d=>!!(d.image||d.text.trim()||d.background||!d.sample||ui(d).undo.length||ui(d).redo.length),
  apply(original,changes){
    for(const [target,design] of changes){
      const before=snapshot(target),u=ui(target);
      Object.assign(target,design,{lockWrap:false});
      u.photo=null;u.layer=target.image||target.sample?'art':'text';u.show=false;
      remember(before,target);productCards.get(target)()
    }
    review={original,items:changes.map(([target])=>target)};
    switchProduct(review.items[0],true)
  }
});
$('previewAll').onclick=()=>{finishGesture();finishPicker();openGallery(state)};
const productCards=new Map();
for(let draft of drafts){
  const b=document.createElement('button'),pic=surface(240,150);
  b.dataset.id=draft.p.id;b.append(pic,document.createTextNode(draft.p.name));
  const tag=document.createElement('span');
  tag.textContent=priceLabel(draft.p);
  tag.className='card-price';
  b.append(tag);
  pic.setAttribute('aria-hidden','true');
  function paintCard(){
    const ex={...draft,angle:0};
    const g=pic.getContext('2d');
    g.clearRect(0,0,pic.width,pic.height);
    (ex.p.round?projection:board)(g,ex,flatArt(ex,480).c,pic.width,pic.height)
  }
  productCards.set(draft,paintCard);
  if($('brandLogo').complete)paintCard();
  else $('brandLogo').addEventListener('load',paintCard,{once:true});
  b.onclick=()=>switchProduct(draft);
  $('products').append(b)
}
function bind(id,action){
  for(let b of $(id).querySelectorAll('button'))b.onclick=()=>{
    finishGesture();light=0;const before=snapshot();action(b.dataset);
    if(id==='tabs'||id==='angles')ui().show=false;
    remember(before);sync()
    if(id==='layouts'&&state.p.id==='tumbler'&&state.layout==='wrap'&&window.innerWidth<=740){
      const target=window.innerHeight<=650?stage:$('productPreview');
      target.scrollIntoView({block:'start'})
    }
  }
}
bind('tabs',d=>state.view=d.mode);
bind('angles',d=>state.angle=+d.angle);
bind('orientation',d=>{state.landscape=!!+d.wide;productCards.get(state)()});
bind('layouts',d=>{
  if(allowedLayout(state.p,d.layout)!==d.layout)return;
  if(state.layout!==d.layout){
    state.lockWrap=false;
    if(state.p.id==='tumbler'){
      state.x=Math.max(-45,Math.min(45,state.x));state.y=Math.max(-45,Math.min(45,state.y))
    }
  }
  state.layout=d.layout;state.angle=0
});
$('raised').onchange=()=>{
  if(!state.p.raisedCents){$('raised').checked=false;return}
  action(()=>state.raised=$('raised').checked)
};
function rotate(deg){
  state.angle=Math.round(((deg+180)%360+360)%360-180);$('spin').value=state.angle;redraw()
}
$('spin').oninput=e=>rotate(+e.target.value);
$('turn').onclick=()=>rotate(state.angle+90);$('zero').onclick=()=>rotate(0);
for(const key of keys){
  let initialValue;
  $(key).oninput=e=>{
    if(!initialValue||initialValue.owner!==state)initialValue={owner:state,old:snapshot()};
    state[key]=e.target.type==='range'?Number(e.target.value):e.target.value;
    if(key==='scale')confineWrap(state);
    if(key==='text'&&!state.text)state.tx=0;
    if(key==='text'&&state.sample&&state.text.trim()){
      state.sample=false;state.ty=0;$('ty').value=0;
    }
    ui().layer=key==='scale'?'art':'text';ui().show=true;
    update()
  };
  $(key).onchange=()=>{
    if(initialValue)remember(initialValue.old,initialValue.owner);
    initialValue=null;quick()
  }
}
$('clear').onclick=()=>action(()=>{state.text='';state.tx=0});
function center(){state.x=state.y=0}
$('center').onclick=()=>action(()=>{
  const f=fields();state[f.x]=0;state[f.y]=0
});
$('fit').onclick=()=>action(()=>{center();state.scale=100;state.lockWrap=false});
$('fill').onclick=()=>{
  const [w,h]=dimensions(state);
  if(!state.image)return;
  const width=w*panels(state)[0][1]/state.image.width,height=h/state.image.height;
  const cap=panelCap(state);
  const fill=Math.ceil(100*Math.max(width,height)/Math.min(width*cap,height)-1e-8);
  action(()=>{
    center();state.scale=Math.min(350,fill);
    state.lockWrap=!!wrapBounds(state)?.covered
  });
  if(fill>350)$('result').textContent='Image is too narrow or wide to fill this area at maximum zoom.'
};
function resetArt(useSample){
  action(()=>{
    ui().photo=null;
    state.lockWrap=false;state.image=null;state.file=null;state.sample=useSample;state.scale=100;center();
    ui().layer=useSample?'art':'text'
  })
}
$('remove').onclick=()=>resetArt(false);
$('sample').onclick=()=>resetArt(true);
function galleryAvailability(){
  $('previewAll').disabled=restoring||ui().photo?.mode==='loading'||(!state.sample&&!state.image&&!state.text.trim())
}
function showPhotoStatus(){
  galleryAvailability();
  const photo=ui().photo,el=$('photoStatus');
  el.className=photo?.mode||'';
  el.textContent=photo&&(photo.mode!=='done'||state.file===photo.file)?photo.message:''
}
function bringPhotoIntoView(s,file){
  requestAnimationFrame(()=>{
    if(s!==state||s.file!==file)return;
    const bounds=stage.getBoundingClientRect?.();
    if(!bounds)return;
    const visible=window.visualViewport,top=visible?.offsetTop||0;
    if(bounds.top<top||bounds.bottom>top+(visible?.height||window.innerHeight))
      $('productPreview').scrollIntoView({block:'start',behavior:'auto'})
  })
}
$('upload').onclick=e=>{e.target.value=''};
$('upload').onchange=async e=>{
  const input=e.target,file=input.files?.[0];
  if(file)await placeFile(file,state,false,true)
};
async function placeFile(file,s,restore=false,manual=false){
  if(!file)return;
  const local=ui(s);
  const photo={mode:'loading',message:'Opening photo…'};
  local.photo=photo;
  if(s===state){showPhotoStatus();refreshShop()}
  try{
    const prepared=await preparePhoto(file);
    if(local.photo!==photo)return;
    if(restore){
      s.image=prepared.image;s.file=prepared.file;local.photo=null;return true
    }
    const before=snapshot(s);
    Object.assign(s,{file:prepared.file,image:prepared.image,sample:false,x:0,y:0,scale:100,lockWrap:false});
    remember(before,s);local.layer='art';local.show=true;
    Object.assign(photo,{mode:'done',file:s.file,message:prepared.converted?'Photo added. A print copy was prepared on your device.':'Photo added.'});
    if(manual){s.view='preview';s.angle=0;light=0}
    if(s===state){
      sync();
      if(manual)bringPhotoIntoView(s,s.file)
    }
    productCards.get(s)();
    return true
  }catch(error){
    if(local.photo!==photo)return;
    photo.mode='error';
    photo.message=error?.message||'Could not open the photo. Please try a JPG or PNG.';
    if(s===state){
      showPhotoStatus();
      $('photoStatus').scrollIntoView?.({block:'nearest'})
    }
  }finally{
    if(s===state)refreshShop()
  }
}
// Interaction state lives outside the printable draft and is independent per product.
const controls=new WeakMap(),touches=new Map();
function ui(s=state){
  if(!controls.has(s))controls.set(s,{layer:'art',show:false,undo:[],redo:[]});
  return controls.get(s)
}
function snapshot(s=state){
  const {p,view,angle,...design}=s;
  return {design,layer:ui(s).layer}
}
function remember(before,s=state){
  if(!Object.keys(before.design).some(k=>before.design[k]!==s[k]))return;
  const u=ui(s);u.undo.push(before);u.redo.length=0;
  if(u.undo.length>24)u.undo.shift();
  // Limit extra decoded images retained for undo.
  let images=new Set([s.image]);
  for(let i=u.undo.length-1;i>=0;i--){
    images.add(u.undo[i].design.image);
    if(images.size>3){u.undo.splice(0,i+1);break}
  }
}
function travel(from,to){
  const u=ui();if(!u[from].length)return;
  u[to].push(snapshot());const old=u[from].pop();
  Object.assign(state,old.design);u.layer=old.layer;u.show=true;sync()
}
function action(change){
  finishMove();const before=snapshot();change();confineWrap(state);remember(before);ui().show=true;sync()
}
function selected(){
  const hasArt=!!(state.sample||state.image),hasText=!!state.text.trim();
  const u=ui();
  if(!hasArt||!hasText)u.layer=hasArt?'art':hasText?'text':null;
  if(!u.layer&&hasArt)u.layer='art';
  return u.layer
}
function fields(layer=selected()){
  if(layer==='text')return {x:'tx',y:'ty',size:'size',min:25,max:220};
  return {x:'x',y:'y',size:'scale',min:state.lockWrap?wrapBounds(state)?.minimum||10:10,max:350}
}
function direct(){return state.view==='edit'||(!state.p.round&&state.angle===0)}
function clamp(v,min=-45,max=45){return Math.max(min,Math.min(max,Math.round(v)))}
// The two sliders move the selected layer in print space. Turning the 3D
// preview remains independent. One slider gesture makes one undo entry.
let moving=null;
function finishMove(){
  if(!moving)return;
  remember(moving.before,moving.owner);moving=null;quick()
}
function moveLimit(axis,layer,bounds=wrapBounds(state)){
  if(layer!=='art'||!bounds)return 45;
  return state.lockWrap?bounds[axis]:Math.max(45,bounds[axis])
}
function nudge(dx,dy){
  const layer=selected();
  if(!layer)return;
  const f=fields(layer);
  action(()=>{
    for(const [axis,by] of [['x',dx],['y',dy]]){
      if(!by)continue;
      const limit=moveLimit(axis,layer);
      state[f[axis]]=Math.max(-limit,Math.min(limit,state[f[axis]]+by))
    }
  })
}
const positionAxes=[
  {axis:'x',control:$('moveX'),less:$('moveLeft'),more:$('moveRight')},
  {axis:'y',control:$('moveY'),less:$('moveUp'),more:$('moveDown')}
];
for(const {axis,control,less,more} of positionAxes){
  less.onclick=()=>axis==='x'?nudge(-1,0):nudge(0,-1);
  more.onclick=()=>axis==='x'?nudge(1,0):nudge(0,1);
  control.oninput=()=>{
    if(!moving)moving={owner:state,before:snapshot()};
    state[fields()[axis]]=Number(control.value);
    confineWrap(state);
    if(axis==='y'&&selected()==='text')$('ty').value=state.ty;
    ui().show=true;update()
  };
  control.onchange=control.onblur=control.onpointercancel=finishMove
}
$('lockWrap').onchange=()=>action(()=>{state.lockWrap=$('lockWrap').checked});
function showPosition(layer,f){
  const visible=state.p.id==='tumbler'&&!!layer;
  $('cupPosition').hidden=!visible;
  const bounds=visible&&layer==='art'?wrapBounds(state):null;
  if(!visible)return;
  $('moveTitle').textContent=layer==='text'?'Move text':'Move artwork';
  $('coverOption').hidden=!bounds;
  $('lockWrap').disabled=!bounds||bounds.minimum>350;
  $('lockWrap').checked=!!state.lockWrap;
  for(const {axis,control,less,more} of positionAxes){
    const limit=moveLimit(axis,layer,bounds),value=state[f[axis]];
    control.step=layer==='text'?1:.5;control.disabled=limit===0;
    if(+control.max!==(limit||1)){control.min=-(limit||1);control.max=limit||1}
    if(+control.value!==value)control.value=value;
    less.disabled=value<=-limit;more.disabled=value>=limit
  }
  if(bounds&&bounds.minimum>350)$('guide').textContent='This image is too wide or tall to cover the entire wrap.';
  else if(bounds&&state.lockWrap)$('guide').textContent=state.scale<350?
    'Image edges stay covered. Tap + for more room to move.':'Image edges stay covered at maximum zoom.';
  else if(bounds&&!bounds.covered)$('guide').textContent='Part of the wrap is outside the image. Tap Fill for edge-to-edge coverage.';
  else if(!direct())$('guide').textContent='Drag the tumbler to turn it. Use the arrows or sliders to move your design.'
}
function quick(){
  const layer=selected(),u=ui(),f=fields(layer),value=state[f.size];
  $('artLayer').disabled=!state.sample&&!state.image;$('textLayer').disabled=!state.text.trim();
  $('artLayer').setAttribute('aria-pressed',String(layer==='art'));
  $('textLayer').setAttribute('aria-pressed',String(layer==='text'));
  $('zoom').textContent=layer?value+'%':'—';
  $('smaller').disabled=!layer||value<=f.min;$('larger').disabled=!layer||value>=f.max;
  $('center').disabled=!layer;$('fit').hidden=layer!=='art';$('fill').hidden=layer!=='art'||!state.image;
  $('undo').disabled=!u.undo.length;$('redo').disabled=!u.redo.length;
  $('guide').textContent=!layer?'Upload an image or add text to personalize.':direct()?
    'Drag to move. Pinch or pull a blue corner to resize.':
    state.p.round?'Drag to turn. Choose Edit design to move or pinch.':'Choose Front or Edit design to move or pinch.';
  showPosition(layer,f);
}
function selectLayer(layer){
  ui().layer=layer;ui().show=true;quick();redraw()
}
function resizeBy(n){
  if(!selected())return;
  const {size,min,max}=fields();
  action(()=>state[size]=clamp(state[size]+n,min,max))
}
$('artLayer').onclick=()=>selectLayer('art');$('textLayer').onclick=()=>selectLayer('text');
$('undo').onclick=()=>travel('undo','redo');$('redo').onclick=()=>travel('redo','undo');
$('smaller').onclick=()=>resizeBy(-5);$('larger').onclick=()=>resizeBy(5);
proof.onkeydown=e=>{
  if(!selected())return;
  const movement={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(movement){
    const step=e.shiftKey?5:1;
    nudge(movement[0]*step,movement[1]*step)
  }else if(['+','=','-'].includes(e.key))resizeBy(e.key==='-'?-5:5);
  else if(e.key==='Escape'){ui().show=false;redraw()}
  else return;
  e.preventDefault()
};
function rects(){
  if(!area||!direct())return [];
  return art.boxes.map(b=>({...b,cx:area.x+area.w*b.x,cy:area.y+area.h*b.y,w:b.w*area.w,h:b.h*area.h}))
}
function corners(b,d){
  const result=[];
  for(const i of [-1,1])for(const j of [-1,1]){
    if((b.w<50*d&&i<0)||(b.h<50*d&&j<0))continue;
    result.push([b.cx+i*b.w/2,b.cy+j*b.h/2])
  }
  return result
}
function frameVisible(){return direct()&&(state.view==='edit'||ui().show)}
function overlay(g,d){
  if(!frameVisible())return;
  g.save();
  for(const b of rects().filter(b=>b.layer===ui().layer)){
    g.strokeStyle='#116bbe';g.lineWidth=1.6*d;
    g.strokeRect(b.cx-b.w/2,b.cy-b.h/2,b.w,b.h);
    for(const [x,y] of corners(b,d)){
      g.beginPath();g.arc(x,y,6*d,0,2*Math.PI);g.fillStyle='#116bbe';g.fill();
      g.strokeStyle='#fff';g.lineWidth=2*d;g.stroke()
    }
  }
  g.restore()
}
function point(e){
  const rect=proof.getBoundingClientRect();
  return [(e.clientX-rect.left)*proof.width/rect.width,(e.clientY-rect.top)*proof.height/rect.height]
}
function pinch(){
  const [[x,y],[x2,y2]]=[...touches.values()];
  return {x:(x+x2)/2,y:(y+y2)/2,distance:Math.max(1,Math.hypot(x-x2,y-y2))}
}
proof.onpointerdown=e=>{
  if(e.button>0)return;
  const [x,y]=point(e);
  if(grab){
    if(grab.kind==='turn'||touches.size!==1||touches.has(e.pointerId))return;
    touches.set(e.pointerId,[x,y]);proof.setPointerCapture(e.pointerId);
    Object.assign(grab,{kind:'pinch',...pinch(),start:{...state}});return
  }
  if(!e.isPrimary)return;
  if(dirty)draw();
  if(direct()&&area){
    const d=proof.width/stage.clientWidth,boxes=rects(),pad=8*d;
    let handle;
    if(frameVisible())handle=boxes.find(b=>b.layer===ui().layer&&corners(b,d).some(([a,c])=>
      Math.hypot(x-a,y-c)<=Math.min(e.pointerType==='touch'?20:11,Math.max(7,Math.hypot(b.w,b.h)/d*.26))*d));
    const hit=handle||boxes.reverse().find(b=>Math.abs(x-b.cx)<=b.w/2+pad&&Math.abs(y-b.cy)<=b.h/2+pad);
    if(!hit){ui().show=false;redraw();return}
    selectLayer(hit.layer);
    grab={kind:handle?'corner':'drag',x,y,box:hit,fields:fields(hit.layer),before:snapshot(),start:{...state},
      distance:Math.max(1,Math.hypot(x-hit.cx,y-hit.cy))}
  }else if(state.p.round)grab={kind:'turn',x,angle:state.angle};
  else return;
  touches.set(e.pointerId,[x,y]);proof.setPointerCapture(e.pointerId)
};
proof.onpointerleave=()=>{if(light){light=0;redraw()}};
proof.onpointermove=e=>{
  if(!grab&&e.pointerType==='mouse'&&state.p.id==='metal'&&state.view==='preview'&&area){
    const fraction=(point(e)[0]-area.x)/area.w;
    light=Math.max(-.12,Math.min(.28,(fraction-.35)*.45));redraw()
  }
  if(!grab||!touches.has(e.pointerId))return;
  let [x,y]=point(e);touches.set(e.pointerId,[x,y]);
  if(grab.kind==='turn'){rotate(grab.angle+(x-grab.x)/proof.width*420);return}
  const {fields:f,box:b,start:s,kind}=grab;
  if(kind==='pinch'||kind==='corner'){
    let dist;
    if(kind==='pinch'){const p=pinch();dist=p.distance;x=p.x;y=p.y}
    else dist=Math.hypot(x-b.cx,y-b.cy);
    state[f.size]=clamp(s[f.size]*dist/grab.distance,f.min,f.max)
  }
  if(kind!=='corner'){
    const mx=moveLimit('x',b.layer),my=moveLimit('y',b.layer);
    state[f.x]=clamp(s[f.x]+100*(x-grab.x)/(area.w*b.span),-mx,mx);
    state[f.y]=clamp(s[f.y]+100*(y-grab.y)/area.h,-my,my)
  }
  confineWrap(state);
  $(f.size).value=state[f.size];$('ty').value=state.ty;update()
};
function finishGesture(){
  finishMove();
  if(grab?.before){remember(grab.before);quick()}
  grab=null;touches.clear()
}
proof.onpointerup=proof.onlostpointercapture=proof.onpointercancel=e=>{
  if(touches.has(e.pointerId))finishGesture()
};
function save(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000)
}
async function productionPNG(s,canvas){
  const file=await asPNG(canvas);
  return s.p.id==='metal'?metalDensity(file):file
}
function asPNG(c){return new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(Error('PNG failed')),'image/png'))}
async function exportProof(){
  const s={...state,layout:allowedLayout(state.p,state.layout)},[w,h]=dimensions(s),key=s.p.id,ex=surface(1600,1600),g=ex.getContext('2d');
  try{
    $('result').textContent='Preparing download…';
    try{await readyText(s)}catch{ $('result').textContent=fontMessage;return }
    render(g,s,previewArt(s,1800),1600,1600,false);g.globalCompositeOperation='destination-over';g.fillStyle='#eef1f5';g.fillRect(0,0,1600,1600);
    const mock=await asPNG(ex);
    save(mock,key+'-preview.png');
    $('result').textContent='Download requested. Check your downloads.'
  }catch(err){$('result').textContent='Export failed. Try a smaller image.';console.error(err)}
}
$('png').onclick=()=>exportProof();
const logo=$('brandLogo');
if(!logo.complete)logo.addEventListener('load',update,{once:true});
new ResizeObserver(redraw).observe(stage);sync();
if(requestedProduct===state.p.id){
  const nav=$('products'),card=nav.querySelector('[aria-pressed="true"]');
  if(card&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=card.getBoundingClientRect().left-nav.getBoundingClientRect().left
}

connectShop().catch(()=>{$('result').textContent='Could not load ordering. Your artwork is still available.'});
async function connectShop(){
  const [{connectEverydayAccount,everydayClient,SUPABASE_URL,PUBLISHABLE_KEY},{rememberTransferDraft,onceTransferDraft},
    {orderSpec,cart,submitAccessory,canAppend}]=await Promise.all([
    import('../v20/everyday-account.js'),import('../v20/transfer-account-draft.js'),import('./order.js?v=metal1')]);
  const url=new URL(location.href);
  const test=url.searchParams.get('mqdStripeTest')==='1';
  if(!document.getElementById('standaloneProof'))accessoryNavigation(url,test);
  const production=['mymerchnow.app','www.mymerchnow.app'].includes(location.hostname);
  const marker='mqd-accessory-auth'+(test?'-test':'');
  const status=message=>{$('result').textContent=message};
  let shirtFile,busy=false,enabled=false,pending;
  const qty=$('accessoryQty'),add=$('addAccessory'),link=$('sharedCart');
  $('shopNav').hidden=false;

  $('shopFoot').textContent='Prices in USD before shipping and tax. Add each finished design to your MyMerchNow cart. Unsaved changes stay in this tab.';
  link.href='/index.html?openCart=1'+(test?'&mqdStripeTest=1':'');
  $('accessoryMode').textContent=test?'Stripe test · No live payments':'Preview · Ordering coming soon';
  function showCart(){
    link.textContent='Cart ('+cart(localStorage).reduce((n,row)=>n+Number(row.totalQuantity||1),0)+')';
  }
  showCart();window.addEventListener('storage',e=>{if(e.key==='mqd-cart')showCart()});
  async function saveDraft(){
    const rows=drafts.map(({image,p,...row})=>({...row,id:p.id}));
    return rememberTransferDraft({rows,current:state.p.id,shirtFile,quantity:qty.value},sessionStorage,marker)
  }
  async function applyShirt(){
    if(!shirtFile)return;
    if(await placeFile(shirtFile,state))status('Shirt artwork copied. Adjust its size or choose another accessory.');
  }
  $('reuse').onclick=applyShirt;
  async function importShirt(file){
    if(!file)throw Error('Expired');
    const first=state;
    if(!await placeFile(file,first))throw Error('Image unavailable');
    const previous=shirtFile;shirtFile=file;
    for(const draft of drafts){
      if(draft!==first&&(draft.sample||(previous&&draft.file===previous))&&!draft.text&&!draft.background){
        Object.assign(draft,{image:first.image,file:shirtFile,sample:false,lockWrap:false});
      }
      productCards.get(draft)()
    }
    $('reuse').hidden=false;
    status('Your shirt artwork is ready. Select an accessory to preview it.');
  }
  const copyId=new URLSearchParams(url.hash.slice(1)).get('shirt'),authId=url.searchParams.get('mqdAccessoryDraft');
  if(copyId||authId||new URLSearchParams(url.hash.slice(1)).has('from')){
    url.hash='';url.searchParams.delete('mqdAccessoryDraft');history.replaceState(null,'',url);
  }
  restoring=!!(copyId||authId||sessionStorage.getItem(marker));galleryAvailability();
  try{
    if(copyId){
      const incoming=await onceTransferDraft(sessionStorage,'mqd-shirt-import',copyId);
      await importShirt(incoming?.file);
    }else if(authId||sessionStorage.getItem(marker)){
      const saved=await onceTransferDraft(sessionStorage,marker,authId);
      if(!saved?.rows)throw Error('Expired');
      const decoded=new Map();
      for(const row of saved.rows){
        const draft=drafts.find(s=>s.p.id===row.id);
        if(!draft)continue;
        Object.assign(draft,row);
        if(!availableFonts.includes(draft.font)&&!['Arial','Georgia','Courier New'].includes(draft.font))draft.font=textDefaults.font;
        if(row.file){
          if(decoded.has(row.file))draft.image=decoded.get(row.file);
          else if(await placeFile(row.file,draft,true))decoded.set(row.file,draft.image);
          else throw Error('Invalid image');
        }
        productCards.get(draft)()
      }
      shirtFile=saved.shirtFile;qty.value=saved.quantity;state=drafts.find(s=>s.p.id===saved.current)||state;
      sync()
    }
  }catch{status('Could not restore this artwork. Reopen it from your shirt or upload it again.')}
  finally{restoring=false;galleryAvailability()}
  $('reuse').hidden=!shirtFile;
  connectEverydayAccount({saveDraft,status,transfer:true,accessory:true,test});
  refreshShop=()=>{
    let spec,message='';
    try{spec=orderSpec(state,Number(qty.value))}catch(error){message=error.message}
    add.disabled=busy||ui().photo?.mode==='loading'||!spec||!enabled;
    add.textContent=busy?'Saving…':spec?'Add to cart · '+dollars(spec.quantity*spec.unitCents):'Add to cart';
    $('orderHint').textContent=!enabled?'Ordering is unavailable in this preview.':message||
      (test?'Owner sandbox only.':'Sign in before adding to save this purchase in your order history, or continue as a guest.');
  };
  qty.oninput=refreshShop;
  add.onclick=async()=>{
    if(add.disabled||busy)return;
    const s={...state};
    busy=true;refreshShop();status('Preparing artwork…');
    try{
      canAppend(localStorage,test);
      try{await readyText(s)}catch{throw Error(fontMessage)}
      const spec=orderSpec(s,Number(qty.value));
      const flat=flatArt(s,Math.max(...spec.pixels));
      const marks=s.background?flatArt({...s,background:null},600).c:flat.c;
      const pixels=marks.getContext('2d');
      let visible=false;
      for(let y=0;y<marks.height&&!visible;y+=64){
        const data=pixels.getImageData(0,y,marks.width,Math.min(64,marks.height-y)).data;
        for(let i=3;i<data.length;i+=4)if(data[i]){visible=true;break}
      }
      if(!flat.boxes.length||!visible)throw Error('Move the artwork inside the print area.');
      const mock=surface(1200,1200),g=mock.getContext('2d');
      render(g,s,previewArt(s,1200),1200,1200,false);
      g.globalCompositeOperation='destination-over';g.fillStyle='#eef1f5';g.fillRect(0,0,1200,1200);
      const print=await productionPNG(s,flat.c),preview=await asPNG(mock);
      const signature=JSON.stringify([spec,s.x,s.y,s.scale,s.tx,s.ty,s.size,s.text,s.font,s.bold,s.italic,s.strokeColor,s.strokeWidth,s.letterSpacing,s.align,s.color,s.background,s.angle]);
      if(!pending||pending.signature!==signature||pending.original!==s.file)
        pending={signature,original:s.file,token:crypto.randomUUID(),print,preview};
      await submitAccessory({...pending,spec,test,accountTest:test&&url.searchParams.get("accountTest")==="1",storage:localStorage,client:await everydayClient()});
      pending=null;productCards.get(state)();showCart();
      status(spec.name+' added. ');
      const open=link.cloneNode(false);open.removeAttribute('id');open.textContent='View cart';$('result').append(open);
    }catch(error){status(error.message||'Could not add to cart. Please try again.')}
    finally{busy=false;refreshShop()}
  };
  refreshShop();
  if(test)enabled=true;
  else if(production){
    const response=await fetch(SUPABASE_URL+'/functions/v1/submit-mqd-accessory',{headers:{apikey:PUBLISHABLE_KEY}});
    enabled=response.ok&&(await response.json()).live===true;
    if(enabled){
      $('accessoryMode').hidden=true;
      document.title='Custom accessories | MyMerchNow';
    }
  }
  $('accessoryShop').hidden=!enabled;
  if(!enabled)$('shopFoot').textContent='Preview only. Save your preview before closing or refreshing this tab.';
  refreshShop();
}
