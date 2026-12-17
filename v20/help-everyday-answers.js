import { transferHelpAnswer } from './help-transfer-answers.js';

// Retail prices per finished garment, before shipping. Checked against everydayQuote in tests.
const garments = {
  tee: ['Everyday Cotton T-shirt', 15, 25, 30],
  long: ['Everyday Cotton Long Sleeve', 30, 35, 40],
  polo: ['Everyday Polo', 30, 35, 40],
  hoodie: ['Everyday Hoodie', 40, 45, 50]
};
const sizes = 'Maximum front or back print areas, in inches\nStandard transfer  8.5 × 11\nDTF or DTG  10 × 12 on XS and S, 12 × 15 on M and up\nSleeves and the polo’s left chest  3 × 3 each. The polo back uses the regular limits.';
const methods = 'Choose one method under Print options. Tap Change above the preview to switch. DTG is for the front and back only.';
const extras = 'One or both sleeves added to a shirt print cost $5 total. Sizes 2XL and up add $5 per garment.';
const first = 'Your first print is included, even if it’s back only. You pay by placement, so adding text to the same area is free.';
const sleeveOnly = 'For sleeves alone, choose Standard transfer or DTF. One sleeve is included and two add $5 total.';
const sides = 'Printing both front and back adds $10 for Standard transfer or $5 for DTF or DTG.';
const edits = 'Black costs the same as other colors. Uploading, replacing or resizing an image and adding text in the same spot cost nothing extra.';
const place = 'Choose Front, Back or a sleeve above the preview. Tap Upload Artwork or Add Text for that area. The ✓ marks show which areas have a print.';
const check = 'Check the ✓ marks above the preview. A saved design may still have artwork on another side. Select that side, open Layers and remove every image and text layer there to clear the charge.';

function rates([name, standard, dtf, dtg]) {
  return [
    name + ' · per garment through XL, before shipping',
    'First print included. Front only or back only → both sides',
    'Standard transfer  $' + standard + ' → $' + (standard + 10) + '  (+$10)',
    'DTF  $' + dtf + ' → $' + (dtf + 5) + '  (+$5)',
    'DTG  $' + dtg + ' → $' + (dtg + 5) + '  (+$5)'
  ].join('\n');
}

export const EVERYDAY_KNOWLEDGE = [
  'Everyday Custom retail finished garments include the garment and first print. Keep these separate from Buy Transfers sheets, team stores and Premium Performance. Use these current prices even if earlier messages differ.',
  ...Object.values(garments).map(rates), first, sides, extras, sizes, methods, edits, check, place,
  sleeveOnly, 'Sleeve add-ons are separate from the front-and-back charge. Add the size charge once per eligible garment. Sizes and colors vary by style.',
  'Use the itemized per-garment price above the preview. Older cart entries can retain earlier pricing. Never infer the contents of a cart or claim to see a customer’s design.'
].join('\n');

function style(q) {
  if (/\bhoodies?\b/.test(q)) return 'hoodie';
  if (/\bpolos?\b/.test(q)) return 'polo';
  if (/\blong[ -]sleeves?\b/.test(q)) return 'long';
  if (/\b(?:tees?|t[ -]?shirts?|short[ -]sleeves?)\b/.test(q)) return 'tee';
}

const retail = /\b(?:every[ -]?day|cotton|standard (?:heat )?transfers?|dtg|direct[ -]to[ -]garment)\b/;
const sheets = /\b(?:gang[ -]?sheets?|sheets?|buy transfers|ready[ -]to[ -]press|sublimation|full[ -]graphic|all[ -]over|transfers? only|torso width|sleeve span|collar to hem)\b/;
const support = /\b(?:ship(?:s|ped|ping)?|delivery|deliver|turnaround|arrive|returns?|refunds?|cancel\w*|tracking|where is my|order (?:status|number|reference)|sign in|password)\b/;
const normalize = value => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

