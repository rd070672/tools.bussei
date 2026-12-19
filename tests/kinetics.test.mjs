import test from 'node:test'
import assert from 'node:assert/strict'
import {kinetics} from '../.vitepress/theme/tools/kinetics.mjs'
test('Kissinger temperature in K and degrees C',()=>{
 for(const celsius of [true,false]){
  const data=[601,623,630,655].map(t=>[t*t*Math.exp(23-180000/8.314462618/t),t-(celsius?273.15:0)].join(',')).join('\n')
  const r=kinetics({data,celsius})
  assert.ok(Math.abs(r.rows[0][1]-180)<1e-7)
  assert.ok(r.rows[2][1]>.999999)
 }
})
test('JMAK recovers n and k and excludes endpoints',()=>{
 for(const percent of [true,false]){
  const data='time,X\n0,0\n'+[2,5,10,20].map(t=>[t,(1-Math.exp(-((.08*t)**1.8)))*(percent?100:1)].join(',')).join('\n')
  const r=kinetics({data,percent,iso:true})
  assert.equal(r.skipped,1)
  assert.ok(Math.abs(r.rows[0][1]-1.8)<1e-10)
  assert.ok(Math.abs(r.rows[1][1]-.08)<1e-10)
 }
 assert.throws(()=>kinetics({iso:true,data:'0,.1\n2,.2\n3,.3'}))
 assert.throws(()=>kinetics({iso:true,data:'1,.2\n2,.5\n3,50'}))
 assert.throws(()=>kinetics({data:'1,100\n2,100\n3,100'}))
})
