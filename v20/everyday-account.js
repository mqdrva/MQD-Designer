export const SUPABASE_URL = 'https://gsxuhpffgdffsqksrkrf.supabase.co';
export const PUBLISHABLE_KEY = 'sb_publishable_T8BLz1mvCQGfs1-8Fa574A_imKn7qx4';
let clientPromise;
export function everydayClient() {
  return clientPromise ||= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.0/+esm').then(({ createClient }) => createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })).catch(error => { clientPromise = null; throw error; });
}
export async function everydayGoogleSignIn(client, saveDraft, storage = sessionStorage, origin = location.origin, preview = location.pathname === '/everyday-preview.html') {
  await saveDraft();
  storage.setItem('mqd-everyday-auth-return', preview ? 'preview' : 'everyday');
  const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/' } });
  if (error) { storage.removeItem('mqd-everyday-auth-return'); throw error; }
}
export async function transferGoogleSignIn(client, saveDraft, storage = sessionStorage, origin = location.origin, test = false, accessory = false) {
  await saveDraft();
  storage.setItem('mqd-everyday-auth-return', accessory ? (test ? 'accessories-test' : 'accessories') : test ? 'transfers-test' : 'transfers');
  const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/' } });
  if (error) { storage.removeItem('mqd-everyday-auth-return'); throw error; }
}
const transferDraftId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
export function transferReturnPath(search) {
  const query = new URLSearchParams(search);
  const target = query.get('mqdAccountReturn');
  if (target === 'accessory' || target === 'accessory-test') {
    const id=query.get('mqdAccessoryDraft');
    return '/accessories/?'+(target==='accessory-test'?'mqdStripeTest=1&':'')+(transferDraftId.test(id||'')?'mqdAccessoryDraft='+id:'');
  }
  if (target !== 'transfer' && target !== 'transfer-test') return null;
  const next = new URLSearchParams();
  if (target === 'transfer-test') next.set('mqdStripeTest', '1');
  const id = query.get('mqdTransferDraft');
  if (transferDraftId.test(id || '')) next.set('mqdTransferDraft', id);
  return '/transfers.html' + (next.size ? '?' + next : '');
}
export async function transferEmailSignIn(client, email, saveDraft, origin = location.origin, test = false, accessory = false) {
  const id = await saveDraft();
  const redirect = new URL('/', origin);
  redirect.searchParams.set('mqdAccountReturn', accessory ? (test ? 'accessory-test' : 'accessory') : test ? 'transfer-test' : 'transfer');
  if (transferDraftId.test(id || '')) redirect.searchParams.set(accessory?'mqdAccessoryDraft':'mqdTransferDraft', id);
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirect.href, shouldCreateUser: true }
  });
  if (error) throw error;
}
export function takeEverydayReturn(storage) {
  const value = storage.getItem('mqd-everyday-auth-return'); storage.removeItem('mqd-everyday-auth-return');
  if(value==='accessories'||value==='accessories-test')return '/accessories/'+(value==='accessories-test'?'?mqdStripeTest=1':'');
  return value === 'transfers-test' ? '/transfers.html?mqdStripeTest=1' : value === 'transfers' ? '/transfers.html' : value === 'everyday' ? '/everyday.html' : value === 'preview' ? '/everyday-preview.html?mqdStripeTest=1' : null;
}
export async function customerOrders(client, user, { paidOnly = false } = {}) {
  if (!user?.id || user.is_anonymous) throw new Error('Sign in to view your orders.');
  let orders = client.from('mqd_orders').select('order_number,product_name,status,stripe_payment_status,created_at,paid_at').eq('user_id', user.id).eq('is_test', false);
  if (paidOnly) orders = orders.or('paid_at.not.is.null,stripe_payment_status.eq.paid');
  const { data, error } = await orders.order('created_at', { ascending: false }).limit(50);
  if (error) throw error; return data || [];
}
export function connectEverydayAccount({ saveDraft, status, transfer = false, test = false, accessory = false }, dependencies = {}) {
  const $ = id => document.getElementById(id), button = $('everydayAccount'), dialog = $('everydayAccountDialog');
  if (!button || !dialog) return;
  let session = null, loading = true, requestVersion = 0;
  const loadClient = dependencies.loadClient || everydayClient;
  const emailForm = transfer ? $('transferEmailForm') : null;
  function display() {
    button.textContent = session?.user && !session.user.is_anonymous ? 'My Account' : 'Sign in';
    $('everydayAccountEmail').textContent = session?.user?.email || 'One account for apparel, transfers and accessories.';
    $('everydayGoogleSignIn').hidden = !!session?.user && !session.user.is_anonymous;
    $('everydaySignOut').hidden = !session;
    if (emailForm) emailForm.hidden = !!session?.user && !session.user.is_anonymous;
    $('everydayAccountMessage').textContent = loading ? 'Loading your account…' : session?.user && !session.user.is_anonymous ? 'Orders placed while signed in appear here. Device drafts stay saved in this browser.' : 'Sign in to view your orders. Your design will be saved before you leave.';
  }
  button.onclick = async () => {
    dialog.showModal(); display(); const current = ++requestVersion; $('everydayOrders').replaceChildren();
    try {
      const client = await loadClient(), { data, error } = await client.auth.getSession(); if (error) throw error;
      session = data.session; loading = false; display();
      if (!session?.user || session.user.is_anonymous) return;
      const owner = session.user.id;
      const orders = await customerOrders(client, session.user, { paidOnly: true });
      if (current !== requestVersion || owner !== session?.user?.id || !dialog.open) return;
      if (!orders.length) $('everydayAccountMessage').textContent = 'No orders yet. Orders placed while signed in will appear here. Earlier guest orders remain guest orders.';
      for (const order of orders) {
        const item = document.createElement('li'); item.textContent = `${order.order_number} · ${order.product_name} · ${order.stripe_payment_status || order.status} · ${new Date(order.paid_at || order.created_at).toLocaleDateString()}`; $('everydayOrders').append(item);
      }
    } catch { $('everydayAccountMessage').textContent = 'Account access could not load. Please try again.'; }
  };
  $('everydayAccountClose').onclick = () => { requestVersion++; dialog.close(); };
  $('everydayGoogleSignIn').onclick = async () => {
    $('everydayGoogleSignIn').disabled = true;
    try {
      if (transfer) await transferGoogleSignIn(await loadClient(), saveDraft, sessionStorage, location.origin, test, accessory);
      else await everydayGoogleSignIn(await loadClient(), saveDraft);
    }
    catch (error) { status(error.message); $('everydayAccountMessage').textContent = `Could not sign in: ${error.message}`; }
    finally { $('everydayGoogleSignIn').disabled = false; }
  };
  if (emailForm) emailForm.onsubmit = async event => {
    event.preventDefault();
    const email = $('transferSignInEmail').value.trim(), submit = $('transferEmailButton'), message = $('everydayAccountMessage');
    if (!email || submit.disabled) return;
    submit.disabled = true;
    try {
      await transferEmailSignIn(await loadClient(), email, saveDraft, location.origin, test, accessory);
      message.textContent = 'Check your email for the sign-in link. Open it in this browser to pick up your artwork.';
    } catch {
      message.textContent = 'The sign-in link could not be sent. Check the email address and try again.';
    } finally { submit.disabled = false; }
  };
  $('everydaySignOut').onclick = async () => {
    requestVersion++; try { const { error } = await (await loadClient()).auth.signOut(); if (error) throw error; session = null; $('everydayOrders').replaceChildren(); display(); status('Signed out. Your device draft is still saved.'); }
    catch { $('everydayAccountMessage').textContent = 'Could not sign out. Please try again.'; }
  };
  void loadClient().then(async client => {
    const { data, error } = await client.auth.getSession(); if (error) throw error; session = data.session; loading = false; display();
    client.auth.onAuthStateChange((_event, value) => { const changed = session?.user?.id !== value?.user?.id; session = value; loading = false; if (changed) { requestVersion++; $('everydayOrders').replaceChildren(); } display(); });
  }).catch(() => { loading = false; display(); });
}
