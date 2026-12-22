import test from 'node:test'
import assert from 'node:assert/strict'
import {createModel,defaults,validate,modes} from '../.vitepress/theme/tools/phase-models.mjs'
import {elasticity,scalarPotential} from '../.vitepress/theme/tools/phase-core.mjs'
import {phaseEquations} from '../.vitepress/phase-equations.mjs'
import {maps,ramp} from '../.vitepress/theme/tools/phase-display.mjs'

test('theory equations render as MathJax and retain TeX for copying',()=>{
 const equations=phaseEquations()
 for(const id of ['grains','stored','conserved','diameter','variants','order','crack','transport','periodic']){
  assert.match(equations[id].html,/<mjx-container[^>]+display="true"/)
  assert.match(equations[id].html,/<svg /)
  assert.ok(equations[id].source.length>0)
 }
})

const model=(mode,options={})=>createModel({...defaults(mode),...options})
function advance(s,n){s.advance(n);return s.frame()}
function close(x,y,eps=1e-10){assert.ok(Math.abs(x-y)<eps,x+' ≠ '+y)}

test('all eight additional modes validate, reject invalid grids and reproduce their initial state',()=>{
 assert.equal(Object.keys(modes).length,9)
 for(const mode of Object.keys(modes).slice(1)){
  const p=defaults(mode)
  validate(p)
  assert.throws(()=>validate({...p,n:96}))
  assert.throws(()=>validate({...p,steps:0}))
  assert.deepEqual(model(mode).frame().metrics,model(mode).frame().metrics)
 }
 assert.throws(()=>model('grain',{boundary:'closed',elastic:'periodic'}))
 assert.throws(()=>model('grain',{count:51}))
 assert.throws(()=>model('recrystal',{nuclei:33}))
})
test('mode-specific defaults and bounds do not change other step limits',()=>{
 assert.equal(defaults('grain').steps,5000)
 validate({...defaults('grain'),steps:20000})
 assert.throws(()=>model('grain',{steps:20001}))
 assert.equal(defaults('recrystal').steps,2000)
 assert.equal(defaults('recrystal').nuclei,8)
 assert.throws(()=>model('recrystal',{steps:5001}))
 assert.throws(()=>model('spinodal',{steps:5001}))
})
test('all 32 nuclei can coexist with 50 deformed grains across three mask words',()=>{
 const s=model('recrystal',{n:64,count:50,nuclei:32})
 const a=s.frame(),b=advance(s,10)
 assert.equal(a.areas.length,83)
 assert.ok(a.areas.slice(51).every(area=>area>0))
 assert.ok(b.areas[82]>0)
 assert.ok(b.metrics.energy<a.metrics.energy)
 assert.ok(b.metrics.recrystallized>a.metrics.recrystallized)
 assert.equal(b.areas.reduce((s,v)=>s+v),64**2)
 for(let i=1;i<=82;i++)assert.equal(b.areas[i],b.fields[0].filter(id=>id===i).length)
})
test('elastic kernel relaxes uniform and diagonal modes, preserves axial stiffness',()=>{
 const n=16,strength=.7
 const wave=(a,b)=>Float64Array.from({length:n*n},(_,i)=>Math.cos(2*Math.PI*(a*(i%n)+b*Math.floor(i/n))/n))
 const apply=elasticity({n,elastic:'periodic',strength})
 for(const [a,b,factor] of [[0,0,0],[1,1,0],[0,2,1],[1,0,1],[1,2,.36]]){
  const q=wave(a,b)
  apply(q).forEach((v,i)=>close(v,strength*factor*q[i]))
 }
 const q=wave(0,0)
 close(elasticity({n,elastic:'fixed',strength})(q)[0],strength)
 close(elasticity({n,elastic:'off',strength})(q)[0],0)
})
test('spinodal decomposition preserves composition and dissipates free energy',()=>{
 for(const well of ['fourth','sixth']){
  const s=model('spinodal',{well,elastic:'periodic',strength:.15})
  const start=s.frame().metrics
  let prev=start
  for(let i=0;i<6;i++){
   const f=advance(s,150).metrics
   close(f.mean,start.mean)
   assert.ok(f.energy<prev.energy)
   prev=f
  }
  assert.ok(prev.deviation>start.deviation)
  assert.ok(prev.elasticEnergy>0)
 }
})
test('precipitate population coarsens at fixed total composition',()=>{
 const s=model('precip'),first=s.frame(),start=first.metrics
 const last=advance(s,defaults('precip').steps),end=last.metrics
 assert.ok(first.fields[2].every(v=>v===0))
 assert.ok(end.largestArea>start.largestArea)
 assert.ok(Math.max(...last.fields[2])>.25&&Math.min(...last.fields[2])<-.25)
 close(last.fields[2].reduce((s,v)=>s+v,0)/last.fields[2].length,0,1e-8)
 last.fields[2].forEach((v,i)=>close(v,last.fields[0][i]-first.fields[0][i],1e-7))
 const withElasticity=model('precip',{elastic:'periodic'}).frame()
 assert.equal(withElasticity.fields.length,4)
 assert.ok(withElasticity.fields[3].some(v=>v!==0))
 assert.deepEqual(maps(defaults('precip')).map(([id])=>id),['concentration','mu','deltaC'])
 assert.notEqual(ramp('deltaC'),ramp('concentration'))
 close(start.mean,end.mean)
 assert.ok(end.particles<start.particles&&end.diameter>start.diameter)
 assert.ok(end.energy<start.energy)
})
test('order and martensite use nonconserved dynamics with distinct free energies',()=>{
 for(const mode of ['order','martensite']){
  const p=defaults(mode),s=model(mode),start=s.frame(),end=advance(s,250)
  assert.ok(end.metrics.amplitude>start.metrics.amplitude)
  assert.ok(end.metrics.energy<start.metrics.energy)
  assert.ok(Math.min(...end.fields[0])<0&&Math.max(...end.fields[0])>0)
  assert.notEqual(scalarPotential(p,.8),scalarPotential({...p,well:p.well==='fourth'?'sixth':'fourth'},.8))
 }
 const hot=model('order',{a:.7})
 assert.ok(advance(hot,200).metrics.amplitude<1e-5)
})
test('circular grain shrinks approximately by curvature and fixed particles remain fixed',()=>{
 const s=model('grain',{layout:'circle',n:64,width:1.5}),start=s.frame()
 const end=advance(s,350)
 close((start.metrics.radius2-end.metrics.radius2)/end.time,2*1.5,.25)
 assert.ok(end.metrics.energy<start.metrics.energy)
 const g=model('grain',{pins:6,n:64,elastic:'periodic',boundary:'periodic'})
 const a=g.frame(),b=advance(g,25)
 assert.ok(a.fields[0].includes(0))
 a.fields[0].forEach((v,i)=>assert.equal(v===0,b.fields[0][i]===0))
 assert.ok(b.metrics.energy<a.metrics.energy)
})
test('stored energy favors growth of new grains, including IDs above 32',()=>{
 const s=model('recrystal',{n:64,count:50,nuclei:14})
 const r=model('recrystal',{n:64,count:50,nuclei:14,stored:0})
 const start=s.frame(),end=advance(s,120),control=advance(r,120)
 assert.equal(start.areas.length,65)
 assert.ok(start.areas[64]>0)
 assert.ok(end.metrics.recrystallized>control.metrics.recrystallized)
 assert.ok(end.metrics.energy<start.metrics.energy)
 assert.equal(end.areas.reduce((a,b)=>a+b),4096)
})
test('mode III damage is irreversible and propagation depends on applied strain',()=>{
 for(const law of ['at1','at2']){
  const s=model('crack',{law}),start=s.frame()
  let last=start
  for(let i=0;i<5;i++){
   const f=advance(s,100)
   assert.ok(f.fields[0].every((v,j)=>v>=last.fields[0][j]&&v<=1))
   last=f
  }
  assert.ok(last.metrics.tip>start.metrics.tip)
  assert.equal(advance(model('crack',{law,load:0}),200).metrics.tip,start.metrics.tip)
 }
})
test('fracture snapshots are independent of the output interval for a stiff interface',()=>{
 const a=model('crack',{length:3,gc:1.5}),b=model('crack',{length:3,gc:1.5})
 a.advance(80)
 for(let j=0;j<8;j++){b.advance(10);b.frame()}
 assert.deepEqual(a.frame(),b.frame())
 assert.ok(a.frame().time<80*.08)
})
test('open corrosion bath loses metal and has a zero top concentration',()=>{
 const s=model('corrosion'),start=s.frame(),end=advance(s,900)
 assert.ok(start.fields[1].slice(0,64).every(v=>v===0))
 assert.ok(end.metrics.loss>0&&end.metrics.depth>start.metrics.depth)
 assert.ok(end.fields[1].slice(0,64).every(v=>v===0))
 assert.ok(end.fields[0].every(v=>v>=0&&v<=1))
})
