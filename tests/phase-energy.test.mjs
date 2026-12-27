import test from 'node:test'
import assert from 'node:assert/strict'
import {createModel,defaults,modes,inputs} from '../.vitepress/theme/tools/phase-models.mjs'
import {terms,activeCoefficients} from '../.vitepress/theme/tools/phase-energy.mjs'
import {simulation,parameters,solidInputs} from '../.vitepress/theme/tools/solidification.mjs'
import {readLegacy} from '../.vitepress/theme/tools/phase-legacy.mjs'
import {maps} from '../.vitepress/theme/tools/phase-display.mjs'

function compute(p,steps){
 if(p.mode==='solid'){
  const s=simulation(p)
  for(let t=0;t<steps;t++)s.tick()
  return s.frame()
 }
 const s=createModel(p)
 s.advance(steps)
 const f=s.frame()
 assert.equal(f.fields.length,maps(p).length)
 return f
}
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
for(const mode of Object.keys(modes))test(mode+' — terms drive the solver and unset fields are ignored',()=>{
 const p=mode==='solid'?{...parameters(),n:64}:{...defaults(mode),n:64}
 const off={...p}
 for(const [key] of terms(p))off[key]=key==='elastic'?'off':false
 assert.throws(()=>compute(off,1),/自由エネルギー/)
 const full={...p}
 if(p.elastic)full.elastic='fixed'
 const reference=compute(full,12)
 for(const [key] of terms(p)){
  const q={...full,[key]:off[key]},active=mode==='solid'?solidInputs(q):inputs(q)
  const result=compute(q,12)
  assert.notDeepEqual(result,reference,key)
  for(const field of activeCoefficients(full))if(field!==key&&!active.includes(field))q[field]=NaN
  assert.deepEqual(compute(q,12),result,key)
  compute({...off,[key]:full[key]},12)
 }
})
test('v1 positional links preserve presets, optional fields and elastic constraints',()=>{
 const n=value=>['n',String(value)],s=index=>['s',index]
 const alloy=readLegacy([s(1),n(9),n(12),n(.1),n(45),n(500),s(2),['c',0]])
 assert.equal(alloy.p.key,'SiAs')
 assert.equal(alloy.p.useMix,true)
 assert.equal(alloy.adaptive,false)
 const {p}=readLegacy([s(2),n(.4),n(.12),s(1),n(.65),s(2),n(.7),n(1),s(0),n(250),n(42)])
 assert.equal(p.well,'sixth')
 assert.equal(p.elastic,'periodic')
 assert.equal(p.strength,.7)
 assert.equal(p.useGradient,true)
 assert.throws(()=>readLegacy([s(3),n(5)]))
})
const oxide=(params,steps)=>compute({...defaults('oxidation'),...params},steps)
test('closed oxidation conserves oxygen, limits uptake and dissipates energy',()=>{
 const p={supply:'closed',oxygen:.24}
 const a=oxide(p,0),b=oxide(p,400)
 close(a.metrics.inventory,b.metrics.inventory)
 assert.ok(b.metrics.energy<a.metrics.energy)
 assert.ok(b.metrics.oxide>a.metrics.oxide)
 assert.ok(b.fields[1].every(c=>c>=-1e-10))
 assert.ok(b.metrics.oxide*.006<=b.metrics.inventory)
 close(b.metrics.expansion,.3*b.metrics.oxide)
 close(b.metrics.pressure,.015*b.metrics.expansion)
})
test('oxygen supply and local constraint affect oxide growth',()=>{
 const a=oxide({},0),b=oxide({},1200),starved=oxide({oxygen:0},1200)
 assert.ok(b.metrics.oxide>a.metrics.oxide&&starved.metrics.oxide<a.metrics.oxide)
 assert.ok(b.fields[1].slice(0,64).every(c=>c===Math.fround(.7)))
 const neutral=oxide({pbr:1},1200),free=oxide({bulk:0},1200)
 assert.equal(neutral.metrics.expansion,0)
 assert.equal(neutral.metrics.elasticEnergy,0)
 assert.deepEqual(neutral.fields[0],free.fields[0])
 assert.ok(b.metrics.oxide<free.metrics.oxide)
 assert.ok(free.metrics.expansion>0)
})
test('rotating K by 90 degrees swaps the growth axes, isotropic K ignores orientation',()=>{
 const run=(axis,anisotropy)=>oxide({supply:'closed',axis,anisotropy},150).fields[0]
 const x=run(0,.35),y=run(90,.35)
 assert.notDeepEqual(x,y)
 for(let i=0;i<x.length;i++)close(x[i],y[(i%64)*64+(i>>6)],1e-6)
 assert.deepEqual(run(0,0),run(37,0))
})
