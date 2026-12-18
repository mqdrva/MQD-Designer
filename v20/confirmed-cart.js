// Use the per-order rows even if the first item has already been marked paid.
export function confirmedOrders(data,sessionId){
  const test=sessionId.startsWith('cs_test_');
  if(!/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)||!data?.ok||data.pending||
    data.isTest!==test||!Array.isArray(data.orders)||!data.orders.length)return null;
  const ids=new Set();
  for(const row of data.orders){
    if(row?.isTest!==test||row.paymentStatus!=='paid'||!row.orderNumber||ids.has(row.orderNumber))return null;
    ids.add(row.orderNumber);
  }
  return ids;
}
export function removeConfirmed(storage,ids,test){
  if(!ids?.size)return;
  const items=JSON.parse(storage.getItem('mqd-cart')||'[]');
  if(!Array.isArray(items))return;
  const remaining=items.filter(item=>!!item?.sandboxTest!==test||!ids.has(item?.orderNumber));
  if(items.length===remaining.length)return;
  if(remaining.length)storage.setItem('mqd-cart',JSON.stringify(remaining));
  else storage.removeItem('mqd-cart');
  storage.removeItem('mqd-checkout-request');
}
