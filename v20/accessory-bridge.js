import {rememberTransferDraft} from './transfer-account-draft.js';

// Remove empty pixels around a transparent print without copying the garment or guides.
export async function trimPrint(canvas,redrawText){
  const {width:w,height:h}=canvas,ctx=canvas.getContext('2d');
  const pixels=ctx.getImageData(0,0,w,h).data;
  let l=w,t=h,r=-1,b=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!pixels[(y*w+x)*4+3])continue;
    if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
  }
  if(r<l)throw Error('No visible artwork. Choose another layer or area.');
  const width=r-l+1,height=b-t+1;
  const out=document.createElement('canvas');
  if(redrawText){
    // Render glyphs again within the measured bounds, without enlarging any bitmap.
    const k=3600/Math.max(width,height);
    out.width=Math.round(width*k);out.height=Math.round(height*k);
    const context=out.getContext('2d');
    context.scale(k,k);context.translate(-l,-t);
    redrawText(context,{x:0,y:0,w,h});
  }else{
    out.width=width;out.height=height;
    out.getContext('2d').drawImage(canvas,-l,-t);
  }
  return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve(new File([blob],'shirt-design.png',{type:'image/png'})):reject(Error('Could not export this print.')),'image/png'));
}

export function connectShirtArtwork(options){
  const link=document.getElementById('accessoryEntry');
  if(!link)return;
  if(new URLSearchParams(location.search).get('mqdStripeTest')==='1'||location.pathname==='/everyday-preview.html')
    link.href='/accessories/?mqdStripeTest=1';
  // A per-tab name lets the accessory editor return to this exact unsaved design.
  if(!window.name)window.name='mqd-shirt-'+crypto.randomUUID();
  const destination=new URL(link.href,location.origin);
  const from=location.pathname.startsWith('/everyday')?'everyday':'premium';
  destination.hash=new URLSearchParams({from,tab:window.name.startsWith('mqd-shirt-')?window.name:''});
  link.href=destination.href;
  link.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey)return;
    const choices=options();
    if(!choices.length)return;
    event.preventDefault();
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(92vw,420px);border:none;border-radius:18px;padding:24px;color:#171b26;background:white;font:15px/1.45 system-ui';
    dialog.innerHTML='<h2 style="margin:0;font-size:21px">Use my shirt design on accessories</h2><p>Choose the artwork to copy. Your shirt stays open in this tab.</p><select aria-label="Shirt artwork" style="width:100%;height:44px"></select><p role="status"></p><button type="button" class="btn primary" style="width:100%;min-height:46px">Use this artwork</button><p style="display:flex;align-items:center;justify-content:space-between"><a target="_blank" rel="noopener" style="color:inherit">Start without artwork</a><button class="btn">Cancel</button></p>';
    const select=dialog.querySelector('select'),status=dialog.querySelector('[role="status"]');
    choices.forEach(({label},i)=>select.add(new Option(label,String(i))));
    const blank=dialog.querySelector('a');blank.href=link.href;blank.onclick=()=>dialog.close();
    const [use,cancel]=dialog.querySelectorAll('button');
    cancel.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
    use.onclick=async()=>{
      const tab=window.open('about:blank','_blank');
      if(!tab){status.textContent='Allow this tab to open, then try again.';return}
      tab.opener=null;
      use.disabled=true;status.textContent='Preparing your artwork…';
      try{
        const file=await choices[select.selectedIndex].file();
        if(!file?.size||file.size>20*1024*1024)throw Error('Choose a smaller print up to 20 MB.');
        const marker='mqd-shirt-copy-'+crypto.randomUUID();
        const id=await rememberTransferDraft({file},sessionStorage,marker);
        sessionStorage.removeItem(marker);
        const url=new URL(link.href),fragment=new URLSearchParams(url.hash.slice(1));
        fragment.set('shirt',id);url.hash=fragment;
        tab.location.replace(url.href);dialog.close();
      }catch(error){
        tab.close();use.disabled=false;status.textContent=error.message||'Could not copy this artwork.';
      }
    };
  });
}
