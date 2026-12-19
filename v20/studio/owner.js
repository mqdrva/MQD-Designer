import {VIEWS} from '../everyday-contract.js'
import {sheetPrintPlan,printQuantities} from '../dtf-print-plan.js'
import {makeZip,safeArtworkName} from '../everyday-zip.js'
async function digest(blob){
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
export async function approvedFiles(order,request,fetchBlob,zone){
  const {files}=await request({action:'studio-files',id:order.id})
  const approved=order.design_json.studio
  if(!files?.length||files.length!==approved.files.length || approved.order!==order.id)throw Error('Approved files unavailable.')
  const entries=[]
  for(const file of files){
    if(zone&&file.zone!==zone)continue
    if(!approved.files.some(v=>v.zone===file.zone&&v.sha256===file.sha256))throw Error('The order approval changed. Reload the order.')
    const blob=await fetchBlob(file.url)
    const hex=await digest(blob)
    if(hex!==file.sha256)throw Error('Print held. The approved file failed verification.')
    entries.push({name:file.zone+'.png',data:blob})
  }
  if(!entries.length)throw Error('Print area missing.')
  return entries
}

function oneAsset(assets, matches, label) {
  const rows=assets.filter(matches)
  if(rows.length!==1 || !rows[0].download_url)throw Error('Missing or ambiguous '+label+'. Reload the order before downloading.')
  return rows[0]
}

function originalName(prefix,file,name) {
  const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.mime_type]
  if(!ext)throw Error('Unrecognized upload format for '+prefix)
  const stem=safeArtworkName((name||'artwork').replace(/\.[^.]+$/,''))
  return 'originals/'+prefix+'-'+stem+'.'+ext
}

async function addOriginal(entries,asset,name,expected,fetchBlob) {
  const data=await fetchBlob(asset.download_url)
  if(!expected||await digest(data)!==expected)throw Error('Original artwork verification failed for '+name)
  entries.push({name,data})
}

async function addGarment(entries,order,assets,fetchBlob) {
  const {everyday:sheet,originalHashes,studio}=order.design_json
  const lines=[
    order.order_number+'   '+(order.is_test?'SANDBOX TEST ORDER':'Approved garment'),
    [sheet.blankStyle||sheet.product,sheet.color,sheet.size,'Qty '+sheet.quantity,sheet.printMethodLabel].join('   /   '),
    '',
    'Use the approved PNGs at the top of this ZIP for printing at 300 PPI.',
    'The previews show the four garment views. The originals are reference files.',
    'Measure in inches from the upper left of each printable area, not the garment edge.',
    'Left and right refer to the person wearing the garment.'
  ]
  const locations=structuredClone(sheet.locations)
  for(const view of VIEWS){
    const loc=locations[view]
    const assetFor=kind=>oneAsset(assets,a=>a.zone_name===view&&a.metadata?.kind===kind,view+' '+kind)
    const preview=await fetchBlob(assetFor('mockup-view').download_url)
    if(!preview.size)throw Error('Empty '+view+' preview.')
    loc.previewFile='previews/'+view+'.png'
    entries.push({name:loc.previewFile,data:preview})
    const title=loc.zone||{front:'Front',back:'Back',left:'Left sleeve',right:'Right sleeve'}[view]
    lines.push('',title+'   /   '+loc.previewFile)
    const master=studio.files.find(f=>f.zone===view)
    if(loc.status==='No print'&&!master){lines.push('No print');continue}
    if(loc.status==='No print'||!master||![loc.x,loc.y,loc.width,loc.height].every(Number.isFinite))
      throw Error('Approved placements do not match the '+view+' print.')
    loc.printFile=view+'.png'
    lines.push('Print '+loc.printFile+'   /   '+master.width+' x '+master.height+' px',
      'Width '+loc.width+' in, height '+loc.height+' in',
      'From left '+loc.x+' in, from top '+loc.y+' in',
      'Print area '+loc.bounds.width+' x '+loc.bounds.height+' in')
    // A cropped or lettered area stores its intermediate raster separately.
    // Never substitute that layer for the untouched upload or the approved PNG.
    const separate=Boolean(loc.sourceFilename || originalHashes?.['upload:'+view])
    if(separate || !loc.texts?.length){
      const source=assetFor(separate?'upload-source':'original-source')
      loc.uploadedFile=originalName(view,source,source.original_filename)
      await addOriginal(entries,source,loc.uploadedFile,originalHashes?.[separate?'upload:'+view:view],fetchBlob)
      lines.push('Upload '+loc.uploadedFile)
    }
    if(loc.texts?.length)lines.push('Lettering is included in the approved PNG.')
  }
  entries.push({name:'placements.txt',data:lines.join('\n')+'\n'})
  entries.push({name:'order-sheet.json',data:JSON.stringify({...sheet,orderNumber:order.order_number,locations},null,2)})
}

async function transferEntries(entries,design,assets,fetchBlob){
  const {studio,transfers}=design
  const {sheets,sources}=transfers
  if(!sheets.length||sheets.length!==entries.length||sources.length!==transfers.fileCount)
    throw Error('The approved sheet count or artwork list changed. Reload the order.')
  // Each placement gets an order-wide source number. Match it to its sheet
  // using the saved layout, independent of file names and storage row order.
  const pending=new Map(sources.map(src=>[src.source,src]))
  if(pending.size!==sources.length)throw Error('Duplicate transfer artwork reference.')
  const plan=sheetPrintPlan(transfers,studio)
  const prints=[],originals=[]
  for(const [index,sheet] of sheets.entries()){
    const zone='sheet-'+(index+1)
    const print=studio.files.find(f=>f.zone===zone)
    const file=entries.find(entry=>entry.name===zone+'.png')
    if(!sheet.layers.length||!file||
      print?.width!==3600||print.height!==4800||print.ppi!==300||
      transfers.inches!==12||transfers.heightInches!==16)
      throw Error('Missing or mismatched 12 × 16 print for '+zone+'. Reload the order.')
    const first=plan.bySheet[index].number===index+1
    if(first)prints.push(file)
    const prefix=sheets.length>1?zone+'/':''
    for(const {source} of sheet.layers){
      const src=pending.get(source)
      if(!src)throw Error('Missing or repeated artwork reference for '+zone+'.')
      const asset=oneAsset(assets,a=>a.zone_name===zone&&a.layer_id===String(source),zone+' artwork '+source)
      const name=originalName(prefix+'artwork-'+source,asset,src.originalFilename)
      // Check the original even when its sheet is a repeat.
      await addOriginal(first?originals:[],asset,name,src.sha256,fetchBlob)
      pending.delete(source)
    }
  }
  if(pending.size)throw Error('Some artwork could not be matched to an approved sheet.')
  if(plan.hasCopies)prints.unshift({name:'PRINT-QUANTITIES.txt',data:printQuantities(plan)})
  return [...prints,...originals]
}

export async function studioZip(order,request,fetchBlob,assets=[]){
  // Check current payment and approval before fetching any supporting artwork.
  let entries=await approvedFiles(order,request,fetchBlob)
  const {studio,transfers,everyday}=order.design_json
  if(assets.some(asset=>asset.order_id!==order.id))throw Error('The order changed. Reload before downloading.')
  if(everyday)await addGarment(entries,order,assets,fetchBlob)
  if(transfers)entries=await transferEntries(entries,order.design_json,assets,fetchBlob)
  entries.push({name:'approval.json',data:JSON.stringify({studio,transfers,everyday},null,2)})
  return makeZip(entries)
}
