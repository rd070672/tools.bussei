import test from 'node:test'
import assert from 'node:assert/strict'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {studies} from '../.vitepress/theme/tools/coupling/models.mjs'
import {oscillation} from '../.vitepress/theme/tools/coupling/vibration/analysis.mjs'
import {domain} from '../.vitepress/theme/tools/coupling/alloy/phase.mjs'
import {defaults as alloy} from '../.vitepress/theme/tools/coupling/alloy/settings.mjs'
import {measured} from '../.vitepress/theme/tools/coupling/front/labels.mjs'
import {law} from '../.vitepress/theme/tools/coupling/fracture/crack.mjs'
import {resolved} from '../.vitepress/theme/tools/coupling/fracture/elastic.mjs'
import {savedSteps,loading} from '../.vitepress/theme/tools/coupling/transform/transform.mjs'
import {defaults as phase} from '../.vitepress/theme/tools/coupling/transform/settings.mjs'
import {crossing} from '../.vitepress/theme/tools/coupling/domains/solve.mjs'

test('All eight overview titles agree with the calculators',()=>{
 assert.equal(models.length,8)
 for(const m of models)assert.equal(m.title,studies[m.id].title,m.id)
})
test('DFT–MD: finite observation window, Hann amplitude and crossing periods',()=>{
 const trajectory=n=>Array.from({length:n},(_,i)=>({stats:{time:i,q:.06*Math.sin(2*Math.PI*i/50)}}))
 const short=oscillation(trajectory(10),1)
 assert.equal(short.x.length,0)
 const spectrum=oscillation(trajectory(500),1)
 assert.equal(spectrum.x[spectrum.selected],20)
 assert.ok(Math.abs(spectrum.y[spectrum.selected]-.06)<1e-5)
 assert.ok(spectrum.periods.length>=8&&spectrum.periods.every(t=>Math.abs(t-50)<1e-9))
})
test('DFT–PF: no spurious box-size wavelength for a uniform concentration',()=>{
 const p={...alloy(),n:32,length:48}
 const f=domain(p),c=new Float64Array(32*32).fill(.5)
 assert.equal(f.spectrum(c).wavelength,0)
 const wave=f.spectrum(c.map((v,i)=>v+.05*Math.sin(2*Math.PI*4*i/32)))
 assert.equal(wave.wavelength,12)
 assert.equal(wave.x[wave.selected],1/12)
})
test('DFT–FEM: {111}<110> resolved shear and hydrostatic in-plane rotation',()=>{
 const {rss,plane}=resolved([1,0,0],0)
 assert.ok(Math.abs(rss-1/Math.sqrt(6))<1e-12)
 assert.equal(plane,1/3)
 assert.ok(Math.abs(resolved([1,1,0],.3).rss-1/Math.sqrt(6))<1e-12)
})
test('MD–PF: missing measurements are distinct from a stationary front',()=>{
 const stats={index:0,speed:0,raw:0,scatter:0}
 assert.equal(measured(stats,'speed',6),null)
 stats.index=1
 assert.equal(measured(stats,'speed',6),0)
 assert.equal(measured(stats,'scatter',6),null)
 stats.index=3
 assert.equal(measured(stats,'scatter',6),0)
 assert.equal(measured(stats,'scatter',1),null)
})
test('MD–FEM: compression restores contact without losing irreversible work',()=>{
 const table=[{delta:0,traction:0,work:0},{delta:1,traction:2,work:.1},{delta:2,traction:0,work:.2}]
 for(const peak of [.15,.2]){
  const zero=law(table,0,peak)
  assert.ok(zero.W>0)
  assert.ok(Math.abs(law(table,-1e-8,peak).W-zero.W)<1e-10)
  const x=-.03,d=1e-6
  const derivative=(law(table,x+d,peak).W-law(table,x-d,peak).W)/(2*d)
  assert.ok(Math.abs(derivative-law(table,x,peak).T)<1e-9)
 }
})
test('PF–FEM: downsampling retains the actual maximum applied strain',()=>{
 for(const path of ['unload','reverse']){
  const p={...phase(),steps:600,n:256,turn:55,path}
  const s=savedSteps(p)
  assert.ok(s.includes(330))
  assert.equal(loading(p,330).load,p.load)
  assert.equal(s.at(-1),600)
  assert.equal(s.length,new Set(s).size)
 }
})
test('PF–LLG: touching zero or starting demagnetized is not a reversal',()=>{
 const branch=y=>y.map((projection,i)=>({projection,field:100-50*i}))
 assert.equal(crossing(branch([0,.3,.8])),null)
 assert.equal(crossing(branch([.5,0,.2])),null)
 assert.equal(crossing(branch([.5,0,-.1])),50)
 assert.equal(crossing(branch([.1,-.1])),75)
})
