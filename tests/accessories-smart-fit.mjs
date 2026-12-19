// Run with node tests/accessories-smart-fit.mjs after npm ci.
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {products,initial,dimensions,panels,printPixels,accessoryRate} from '../accessories/catalog.js';
import {maxScale,wrapBounds,confineWrap} from '../accessories/placement.js';
import {flatArt,board,projection} from '../accessories/art.js';
import {fitDesign,fillsFace,safeArea,textBox} from '../accessories/smart-fit.js';
import {orderSpec,submitAccessory,cart} from '../accessories/order.js';

globalThis.document={createElement:type=>{assert.equal(type,'canvas');return createCanvas(1,1)}};
const measure=createCanvas(4,4).getContext('2d');
const make=(p,options={})=>({...initial(p),font:'Arial',bold:true,italic:false,strokeWidth:0,
  strokeColor:'#fff',letterSpacing:0,align:'center',...options});
const product=id=>products.find(p=>p.id===id);
const fixture=(w,h)=>{
  const c=createCanvas(w,h),g=c.getContext('2d');
  g.fillStyle='#2e60ba';g.fillRect(0,0,w,h);
  g.fillStyle='#ffa923';g.fillRect(w*.2,h*.33,w*.6,h*.33);
  return {file:new File([c.toBuffer('image/png')],'art.png',{type:'image/png'}),image:c,sample:false}
};
const portrait=fixture(400,600),wide=fixture(600,240),square=fixture(512,512);
const text={text:'MY 42',font:'Arial',color:'#fcf508',bold:false,italic:true,strokeWidth:8,
  strokeColor:'#ee0055',letterSpacing:3,align:'right',background:'#121212'};
const styles=Object.keys(text);
let n=0;
function assertPlacement(s){
  const [width,h]=dimensions(s),w=width*panels(s)[0][1],safe=safeArea(s);
  function inside(x,y,dx,dy){
    assert(Math.abs(x)+dx/2<=safe.w/2+.001,`${s.p.id} width ${x} + ${dx/2} > ${safe.w/2}`);
    assert(Math.abs(y-safe.y)+dy/2<=safe.h/2+.001,`${s.p.id} height ${y} +/- ${dy/2}`)
  }
  if(s.image){
    const aspect=s.image.width/s.image.height;
    const k=Math.min(w*(s.p.id==='tumbler'&&s.layout!=='wrap'?.55:1),h*aspect)*s.scale/100;
    inside(s.x*w/100,s.y*h/100,k,k/aspect)
  }
  if(s.text){
    const b=textBox(measure,s);
    inside(b.x,b.y,b.w,b.h)
  }
}
for(const from of products){
  for(const input of [portrait,wide,square,{...portrait,...text},{...wide,...text},{sample:false,...text}]){
    const original=Object.freeze(make(from,{...input,x:18,y:-16,scale:176,ty:33,tx:-10,size:145,raised:!!from.round}));
    for(const to of products){
      if(from===to)continue;
      for(const layout of (to.round?['single','both','wrap']:['face'])){
        const old=Object.freeze(make(to,{layout,angle:1,view:'edit',text:'Existing design',background:'#fe9000'}));
        const copy=fitDesign(original,old,'smart',measure);
        assert.equal(copy.p,to);assert.equal(copy.file,original.file);assert.equal(copy.image,original.image);
        assert.equal(copy.sample,false);assert.equal(copy.raised,false);assert.equal(copy.layout,layout);
        assert.equal(copy.angle,0);assert.equal(copy.view,'preview');
        for(const key of styles)assert.equal(copy[key],original[key]);
        assertPlacement(copy);
        const spec=orderSpec(copy,2);
        assert.equal(spec.unitCents,to.priceCents);assert.equal(spec.id,to.id);
        assert.deepEqual(spec.pixels,printPixels(copy));
        if(to.id==='keychain')assert(safeArea(copy).y-safeArea(copy).h/2>=-.331*to.h);
        if(copy.image){
          const fill=fitDesign(original,old,'fill',measure);
          assert(fillsFace(fill),from.id+' to '+to.id+' '+layout);
          assert(fill.scale<=maxScale(fill));assert.equal(fill.file,original.file);
          assert.equal(fill.layout,to.round?'wrap':'face');
          assert.equal(fill.lockWrap,to.id==='tumbler');
          assert.equal(orderSpec(fill,1).unitCents,to.priceCents);
          for(const key of styles)assert.equal(fill[key],original[key]);
          assertPlacement({...fill,image:null})
        }
        copy.text='edited';
        assert.notEqual(copy.text,original.text);assert.equal(old.text,'Existing design');
        n++
      }
    }
  }
}
const source=make(product('metal'),{...portrait,...text});
for(const p of products){
  const s=fitDesign(source,make(p),'smart',measure);
  const art=flatArt(s,600),thumb=createCanvas(480,360),ctx=thumb.getContext('2d');
  assert.equal(art.boxes.length,panels(s).length*2);
  for(const box of art.boxes.filter(b=>b.layer==='art')){
    assert(Math.abs(box.w*art.c.width/(box.h*art.c.height)-2/3)<.001,'no distortion')
  }
  (p.round?projection:board)(ctx,s,art.c,480,360);
  assert(ctx.getImageData(0,0,480,360).data.some((v,i)=>i%4===3&&v===255));
  if(p.id==='mug'){
    assert.equal(art.c.getContext('2d').getImageData(0,0,1,1).data[3],0);
    assert.equal(orderSpec(s,1).printAreasInches.length,2)
  }
}
const raised=fitDesign(source,make(product('mug'),{raised:true,layout:'wrap'}),'smart',measure);
assert.equal(orderSpec(raised,1).unitCents,2499);
assert.equal(orderSpec(raised,1).wrapClearanceInches.eachSideOfHandle,1.25);
const landscape=fitDesign(make(product('mug'),wide),make(product('metal')),'smart',measure);
assert.deepEqual(orderSpec(landscape,1).pixels,[4500,3000]);
assert.deepEqual(orderSpec(source,1).pixels,[3000,4500]);
assert.throws(()=>orderSpec(fitDesign(make(product('mug')),source,'smart',measure),1),/sample/);
assert.equal(accessoryRate([{productId:'accessory-metal',totalQuantity:2},{productId:'shirt'}],3,()=>1000),5500);

