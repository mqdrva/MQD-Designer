import {makeZip} from './everyday-zip.js';
export async function accessoryProductionZip({order,assets},fetchBlob){
  const {accessory:a,files,productionReady}=order.design_json;
  if(!productionReady||!a||a.sample!==false)throw Error('Incomplete accessory order.');
  const entries=[];
  for(const kind of ['print','preview',...(a.hasImage?['original']:[])]){
    const asset=assets.filter(row=>row.metadata?.kind===kind);
    const meta=files[kind];
    if(asset.length!==1||!asset[0].download_url||!meta||!/^\w+\.(png|jpg|webp)$/.test(meta.filename))throw Error('Missing '+kind+' file.');
    const blob=await fetchBlob(asset[0].download_url);
    const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==meta.sha256)
      throw Error('File verification failed for '+kind+'. Refresh the order.');
    entries.push({name:meta.filename,data:blob})
  }
  const status=order.is_test?'TEST ONLY':order.stripe_payment_status==='paid'?'PAID':'UNPAID';
  entries.push({name:'order.json',data:JSON.stringify({...a,status,orderNumber:order.order_number},null,2)},
    {name:'PRINT-INSTRUCTIONS.txt',data:[status,order.order_number,a.name,'Quantity '+a.quantity,
    'Layout '+a.layout,a.dimensionsInches.join(' × ')+' inches',a.id==='metal'?'Glossy metal, '+(a.landscape?'landscape':'portrait')+', 150 ppi. The reflection is preview-only.':a.raised?'Raised Print requested. Prepare relief separately.':'Standard print.',
    'Use print.png at the listed size. Preview is for reference only. Check blank, margins, cutouts and orientation before printing.'].join('\n')});
  return makeZip(entries)
}
