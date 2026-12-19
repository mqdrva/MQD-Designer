// Only group copies inside a single DTF order. A layer's source number and
// filename are bookkeeping. Its bytes, placement, stacking and screen matter.
const hasHash=value=>typeof value==='string' && /^[0-9a-f]{64}$/.test(value)
function sortedKeys(_,value){
  if(!value || Array.isArray(value) || typeof value!=='object')return value
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]))
}

export function sheetPrintPlan(layout,studio){
  const sources=new Map((layout.sources||[]).map(s=>[s.source,s.sha256]))
  const seen=new Map()
  const groups=[], bySheet=[]
  for(const [index,sheet] of layout.sheets.entries()){
    const number=index+1, name='sheet-'+number
    const print=studio?.files?.find(file=>file.zone===name)
    const complete=layout.sku==='dtf-sheet' && layout.inches===12 && layout.heightInches===16 &&
      sheet.layers.length>0 &&
      (!studio || (hasHash(print?.sha256) && print.width===3600 && print.height===4800 && print.ppi===300)) &&
      sheet.layers.every(({source})=>hasHash(sources.get(source)) &&
        (!studio || studio.settings?.layers?.[source-1]!==undefined))
    // Unknown legacy inputs remain separate. Never round offsets or crops.
    const key=complete?JSON.stringify([
      print?.sha256,
      sheet.layers.map(({source,...placement})=>[
        sources.get(source),placement,studio?.settings?.layers?.[source-1]
      ])
    ],sortedKeys):number
    let group=seen.get(key)
    if(!group){
      group={number,name,sheets:[]}
      seen.set(key,group)
      groups.push(group)
    }
    group.sheets.push(number)
    bySheet.push(group)
  }
  return {groups,bySheet,hasCopies:groups.length!==bySheet.length}
}

export function printQuantities(plan,prefix=''){
  const lines=[
    'DTF GANG SHEETS',
    plan.bySheet.length+' sheets ordered   /   '+plan.groups.length+' unique print file'+(plan.groups.length===1?'':'s'),
    'Print at actual size, 12 x 16 inches at 300 PPI.',
    'Each file keeps the number of its first appearance in the order.',
    ''
  ]
  for(const group of plan.groups){
    const count=group.sheets.length
    lines.push(prefix+group.name+'.png',
      'Print '+count+(count===1?' copy':' copies')+' for '+(count===1?'sheet ':'sheets ')+group.sheets.join(', ')+'.',
      'Original artwork in originals/'+group.name+'/','')
  }
  return lines.join('\r\n')
}
