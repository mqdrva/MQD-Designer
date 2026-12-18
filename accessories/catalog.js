export const products = [
  {id:'tumbler', priceCents:2499, raisedCents:1000, name:'Skinny tumbler', label:'White', w:9.3,h:8.2, round:true, fullWrap:true, hint:'Straight sides, no handle. Check the seam in Edit design.'},
  {id:'mug', priceCents:1499, raisedCents:1000, bodyHeight:3.82, handleGap:1.25, rimGap:.5, name:'Coffee mug', label:'White ceramic',w:8.5,h:3.5,round:true,sideWidth:2.55,radius:1.65,hint:'Choose Both sides to print the same design on opposite faces. The space between them stays white.'},
  {id:'canvas', priceCents:3499, name:'Canvas print', label:'16 × 20 in', w:16,h:20,hint:'White edges. Only the front face is included in the artwork.'},
  {id:'magnet', shippingGroup:'small', priceCents:999, name:'Fridge magnet', label:'Rectangle', w:3.5,h:2.5,hint:'Rounded corners. Keep important details inside the guide.'},
  {id:'keychain', shippingGroup:'small', priceCents:999, name:'Keychain', label:'Square', w:2,h:2,hint:'Keep text away from the hole and outer edge.'},
  {id:'mousepad', priceCents:1299, name:'Mouse pad', label:'Custom sublimation', w:8,h:8,hint:'The dark base and rounded corners are shown for reference.'},
  {id:'slate', priceCents:3499, name:'Rock photo slate', label:'Sublimation', displayStand:true,w:8,h:8,hint:'Natural stone edges vary. Keep faces inside the guide.'},
  {id:'puzzle', priceCents:1999, name:'Personalized puzzle', label:'Basic photo puzzle',w:11,h:15,hint:'Puzzle cuts are illustrative. Your artwork stays in one piece.'},
  {id:'metal', shippingGroup:'metal', priceCents:9900, name:'20 × 30 Metal Portrait', label:'Glossy metal', w:20,h:30,
    hint:'The reflection shows the glossy finish. Choose Edit design to see the flat artwork.'}
];
// A single rate for the eligible order. Null means use the existing shipping policy.
export function accessoryShippingCents(ids){
  if(!ids.length || !ids.every(id=>products.some(p=>p.id===id && p.shippingGroup==='small')))return null;
  return 499;
}
export function dollars(cents){return '$'+(cents/100).toFixed(2)}
export function unitPriceCents(p,raised=false){
  if(raised&&!p.raisedCents)throw Error('Raised print is only available on drinkware.');
  return p.priceCents+(raised?p.raisedCents:0)
}
export function priceLabel(p,raised=false){
  return dollars(unitPriceCents(p,raised));
}
export function initial(p){
  return {p, raised:false,layout:p.round?'both':'face',angle:0,view:'preview',landscape:false,
    file:null,image:null,background:null,sample:true,text:'',color:'#13294b',font:'Arial',scale:100,x:0,y:0,tx:0,ty:p.id==='tumbler'?12:29,size:100};
}
export function dimensions(s){
  if(isMugWrap(s)){
    const p=s.p;
    // Round down to preserve the requested clearance on the cylindrical sample blank.
    return [Math.floor(100*(2*Math.PI*p.radius-2*p.handleGap))/100,+(p.bodyHeight-2*p.rimGap).toFixed(2)]
  }
  return s.landscape ? [s.p.h,s.p.w] : [s.p.w,s.p.h];
}
export function isMugWrap(s){return s.p.id==='mug'&&s.layout==='wrap'}
export function allowedLayout(p,layout){
  if(!p.round)return 'face';
  if(layout==='single' || ((p.fullWrap||p.id==='mug') && layout==='wrap'))return layout;
  return 'both';
}
export function panelCap(s){
  return s.p.id==='tumbler' && allowedLayout(s.p,s.layout)!=='wrap' ? .55 : 1;
}
// Normalized centers and widths in the flat artwork. Mug faces sit 180° apart.
export function panels(s){
  const layout=allowedLayout(s.p,s.layout);
  if(layout==='face'||layout==='wrap')return [[.5,1]];
  if(s.p.id==='mug'){
    const offset=Math.PI*s.p.radius/(2*s.p.w),span=s.p.sideWidth/s.p.w;
    const right=[.5+offset,span];
    return layout==='both'?[[.5-offset,span],right]:[right];
  }
  return layout==='both'?[[.25,.5],[.75,.5]]:[[.5,.5]];
}
export function printSize(s){
  let [w,h]=dimensions(s);
  if(!s.image)return 0;
  const cap=panelCap(s);
  let k=Math.min(w*cap*panels(s)[0][1]/s.image.width,h/s.image.height)*s.scale/100;
  return Math.round(1/k);
}
export function wrapGeometry(s){
  const [w,h]=dimensions(s);
  const mug=s.p.id==='mug',r=mug?s.p.radius:w/(2*Math.PI),arc=w/r;
  const start=mug?Math.PI*1.5-arc/2:-Math.PI;
  const center=start+panels(s).at(-1)[0]*arc;
  return {r,arc,start,height:h,spin: -center+s.angle*Math.PI/180};
}

