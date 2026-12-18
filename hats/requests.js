import {approvedFiles} from '../v20/studio/owner.js';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.0/+esm';
import {requireAdminMfa} from '/v20/admin-security.js?v=1';
import {formatMoney,hatQuote,projectKey,quoteToken,supabaseUrl} from './quote-api.js';

const byId = id => document.getElementById(id);
const app = createClient(supabaseUrl,projectKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const status = byId('owner-status');
const list = byId('request-list');
const form = byId('approve-quote');
const detailPanel = byId('request-detail');
const reload = byId('reload-requests');
const approvalStatus = byId('approval-status');
const dateFormat = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'America/New_York'});
let activeQuote;
let detailRevision = 0;

async function ownerRequest(action,{id,form} = {}) {
  const {data,error} = await app.auth.getSession();
  if (error || !data.session) throw new Error('Sign in to Owner Orders, then return here and load requests.');
  await requireAdminMfa(app);
  const {data:{session}} = await app.auth.getSession();
  if (!session) throw new Error('Sign in to Owner Orders again.');
  return hatQuote(action,{id,form,token:session.access_token});
}

function describe(design) {
  const style = design.style === 'richardson' ? 'Richardson 112' : 'Standard hat';
  const finish = design.finish === 'patch' ?
    (design.patchShape === 'rectangle' ? 'rectangle patch' : 'logo-shaped patch') + ', ' +
    (design.patchPrint === 'raised' ? 'raised print' : 'flat print') + ', ' + design.patchBackground + ' backing' :
    design.finish === 'puff' ? '3D puff embroidery' : design.finish === 'dtf' ? 'DTF transfer' : 'flat embroidery';
  return design.quantity + ' × ' + style + ' · ' + design.color + ' · ' + finish;
}

function displayEstimate(quote) {
  const {estimate, machineDesign} = quote.request;
  const estimateLine = byId('detail-estimate');
  estimateLine.hidden = !estimate;
  if (estimate) {
    const total = estimate.total[0] === estimate.total[1] ? formatMoney(estimate.total[0]) :
      estimate.total.map(formatMoney).join('–');
    estimateLine.textContent = 'Customer estimate ' + total + ' before tax and shipping. Digitizing estimate ' + formatMoney(estimate.digitizing) + '.';
  }
  const helper = byId('subtotal-helper');
  helper.hidden = !Number.isSafeInteger(quote.suggestedSubtotal);
  if (helper.hidden) return;
  byId('subtotal-note').textContent = machineDesign ?
    machineDesign.format + ' file · ' + machineDesign.stitches.toLocaleString('en-US') + ' stitches. Verify the artwork and finish before applying.' :
    'Subtotal for the selected finish and quantity.';
  byId('apply-subtotal').textContent = 'Use ' + formatMoney(quote.suggestedSubtotal) + ' subtotal';
}

async function openRequest(id) {
  const revision = ++detailRevision;
  detailPanel.hidden = true;
  try {
    const quote = await ownerRequest('owner-detail',{id});
    if (revision !== detailRevision) return;
    activeQuote = quote;
    const details = describe(quote.request);
    byId('detail-title').textContent = quote.reference;
    byId('detail-customer').textContent = quote.name + ' · ' + quote.email;
    const dimensions = quote.request.dimensions;
    const size = dimensions ? dimensions.width.toFixed(2) + '″ × ' + dimensions.height.toFixed(2) + '″' : quote.request.size + '%';
    byId('detail-request').textContent = details + ' · Logo ' + size + ' · ZIP ' + quote.request.postalCode;
    byId('detail-notes').textContent = quote.request.notes;
    byId('detail-status').textContent = quote.status + (quote.paidAt ? ' · ' + formatMoney(quote.approved.cents) : '');
    const submitted = byId('submitted-proof');
    submitted.hidden = !quote.previewUrl;
    if (quote.previewUrl) submitted.src = quote.previewUrl;
    else submitted.removeAttribute('src');
    displayEstimate(quote);
    const address = quote.shipping?.address;
    byId('detail-shipping').hidden = !address;
    byId('detail-shipping').textContent = address ?
      [quote.shipping.name,address.line1,address.line2,address.city,address.state,address.postal_code].filter(Boolean).join(', ') : '';
    for (const [element,url] of [['download-logo',quote.artworkUrl],['download-machine',quote.machineUrl],['current-proof',quote.proofUrl]]) {
      const link = byId(element);
      link.hidden = !url;
      if (url) link.href = url;
      else link.removeAttribute('href');
    }
    byId('studioOwnerPrint')?.remove()
    if(quote.request.studio && quote.paidAt){
      const print=document.createElement('button')
      print.id='studioOwnerPrint';print.type='button';print.textContent='Download approved DTF print'
      print.onclick=async()=>{
        try{
          const order={id:quote.id,design_json:{studio:quote.request.studio}}
          const [entry]=await approvedFiles(order,()=>ownerRequest('owner-print',{id:quote.id}),async url=>(await fetch(url)).blob(),'front')
          const a=document.createElement('a');a.href=URL.createObjectURL(entry.data);a.download=quote.reference+'-approved.png';a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),30000)
        }catch(e){status.textContent=e.message}
      }
      byId('download-logo').after(print)
    }
    form.reset();
    form.elements.summary.value = quote.approved?.summary ?? details;
    form.elements.total.value = quote.approved ? (quote.approved.cents / 100).toFixed(2) : '';
    form.elements.notes.value = quote.approved?.notes ?? '';
    form.hidden = Boolean(quote.paidAt);
    approvalStatus.textContent = '';
    detailPanel.hidden = false;
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message;
  }
}

async function loadRequests() {
  reload.disabled = true;
  status.textContent = 'Loading requests…';
  try {
    const {requests} = await ownerRequest('owner-list');
    list.replaceChildren();
    for (const row of requests) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = row.reference + ' · ' + row.name + ' · ' + row.status + ' · ' + dateFormat.format(new Date(row.submittedAt));
      button.addEventListener('click',()=>openRequest(row.id));
      item.append(button);
      list.append(item);
    }
    status.textContent = requests.length ? '' : 'No hat requests yet.';
    if (activeQuote || quoteToken()) await openRequest(activeQuote?.id || quoteToken());
  } catch (error) {
    list.replaceChildren();
    detailPanel.hidden = true;
    status.textContent = error.message;
  } finally {
    reload.disabled = false;
  }
}

reload.addEventListener('click',loadRequests);
byId('apply-subtotal').addEventListener('click',()=>{
  if (Number.isSafeInteger(activeQuote?.suggestedSubtotal)) {
    form.elements.total.value = (activeQuote.suggestedSubtotal / 100).toFixed(2);
    form.elements.total.focus();
  }
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const quote = activeQuote;
  if (!quote || !window.confirm('Email the customer this approved quote for ' + form.elements.total.value + ' USD?')) return;
  const data = new FormData(form);
  data.set('revision',String(quote.revision));
  if (!form.elements.proof.files.length) data.delete('proof');
  button.disabled = true;
  approvalStatus.textContent = 'Saving and sending payment link…';
  try {
    await ownerRequest('owner-approve',{id:quote.id,form:data});
    await loadRequests();
    if (activeQuote?.id === quote.id) approvalStatus.textContent = 'Payment link emailed.';
  } catch (error) {
    approvalStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

loadRequests();
