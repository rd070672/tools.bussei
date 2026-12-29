import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mc,mcDefaults} from '../.vitepress/theme/tools/particles/models.mjs'
import {grid,stats} from '../.vitepress/theme/tools/particles/grid.mjs'
import {checkMC,computeMC,monteCarlo} from '../.vitepress/theme/tools/particles/mc.mjs'
import {plasma,plasmaDefaults} from '../.vitepress/theme/tools/particles/plasma-models.mjs'
import {computePlasma,scales} from '../.vitepress/theme/tools/particles/plasma.mjs'
import {readNpy} from '../.vitepress/theme/tools/particles/mc.mjs'
import {npy} from '../.vitepress/theme/tools/nano-image.mjs'
import {restore} from '../.vitepress/theme/tools/particles/io.mjs'

const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps*Math.max(Math.abs(b),1e-12),a+' vs '+b)
test('36 MC presets have finite results and exact restart states',()=>{
 let count=0
 for(const mode in mc)for(const m in mc[mode][1]){
  const p={...mcDefaults(mode,m),steps:mode==='kinetic'?100:15,n:24,h:24}
  p.atoms=Math.min(p.atoms,500)
  const first=computeMC(p)
  const file=JSON.stringify({version:1,p,checkpoint:first.checkpoint},(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v)
  const parsed=restore(file,false)
  const second=computeMC(parsed.p,()=>{},parsed.checkpoint)
  const whole=computeMC({...p,steps:2*p.steps})
  assert.deepEqual(second.checkpoint,whole.checkpoint,m)
  assert.ok(Object.values(first.metrics).every(Number.isFinite),m);count++
 }
 assert.equal(count,36)
})
test('adjacency symmetry, periodic coordination and reduced Ising ground state',()=>{
 for(const lattice of ['square','tri','honey','sc','bcc','fcc']){
  const p={...mcDefaults(),lattice,n:12,h:12,init:'aligned'}
  const {coord:z,near,N}=grid(p)
  assert.equal(monteCarlo(p).frame().stats.energy,-z/2)
  for(let i=0;i<N;i++){
   const list=near.subarray(i*z,(i+1)*z)
   assert.equal(new Set(list).size,z)
   for(const j of list)assert.ok(near.subarray(j*z,(j+1)*z).includes(i))
  }
 }
 const cold={...mcDefaults(),n:24,h:24,steps:350,temp:1,init:'aligned'}
 assert.ok(computeMC(cold).metrics.M>.95)
 assert.ok(computeMC({...cold,temp:6}).metrics.M<.2)
 assert.ok(computeMC({...cold,method:'wolff'}).metrics.M>.95)
 assert.throws(()=>checkMC({...cold,method:'wolff',field:1}))
 assert.ok(stats([0,0,0,1,1,1,1,0,0,0]).ess<10)
})
test('defaults last long enough to show the phenomenon: abnormal growth, pinning and recrystallization',()=>{
 for(const seed of [42,2,3]){
  const a=computeMC({...mcDefaults('grain','abnormal'),seed}).frames.at(-1).data
  assert.ok(a.reduce((s,v)=>s+(v===1),0)/a.length>.2,'grain 1 outgrows the matrix, seed '+seed)
 }
 assert.ok(computeMC(mcDefaults('grain','recryst')).metrics.recryst>.99)
 const pin=computeMC(mcDefaults('grain','pin')).metrics.diameter,free=computeMC(mcDefaults('grain','normal')).metrics.diameter
 assert.ok(pin<.75*free)
})
test('canonical swaps conserve species, vacancies and particles are conserved',()=>{
 for(const [mode,m] of [['alloy','ternary'],['grain','sinter'],['kinetic','vacancy'],['kinetic','walk']]){
  const r=computeMC({...mcDefaults(mode,m),steps:300})
  const a=r.frames[0].data,b=r.frames.at(-1).data
  const count=(q,k)=>q.reduce((s,v)=>s+(k==null?v:Number(v===k)),0)
  if(mode==='alloy')for(const k of [0,1,2])assert.equal(count(a,k),count(b,k))
  else if(mode==='grain')assert.equal(count(a,0),count(b,0))
  else assert.equal(count(a),count(b))
 }
})
test('kinetic free-walk diffusivity and Langmuir coverage',()=>{
 const p={...mcDefaults('kinetic','walk'),atoms:1400,steps:150000}
 const D=p.spacing**2*1e-18*p.attempt*Math.exp(-p.barrier/(8.617333262e-5*p.kelvin))
 close(computeMC(p).metrics.D,D,.12)
 const gas=mcDefaults('kinetic','gas')
 close(computeMC(gas).metrics.coverage,gas.flux/(gas.flux+gas.desorb),.15)
})
test('percolation endpoints and Kirchhoff conductance of a full rectangular grid',()=>{
 for(const m of ['network','site','bond'])for(const fill of [0,1]){
  const p={...mcDefaults('perc',m),n:20,h:16,steps:3,fill}
  const r=computeMC(p)
  assert.equal(r.metrics.horizontal,fill)
  assert.equal(r.metrics.vertical,fill)
  if(m==='network')close(r.metrics.G,fill*16/19)
 }
})
test('nano int32 maps import nonpositive cells as fixed obstacles',async()=>{
 const a=Int32Array.from({length:256},(_,i)=>i%4-1)
 const q=readNpy(await npy(a,{nx:16,ny:16}).arrayBuffer())
 assert.equal(q.grains,2)
 assert.equal(computeMC({...mcDefaults('grain'),...q,steps:50}).frames.at(-1).data[0],-1)
})
test('all 14 plasma presets are finite; static magnetic field conserves speed',()=>{
 let count=0
 for(const mode in plasma)for(const key in plasma[mode][1]){
  const p={...plasmaDefaults(mode,key),steps:150,particles:4096}
  const r=computePlasma(p)
  assert.ok(Object.values(r.metrics).every(Number.isFinite))
  count++
 }
 assert.equal(count,14)
 const gyro=plasmaDefaults()
 for(const f of computePlasma(gyro).frames)close(f.stats.energy,gyro.energy,1e-10)
 const drift=computePlasma(plasmaDefaults('orbit','drift'))
 close(drift.metrics.measuredDrift,drift.metrics.drift,.002)
})
test('PIC plasma frequency, energy stability and two-stream growth',()=>{
 const p=plasmaDefaults('pic'),r=computePlasma(p)
 close(r.metrics.ratio,1,.005)
 assert.ok(r.metrics.maxError<.2)
 const two=computePlasma(plasmaDefaults('pic','two'))
 assert.ok(two.metrics.maxField>two.frames[0].stats.electric*100)
 assert.ok(two.metrics.maxError<1)
})
test('Bohm flow continuity, electrostatic energy and Poisson collision statistics',()=>{
 const p=plasmaDefaults('sheath'),r=computePlasma(p)
 const {lambda}=scales(p)
 for(const q of r.profile){
  close(q.ni*q.speed,r.profile[0].speed)
  close(q.energy+q.potential,r.profile[0].energy)
 }
 close(r.metrics.lambda,lambda*1e6)
 const hit=computePlasma(plasmaDefaults('impact','free'))
 close(hit.metrics.meanEnergy,r.metrics.energy)
 const cx=computePlasma(plasmaDefaults('impact','charge'))
 close(cx.metrics.collisions,1-Math.exp(-cx.metrics.width/cx.metrics.mfp),.04)
 assert.ok(cx.metrics.meanEnergy<hit.metrics.meanEnergy)
})
test('condition import keeps active fields only and rejects invalid Wolff states',()=>{
 const p={...mcDefaults(),method:'wolff',n:8,h:8,steps:10}
 const read=(value,checkpoint)=>restore(JSON.stringify({version:1,p:value,checkpoint},(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v),false)
 const checkpoint=computeMC(p).checkpoint
 assert.deepEqual(read({...p,nuclei:1e10,extra:1},checkpoint).p,p)
 checkpoint.state.a[0]=0
 assert.throws(()=>read(p,checkpoint))
 assert.throws(()=>read({...p,n:100000}))
 for(const mode in plasma)for(const model in plasma[mode][1]){
  const q=plasmaDefaults(mode,model)
  assert.deepEqual(restore(JSON.stringify({version:1,p:q}),true).p,q)
 }
})
test('quenched dilution is independent of the spin initialization at fixed seed',()=>{
 const p=mcDefaults('spin','dilute')
 const vacancies=init=>Array.from(monteCarlo({...p,init}).frame().data,x=>x===0)
 assert.deepEqual(vacancies('random'),vacancies('aligned'))
 const ferri={...mcDefaults('spin','ferri'),init:'alternating'}
 const {M,stagger}=monteCarlo(ferri).frame().stats
 close(M,(1-ferri.moment)/2);close(stagger,(1+ferri.moment)/2)
})
test('plasma energy diagnostics include steps between saved frames and sheath width converges',()=>{
 const p={...plasmaDefaults('pic','cold'),steps:300,particles:3072}
 const r=computePlasma(p),ref=computePlasma({...p,steps:301})
 assert.ok(ref.metrics.maxError>=r.metrics.maxError)
 const q={...plasmaDefaults('sheath'),edge:.001,mach:1}
 const width=n=>computePlasma({...q,n}).metrics.width
 close(width(64),width(1024),.0001)
})

test('Ising lookup preserves the full chain and RNG stream of the direct update',()=>{
 for(const model of ['ferro','anti'])for(const method of ['metro','bath']){
  const p={...mcDefaults('spin',model),n:16,h:16,steps:90,method,field:.13,j:model==='anti'?-.7:.7}
  // A zero-slope ramp uses the general local-field path at the same temperature.
  const fixed=computeMC(p),ramp=computeMC({...p,schedule:'ramp',end:p.temp})
  assert.deepEqual(fixed.checkpoint,ramp.checkpoint)
  assert.deepEqual(fixed.frames,ramp.frames)
 }
})
