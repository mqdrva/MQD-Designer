import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {homeShareHTML} from '../scripts/build-home-share.mjs';
const source=fs.readFileSync('v20/landing-entry.js','utf8');
for(const [search,hash,expected] of [
 ['', '', null],['?utm_source=facebook','',null],['','#products',null],
 ['?openCart=1','',true],['?owner=1','',true],['?mqdCapture=1&proof=123','',true],
 ['?code=callback','',true],['','#access_token=token&refresh_token=refresh',true],
 ['?ai-test=1','#ai-transfer=example',true]
]){
 let target=null;vm.runInNewContext(source,{URLSearchParams,location:{search,hash,replace:value=>target=value}});
 assert.equal(target,expected?'/index.html'+search+hash:null);
}
const config=JSON.parse(fs.readFileSync('vercel.json','utf8'));
assert(config.routes.some(r=>r.src==='/'&&r.dest==='/custom-apparel.html'));
const landing=fs.readFileSync('custom-apparel.html','utf8');
assert(landing.includes('href="/index.html">Start Designing</a>'));
assert(landing.includes('No account needed to start'));
const firstRoute=(path,query=new URLSearchParams())=>config.routes.find(route=>
 route.src&&!route.continue&&new RegExp('^'+route.src+'$').test(path)
 &&!route.missing?.some(rule=>rule.type==='query'&&query.has(rule.key)));
for(const [path,destination] of [
 ['/teams','/team-setup.html'],['/teams/','/team-setup.html'],
 ['/print-shops','/print-shops.html'],['/print-shops/','/print-shops.html']
]){
 const route=firstRoute(path);
 assert.equal(route?.status,307,`${path} must open the service entry page`);
 assert.equal(route.headers.Location,destination);
 assert.equal(route.headers['Cache-Control'],'no-store');
 assert(config.routes.indexOf(route)<config.routes.findIndex(r=>r.handle==='filesystem'));
 const setup=fs.readFileSync(destination.slice(1),'utf8');
 if(path.startsWith('/print-shops')){
  for(const content of ['id="shopDemo"','data-demo-engine="2d"','data-demo-engine="3d"','$49','$99','href="/print-shop-setup.html?configure=1"','id="shopLeadForm"','No card needed.','It never starts a subscription automatically.'])assert(setup.includes(content));
 }else{
  assert(setup.includes('id="setupForm"'));
  assert(setup.includes('No payment is collected by submitting this form.'));
 }
}
for(const path of ['/teams/moparkings','/teams/moparkings/3d','/teams/luvnoone/3d','/shops/pilot','/shops/pilot/3d']){
 assert.equal(firstRoute(path),undefined,`${path} must retain its existing designer route`);
}
assert.equal(firstRoute('/lno').headers.Location,'/teams/luvnoone/3d');
assert.equal(firstRoute('/').dest,'/home-share.html');
assert.equal(firstRoute('/',new URLSearchParams('utm_source=facebook')).dest,'/home-share.html');
for(const key of ['product','design','template','templateVersion','mqdCapture','everydayPreview','openCart','owner','code']){
 assert.equal(firstRoute('/',new URLSearchParams({[key]:'1',utm_source:'social'})).dest,'/custom-apparel.html');
}
const shared=homeShareHTML(landing);
const stripImages=html=>html.replace(/<meta (?:property="og:image|name="twitter:image)[^>]*>\n?/g,'');
assert.equal(stripImages(shared),stripImages(landing),'Only share image tags may change');
assert.equal((shared.match(/property="og:image"/g)||[]).length,1);
assert.equal((shared.match(/name="twitter:image"/g)||[]).length,1);
const card=shared.match(/property="og:image" content="https:\/\/mymerchnow\.app\/([^"]+)"/)[1];
assert.notEqual(card,'assets/brand-logo.png');
assert(shared.includes(`name="twitter:image" content="https://mymerchnow.app/${card}"`));
const bytes=fs.readFileSync(card);
assert.equal(bytes.toString('ascii',1,4),'PNG');
assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1200,630]);
assert(config.rewrites.some(r=>r.source==='/teams/:team/3d'&&r.destination==='/team-3d.html'));
assert(config.rewrites.some(r=>r.source==='/shops/:shop'&&r.destination==='/shop-2d.html'));
console.log('PASS: landing route, CTA, campaign links, auth, cart, owner, production captures and AI returns.');
console.log('PASS: public service signup links, trailing slashes and preserved private business designers.');

const editor=fs.readFileSync('v20/editor.js','utf8');
const productChange=editor.match(/\$\('productSelect'\)\.onchange=e=>\{[\s\S]*?\n\};/)?.[0];
assert(productChange,'Expected the garment picker change handler');
for(const [mobile,ownerMode,value,expected] of [
 [true,false,'hat',[['navigate','/hats']]],
 [false,false,'hat',[['open','/hats','_blank','noopener']]],
 [true,true,'hat',[['select','hat']]],
 [true,false,'hoodie',[['select','hoodie']]]
]){
 const picker={value},actions=[];
 vm.runInNewContext(productChange,{
  $:()=>picker,ownerMode,product:{id:'short-sleeve'},mobileEditorView:()=>mobile,
  location:{assign:path=>actions.push(['navigate',path])},
  window:{open:(...args)=>{actions.push(['open',...args]);return null;}},
  selectProduct:id=>actions.push(['select',id])
 });
 picker.onchange({target:picker});
 assert.deepEqual(actions,expected);
 assert.equal(picker.value,value==='hat'&&!ownerMode?'short-sleeve':value);
}
console.log('PASS: the Hat choice opens in the same tab on mobile and keeps the desktop and owner routes.');
