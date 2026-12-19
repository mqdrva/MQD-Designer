import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const editor = read('v20/editor.js');
const catalog = Array.from(editor.matchAll(/^\{id:'([^']+)',name:'.*?model:/gm), ([,id]) => ({ id, zones: ['Front'] }));
assert(catalog.length >= 12);

function selected(search) {
  const params = new URLSearchParams(search);
  const start = editor.indexOf('const initialProduct=');
  const end = editor.indexOf('const designs=', start);
  return vm.runInNewContext(editor.slice(start, end) + '\nproduct.id', { catalog, editorParams: params });
}

const pages = new Map(Array.from(read('v20/promotion-ui.js').matchAll(/'([\w-]+\.html)'\s*:\s*'([\w-]+)'/g), m => [m[1], m[2]]));
assert.equal(pages.size, 12);
pages.set('pressure-washing-hooded-shirts.html', 'hooded-long-sleeve');
pages.set('pressure-washing-long-sleeve-shirts.html', 'long-sleeve-tshirt');
for (const file of readdirSync(root).filter(path => path.endsWith('.html'))) {
  const matches = [...read(file).matchAll(/href="([^"]+)">Start designing(?: in 3D)?<\/a>/g)];
  if (pages.has(file)) assert(matches.length, file);
  for (const [,href] of matches) {
    const link = new URL(href, 'https://mymerchnow.app');
    assert.equal(link.origin + link.pathname, 'https://mymerchnow.app/index.html', file);
    if (pages.has(file)) assert.equal(selected(link.search), pages.get(file), file);
  }
}
assert.equal(selected(''), 'tshirt');
assert.equal(selected('?product=unknown'), 'tshirt');

// Exercise the actual startup and load event handlers with a controllable model loader.
function preview(search, visible, id = 'tshirt') {
  const window = new EventTarget();
  const nodes = {};
  const $ = key => nodes[key] ??= Object.assign(new EventTarget(), { dataset: {} });
  const env = vm.createContext({
    window, $, setTimeout, clearTimeout, CustomEvent,
    product: { id }, editorParams: new URLSearchParams(search),
    mobileDesignerMedia: new EventTarget(), previewPaneVisible: () => visible,
    loadGarment() {
      env.loads++;
      vm.runInContext("++garmentLoadVersion", env);
      window.dispatchEvent(new CustomEvent('mqd:garment-loading', { detail: { loadVersion: env.loads } }));
    },
    loads: 0
  });
  const handlers = editor.slice(editor.indexOf('let garmentLoadVersion=0'), editor.indexOf('// @mapping-begin loadGarment'));
  vm.runInContext(handlers + '\nloadVisibleProduct();', env);
  return { env, window, $, reveal() { visible = true; env.ensurePreview(); } };
}

const phone = preview('', false);
assert.equal(phone.env.loads, 0);
phone.reveal();
phone.reveal();
assert.equal(phone.env.loads, 1);
assert.match(phone.$('previewMessage').textContent, /Loading/);
function finish(state) {
  phone.window.dispatchEvent(new CustomEvent('mqd:garment-' + state, { detail: { loadVersion: phone.env.loads } }));
}
const failed = phone.env.waitForPreview();
finish('error');
assert.equal(await failed, false);
assert.equal(phone.$('retryPreview').hidden, false);
phone.$('retryPreview').dispatchEvent(new Event('click'));
assert.equal(phone.env.loads, 2);
const ready = phone.env.waitForPreview();
finish('ready');
assert.equal(await ready, true);
assert.equal(phone.$('webgl').dataset.previewReady, 'true');
assert.equal(phone.$('previewStatus').hidden, true);

for (const [search,visible,id] of [['?openCart=1',true,'tshirt'],['?openCart=1',false,'sweat-pants'],['?mqdCapture=1',false,'tshirt'],['',true,'tshirt']]) {
  const { env, window } = preview(search, visible, id);
  if (search.includes('openCart')) {
    assert.equal(env.loads, 0);
    window.dispatchEvent(new Event('mqd:cart-closed'));
  }
  assert.equal(env.loads, 1);
  window.dispatchEvent(new CustomEvent('mqd:garment-ready',{detail:{loadVersion:env.loads}}));
}
console.log('PASS designer links, product fallback, on-demand 3D, cart entry, retry, proof and sweatpants loading');

// A delayed gallery used to allow Previous to move the picker to page zero.
const galleryPage = read('design-gallery.html');
for (const id of ['previousPage','nextPage','showFront','showBack']) {
  assert.match(galleryPage, new RegExp('<button id="' + id + '"[^>]* disabled'));
}
const elements = new Map();
let focus;
function element() {
  return {
    dataset: {}, children: [],
    get firstElementChild() { return this.children[0]; },
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; },
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, scrollIntoView() {},
    focus() { focus = this; }
  };
}
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, element());
  return elements.get(id);
}
const gallery = read('v20/template-gallery.js').replace(/^import .*$/gm, '');
const designs = Array.from({ length: 9 }, (_,i) => ({
  name: 'Shirt ' + i, categories: ['Work'], previews: { Front: 'front.png', Back: 'back.png' }
}));
let calls = 0;
const environment = {
  URLSearchParams, location: { search: '' }, TEMPLATE_CATEGORIES: ['Work'],
  AbortController, setTimeout, clearTimeout,
  document: { getElementById, createElement: element },
  async templateRequest() {
    if (!calls++) throw new Error('Service unavailable');
    return { designs };
  }
};
getElementById('retryGallery').hidden = true;
await vm.runInNewContext(gallery.replace('void loadGallery();', 'loadGallery();'), environment);
assert.equal(getElementById('retryGallery').hidden, false);
await getElementById('retryGallery').onclick();
assert.equal(getElementById('retryGallery').hidden, true);
assert.equal(focus, getElementById('filters').firstElementChild);
assert.equal(getElementById('gallery').children.length, 8);
getElementById('previousPage').onclick();
assert.equal(getElementById('pageLabel').textContent, 'Page 1 of 2');
getElementById('nextPage').onclick();
assert.equal(getElementById('gallery').children.length, 1);
assert.equal(getElementById('nextPage').disabled, true);
console.log('PASS gallery loading controls, retry, focus and page bounds');
