import {HAT_LOGO_BOX, HAT_MIN_LOGO_PERCENT, isHatQuantity} from '../../../hats/embroidery-calculator.js';

export const HAT_ORIGIN = 'https://mymerchnow.app';
export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const mib = 1024 * 1024;
const finishes = new Set(['flat', 'puff', 'patch', 'dtf']);
const styles = new Set(['standard', 'richardson']);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class QuoteError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function clean(value, limit, label, required = false) {
  const text = String(value ?? '').trim();
  if ((required && !text) || text.length > limit || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
    throw new QuoteError(label + ' is invalid.');
  }
  return text;
}

function submittedDimensions(input) {
  if (input == null) return null;
  if (!['width', 'height'].every(key => Number.isFinite(input[key]) && input[key] > 0 && input[key] <= HAT_LOGO_BOX[key])) {
    throw new QuoteError('Fit the logo inside the hat’s artwork box.');
  }
  return {width:input.width, height:input.height};
}

function submittedEstimate(estimate, quantity) {
  if (!estimate || !['fixed','image','machine'].includes(estimate.source)) return null;
  const {source, each, digitizing} = estimate;
  const isCents = cents => Number.isSafeInteger(cents) && cents >= 0 && cents <= 10000000;
  if (!Array.isArray(each) || each.length !== 2 || !each.every(isCents) || each[0] > each[1] || !isCents(digitizing)) return null;
  return {source, each, digitizing, total:each.map(cents => cents * quantity + digitizing)};
}

export function intake(form) {
  const id = clean(form.get('id'), 36, 'Request reference', true);
  const name = clean(form.get('name'), 90, 'Name', true);
  const email = clean(form.get('email'), 200, 'Email address', true).toLowerCase();
  if (!UUID.test(id) || !emailPattern.test(email)) throw new QuoteError('Check your contact information.');
  let design;
  try { design = JSON.parse(String(form.get('design') ?? '')); }
  catch { throw new QuoteError('Choose a hat and finish first.'); }
  if (!design || !styles.has(design.style) || !finishes.has(design.finish) ||
    !isHatQuantity(design.quantity) ||
    !Number.isSafeInteger(design.size) || design.size < HAT_MIN_LOGO_PERCENT || design.size > 100) {
    throw new QuoteError('Choose a finish and enter a whole quantity between 1 and 9,999.');
  }
  const patchPrint = design.finish === 'patch' ? design.patchPrint : null;
  const patchBackground = design.finish === 'patch' ? design.patchBackground : null;
  const patchShape = design.finish === 'patch' ? design.patchShape ?? 'logo' : null;
  if (design.finish === 'patch' &&
      (!['flat','raised'].includes(patchPrint) || !['black','white'].includes(patchBackground) ||
       !['logo','rectangle'].includes(patchShape))) {
    throw new QuoteError('Select a patch shape, print, and background.');
  }
  const postalCode = clean(form.get('postalCode'), 10, 'Shipping ZIP code', true);
  if (!/^\d{5}(?:-\d{4})?$/.test(postalCode)) throw new QuoteError('Enter a valid US shipping ZIP code.');
  const dimensions = submittedDimensions(design.dimensions);
  const estimate = submittedEstimate(design.estimate, design.quantity);
  return {id, name, email, design: {
    style: design.style, finish: design.finish, quantity: design.quantity, size: design.size,
    color: clean(design.color, 55, 'Hat color', true), patchPrint, patchBackground, postalCode,
    ...(patchShape ? {patchShape} : {}),
    notes: clean(form.get('notes'), 1200, 'Notes'),
    ...(dimensions ? {dimensions} : {}),
    ...(estimate ? {estimate} : {}),
  }};
}

export async function artwork(file, required = false) {
  if (!file && !required) return null;
  if (!(file instanceof File) || file.size < 12 || file.size > 8 * mib) {
    throw new QuoteError('Choose a PNG, JPG, or WebP up to 8 MB.');
  }
  const head = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const decoder = new TextDecoder('ascii');
  let type, ext;
  if ([137,80,78,71,13,10,26,10].every((byte, index) => head[index] === byte)) {
    type = 'image/png';
    ext = 'png';
  } else if (head[0] === 255 && head[1] === 216 && head[2] === 255) {
    type = 'image/jpeg';
    ext = 'jpg';
  } else if (decoder.decode(head.slice(0,4)) === 'RIFF' && decoder.decode(head.slice(8,12)) === 'WEBP') {
    type = 'image/webp';
    ext = 'webp';
  } else throw new QuoteError('Choose a valid PNG, JPG, or WebP.');
  return {file, type, ext, name: clean(file.name, 180, 'Artwork filename', true)};
}

export function machineArtwork(file) {
  if (!file) return null;
  const ext = file instanceof File ? file.name.split('.').at(-1)?.toLowerCase() : '';
  if (!(file instanceof File) || !file.size || file.size > 6 * mib || !['dst','pes','exp','jef','vp3','emb'].includes(ext)) {
    throw new QuoteError('Choose a supported embroidery machine file up to 6 MB.');
  }
  return {file, type:'application/octet-stream', ext, name:clean(file.name, 180, 'Machine filename', true)};
}

export function quoteEdits(form) {
  const total = clean(form.get('total'), 12, 'Final total', true);
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(total)) throw new QuoteError('Enter a valid final total in US dollars.');
  const [dollars, cents = ''] = total.split('.');
  const centsTotal = Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
  if (centsTotal < 50 || centsTotal > 9999999) throw new QuoteError('The final total must be between $0.50 and $99,999.99.');
  return {
    cents: centsTotal,
    summary: clean(form.get('summary'), 320, 'Order summary', true),
    notes: clean(form.get('notes'), 1200, 'Customer note'),
  };
}

export function quoteLink(token) {
  return HAT_ORIGIN + '/hats/pay#' + token;
}

export function checkoutMatches(session, row) {
  return session.id === row.checkout_id &&
    session.metadata?.mqd_hat_quote === row.id &&
    session.metadata?.mqd_hat_revision === String(row.revision) &&
    session.mode === 'payment' && session.livemode === true &&
    session.currency === 'usd' && session.amount_total === row.approved?.cents;
}
