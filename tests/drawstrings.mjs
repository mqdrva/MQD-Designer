import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {drawstringChoices,drawstringColor,paintDrawstrings} from '../v20/drawstrings.js';

const known = new Map([
 ['fleece-hoodie',['MQD_Hoodie_Drawstrings']],
 ['hooded-long-sleeve',['MQD_Hooded_Long_Drawstrings']],
 ['lightweight-jacket',['MQD_Jacket_Cords']],
 ['shorts',['Shorts_Left_Cord','Shorts_Right_Cord']],
 ['sweat-pants',['Sweat_Pants_Left_Cord','Sweat_Pants_Right_Cord']]
]);
const catalog=JSON.parse(fs.readFileSync(new URL('./frozen-products.json',import.meta.url)));
const black='#000000',white='#FFFFFF';
for(const {id} of catalog){
 const targets=known.get(id)||[];
 const expected=id==='lightweight-jacket'?[black]:targets.length?[white,black]:[];
 assert.deepEqual(drawstringChoices(id),expected,id);
 const root=new T.Group();
 const names=[...new Set([...known.values()].flat()),'Front','Hood','Shorts_Left_Tip','Sweat_Pants_Right_Eyelet','MQD_Jacket_Hardware'];
 for(const name of names){
  const part=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({color:0xff0055}));
  part.name=name;root.add(part);
 }
 for(const raw of [undefined,black,white,'#DD1616','red','',null,{},0]){
  const actual=expected.includes(raw)?raw:expected[0];
  assert.equal(drawstringColor(id,raw),actual);
  paintDrawstrings(id,root,raw);
  for(const part of root.children){
   assert.equal('#'+part.material.color.getHexString().toUpperCase(),targets.includes(part.name)?actual:'#FF0055',id+' '+part.name);
  }
 }
}
for(const file of ['editor','shop-editor']){
 const code=fs.readFileSync(new URL('../v20/'+file+'.js',import.meta.url),'utf8');
 assert(code.includes('renderDrawstrings(product.id,stateFor,snapshot,()=>garment)'));
 assert(code.includes('paintDrawstrings(product.id,garment,stateFor().drawstringColor)'));
}
console.log('PASS black-only jacket, four two-color drawstrings, imported values, hardware and unaffected garments in both editors.');
