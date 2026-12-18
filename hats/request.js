import {captureHatPreview, hatRequestDesign} from './visual.js?v=fitted-cap-2';
import {hatQuote} from './quote-api.js';

const form = document.getElementById('hat-request');
const status = document.getElementById('request-status');
const submit = form.querySelector('button');
let previousRequest;

form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (submit.disabled) return;
  try {
    const {artwork,machine,design} = hatRequestDesign();
    const data = new FormData(form);
    const designJson = JSON.stringify(design);
    const signature = JSON.stringify([Array.from(data.entries()),designJson]);
    submit.disabled = true;
    status.textContent = 'Sending your request…';
    if (previousRequest?.signature !== signature || previousRequest.artwork !== artwork || previousRequest.machine !== machine) {
      previousRequest = {signature,artwork,machine,id:crypto.randomUUID(),preview:await captureHatPreview()};
    }
    data.set('id',previousRequest.id);
    data.set('design',designJson);
    data.set('artwork',artwork);
    if (machine) data.set('machine',machine);
    if (previousRequest.preview) data.set('preview',previousRequest.preview,'hat-preview.jpg');
    const {reference} = await hatQuote('submit',{form:data});
    status.textContent = 'Request received. Your reference is ' + reference + '. We’ll follow up by email.';
    form.reset();
    previousRequest = undefined;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});