const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
for(const [i,s] of [raised,landscape].entries()){
  const spec=orderSpec(s,1),flat=flatArt(s,Math.max(...spec.pixels)).c;
  assert.deepEqual([flat.width,flat.height],spec.pixels);
  const print=new Blob([flat.toBuffer('image/png')],{type:'image/png'});
  const preview=new Blob([flatArt(s,480).c.toBuffer('image/png')],{type:'image/png'});
  const session=i?{access_token:'mock'}:null;
  await submitAccessory({spec,original:s.file,print,preview,test:true,storage,token:crypto.randomUUID(),
    client:{auth:{getSession:async()=>({data:{session}})}},
    request:async(url,{headers,body})=>{
      assert.equal(Boolean(headers.Authorization),!!session);
      assert.deepEqual(body.getAll('assetMeta').map(v=>JSON.parse(v).kind),['print','preview','original']);
      assert.deepEqual(await body.getAll('asset')[2].arrayBuffer(),await s.file.arrayBuffer());
      const payload=JSON.parse(body.get('payload'));
      assert.equal(payload.sandbox,true);assert.equal(payload.id,s.p.id);
      return Response.json({orderNumber:'MQD-TEST000'+i,sandboxTest:true,productId:spec.sku,quantity:1,price:spec.unitCents/100,accountLinked:!!session})
    }});
}
assert.deepEqual(cart(storage).map(line=>[line.productId,line.guest,line.price]),[['accessory-mug',true,24.99],['accessory-metal',false,99]]);
console.log('PASS',n,'Smart Fit combinations, all product renderers, full-size prints, original assets and isolated guest/account carts');

