import assert from 'node:assert/strict';
import { TRANSFERS, transferLayout, transferOrderPrices, transferCheckoutLine } from '../supabase/functions/_shared/mqd-transfers.js';
import { cartLineTotals, isTransfer } from '../v20/transfers-cart.js';
import { transferMeasurementsCsv } from '../v20/transfer-production-package.js';
const sku='dtf-roll-special';
assert.deepEqual(TRANSFERS[sku],{name:'DTF 10-foot special',inches:13,heightInches:120,cents:6000});
assert.equal(isTransfer(sku),true);
const sheet={layers:[{x:0,y:0,width:13,height:120}]};
const roll=transferLayout({sku,heightInches:120,sheets:[sheet]});
assert.equal(roll.inches,13);assert.equal(roll.heightInches,120);
for(const heightInches of [undefined,12,16,119,121])assert.throws(()=>transferLayout({sku,heightInches,sheets:[sheet]}));
assert.throws(()=>transferLayout({sku,heightInches:120,sheets:[{layers:[{x:0,y:0,width:13.01,height:120}]}]}));
assert.throws(()=>transferLayout({sku,heightInches:120,sheets:[{layers:[{x:0,y:119,width:1,height:2}]}]}));
assert.throws(()=>transferLayout({sku,heightInches:120,sheets:[sheet],studio:{}}));
const short=transferLayout({sku:'dtf-sheet',heightInches:16,sheets:Array(3).fill({layers:[{x:0,y:0,width:12,height:16}]})});
const make=(id,layout)=>({id,order_number:id,product_id:layout.sku,engine_calibration:'transfers-2d-v1',status:'submitted',design_json:{productionReady:true,transfers:layout}});
const orders=[make('a',short),make('b',roll),make('c',transferLayout({sku,heightInches:120,sheets:[sheet,sheet]}))];
const items=new Map(orders.map(o=>[o.id,{product_id:o.product_id,quantity:o.design_json.transfers.sheets.length,order_options:[],unit_price:.01}]));
const prices=transferOrderPrices(orders,items);
assert.deepEqual([...prices.values()].map(p=>p.cents),[2500,6000,12000]);
assert.equal(transferCheckoutLine(orders[1],prices.get('b')).price_data.unit_amount,6000);
assert.match(transferCheckoutLine(orders[1],prices.get('b')).price_data.product_data.name,/13 in × 10 ft • 1 roll/);
assert.deepEqual(cartLineTotals(orders.map(o=>({orderNumber:o.id,productId:o.product_id,totalQuantity:items.get(o.id).quantity,price:.01}))),[2500,6000,12000]);
assert.match(transferMeasurementsCsv(roll),/"13","120","0","0"/);
for(const invalid of [{...roll,heightInches:undefined},{...roll,heightInches:16},{...roll,inches:12}]){
 const bad=make('b',invalid); assert.throws(()=>transferOrderPrices([bad],items));
}
console.log('PASS 13 × 120 layout, server-priced $60 roll, quantities, mixed cart, price tampering, and production measurements.');
