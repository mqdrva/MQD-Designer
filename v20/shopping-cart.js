export function validateCartOptions(options,sizes){
 if(!Array.isArray(options)||!options.length)throw new Error('Choose at least one quantity.');
 const seen=new Set();
 return options.map(o=>{const size=sizes.length?String(o.size):null,quantity=Number(o.quantity);if(sizes.length&&!sizes.includes(size))throw new Error('Choose an available size.');if(!Number.isInteger(quantity)||quantity<1||quantity>99)throw new Error('Each quantity must be a whole number from 1 to 99.');if(seen.has(size))throw new Error('Combine duplicate sizes into one row.');seen.add(size);return{size,quantity};});
}
