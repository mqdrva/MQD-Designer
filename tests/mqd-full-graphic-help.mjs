import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import handler from '../api/mqd-help.js';
import { ALL_OVER_PRODUCTION, TRANSFERS } from '../supabase/functions/_shared/mqd-transfers.js';
import {
  BUY_TRANSFERS_URL,
  FULL_GRAPHIC_URL,
  MEASUREMENT_QUESTION,
  TRANSFER_KNOWLEDGE,
  transferHelpAnswer
} from '../v20/help-transfer-answers.js';

const catalog = await readFile(new URL('../transfers.html', import.meta.url), 'utf8');
assert.match(catalog, /help-chat\.js\?v=/);
assert.match(catalog, /id="torsoWidth".*id="shirtHeight".*id="sleeveSpan"/s);

const active = { page: '/transfers.html', product: 'sublimation-all-over' };
const measuring = transferHelpAnswer(MEASUREMENT_QUESTION);
assert.match(measuring, /lay the shirt flat.*without stretching.*in inches/i);
assert.match(measuring, /torso width:.*under the sleeves.*flat width once/i);
assert.match(measuring, /shirt height:.*top of the collar.*bottom hem/i);
assert.match(measuring, /sleeve span:.*outside edge of the left sleeve.*outside edge of the right sleeve/i);
assert.ok(measuring.endsWith(FULL_GRAPHIC_URL));
assert.equal(transferHelpAnswer('How do I measure?', active), measuring);
assert.equal(transferHelpAnswer('How do I measure?', {}, [{role:'user',content:'Can I order all-over sublimation?'}]), measuring);

const ordering = transferHelpAnswer('Can I order the all-over sublimation set?');
assert.match(ordering, /Design a front-and-back set.*Front and Back tabs.*Add to cart.*Secure checkout/);
assert.ok(ordering.includes('$' + TRANSFERS['sublimation-all-over'].cents / 100));
assert.ok(ordering.endsWith(FULL_GRAPHIC_URL));
assert.match(transferHelpAnswer('Can I buy the full graphic?', active), /choose Design a front-and-back set/);
assert.match(transferHelpAnswer('What is the price?', active), /\$25/);
assert.match(transferHelpAnswer('What is the biggest size?', active), /49 inches sleeve to sleeve and 35 inches tall/);
assert.match(transferHelpAnswer('How much bleed should I add?', active), /½ inch of extra artwork on every edge.*actual shirt measurements/);

const {maxWidth,maxHeight,bleed}=ALL_OVER_PRODUCTION;
assert.equal(bleed,.5);
assert.ok(TRANSFER_KNOWLEDGE.includes(maxWidth + ' × ' + maxHeight + ' inches'));
assert.ok(TRANSFER_KNOWLEDGE.includes((maxWidth - bleed * 2) + ' inches sleeve to sleeve and ' + (maxHeight - bleed * 2) + ' inches tall'));
assert.match(transferHelpAnswer('Can I get the front and back in square sublimation?',active), /15 × 15 inches and \$10 each.*two separate transfers/);
assert.match(transferHelpAnswer('How much are DTF sheets?',active), /12 × 16 inches and \$10 each.*\$25 for every group of three/);
assert.match(transferHelpAnswer('What transfers can I order?'), /DTF gang sheets.*sublimation squares.*full-graphic front-and-back/);
assert.ok(transferHelpAnswer('What transfers can I order?').endsWith(BUY_TRANSFERS_URL));
assert.equal(transferHelpAnswer('Do you sell full-graphic sublimation shirts?',active),null);
assert.equal(transferHelpAnswer('How long is shipping?',active),null);
assert.equal(transferHelpAnswer('Can I cancel my full-graphic transfer order?',active),null);

async function ask(message, context = {}, history = [], stringBody = false) {
  let result;
  const res = { status(code) { return { json(body) { result = {code, ...body}; } }; } };
  const body = {message,context,history};
  await handler({method:'POST',body:stringBody ? JSON.stringify(body) : body},res);
  return result;
}

const envKeys=['AI_GATEWAY_API_KEY','VERCEL_OIDC_TOKEN','OPENAI_API_KEY'];
const saved=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
const realFetch=globalThis.fetch;
try {
  for(const key of envKeys)delete process.env[key];
  globalThis.fetch=async()=>{throw new Error('A direct transfer answer should never call the provider');};
  assert.deepEqual(await ask(MEASUREMENT_QUESTION,active),{code:200,answer:measuring});
  assert.equal((await ask('Can I order all-over sublimation?',active,[],true)).answer,ordering);
  assert.match((await ask('Can I cancel my full-graphic transfer order?',active)).answer,/cancellation requests/);
  assert.equal((await ask('How long is shipping?',active)).fallback,true);

  process.env.AI_GATEWAY_API_KEY='mock-token';
  let request;
  globalThis.fetch=async(url,options)=>{
    request={url,body:JSON.parse(options.body)};
    return new Response(JSON.stringify({output_text:'Guide response'}));
  };
  assert.equal((await ask('Can you explain the details for my project?')).answer,'Guide response');
  assert.match(request.body.instructions,/full-graphic front-and-back.*can be ordered/s);
  assert.match(request.body.instructions,/Torso width:.*Shirt height:.*Sleeve span:/s);
  assert.equal(request.body.store,false);
  assert.match(request.url,/ai-gateway/);

  globalThis.fetch=async()=>new Response(JSON.stringify({output_text:''}));
  const backup=await ask('How long is shipping?');
  assert.equal(backup.fallback,true);
  assert.match(backup.answer,/2–3 weeks/);
  assert.equal((await ask('How do I measure?',active)).answer,measuring);
} finally {
  globalThis.fetch=realFetch;
  for(const [key,value] of Object.entries(saved)){
    if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
}
console.log('PASS full-graphic transfer knowledge, deterministic answers, contextual follow-ups, and provider fallback.');
