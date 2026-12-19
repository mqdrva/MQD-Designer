// Responsive regression fixture. The CI browser sees only synthetic artwork
// and the checkout's local files. No customer account or hosted site is used.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
const root=new URL('../',import.meta.url);
const file=name=>readFile(new URL(name,root));
const html=(await file('accessories/index.html')).toString()
  .replace(/<link [^>]*fonts.googleapis.com[^>]*>/g,'')
  .replace('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js','/three.module.js')
  .replace('</head>','<style>@font-face{font-family:Inter;src:url(/font.ttf)}</style></head>');

async function responsiveTest(){
  const output=document.querySelector('output'),frame=document.querySelector('iframe');
  const ok=(value,msg)=>{if(!value)throw Error(msg)};
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const until=async(fn,msg)=>{
    for(let i=0;i<200;i++){if(fn())return;await delay(25)}
    throw Error(msg+" "+frame.contentDocument.getElementById("galleryHint")?.textContent+" drawn "+frame.contentDocument.querySelectorAll(".gallery-item:enabled").length)
  };
  try{
    await until(()=>frame.contentDocument?.querySelectorAll('#products button').length===9,'editor startup');
    const doc=frame.contentDocument,$=id=>doc.getElementById(id);
    const click=el=>{ok(el&&!el.disabled&&!el.hidden,'unavailable '+el?.id);el.click()};
    const input=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))};
    const card=id=>doc.querySelector('#galleryGrid [data-product="'+id+'"]');
    const open=async()=>{
      click($('previewAll'));
      await until(()=>$('allAccessories').open&&!$('selectCopies').disabled,'preview');
      ok(doc.querySelectorAll('#galleryGrid canvas').length===9,'missing products');
      ok(doc.querySelector('[data-fit=smart]').getAttribute('aria-pressed')==='true','default fit')
    };
    const close=async()=>{click($('galleryClose'));await delay(60)};
    const verify=(el,w,h)=>{
      const r=el.getBoundingClientRect();
      ok(r.left>=-1&&r.right<=w+1&&r.top>=-1&&r.bottom<=h+1&&r.height>=43,w+'x'+h+' '+el.id+' '+JSON.stringify(r))
    };
    await until(()=>$('name').textContent.includes('Metal')&&$('brandLogo').naturalWidth,'portrait');
    click(doc.querySelector('#swatches [aria-label=Black]'));
    const photo=doc.createElement('canvas');photo.width=1200;photo.height=1800;
    const ctx=photo.getContext('2d');ctx.fillStyle='#226ab6';ctx.fillRect(0,0,1200,1800);
    ctx.fillStyle='#eca41d';ctx.fillRect(150,160,900,900);
    const files=new DataTransfer();
    files.items.add(new File([await new Promise(resolve=>photo.toBlob(resolve))],'fixture.png',{type:'image/png'}));
    $('upload').files=files.files;$('upload').dispatchEvent(new Event('change'));
    await until(()=>$('photoStatus').textContent.includes('Photo added'),'upload');
    input($('text'),'Orlando 2026');click($('italic'));
    await open();
    const sizes=[[320,568],[390,844],[430,932],[844,390],[768,1024],[1180,780]];
    for(const [w,h] of sizes){
      frame.width=w;frame.height=h;await delay(100);
      const grid=$('galleryGrid'),modal=$('allAccessories');
      ok(modal.scrollWidth<=modal.clientWidth+1&&grid.scrollWidth<=grid.clientWidth+1,'horizontal overflow '+w);
      ok(grid.clientHeight>=110,'no scrolling space '+w);
      for(const key of ['copySelected','selectCopies','galleryClose'])verify($(key),w,h);
      for(const el of $('copyModes').children)verify(el,w,h);
      for(const b of grid.children){
        ok(b.scrollWidth<=b.clientWidth+1,'truncated '+b.innerText+' at '+w);
        const c=b.querySelector('canvas'),data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        ok(data.some((v,i)=>i%4===3&&v>220),'blank '+b.innerText)
      }
      grid.scrollTop=grid.scrollHeight;
      ok(grid.lastElementChild.getBoundingClientRect().bottom<=$('copySelected').getBoundingClientRect().top+1,'last card obscured '+w);
      grid.scrollTop=0
    }
    frame.width=390;frame.height=844;
    click($('selectCopies'));ok($('copySelected').textContent.includes('8'),'select all');
    click($('selectCopies'));ok($('copySelected').disabled,'clear all');
    click(doc.querySelector('[data-fit=fill]'));await until(()=>!$('selectCopies').disabled,'fill');
    await close();await open();
    click(card('slate'));click(card('mug'));click($('copySelected'));await delay(140);
    ok(!$('allAccessories').open&&$('name').textContent==='Rock photo slate','first copy');
    ok($('backgroundHex').value==='#121212'&&$('italic').getAttribute('aria-pressed')==='true','style');
    verify($('copyNext'),390,844);verify($('copyBack'),390,844);verify($('proof'),390,844);
    input($('text'),'Slate only');click($('copyNext'));
    ok($('name').textContent==='Coffee mug'&&$('text').value==='Orlando 2026','second copy');
    click($('copyBack'));ok($('text').value==='Orlando 2026'&&$('name').textContent.includes('Metal'),'original');
    await open();click(card('slate'));click($('copySelected'));
    ok($('replaceCopies').open,'missing confirmation');click($('keepCopies'));await close();
    click(doc.querySelector('#products [data-id=slate]'));ok($('text').value==='Slate only','cancel lost edit');
    click($('copyBack'));await open();click(card('slate'));click($('copySelected'));click($('confirmCopies'));
    ok($('text').value==='Orlando 2026','replace');click($('undo'));ok($('text').value==='Slate only','undo');
    click($('redo'));ok($('text').value==='Orlando 2026','redo');
    click(doc.querySelector('#products [data-id=tumbler]'));
    click(doc.querySelector('#layouts [data-layout=wrap]'));
    $('upload').files=files.files;$('upload').dispatchEvent(new Event('change'));
    await until(()=>$('photoStatus').textContent.includes('Photo added'),'tumbler upload');
    click($('fill'));
    const zoom=+$('scale').value;
    ok($('lockWrap').checked&&zoom===171&&$('moveX').disabled,'fill limits');
    input($('spin'),45);click($('moveDown'));
    ok(+$('moveY').value===1&&+$('scale').value===zoom&&+$('spin').value===45,'independent move');
    click($('larger'));click($('moveLeft'));
    ok(+$('moveX').value===-1&&+$('scale').value===zoom+5,'zoom then move left');
    for(const [w,h] of sizes){
      frame.width=w;frame.height=h;await delay(80);
      $('cupPosition').scrollIntoView({block:'center'});await delay(45);
      for(const key of ['moveLeft','moveRight','moveUp','moveDown','moveX','moveY','coverOption'])verify($(key),w,h);
      for(const row of doc.querySelectorAll('#cupPosition>div'))ok(row.scrollWidth<=row.clientWidth+1,'position overflow '+w);
      ok($('moveY').getBoundingClientRect().width>=76,'slider too narrow '+w);
    }
    frame.width=390;frame.height=844;
    for(const v of [3,8,12.5]){
      $('moveY').value=v;$('moveY').dispatchEvent(new Event('input'))
    }
    $('moveY').dispatchEvent(new Event('change'));
    click($('undo'));ok(+$('moveY').value===1,'slider undo');
    click($('redo'));ok(+$('moveY').value===12.5,'slider redo');
    click(doc.querySelector('#tabs [data-mode=edit]'));
    input($('moveY'),500);ok($('moveDown').disabled&&+$('moveY').value===38,'stop at covered edge');
    click($('moveUp'));ok(+$('moveY').value===37,'move up');
    input($('scale'),100);ok(+$('scale').value===zoom&&+$('moveY').value===35.5,'locked scale');
    click($('center'));ok(+$('moveY').value===0&&+$('scale').value===zoom,'center preserves zoom');
    input($('text'),'Tumbler');click($('moveRight'));click($('moveDown'));
    ok($('moveTitle').textContent==='Move text'&&+$('moveX').value===1&&$('coverOption').hidden,'text movement');
    click($('artLayer'));ok(+$('moveX').value===0&&+$('moveY').value===0,'independent layers');
    click($('fit'));ok(!$('lockWrap').checked&&+$('scale').value===100,'fit unlock');
    click($('lockWrap'));ok(+$('scale').value===zoom&&$('lockWrap').checked,'enable coverage');
    click($('lockWrap'));click($('moveRight'));ok(+$('moveX').value===1,'free move');
    click(doc.querySelector('#products [data-id=mug]'));ok($('cupPosition').hidden,'tumbler only');
    click(doc.querySelector('#products [data-id=tumbler]'));ok(+$('moveX').value===1,'draft position');
    output.textContent='PASS six layouts, photo upload, Smart Fit, nine previews, selective copy, replacement, tumbler reframe, lock and undo'
  }catch(e){output.textContent='FAIL '+e.message+' '+e.stack?.split('\n')[1]}
  await fetch('/result',{method:'POST',body:output.textContent})
}

