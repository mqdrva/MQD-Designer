import assert from 'node:assert/strict'
import {scaleDtf,moveDtf,frameDtf,printWindow} from '../v20/dtf-placement.js'
import {transferLayout} from '../supabase/functions/_shared/mqd-transfers.js'
const source={x:2,y:4,width:8,height:8}
const fill=frameDtf(source,true)
assert.deepEqual(fill,{x:-2,y:0,width:16,height:16})
assert.deepEqual(frameDtf(fill,false),{x:0,y:2,width:12,height:12})
assert.deepEqual(printWindow(fill),{x:0,y:0,width:12,height:16,crop:{left:.125,right:.125,top:0,bottom:0}})
const big=scaleDtf(source,20)
assert.deepEqual(big,{x:-4,y:-2,width:20,height:20})
const corner=scaleDtf(source,22,1,1)
assert.deepEqual(corner,{x:2,y:4,width:22,height:22})
const panned=moveDtf({...big},-6,-3)
const clipped=printWindow(panned)
const exact=(x,y)=>assert(Math.abs(x-y)<1e-8)
for(const [edge,amount] of Object.entries({left:.3,right:.1,top:.15,bottom:.05}))exact(clipped.crop[edge],amount)
for(const ratio of [.03,.25,1,2,8,32])for(const zoom of [1,8,12,19,46,95,256])for(const x of [-150,-4,0,9,51])for(const y of [-44,0,8,50]){
  for(const crop of [undefined,{left:.95,right:0,top:.23,bottom:.5},{left:.1,right:.2,top:0,bottom:.1}]){
    const full={...scaleDtf({...source,height:8*ratio,crop},zoom),crop}
    moveDtf(full,x,y)
    const layer=printWindow(full)
    const p=transferLayout({sku:'dtf-sheet',heightInches:16,sheets:[{layers:[layer]}]}).sheets[0].layers[0]
    const l=crop?.left||0,r=crop?.right||0,t=crop?.top||0,b=crop?.bottom||0
    exact((p.crop?.left||0),l+(p.x-full.x)*(1-l-r)/full.width)
    exact((p.crop?.top||0),t+(p.y-full.y)*(1-t-b)/full.height)
    exact((p.crop?.right||0),r+(full.x+full.width-p.x-p.width)*(1-l-r)/full.width)
    exact((p.crop?.bottom||0),b+(full.y+full.height-p.y-p.height)*(1-t-b)/full.height)
  }
}
console.log('PASS 2,520 combinations of dimensions, crop, scale and movement on 12 × 16 in sheets')
