import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import vm from 'node:vm';
import sharp from 'sharp';
import handler from '../api/home-share.js';
import { homepageSeason, homeShareHTML } from '../config/home-share.mjs';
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
assert.equal(firstRoute('/').dest,'/api/home-share');
assert.equal(firstRoute('/',new URLSearchParams('utm_source=facebook')).dest,'/api/home-share');
assert.equal(config.functions['api/home-share.js'].includeFiles,'custom-apparel.html');
for(const key of ['product','design','template','templateVersion','mqdCapture','everydayPreview','mqdAccountReturn','openCart','owner','mqdStripeTest','ai-test','tour','code','error','error_description']){
 assert.equal(firstRoute('/',new URLSearchParams({[key]:'1',utm_source:'social'})).dest,'/custom-apparel.html');
}
const stripImages=html=>html.replace(/<meta (?:property="og:image|name="twitter:image)[^>]*>\n?/g,'');
for (const [date, season] of [
 ['2026-11-27T04:59:59Z','thanksgiving'],
 ['2026-11-27T05:00:00Z','black-friday'],
 ['2026-11-28T04:59:59Z','black-friday'],
 ['2026-11-28T05:00:00Z','christmas'],
 ['2026-12-26T04:59:59Z','christmas'],
 ['2026-12-26T05:00:00Z','new-years'],
 ['2027-01-18T12:00:00Z','martin-luther-king-jr-day'],
 ['2027-02-07T12:00:00Z','black-history-month'],
 ['2027-02-14T12:00:00Z','valentines-day'],
 ['2027-02-15T12:00:00Z','black-history-month'],
 ['2027-03-18T03:59:59Z','st-patricks-day'],
 ['2027-03-18T04:00:00Z','spring-blossoms'],
 ['2027-03-28T12:00:00Z','easter'],
 ['2027-03-29T12:00:00Z','spring-blossoms'],
 ['2027-05-09T12:00:00Z','mothers-day'],
 ['2027-05-31T12:00:00Z','memorial-day'],
 ['2027-06-19T12:00:00Z','juneteenth'],
 ['2027-06-20T12:00:00Z','fathers-day'],
 ['2027-06-21T12:00:00Z','juneteenth'],
 ['2027-07-04T12:00:00Z','independence-day'],
 ['2027-07-05T12:00:00Z','summer'],
 ['2027-08-20T12:00:00Z','back-to-school'],
 ['2027-09-06T12:00:00Z','labor-day'],
 ['2027-10-31T12:00:00Z','halloween'],
 ['2027-11-11T12:00:00Z','veterans-day'],
 ['2027-11-26T12:00:00Z','black-friday'],
 ['2027-11-27T12:00:00Z','christmas'],
 ['2033-06-18T12:00:00Z','fathers-day'],
 ['2033-06-19T12:00:00Z','juneteenth'],
]) assert.equal(homepageSeason(new Date(date)),season,date);

const assetDir='assets/seasonal-share/v1';
const cards=fs.readdirSync(assetDir).sort();
assert.equal(cards.length,20);
for (const year of [2026,2027,2028,2033]) {
 const seen=new Set();
 for(let day=1;day<=366;day++) {
  const date=new Date(Date.UTC(year,0,day,12));
  if(date.getUTCFullYear()!==year) break;
  const season=homepageSeason(date);
  const card=`${season}.jpg`;
  if(seen.has(card)) continue;
  seen.add(card);
  const shared=homeShareHTML(landing,date);
  assert.equal(stripImages(shared),stripImages(landing),'Only share image tags may change');
  assert.equal((shared.match(/property="og:image"/g)||[]).length,1);
  assert.equal((shared.match(/name="twitter:image"/g)||[]).length,1);
  assert(shared.includes(`property="og:image" content="https://mymerchnow.app/${assetDir}/${card}"`));
  assert(shared.includes(`name="twitter:image" content="https://mymerchnow.app/${assetDir}/${card}"`));
 }
 assert.deepEqual([...seen].sort(),cards,`All 20 designs must appear in ${year}`);
}
for(const card of cards) {
 const { format, width, height } = await sharp(`${assetDir}/${card}`).metadata();
 assert.deepEqual([format,width,height],['jpeg',1200,630],card);
}
assert.equal(homeShareHTML('<html><body>New homepage</body></html>'),'<html><body>New homepage</body></html>');

const server=createServer(handler);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try {
 const endpoint=`http://127.0.0.1:${server.address().port}/api/home-share`;
 const get=await fetch(endpoint);
 assert.equal(get.status,200);
 assert.equal(get.headers.get('cache-control'),'no-store, max-age=0');
 assert.equal(stripImages(await get.text()),stripImages(landing));
 const head=await fetch(endpoint,{method:'HEAD'});
 assert.equal(head.status,200);
 assert.equal(await head.text(),'');
 assert.equal((await fetch(endpoint,{method:'POST'})).status,405);
} finally {
 await new Promise(resolve=>server.close(resolve));
}
console.log('PASS: every seasonal card is valid and rotates at Eastern calendar boundaries.');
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