const routes=new Map([
  ['/','<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{border:none}</style>'+
    '<iframe width="390" height="844" src="/accessories/?product=metal"></iframe><output>waiting</output>'+
    '<script>('+responsiveTest.toString()+')()</script>'],
  ['/accessories/',html],
  ['/v20/everyday-account.js','export const SUPABASE_URL="",PUBLISHABLE_KEY="",connectEverydayAccount=()=>{},everydayClient=()=>{};'],
  ['/font.ttf',await readFile(process.env.MQD_TEST_FONT||'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')],
  ['/assets/brand-logo.png',await file('assets/brand-logo.png')],
  ['/three.module.js',await file('node_modules/three/build/three.module.js')],
  ['/three.core.js',await file('node_modules/three/build/three.core.js')]
]);
for(const path of ['v20/text-fonts.js','v20/transfer-account-draft.js','accessories/studio.css',
  ...['studio','gallery','placement','smart-fit','catalog','art','photo','order','navigation','drinkware'].map(n=>'accessories/'+n+'.js')]){
  routes.set('/'+path,await file(path))
}
let complete;
const result=new Promise(resolve=>{complete=resolve});
const server=createServer((req,res)=>{
  if(req.method==='POST'&&req.url==='/result'){
    let message='';
    req.on('data',s=>message+=s);
    req.on('end',()=>{res.end('ok');complete(message)});
    return
  }
  const path=req.url.split('?')[0];
  if(!routes.has(path)){res.writeHead(404);res.end();return}
  const type={js:'text/javascript',css:'text/css',ttf:'font/ttf',png:'image/png'}[path.split('.').at(-1)]||'text/html';
  res.writeHead(200,{'content-type':type,'Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'"});
  res.end(routes.get(path))
});
const profile=await mkdtemp(join(tmpdir(),'accessory-ci-'));
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  // Use real frames. Chrome virtual time can skip the animation frames used
  // to spread thumbnail rendering across multiple paints on mobile.
  const chrome=spawn(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-gpu','--disable-background-networking','--disable-extensions','--disable-sync',
    '--no-first-run','--user-data-dir='+profile,'--window-size=1280,1100',
    'http://127.0.0.1:'+server.address().port
  ],{stdio:'ignore',timeout:60000});
  const done=once(chrome,'exit');
  try{
    const message=await Promise.race([result,done.then(([code])=>'fixture stopped '+code)]);
    assert.match(message,/^PASS /);console.log(message)
  }finally{
    if(chrome.exitCode===null&&!chrome.signalCode)chrome.kill();
    await done
  }
}finally{server.close();await rm(profile,{recursive:true,force:true,maxRetries:3})}
