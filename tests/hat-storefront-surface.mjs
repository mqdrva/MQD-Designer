import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {truckerFinish} from '../hats/trucker-finish.js';
import {richardsonColors} from '../hats/richardson-112.js';
import {hatCloth} from '../v20/hat-finish.js';

const group=new T.Group();
for(const key of ['Front_Panel','Top_of_Bill','Trim','Rest','Lining','Sweatband','Binding','Underside']){
 const m=new T.Mesh(new T.BufferGeometry(),hatCloth(new T.MeshStandardMaterial()));
 m.name='Hat_'+key;group.add(m);
}
const part=key=>group.getObjectByName('Hat_'+key);
part('Trim').material.color=part('Front_Panel').material.color;
const apply=truckerFinish(new Map([['Front Panel',part('Front_Panel')],['Top of Bill',part('Top_of_Bill')]]));
const strap=group.getObjectByName('Richardson_Adjuster');
assert(!strap.visible);
const color=key=>'#'+part(key).material.color.getHexString();
const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <color_fragment>',uniforms:{}};
part('Rest').material.onBeforeCompile(shader);
assert(shader.fragmentShader.includes('hatThread')&&shader.fragmentShader.includes('uTrucker'));
assert.equal(strap.children.length,6);
assert.equal(strap.children[1].geometry.parameters.shapes.holes.length,7);
for(const m of strap.children){
 const p=m.geometry.attributes.position;
 assert(p.array.every(Number.isFinite));
 m.geometry.computeBoundingBox();
 const box=m.geometry.boundingBox;
 assert(box.max.z<-.84&&box.min.y>-.29&&box.max.y<-.20);
}
for(const selection of richardsonColors){
 apply(selection.front,selection);
 assert.equal(shader.uniforms.uTrucker.value,1);assert(strap.visible);
 assert.equal(shader.uniforms.uHeather.value,Number(selection.heather));
 assert.equal(color('Rest'),selection.back);
 for(const key of ['Front_Panel','Top_of_Bill','Binding','Underside','Trim'])assert.equal(color(key),selection.front);
 assert.equal('#'+strap.children[0].material.color.getHexString(),selection.back);
}
apply('#203051',null);
assert(!strap.visible);assert.equal(shader.uniforms.uTrucker.value,0);assert.equal(color('Rest'),'#203051');
const text=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert(text('hats/visual-hat.js').includes('finishHat(source, THREE)'));
assert(text('hats/index.html').includes('href="/index.html?product=hat"'));
assert(text('v20/garment-mapping-source.js').includes('finishHat(source,THREE)'));
assert(text('hats/index.html').includes('id="mqd-logo" src="/assets/brand-logo.png"'));
assert(text('hats/visual.js').includes("const logo = $('mqd-logo')"));
assert(!text('hats/visual.js').includes('NORTHSTAR'));
for(const filename of ['index.html','team-3d.html','shop-3d.html','hats/index.html']){
 assert.doesNotMatch(text(filename),/Opposite angle|Before and After|Low angle|Rotate-hat\.html/);
}
console.log('PASS both hat paths, Richardson snapback, 12 colorways, heather, return to standard and review control isolation.');