export function mugPrintSpec(s){
  if(s.p.id!=='mug')return {};
  const [w,h]=dimensions(s),p=s.p;
  return {
    printAreasInches:panels(s).map(([mid,span])=>({left:(mid-span/2)*w,width:span*w,height:h})),
    ...(isMugWrap(s)?{wrapClearanceInches:{eachSideOfHandle:p.handleGap,top:p.rimGap,bottom:p.rimGap},sampleBlank:true}:{})
  }
}

// Both sides of checkout use the same geometry, SKU and price.
export function printPixels(s){
  const [w,h]=dimensions(s);
  const dpi=s.p.id==='metal'?150:s.p.id==='puzzle'?300:Math.min(300,Math.floor(3600/Math.max(w,h)));
  return [Math.round(w*dpi),Math.round(h*dpi)]
}
export function accessorySpec(data){
  const {id,quantity,raised,layout,landscape,sample,text,hasImage}=data;
  const p=products.find(x=>x.id===id);
  if(!p||!Number.isInteger(quantity)||quantity<1||quantity>99||typeof raised!=='boolean'||
    typeof landscape!=='boolean'||(landscape&&!['canvas','puzzle','metal'].includes(id))||layout!==allowedLayout(p,layout))
    throw Error('Check the accessory, finish, layout and quantity.');
  if(sample!==false||typeof hasImage!=='boolean'||typeof text!=='string'||text.length>60||(!hasImage&&!text.trim()))
    throw Error('Replace the sample with your own artwork or text.');
  const unitCents=unitPriceCents(p,raised),s={p,layout,landscape};
  const name=(id==='tumbler'?'20 oz skinny tumbler':p.name)+(id==='metal'?(landscape?' — Landscape':' — Portrait'):raised?' — Raised Print':'');
  return {id,sku:'accessory-'+id,name,quantity,unitCents,raised,layout,landscape,sample:false,text,hasImage,
    dimensionsInches:dimensions(s),pixels:printPixels(s),...(id==='metal'?{finish:'Glossy metal',ppi:150}:{}),...mugPrintSpec(s)}
}
// Count panels across designs and orientations. The server supplies quantities
// from validated order items. Existing shipment tiers apply only to other goods.
export function accessoryRate(lines,totalQuantity,standardRate){
  // Older open tabs send SKU strings only. Preserve their small-parcel quote.
  if(lines.length && typeof lines[0]==='string')
    return accessoryShippingCents(lines.map(id=>typeof id==='string'&&id.startsWith('accessory-')?id.slice(10):null));
  let metal=0;
  const others=[];
  for(const row of lines){
    const id=row?.productId;
    if(id==='accessory-metal'){
      const n=Number(row.totalQuantity);
      if(!Number.isSafeInteger(n)||n<1||n>99)throw Error('Check the metal portrait quantity.');
      metal+=n
    }else others.push(typeof id==='string'&&id.startsWith('accessory-')?id.slice(10):null)
  }
  const small=accessoryShippingCents(others);
  if(!metal)return small;
  const remainder=totalQuantity-metal;
  if(remainder<0 || (remainder===0)!==(others.length===0))throw Error('Check the cart quantity.');
  const panels=3000+1500*(metal-1);
  return panels+(remainder?(small??standardRate(remainder)):0)
}