// Opaque print files must still cover every edge after panning to either limit.
{
  const make=(iw,ih)=>{
    const c=createCanvas(iw,ih),g=c.getContext('2d');
    g.fillStyle='#17367b';g.fillRect(0,0,iw,ih);
    g.fillStyle='#da8823';g.fillRect(0,ih*.39,iw,ih*.22);
    return {...initial(products.find(p=>p.id==='tumbler')),layout:'wrap',lockWrap:true,
      image:c,file:new File([c.toBuffer('image/png')],'wrap.png',{type:'image/png'}),sample:false}
  };
  let count=0;
  for(const [w,h] of [[400,600],[800,400],[930,820],[600,600],[1300,330],[550,1640],[1170,720],[2000,230],[250,1800]]){
    const s=make(w,h);
    assert.deepEqual(printPixels(s),[2790,2460]);
    for(const scale of [100,230,350]){
      for(const dir of [-1,1]){
        Object.assign(s,{x:dir*600,y:dir*600,scale});
        confineWrap(s);
        assert(wrapBounds(s).covered);
        assert.equal(s.scale,Math.max(scale,wrapBounds(s).minimum));
        const img=flatArt(s,2790).c,ctx=img.getContext('2d');
        for(const rect of [[0,0,1,2460],[2789,0,1,2460],[0,0,2790,1],[0,2459,2790,1]]){
          const data=ctx.getImageData(...rect).data;
          for(let k=3;k<data.length;k+=4)assert.equal(data[k],255,'gap '+[w,h,s.x,s.y,s.scale,rect,k]);
        }
        img.width=1;img.height=1;count++
      }
    }
  }
  const lowered=make(400,600);
  lowered.scale=200;lowered.y=10;confineWrap(lowered);
  assert.equal(lowered.scale,200);assert.equal(lowered.y,10);
  const sample=s=>[...flatArt(s,2790).c.getContext('2d').getImageData(1395,812,1,1).data];
  assert.deepEqual(sample({...lowered,y:0}),[218,136,35,255]);
  assert.deepEqual(sample(lowered),[23,54,123,255]);
  assert.equal(orderSpec(lowered,1).unitCents,2499);
  assert.equal(orderSpec({...lowered,raised:true},1).unitCents,3499);
  const unprotected={...lowered,lockWrap:false,scale:120,y:40};
  confineWrap(unprotected);assert.equal(unprotected.y,40);assert(!wrapBounds(unprotected).covered);
  assert.equal(wrapBounds({...lowered,layout:'both'}),null);
  assert.equal(wrapBounds({...lowered,p:products.find(p=>p.id==='mug')}),null);
  console.log('PASS',count,'full-resolution wraps checked at four outer edges, zoom, pricing and coverage lock');
}

// Cover must reach all four edges of the actual print file, even after moving
// a full wrap on the source. No background is set that could hide blank strips.
{
  const panoramic=fixture(1500,120),tall=fixture(120,1200);
  let checked=0;
  for(const photo of [portrait,wide,square,panoramic,tall]){
    const original=Object.freeze(make(product('tumbler'),{...photo,layout:'wrap',x:-1,y:21,scale:176}));
    for(const p of products){
      const dest=make(p,{layout:p.round?'both':'face',raised:!!p.round});
      const copy=fitDesign(original,dest,'fill',measure);
      const spec=orderSpec(copy,1),[w,h]=spec.pixels;
      const c=flatArt(copy,Math.max(w,h)).c,g=c.getContext('2d');
      assert.deepEqual([c.width,c.height],spec.pixels);
      assert.equal(copy.background,null);
      assert.equal(copy.raised,!!p.round);
      assert.equal(copy.file,photo.file);
      if(p.id==='mug'){
        assert.equal(spec.wrapClearanceInches.eachSideOfHandle,1.25);
        assert.equal(spec.wrapClearanceInches.top,0.5);
        if(photo===portrait)assert(copy.scale>350)
      }
      if(p.id==='mousepad'&&photo===portrait){
        assert.equal(copy.scale,150);assert.equal(copy.x,0);assert.equal(copy.y,18);
        assert.equal(fillsFace({...copy,x:1}),false);
        assert(fitDesign(original,dest,'smart',measure).scale<100)
      }
      for(const rect of [[0,0,1,h],[w-1,0,1,h],[0,0,w,1],[0,h-1,w,1]]){
        const data=g.getImageData(...rect).data;
        for(let i=3;i<data.length;i+=4)if(data[i]!==255){
          assert.fail('blank edge '+[p.id,photo.image.width,photo.image.height,copy.scale,copy.x,copy.y,rect,i,data[i]])
        }
      }
      c.width=c.height=1;checked++
    }
  }
  console.log('PASS',checked,'full-size copies, including a repositioned tumbler to a mouse pad, all print edges covered')
}
