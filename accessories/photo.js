// Safari can return a Camera Roll selection as either HEIF or a JPEG, even
// with the same filename. Read magic bytes before relying on the MIME label.
async function photoType(file){
  const b=new Uint8Array(await file.slice(0,32).arrayBuffer());
  const word=i=>String.fromCharCode(...b.subarray(i,i+4));
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
  if(b[0]===137&&word(1)==='PNG\r')return 'image/png';
  if(word(0)==='RIFF'&&word(8)==='WEBP')return 'image/webp';
  if(word(4)==='ftyp'){
    if(['avif','avis'].includes(word(8)))return 'image/avif';
    if(['heic','heix','hevc','hevx','mif1','msf1'].includes(word(8)))return 'image/heic';
  }
  throw Error('Choose a JPG, PNG, WebP, HEIC or AVIF photo. For an iPhone RAW photo, export a JPG first.')
}

function openPhoto(url){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const timer=setTimeout(()=>fail(),30000);
    function finish(){
      if(!(img.naturalWidth||img.width)||!(img.naturalHeight||img.height))return fail();
      clearTimeout(timer);img.onload=img.onerror=null;resolve(img)
    }
    function fail(){
      clearTimeout(timer);img.onload=img.onerror=null;
      reject(Error('This photo could not be opened. Download it to your phone first or try a JPG or PNG.'))
    }
    // A rejected decode() does not always mean the load event will fail.
    img.onload=finish;img.onerror=fail;img.src=url;
    if(typeof img.decode==='function')img.decode().then(finish,()=>{})
  })
}

async function photoCopy(canvas,type){
  for(const quality of [.96,.88]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,quality));
    if(blob?.size&&blob.size<=20*1024*1024){
      const suffix=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
      return new File([blob],'photo.'+suffix,{type:blob.type})
    }
    if(type==='image/png')break
  }
  throw Error('This photo is too large to prepare. Try a JPG under 20 MB.')
}

export async function preparePhoto(file){
  if(!file.size)throw Error('No photo data came through. Download the photo to your phone and select it again.');
  if(file.size>50*1024*1024)throw Error('Choose a photo under 50 MB. Try exporting a smaller JPG.');
  const type=await photoType(file);
  if(file.type!==type)file=new File([file],file.name||'photo',{type});
  const url=URL.createObjectURL(file);
  try{
    const source=await openPhoto(url);
    const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
    const convert=type==='image/heic'||type==='image/avif'||file.size>20*1024*1024;
    // Preserve ordinary uploads. Large phone photos only need a working copy
    // up to the largest print canvas. Never stretch a small photo.
    if(!convert&&w*h<=13500000)return {file,image:source,converted:false};
    const scale=Math.min(1,4500/Math.max(w,h),Math.sqrt(13500000/(w*h)));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Your phone could not open this large photo. Try a smaller JPG.');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    if(!convert)return {file,image:canvas,converted:false};
    const compatible=await photoCopy(canvas,type==='image/heic'||type==='image/jpeg'?'image/jpeg':'image/png');
    return {file:compatible,image:canvas,converted:true}
  }finally{URL.revokeObjectURL(url)}
}
