import {profiles,shirts,shirtLabel,fabricLight} from './profiles.js'
import {garmentInk} from './fabric.js'

const el=tag=>document.createElement(tag)
const resource=async path=>{
  const r=await fetch(new URL(path,import.meta.url))
  if(!r.ok)throw Error('The studio could not open. Try again.')
  return r.text()
}
async function modal(approval=false){
  const [theme,css,template]=await Promise.all([resource('dialog.css'),approval?'':resource('studio.css'),approval?'':resource('panel.html')])
  const host=el('div'),shadow=host.attachShadow({mode:'open'}),style=el('style'),dialog=el('dialog')
  style.textContent=css+'\n'+theme
  dialog.innerHTML=template
  dialog.setAttribute('aria-label',approval?'Approve your print':'MQD Halftone Studio')
  shadow.append(style,dialog);document.body.append(host)
  const before=document.documentElement.style.overflow
  document.documentElement.style.overflow='hidden'
  dialog.onclose=()=>{document.documentElement.style.overflow=before;host.remove()}
  dialog.oncontextmenu=e=>{if(e.target.tagName==='IMG')e.preventDefault()}
  return dialog
}
async function post(action,form,signal){
  const local=['127.0.0.1','localhost'].includes(location.hostname)
  const endpoint=op=>local?'/studio-api/'+op:'/api/studio?action='+op
  const send=(op,body,headers)=>fetch(endpoint(op),{method:'POST',body,headers,signal,cache:'no-store'})
  let res
  const total=[...form.values()].reduce((bytes,value)=>bytes+(value.size||0),0)
  if(!local&&total>3*1024*1024){
    const encoded=new Response(form)
    const boundary=encoded.headers.get('content-type').split('boundary=')[1]
    const blob=await encoded.blob(),parts=[],chunk=3*1024*1024
    if(blob.size>64*1024*1024)throw Error('Upload fewer sheets at a time.')
    for(let i=0;i<blob.size;i+=chunk){
      const piece=await send('chunk',blob.slice(i,i+chunk,'application/octet-stream'))
      const result=await piece.json().catch(()=>null)
      if(!piece.ok||!result?.key)throw Error(result?.error||'The upload was interrupted. Try again.')
      parts.push(result.key)
    }
    res=await send(action,JSON.stringify({parts,boundary}),{'content-type':'application/json'})
  }else res=await send(action,form)

  const data=await res.json().catch(()=>null)
  if(!data||!res.ok)throw Error(data?.error||'The studio is unavailable. Keep your artwork and try again.')
  return data
}
export function studioEnabled(method){return ['dtf','dtg'].includes(method)}
export function studioPlan(draft){
  if(!studioEnabled(draft.printMethod))return
  const views={}
  for(const [zone,art] of Object.entries(draft.artwork)){
    if(art.file && art.studio)views[zone]={placement:art.placement,style:adapt(art.studio,draft.printMethod,garmentInk(draft.color))}
  }
  if(Object.keys(views).length)return {version:1,views}
}
function adapt(saved,method,shirt){
  const s=saved?.method===method?{...saved}:{...profiles[method],manual:false,method}
  s.shirt=shirt||s.shirt||'#000000'
  if(s.autoInk)s.color=fabricLight(s.shirt)?'#000000':'#ffffff'
  return s
}
export function clearStudio(art){if(art){delete art.studio;delete art.studioImage;delete art.studioKey}}
function editRequest(file,options,signal){
  const form=new FormData()
  form.set('image',file);form.set('options',JSON.stringify(options))
  return post('edit',form,signal)
}
const requests=new WeakMap()
export function refreshEffect(art,options,refresh,report){
  if(!art?.studio||!art.file||!studioEnabled(options.method))return
  const config={box:options.box,crop:options.crop,clip:options.clip,style:adapt(art.studio,options.method,options.shirt)}
  const key=JSON.stringify(config)
  const prior=requests.get(art)
  if(prior?.key===key)return
  clearTimeout(prior?.timer);prior?.controller.abort();requests.delete(art)
  if(key===art.studioKey)return
  const entry={key,controller:new AbortController()}
  requests.set(art,entry)
  entry.timer=setTimeout(async()=>{
    try{
      const out=await editRequest(art.file,config,entry.controller.signal)
      if(requests.get(art)!==entry||!art.studio)return
      Object.assign(art,{studioImage:out.image,studioKey:key,studio:config.style})
      refresh()
    }catch(e){if(!entry.controller.signal.aborted)report(e.message)}
    finally{if(requests.get(art)===entry)requests.delete(art)}
  },350)
}
export async function openStudio({art,method,shirt,shirtName,box,crop,refresh,clip}){
  if(!art?.file||!studioEnabled(method))throw Error('Select an image and a DTF or DTG print method.')
  const dialog=await modal(),$=id=>dialog.querySelector('#'+id),all=q=>[...dialog.querySelectorAll(q)]
  if(art.hat)dialog.querySelector('.shirtBlock .line span').textContent='Hat color'
  const original=URL.createObjectURL(art.file)
  let s=adapt(art.studio,method,shirt),image='',look='screen',timer,run,alpha=false,x=0,y=0,drag
  const stage=$('stage'),proof=$('proof')
  const controls=['lpi','gain','angle','contrast','floor','sampling','shape','remove','color','clean']
  const stop=()=>{clearTimeout(timer);run?.abort()}
  const cleanup=()=>{stop();URL.revokeObjectURL(original)}
  dialog.addEventListener('close',cleanup,{once:true})
  const prior=requests.get(art)
  if(prior){clearTimeout(prior.timer);prior.controller.abort();requests.delete(art)}
  $('fileName').textContent=art.file.name||art.name||'Artwork'
  $('sourceSize').textContent=box.width.toFixed(2)+' × '+box.height.toFixed(2)+' in'
  const stamp=dialog.querySelector('.stamp')
  for(let row=0;row<5;row++)for(let col=0;col<5;col++){
    const dot=document.createElementNS('http://www.w3.org/2000/svg','circle')
    dot.setAttribute('cx',3+6*col);dot.setAttribute('cy',3+6*row);dot.setAttribute('r',.7+(row+col)*.27);stamp.append(dot)
  }
  $('close').onclick=()=>dialog.close()
  $('disable').hidden=!art.studio
  $('disable').onclick=()=>{clearStudio(art);dialog.close();refresh()}
  $('save').onclick=()=>{
    if(!image||$('save').disabled)return
    Object.assign(art,{studio:s,studioImage:image,studioKey:JSON.stringify({box,crop,clip,style:s})})
    dialog.close();refresh()
  }
  function show(){
    stage.style.setProperty('--matte',s.shirt)
    stage.dataset.fabric=alpha?'check':fabricLight(s.shirt)?'light':'black'
    $('alpha').setAttribute('aria-pressed',alpha)
    for(const b of all('[data-look]'))b.setAttribute('aria-pressed',String(b.dataset.look===look))
    const src=look==='original'?original:image
    if(src && proof.getAttribute('src')!==src)proof.src=src
    $('save').disabled=!image || look==='original'
  }
  function update(){
    stop()
    const controller=run=new AbortController()
    look='screen';image='';$('loading').hidden=false;$('loading').textContent='Preparing preview…'
    $('notice').textContent='';show()
    for(const b of all('[data-method]'))b.setAttribute('aria-pressed',String(b.dataset.method===(s.manual?'manual':method)))
    for(const b of all('[data-ink]'))b.setAttribute('aria-pressed',String(b.dataset.ink===s.ink))
    for(const b of all('[data-swatch]'))b.setAttribute('aria-pressed',String(b.dataset.swatch===s.shirt))
    $('shirtName').textContent=shirtName||shirtLabel(s.shirt)
    $('shirt').value=s.shirt
    dialog.querySelector('.spectrum').classList.toggle('selected',!shirts.some(([,v])=>v===s.shirt))
    $('screenName').textContent=s.lpi+' LPI · '+s.shape+' · '+s.angle+'°'
    $('knockoutName').textContent=s.remove==='shirt'?'Shirt color knockout':s.remove==='none'?'Keep all colors':'Knockout · '+s.remove
    $('frequency').textContent=s.lpi+' LPI'
    $('coverage').textContent=s.gain+'%'
    $('contrastValue').textContent=s.contrast
    $('cutoff').textContent=s.floor+'%'
    $('colorLine').hidden=s.ink!=='single'
    $('hex').textContent=s.color.toUpperCase()
    dialog.querySelector('.inkSpot').style.color=s.color
    for(const key of controls){
      const field=$(key)
      if(field.type==='checkbox')field.checked=s[key]
      else if(field.value!=s[key] || (field.value==='' && field.type==='number'))field.value=s[key]
    }
    timer=setTimeout(async()=>{
      try{
        const data=await editRequest(art.file,{box,crop,clip,style:s},controller.signal)
        if(run!==controller||!dialog.open)return
        image=data.image
        $('notice').textContent=data.width+' × '+data.height+' px · 300 PPI'
        $('loading').hidden=true;show()
      }catch(e){if(run===controller&&!controller.signal.aborted){$('loading').hidden=true;$('notice').textContent=e.message}}
    },210)
  }
  for(const b of all('[data-method]')){
    b.disabled=![method,'manual'].includes(b.dataset.method)
    b.onclick=()=>{
      if(b.dataset.method==='manual'){s.manual=true;$('advanced').open=true}
      else s=adapt(null,method,s.shirt)
      update()
    }
  }
  for(const b of all('[data-ink]'))b.onclick=()=>{s.ink=b.dataset.ink;s.manual=true;update()}
  for(const id of controls)$(id).oninput=()=>{
    const field=$(id)
    if(!field.validity.valid){stop();image='';$('loading').hidden=true;$('save').disabled=true;$('notice').textContent='Check '+id;return}
    s[id]=field.type==='checkbox'?field.checked:['number','range'].includes(field.type)?field.valueAsNumber:field.value
    if(id==='color')s.autoInk=false
    s.manual=true;update()
  }
  $('angle').required=true
  if(shirt){
    $('shirts').hidden=true
    $('shirtName').className='locked'
    $('shirtName').style.setProperty('--locked',shirt)
  }else{
    const choose=hex=>{s=adapt(s,method,hex);update()}
    for(const [label,hex] of shirts){
      const b=el('button'),dot=el('span')
      dot.className='swatch';b.type='button';b.dataset.swatch=hex;b.setAttribute('aria-label',label)
      dot.style.cssText='--chip:'+hex+';--tick:'+(fabricLight(hex)?'#000':'#fff')
      b.append(dot);b.onclick=()=>choose(hex);$('shirts').insertBefore(b,dialog.querySelector('.spectrum'))
    }
    $('shirt').oninput=()=>choose($('shirt').value)
  }
  for(const b of all('[data-look]'))b.onclick=()=>{look=b.dataset.look;show()}
  $('alpha').onclick=()=>{alpha=!alpha;show()}
  function pan(){
    const zoom=Number($('zoom').value)||1
    const maxX=(zoom-1)*proof.clientWidth/2,maxY=(zoom-1)*proof.clientHeight/2
    x=Math.max(-maxX,Math.min(x,maxX));y=Math.max(-maxY,Math.min(y,maxY))
    proof.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')'
    stage.classList.toggle('zoom',zoom>1)
  }
  $('zoom').onchange=()=>{x=y=0;pan()}
  stage.onpointerdown=e=>{if($('zoom').value==='0')return;stage.setPointerCapture(e.pointerId);drag=[e.clientX-x,e.clientY-y]}
  stage.onpointermove=e=>{if(drag){x=e.clientX-drag[0];y=e.clientY-drag[1];pan()}}
  stage.onlostpointercapture=()=>{drag=null}
  dialog.showModal();update()
}
export async function approvePrint(form,actionLabel){
  const dialog=await modal(true)
  dialog.className='approval'
  dialog.innerHTML='<h2>Review your print</h2><p role="status">Preparing the final proof…</p><main></main><footer><button id="back">Back to design</button><button id="accept" disabled>Approve &amp; add to cart</button></footer>'
  const note=dialog.querySelector('p'),ok=dialog.querySelector('#accept'),cancel=dialog.querySelector('#back'),abort=new AbortController()
  if(actionLabel)ok.textContent=actionLabel
  dialog.showModal()
  const accepted=new Promise(resolve=>{
    cancel.onclick=()=>dialog.close()
    dialog.addEventListener('close',()=>{abort.abort();resolve(false)},{once:true})
    ok.onclick=()=>{if(!ok.disabled)resolve(true)}
  })
  try{
    const order=JSON.parse(form.get('payload'))
    const proof=await post('proof',form,abort.signal)
    note.textContent='Check each placement. Changes require a new proof.'
    const images=proof.proofs.map(({zone,image,width,height})=>{
      const fig=el('figure'),img=el('img'),caption=el('figcaption')
      img.src=image;img.draggable=false;img.alt=zone+' print preview'
      const garment=order.everyday
      if(garment)img.style.background=garmentInk(garment.color)
      if(order.range==='team')img.style.background=garmentInk(order.color)
      if(order.hat)img.style.background=order.hat.studio.style.shirt
      if(order.sku==='dtf-sheet'){
        fig.className='dtf-sheet'
        const n=Number(zone.slice(6))-1, first=order.sheets.slice(0,n).reduce((sum,s)=>sum+s.layers.length,0)
        const swatches=order.studio.layers.slice(first,first+order.sheets[n].layers.length).map(l=>l?.shirt)
        if(swatches[0]&&swatches.every(s=>s===swatches[0]))img.style.background=swatches[0]
      }
      const label=garment||order.range==='team' ? [(garment||order).color,(garment?.printMethod||order.method).toUpperCase()].join(' · ') : 'DTF'
      caption.textContent=[zone.replace('-',' '),label,
        (width/300).toFixed(2)+' × '+(height/300).toFixed(2)+' in'].join(' · ')
      fig.append(img,caption);dialog.querySelector('main').append(fig)
      return img.decode()
    })
    await Promise.all(images)
    ok.disabled=false
    if(!await accepted)throw Error('Print review canceled.')
    cancel.disabled=ok.disabled=true;note.textContent='Locking your print…'
    const action=new FormData()
    for(const key of ['id','fingerprint'])action.set(key,proof[key])
    action.set('guestToken',form.get('guestToken'))
    const receipt=await post('approve',action,abort.signal)
    if(receipt.id!==proof.id)throw Error('Please review the print again.')
    form.set('studioApproval',proof.id)
  }finally{if(dialog.open)dialog.close()}
}
