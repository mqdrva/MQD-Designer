// Artwork presets, independent of the printer's RIP and white ink settings.
const shirts = [
  ['Black','#000000'], ['Charcoal','#42454a'], ['Heather gray','#a8a9ad'],
  ['White','#ffffff'], ['Natural','#e8d9bd'], ['Pink','#edb7ce'],
  ['Navy','#182644'], ['Royal blue','#244fc0'], ['Forest green','#184d39'],
  ['Red','#c52231'], ['Burgundy','#711e36']
]
const screenDefaults = {lpi:18,gain:0,angle:22.5,shape:'round',sampling:'detail',floor:4,contrast:0,
  remove:'auto',ink:'full',color:'#ffffff',autoInk:true,clean:false}
const profiles = {
  dtf:{...screenDefaults,remove:'shirt',clean:true,lpi:18,floor:10,sampling:'cell'},
  dtg:{...screenDefaults,remove:'shirt',clean:true,lpi:24,floor:6,sampling:'detail'}
}
function shirtLabel(hex) {
  return shirts.find(pair=>pair[1]===hex)?.[0] || hex.toUpperCase()
}
function fabricLight(hex) {
  const rgb = parseInt(hex.slice(1),16)
  return ((rgb>>16)*.2126 + (rgb>>8&255)*.7152 + (rgb&255)*.0722) >= 145
}
function recipe(method, shirt, size, manual) {
  const tuning = method === 'manual' ? manual : profiles[method]
  return {...tuning,width:size.width,ppi:size.ppi,method,shirt,
    printTag:method.toUpperCase()+'-'+shirtLabel(shirt).replace('#','').replaceAll(' ','-')}
}
export {shirts,screenDefaults,profiles,shirtLabel,fabricLight,recipe}
