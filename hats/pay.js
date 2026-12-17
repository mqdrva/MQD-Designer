import {formatMoney,hatQuote,quoteToken} from './quote-api.js';

const byId = id => document.getElementById(id);
const status = byId('payment-status');
const button = byId('pay-button');
const token = quoteToken();

async function load() {
  if (!token) throw new Error('Open the full quote link from your MyMerchNow email.');
  const quote = await hatQuote('review',{token});
  byId('payment-reference').textContent = quote.reference;
  byId('payment-summary').textContent = quote.summary;
  byId('payment-notes').textContent = quote.notes;
  byId('payment-notes').hidden = !quote.notes;
  byId('payment-total').textContent = formatMoney(quote.cents);
  if (quote.proofUrl) {
    byId('payment-proof').src = quote.proofUrl;
    byId('payment-proof').hidden = false;
  }
  byId('approved-quote').hidden = false;
  button.hidden = quote.paid;
  status.textContent = quote.paid ? 'Payment received. Thank you for your order.' : '';
}

button.addEventListener('click',async ()=>{
  button.disabled = true;
  status.textContent = 'Opening Stripe Checkout…';
  try {
    const result = await hatQuote('checkout',{token});
    if (result.paid) await load();
    else if (result.pending) status.textContent = 'Your payment is processing. Check this page again shortly.';
    else {
      const url = new URL(result.url);
      if (url.origin !== 'https://checkout.stripe.com') throw new Error('We couldn’t verify the payment link. Contact MyMerchNow.');
      location.assign(url);
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

load().catch(error=>{status.textContent = error.message;});
