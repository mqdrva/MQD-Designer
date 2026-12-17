import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import handler from '../api/mqd-help.js';
import { EVERYDAY_KNOWLEDGE, productHelpAnswer } from '../v20/help-everyday-answers.js';
import { EVERYDAY_CATALOG, EVERYDAY_PRINT_METHODS, EVERYDAY_VIEWS, everydayQuote, everydayRetailPricing, everydayZone } from '../supabase/functions/_shared/mqd-everyday.js';

const prices = everydayRetailPricing(await readFile(new URL('../config/everyday-pricing.example.json', import.meta.url), 'utf8'));
const editor = { page: '/everyday.html', product: 'Cotton T-shirt' };
const reply = (q, context = editor, history = []) => productHelpAnswer(q, context, history);
function quote(product, printMethod, printed, size = 'L') {
  const locations = Object.fromEntries(EVERYDAY_VIEWS.map(view => [view, printed.includes(view)
    ? { filename: 'logo.png', x: 0, y: 0, width: 1, height: 1 } : { status: 'No print' }]));
  const everyday = { schemaVersion: 1, range: 'everyday', units: 'inches', product, size, color: 'Black', printMethod, quantity: 1, locations };
  return everydayQuote({range: 'everyday', product: {id: product}, everyday, orderOptions: [{size, quantity: 1}], totalQuantity: 1}, prices).unitCents / 100;
}

// Exercise the supported print methods on each garment using checkout's own rules.
for (const [id, {name}] of Object.entries(EVERYDAY_CATALOG)) {
  const context = {page: editor.page, product: name.replace('Everyday ', '')};
  const rates = reply('Print prices', context);
  assert.ok(rates.includes(name), rates);
  for (const [method, label] of Object.entries(EVERYDAY_PRINT_METHODS)) {
    const front = quote(id, method, ['front']);
    const both = quote(id, method, ['front','back']);
    assert.ok(rates.includes(label + '  $' + front + ' → $' + both + '  (+$' + (both-front) + ')'), rates);
    assert.equal(quote(id, method, ['back']), front);
    assert.equal(quote(id, method, ['back'], '2XL'), front + 5);
    assert.equal(quote(id, method, ['front','left']), front + 5);
    assert.equal(quote(id, method, ['front','back','left','right']), both + 5);
    if (method === 'dtg') assert.throws(() => quote(id, method, ['left']), /front or back/);
    else {
      assert.equal(quote(id, method, ['right']), front);
      assert.equal(quote(id, method, ['left','right']), front + 5);
    }
    for (const size of ['S','M']) for (const side of EVERYDAY_VIEWS) {
      const {width,height} = everydayZone(id, size, side, method);
      assert.ok(reply('Print sizes', context).includes(width + ' × ' + height));
    }
  }
}
assert.match(reply('Print sizes'), /8.5 × 11.*10 × 12 on XS and S.*12 × 15 on M and up.*polo.*3 × 3/s);
assert.match(reply('Placement charges'), /back only.*both front and back adds \$10.*\$5 for DTF or DTG.*\$5 total.*2XL.*\$5/s);
assert.match(reply('Does a black Everyday Cotton tee cost more?', {}), /Standard transfer  \$15/);
assert.match(reply('Why did the price jump when I added my image?'), /Black costs the same.*same spot.*✓.*Layers/s);
assert.match(reply('Does replacing the image cost extra?'), /nothing extra/);
assert.match(reply('Do I pay per layer?'), /pay by placement/);
assert.match(reply('Does adding text cost extra?'), /nothing extra/);
assert.match(reply('Do you charge more for black?'), /Black costs the same/);
assert.match(reply('How much is DTF?', {}), /Everyday Cotton.*\$25.*gang sheets.*\$10/s);
assert.match(reply('What is the largest print size for Everyday Cotton DTF?', {}), /12 × 15/);
assert.match(reply('How do I put my logo on the back?'), /Upload Artwork/);
assert.match(reply('How much for a back only DTF tee?', {}), /DTF  \$25 → \$30/);
assert.match(reply('Can I print DTG on just one sleeve?', {}), /front and back only.*sleeves alone.*DTF/s);
assert.match(reply('How much for a Standard transfer?', {}), /\$15 → \$25/);
assert.match(reply('What about DTF?', {}, [{role:'user',content:'What is Everyday Cotton?'}]), /DTF  \$25/);
assert.match(reply('How much for DTF sheets?'), /12 × 16.*\$10/);
assert.match(reply('How much is DTF?', {page: '/transfers.html'}), /gang sheets/);
assert.match(reply('How much is full-graphic sublimation?'), /set is \$25/);
assert.match(reply('How do I measure for full-graphic transfers?'), /Torso width/);
for (const q of ['How long is shipping?', 'Can I return my DTF shirt?', 'How do I remove the background?', 'How much is a Premium Performance shirt?']) {
  assert.equal(reply(q), null, q);
}

async function ask(message) {
  let result;
  await handler({method:'POST',body:{message,context:editor}}, {
    status(code) { assert.equal(code, 200); return {json(body) {result = body;}}; }
  });
  return result;
}
const keys = ['AI_GATEWAY_API_KEY','VERCEL_OIDC_TOKEN','OPENAI_API_KEY'];
const saved = keys.map(k => process.env[k]), realFetch = globalThis.fetch;
try {
  for (const key of keys) delete process.env[key];
  const questions = ['Print prices','Print sizes','Placement charges','How much is DTF?', 'How much for DTF sheets?'];
  for (const q of questions) assert.equal((await ask(q)).answer, reply(q));
  process.env.AI_GATEWAY_API_KEY = 'mock';
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.ok(JSON.parse(options.body).instructions.includes(EVERYDAY_KNOWLEDGE));
    return Response.json({output_text:'Test answer'});
  };
  for (const q of questions) assert.equal((await ask(q)).answer, reply(q));
  assert.equal(calls, 0);
  assert.equal((await ask('Can you suggest a layout?')).answer, 'Test answer');
  globalThis.fetch = async () => Response.json({output_text:''});
  assert.equal((await ask('How long is shipping?')).fallback, true);
} finally {
  globalThis.fetch = realFetch;
  keys.forEach((key,i) => { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i]; });
}
console.log('PASS Everyday help matches checkout, print areas, product routing, AI instructions and backup answers.');
