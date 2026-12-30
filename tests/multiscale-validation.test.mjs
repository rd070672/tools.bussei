import test from 'node:test'
import assert from 'node:assert/strict'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {catalog as studies} from '../.vitepress/theme/tools/coupling/models.mjs'
import {oscillation} from '../.vitepress/theme/tools/coupling/vibration/analysis.mjs'
import {domain} from '../.vitepress/theme/tools/coupling/alloy/phase.mjs'
import {defaults as alloy} from '../.vitepress/theme/tools/coupling/alloy/settings.mjs'
import {measured} from '../.vitepress/theme/tools/coupling/front/labels.mjs'
import {law} from '../.vitepress/theme/tools/coupling/fracture/crack.mjs'
import {resolved} from '../.vitepress/theme/tools/coupling/fracture/elastic.mjs'
import {savedSteps,loading} from '../.vitepress/theme/tools/coupling/transform/transform.mjs'
import {defaults as phase} from '../.vitepress/theme/tools/coupling/transform/settings.mjs'
import {crossing} from '../.vitepress/theme/tools/coupling/domains/solve.mjs'

test('All eleven overview titles agree with the calculators',()=>{
 assert.equal(models.length,11)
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

import {config} from '../.vitepress/theme/tools/coupling/fracture/cells.mjs'
import {defaults} from '../.vitepress/theme/tools/coupling/fracture/settings.mjs'
import {initial,run,geometry,correction} from '../.vitepress/theme/tools/coupling/vibration/hop.mjs'
import {transform} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {readFileSync} from 'node:fs'
import {engine} from '../.vitepress/theme/tools/nep/nep.mjs'

test('Si and Ge fractional sites remain fixed under affine strain',()=>{
 for(const material of ['Si','Ge']){
  const p={...defaults('dft'),material}
  const {A,sites}=config(p,[.02,-.01,.03,.04]).structure
  assert.deepEqual(sites[0][1],[.125,.125,.125])
  const a=transform(A,sites[0][1])
  for(const [i,v] of [1.06,1.03,1.03].entries())assert.ok(Math.abs(a[i]-.125*v)<1e-12)
 }
})
test('The vacancy endpoints differ by a nearest-neighbor vector for both FCC cells',()=>{
 for(const size of [3,7]){
  const {A,sites}=geometry({size},1)
  assert.equal(sites.length,size)
  assert.deepEqual(transform(A,sites[0][1]),[.5,.5,0])
 }
})
const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')
test('Al single vacancy: guided exchange, free trajectory, work and force consistency',async()=>{
 for(const spring of [14,0]){
  const p={...initial(),spring}
  let last
  for await(const {row,path} of run(p,{read})){
   if(path){
    const h=path[1].q
    assert.ok(path.every(v=>v.cached&&v.res<1e-5))
    assert.ok(path[p.parts].energy>0)
    const knots=path.map(v=>({energy:v.energy-v.base,force:v.force-v.f}))
    for(const x of [-.05,.2,.8,1.44,2.96]){
     const energy=t=>correction(knots,t,h).energy
     assert.ok(Math.abs((energy(x-1e-6)-energy(x+1e-6))/2e-6-correction(knots,x,h).force)<1e-7)
    }
   }
   if(row){
    last=row.stats
    assert.ok(Math.abs(last.drift)<.01)
   }
  }
  assert.equal(last.next,spring?1:0)
  assert.equal(last.old,spring?0:1)
  if(!spring)assert.equal(last.work,0)
 }
})
test('NEP89 path correction produces finite MD forces and trajectory',async()=>{
 const bytes=path=>Uint8Array.from(readFileSync(path)).buffer
 const nep=engine(new WebAssembly.Module(bytes('.vitepress/theme/tools/nep/nep.wasm')),new Float64Array(bytes('src/public/tools/nep89-5.bin')))
 let last
 for await(const {row} of run({...initial(),method:'nep',steps:100,spring:0},{nep}))if(row)last=row.stats
 assert.equal(last.step,100)
 assert.ok(Number.isFinite(last.correction)&&Number.isFinite(last.raw))
})