// Run the same product routing before the AI, on server fallback, and in the browser.
export function productHelpAnswer(message, context = {}, history = []) {
  const q = normalize(message);
  if (!q || support.test(q)) return null;
  const transfer = () => transferHelpAnswer(message, context, history);
  const standalone = /\bdtf transfers?\b/.test(q) && !retail.test(q) && !/\b(?:shirts?|tees?|garments?)\b/.test(q);
  if (sheets.test(q) || standalone || /\b(?:what|which) transfers\b/.test(q)) return transfer();
  if (/\b(?:premium|performance|team store|wholesale|print shop)\b/.test(q)) return null;

  const current = normalize(context?.product);
  const inEditor = context?.page === '/everyday.html' || retail.test(current);
  const previous = normalize(history.findLast(item => item?.role === 'user' && typeof item.content === 'string')?.content);
  const continuing = (retail.test(previous) || /\bdtf\b.*\b(?:shirts?|tees?)\b/.test(previous)) && !sheets.test(previous);
  const garmentDTF = /\bdtf\b/.test(q) && /\b(?:shirts?|tshirts?|tees?|garments?|hoodies?|polos?|front|back|sleeves?|placements?)\b/.test(q);
  if (!retail.test(q) && !garmentDTF && !inEditor && !continuing) {
    // An unqualified DTF price question outside either editor could mean either product.
    if (/\bdtf\b/.test(q) && /\b(?:how much|prices?|pricing|costs?)\b/.test(q)
        && context?.page !== '/transfers.html' && !sheets.test(previous) && !sheets.test(current)) {
      const [name, , dtf] = garments.tee;
      return name + ' with DTF is $' + dtf + ' for one side or $' + (dtf + 5) + ' for both, through XL before shipping.\n' + transfer();
    }
    return transfer();
  }

  const item = style(q) || (inEditor && style(current)) || (continuing && style(previous)) || 'tee';
  const cost = /\b(?:pric\w*|cost\w*|how much|how expensive|charg\w*|extra|fees?|surcharge|pay|rates?|total|included|free|upcharge|[2-6]xl|xxl)\b|\$\d/.test(q);
  const printSize = /\b(?:sizes?|sizing|measurements?|dimensions?|maximum|max|limits?|inches|how (?:big|large|wide|tall)|print (?:area|space)|how small)\b|\d\s*[x×]\s*\d/.test(q);
  const placement = /\b(?:placements?|locations?|front|back|both sides|second side|sleeves?|left chest)\b/.test(q);
  const option = /\b(?:print (?:options?|methods?|types?)|dtg|dtf|standard(?: transfer)?)\b/.test(q);
  const sleeves = /\bsleeves?\b/.test(q.replace(/\b(?:long|short)[ -]sleeves?\b/g, ''));
  const trouble = /\b(?:jump\w*|increas\w*|went up|go up|charged|why|saved|higher)\b/.test(q);
  const sameArea = /\b(?:images?|artwork|logos?|text|layers?|black|colors?|upload\w*|replac\w*|same (?:spot|area|side|placement))\b/.test(q);
  const aboutPrint = printSize && (/\b(?:print\w*|artwork|image|logo|design|dimensions?|inches|how (?:big|large|wide|tall))\b/.test(q) || option || placement);
  if (trouble && cost && !aboutPrint) return [edits, check, first, sides, extras].join('\n');
  if (aboutPrint && !cost) return [sizes, methods, sleeveOnly].join('\n');
  if (/\b(?:placement (?:charges|fees|pricing)|per (?:image|layer|location|placement))\b/.test(q) && !aboutPrint && !option) {
    return [first, sides, extras, sleeveOnly].join('\n');
  }
  if (!cost && !aboutPrint) {
    if (/\b(?:background|remove|delete|download|save)\b/.test(q)) return null;
    if (placement && /\b(?:how|put|add|upload|move)\b/.test(q) && !option) return [place, sides, extras].join('\n');
    if (sleeves) return [methods, sleeveOnly, extras].join('\n');
    if (placement && !option) return [first, sides, extras].join('\n');
    if (!option && !/^(?:every[ -]?day|cotton)(?: custom| cotton)?[?!.]?$/.test(q)) return null;
  }
  const parts = [];
  if (aboutPrint) parts.push(sizes);
  if (sameArea) parts.push(edits);
  if (!cost || sleeves || /\b(?:mix|switch|choose|select|change)\b/.test(q)) parts.push(methods);
  if (sleeves) parts.push(sleeveOnly);
  parts.push(rates(garments[item]), extras);
  return parts.join('\n');
}
