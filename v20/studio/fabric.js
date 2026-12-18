// Use the MQD swatches when their garment names match.
const swatches={Black:'#000000',White:'#ffffff',Navy:'#182644',Royal:'#244fc0',Red:'#c52231',
  'Sport Grey':'#a8a9ad',Charcoal:'#42454a','Dark Heather':'#606065','Forest Green':'#184d39',
  Forest:'#184d39','Light Blue':'#a8c8df',Sand:'#d2c4ad',Purple:'#563576',Gold:'#efb431'}
export function garmentInk(name){return Object.hasOwn(swatches,name)?swatches[name]:null}
