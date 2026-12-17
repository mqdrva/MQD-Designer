export const supabaseUrl = 'https://gsxuhpffgdffsqksrkrf.supabase.co';
export const projectKey = 'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
export const formatMoney = cents => money.format(cents / 100);
export const quoteToken = () => location.hash.slice(1);

export async function hatQuote(action,{id,token,form} = {}) {
  const url = new URL('/functions/v1/mqd-hat-quotes',supabaseUrl);
  url.searchParams.set('action',action);
  if (id) url.searchParams.set('id',id);
  const headers = {apikey:projectKey};
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(url,{method:'POST', headers, body:form, signal:AbortSignal.timeout(65_000)});
  const result = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(result.error || 'The hat quote service is temporarily unavailable.');
  return result;
}
