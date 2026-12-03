import assert from 'node:assert/strict';
import {groupedTemplateFields} from '../v20/shopping-template-fields.js';
import {validateCartOptions} from '../v20/shopping-cart.js';
import {garmentPrice,blackFridayActive} from '../v20/promotion-pricing.js';
import {shippingCentsForQuantity} from '../v20/checkout-pricing.js';
const fields=[{layerId:'a',role:'logo',label:'Your logo',zone:'Front'},{layerId:'b',role:'logo',label:'Your logo',zone:'Back'},...['Front','Back'].map((zone,i)=>({layerId:'phone'+i,role:'text',label:'Phone',sampleText:'888',value:'888',zone})),{layerId:'different',role:'text',label:'Phone',sampleText:'999',value:'999',zone:'Sleeve'},...['Heating','Cooling'].map((value,i)=>({layerId:'service'+i,role:'text',label:'Service '+i,sampleText:value,value,zone:'Back'}))];
const groups=groupedTemplateFields(fields);assert.equal(groups.length,5);assert.equal(groups[0].length,2);assert.equal(groups[1].length,2);
fields[3].value='Different back phone';assert.equal(groupedTemplateFields(fields).length,6,'intentional edits must remain separate');
assert.deepEqual(validateCartOptions([{size:'M',quantity:'9'},{size:'L',quantity:1}],['M','L']),[{size:'M',quantity:9},{size:'L',quantity:1}]);
for(const quantity of [0,100,1.5,'oops'])assert.throws(()=>validateCartOptions([{size:'M',quantity}],['M']));
assert.throws(()=>validateCartOptions([{size:'M',quantity:1},{size:'M',quantity:2}],['M']));assert.throws(()=>validateCartOptions([{size:'6XL',quantity:1}],['M']));assert.throws(()=>validateCartOptions([],[]));
assert.equal(shippingCentsForQuantity(9),1000);assert.equal(shippingCentsForQuantity(10),1500);assert.equal(shippingCentsForQuantity(20),2000);
const now=Date.parse('2026-12-03T12:00:00-05:00');assert.equal(blackFridayActive(now),false);assert.equal(garmentPrice('tshirt',0,now),50);
console.log('PASS shared logo/phone slots, distinct service and edited fields, cart sizes/quantity validation, shipping boundaries, expired promotion.');
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../v20/editor.js',import.meta.url),'utf8');
const init=source.split('\n').find(line=>line.startsWith('function init3D()'));
let frames=[],renders=0,visible=true,moved=false;
const context=vm.createContext({renderer:null,scene:null,camera:null,controls:null,decalGroup:null,shoppingPreviewDirty:true,
 $:()=>({addEventListener(){}}),devicePixelRatio:1,mobileDesignerMode:()=>false,previewPaneVisible:()=>visible,resize3DViewport(){},addEventListener(){},requestAnimationFrame:f=>frames.push(f),
 THREE:{WebGLRenderer:class{setPixelRatio(){}render(){renders++;}},Scene:class{add(){}},PerspectiveCamera:class{},HemisphereLight:class{},DirectionalLight:class{position={set(){}}},Group:class{}},OrbitControls:class{update(){const result=moved;moved=false;return result;}}});
vm.runInContext(init+';init3D();',context);
for(let i=0;i<60;i++)frames.shift()();assert.equal(renders,1,'idle preview renders only its initial invalidation');
moved=true;frames.shift()();assert.equal(renders,2,'camera motion redraws');
visible=false;context.shoppingPreviewDirty=true;for(let i=0;i<60;i++)frames.shift()();assert.equal(renders,2,'hidden preview performs no renders');
visible=true;frames.shift()();assert.equal(renders,3,'returning to the preview redraws pending changes');
console.log('PASS actual 3D loop: 1 render across 61 idle frames (baseline 61), motion redraw, zero hidden renders, pending redraw on return.');
