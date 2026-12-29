import test from 'node:test'
import assert from 'node:assert/strict'
import {mesh,standard,disk,preset,cycle,timing,outputPlan,integrationPlan,solver,mu0,tensor} from '../.vitepress/theme/tools/magnetics.mjs'
import {runMagnet} from '../.vitepress/theme/tools/magnet-run.mjs'

test('LLG accepts 10 µm edges and mode-specific grid limits',()=>{
 for(const mode of ['single','grains','nano','layers']){
  const n=mode==='layers'?128:256
  const p={...preset(mode),lx:10000,ly:1000,shape:'box',n,diameter:150,t:4}
  const g=mesh(p)
  assert.equal(g.nx,n)
  assert.equal(g.ny,Math.round(n/10))
  assert.throws(()=>mesh({...p,n:n+1}))
  assert.throws(()=>mesh({...p,ly:10001}))
  assert.throws(()=>mesh({...p,lx:10001}))
  assert.throws(()=>mesh({...p,ly:5}),/短辺/)
 }
})

test('large grid sampling preserves integration, cycle extrema and endpoints',()=>{
 for(const waveform of ['sine','triangle','sinc']){
  const p={...cycle,waveform,n:256}
  const {steps}=timing(p)
  assert.equal(outputPlan({...p,n:64},4096,steps).frames,401)
  for(const count of [16384,25000,42000,65536]){
   const {every,frames,bytes}=outputPlan(p,count,steps)
   assert.ok(bytes<=128*1024**2)
   assert.equal((steps/4)%every,0)
   assert.equal((frames-1)*every,steps)
  }
 }
})

test('nonuniform last interval and extra switch frame match actual transferred frames',()=>{
 const p={...disk,n:65,lx:520,ly:40,shape:'box',steps:103,switchAt:30,dt:.001,demagInterval:4,checkDemag:true}
 const g=integrationPlan(p),saved=[]
 runMagnet(p,row=>saved.push(structuredClone(row,{transfer:[row.m.buffer]})))
 assert.equal(saved.length,g.output.frames)
 assert.equal(saved.reduce((s,x)=>s+x.m.byteLength,0),g.output.bytes)
 assert.equal(saved.at(-1).step,p.steps)
 assert.equal(saved.filter(s=>s.step===31).length,1)
 assert.ok(saved.every(s=>s.reference.every(Number.isFinite)&&s.m.every(Number.isFinite)))
})

test('256 × 256 FFT agrees with uniform prism energy for a 10 µm square',()=>{
 const p={...standard,shape:'box',n:256,lx:10000,ly:10000,t:4,zeeman:false,start:'uniform'}
 const sim=solver(p)
 assert.equal(sim.cellCount,65536)
 const expected=mu0*(p.ms*1000)**2*tensor(p.lx,p.ly,p.t)[0]/2
 assert.ok(Math.abs(sim.snapshot().energies.demag/expected-1)<5e-5)
})
