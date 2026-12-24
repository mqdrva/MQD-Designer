export const BUY_TRANSFERS_URL = 'https://mymerchnow.app/transfers.html';
export const FULL_GRAPHIC_URL = BUY_TRANSFERS_URL + '?product=sublimation-all-over#transferEditor';
export const MEASUREMENT_QUESTION = 'How do I measure for full-graphic transfers?';

const availability = 'You can order ready-to-press 12 × 16-inch DTF gang sheets, the eight pre-cut 13 × 16-inch DTF sheets for $60, 15 × 15-inch sublimation squares, and custom full-graphic front-and-back sublimation sets. You receive printed transfers for your own shirt.';
const ordering = 'Open Buy Transfers and choose Design a front-and-back set. Enter the three flat-shirt measurements in inches. Upload a design in each of the Front and Back tabs, make sure the artwork fills the print area, then choose Add to cart and Secure checkout. Each front-and-back set costs $25 before tax and shipping.';
const measuring = [
  'Lay the shirt flat and smooth it without stretching. Measure in inches.',
  '1. Torso width: Measure straight across the body, just under the sleeves. Enter the flat width once.',
  '2. Shirt height: Measure from the top of the collar straight down to the bottom hem.',
  '3. Sleeve span: Lay both sleeves flat and measure from the outside edge of the left sleeve to the outside edge of the right sleeve.'
].join('\n');
const limits = 'The shirt can measure up to 49 inches sleeve to sleeve and 35 inches tall. The editor adds ½ inch of extra artwork on every edge, so enter the actual shirt measurements. The largest print per side is 50 × 36 inches.';
const square = 'Sublimation squares are 15 × 15 inches and $10 each. Add two separate transfers for front and back. Each square is a separate printed transfer.';
const dtf = 'DTF gang sheets are 12 × 16 inches and $10 each, or $25 for every group of three individual sheets. Extras are $10 each. The $60 DTF 10-foot special includes eight 13 × 16-inch sheets, pre-cut for free: 128 inches total, including 8 extra inches free. Use Add Sheet for standard sheets or Design 8 pre-cut sheets for the special.';

export const TRANSFER_KNOWLEDGE = [
  availability, ordering, measuring, limits, square, dtf,
  'The full-graphic shirt outline shows placement. Production uses the full rectangular print with bleed. The actual garment is sold separately.',
  'Direct links to the transfer catalog and full-graphic editor:',
  BUY_TRANSFERS_URL, FULL_GRAPHIC_URL
].join('\n');

const fullGraphicIntent = /\b(?:full[\s-]+graphics?|all[\s-]+over)\b.*\b(?:sublimation|transfers?|sets?|prints?)\b|\b(?:sublimation|transfers?|sets?|prints?)\b.*\b(?:full[\s-]+graphics?|all[\s-]+over)\b|\bfront[\s-]+(?:and|&)[\s-]+back[\s-]+(?:sublimation|transfers?|sets?)\b/;
const measurementIntent = /\b(?:measur\w*|dimensions?|torso|sleeve[\s-]+(?:span|width)|collar[\s-]+to[\s-]+hem)\b/;

export function transferHelpAnswer(message, context = {}, history = []) {
  const q = String(message ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!q || /\b(?:refund|return|cancel|tracking|where is my|when (?:will|does) my|order status|order number)\b/.test(q)) return null;
  if (/\bdtf\b/.test(q) && !/\bsublimation\b|\bwhat transfers\b/.test(q)) return dtf + '\n' + BUY_TRANSFERS_URL;
  if (/\bsublimation squares?\b|\bsquare sublimation\b|\b15\s*[x×]\s*15\b/.test(q) && !/\bdtf\b/.test(q)) return square + '\n' + BUY_TRANSFERS_URL;

  const previous = history.findLast(item => item?.role === 'user' && typeof item.content === 'string');
  const active = context?.product === 'sublimation-all-over' || fullGraphicIntent.test(String(context?.product ?? '').toLowerCase());
  const continuing = active || fullGraphicIntent.test(String(previous?.content ?? '').toLowerCase());
  const specificMeasure = /\btorso width\b|\bsleeve[\s-]+(?:span|to[\s-]+sleeve)\b|\bcollar[\s-]+to[\s-]+hem\b|\bthree (?:shirt )?measurements\b/.test(q);
  const focusedFollowUp = continuing && (measurementIntent.test(q) || /^(?:what(?:'s| is| about)|can i|do i|how (?:do|can|much|wide|tall|big)|where (?:do|can))\b.{0,55}\b(?:order|buy|checkout|upload|print|front|back|bleed|size|cost|price|wide|tall|big)\b/.test(q));
  const shorthand = /\bfull[\s-]+graphic\b/.test(q) && /\b(?:buy|order|sell|measur\w*|front|back)\b/.test(q);
  const garmentQuestion = /\b(?:custom|finished|sublimated|sublimation) (?:(?:t-?)?shirts?|garments?)\b/.test(q) && !/\btransfers?\b/.test(q);
  const directFullGraphic = (fullGraphicIntent.test(q) || shorthand) && !/\bdtf\b/.test(q) && !garmentQuestion;
  if (directFullGraphic || specificMeasure || focusedFollowUp && !garmentQuestion) {
    if (/\b(?:bleed|maximum|max|biggest|largest|oversized|how (?:wide|tall|big))\b/.test(q)) {
      return limits + '\n' + FULL_GRAPHIC_URL;
    }
    if (/\b(?:price|cost|how much)\b/.test(q)) {
      return 'A custom full-graphic sublimation set is $25 before tax and shipping. The set includes one front print and one back print.\n' + FULL_GRAPHIC_URL;
    }
    if (measurementIntent.test(q) || specificMeasure) return measuring + '\n\n' + limits + '\n' + FULL_GRAPHIC_URL;
    return ordering + '\n\n' + measuring + '\n' + FULL_GRAPHIC_URL;
  }
  if (/\bbuy transfers\b|\b(?:what|which) transfers\b|\b(?:sell|offer|order|buy) (?:ready[\s-]+to[\s-]+press )?(?:printed )?transfers\b|\bdtf\b.*\bsublimation\b|\bsublimation transfers\b/.test(q)) {
    return availability + '\n' + BUY_TRANSFERS_URL;
  }
  return null;
}
