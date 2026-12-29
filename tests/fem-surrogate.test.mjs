import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaults,divisions} from '../.vitepress/theme/tools/fem/model.mjs'
import {solve} from '../.vitepress/theme/tools/fem/solve.mjs'
import {compareElastic,predict,supportsFit} from '../.vitepress/theme/tools/fem/elastic-fit.mjs'

function load(n){
 const file=new URL('../.vitepress/theme/tools/fem/elastic-'+n+'.bin',import.meta.url)
 return new Float32Array(Uint8Array.from(readFileSync(file)).buffer)
}
test('弾性サロゲートは全分割数で独立条件の FEM 解を再現する',()=>{
 for(const n of divisions){
  const model=load(n)
  for(const [neck,nu,length] of [[30,.3,40],[12.7,.217,37.5],[46.3,.365,55.7],[60,.4,30],[60,.2,60]]){
   const p={...defaults(),n,neck,nu,length,young:72,thickness:3,strain:.08,steps:4}
   const fit=predict(p,model),ref=solve(p)
   const errors=compareElastic(fit,ref)
   for(const e of Object.values(errors))assert.ok(e<.1,JSON.stringify({n,neck,nu,length,errors}))
   assert.equal(fit.length,5)
   assert.equal(fit[0].metrics.load,0)
   assert.equal(fit[2].metrics.load,fit[4].metrics.load/2)
   for(const [k,v] of Object.entries(fit[2].values)){
    const target=ref[2].values[k]
    assert.equal(v.length,target.length)
    const diff=v.reduce((s,x,i)=>s+(x-target[i])**2,0)
    assert.ok(Math.sqrt(diff/target.reduce((s,x)=>s+x*x,0))<.005,k)
   }
   const {ux,uy}=fit.at(-1).values
   assert.equal(uy[0],0)
   for(let j=0;j<=n;j++){
    assert.equal(ux[j],0)
    assert.ok(Math.abs(ux[ux.length-1-j]-length*.0008)<1e-12)
   }
  }
 }
})

test('一様引張、適用範囲、データの不一致を確認する',()=>{
 const p={...defaults(),neck:0},model=load(p.n)
 const f=predict(p,model).at(-1)
 assert.ok(Math.abs(f.metrics.load-2000)<1e-7)
 for(const v of f.values.mises)assert.ok(Math.abs(v-100)<1e-7)
 for(const x of [defaults('plastic'),{...p,nu:.41},{...p,length:29},{...p,length:61}]){
  assert.equal(supportsFit(x),false)
  assert.throws(()=>predict(x,model))
 }
 assert.throws(()=>predict(p,load(8)))
 assert.throws(()=>predict(p,model.slice(1)))
})
