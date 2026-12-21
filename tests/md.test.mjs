import {test} from 'node:test'
import assert from 'node:assert/strict'
import {choices,defaults,modes,ensembles,thermals,validate} from '../.vitepress/theme/tools/md/presets.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'
import {forces,pairParameters,pairValue} from '../.vitepress/theme/tools/md/forces.mjs'
import {xyz,dump,inspection,lammps,canExportInput} from '../.vitepress/theme/tools/md/outputs.mjs'
import {parse,analyze,displacement} from '../.vitepress/theme/tools/trajectory.mjs'
import {radial} from '../.vitepress/theme/tools/md/observables.mjs'

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('12 MD presets, compatible materials and ensembles',()=>{
 assert.equal(Object.keys(modes).length,12)
 for(const [key,[,list]] of Object.entries(modes)){
  assert.ok(list.length>=3)
  for(const id of list)for(const potential of choices(id))for(const ensemble of ensembles(key)){
   validate({...defaults(key,id),potential,ensemble})
  }
  const s=simulation(defaults(key)),a=s.frame()
  s.advance(6)
  const b=s.frame()
  assert.equal(b.r.length,3*s.meta.types.length)
  assert.notDeepEqual(a.r,b.r)
  assert.ok(Object.values(b.stats).every(Number.isFinite))
 }
 assert.throws(()=>simulation({...defaults('heat'),ensemble:'NPT'}))
 assert.throws(()=>simulation({...defaults('glass'),potential:'sc'}))
 assert.throws(()=>simulation({...defaults(),steps:1.5}))
 assert.throws(()=>simulation({...defaults('melt'),hold:80,cooling:80}))
})
test('force is minus the energy gradient for pair and many-body models',()=>{
 for(const material of ['Ar','KA','Cu','Ni'])for(const potential of choices(material)){
  const p={...defaults(material==='KA'?'glass':'motion',material),potential}
  const s=potential==='sc'?2.7:p.sigma
  const types=material==='KA'?[0,1,0]:[0,0,0]
  const F=forces(p,types,false),r=[0,0,0,s*.97,.36*s,.1*s,1.9*s,-.1*s,.3*s],L=[20,20,20]
  const {force}=F.compute(r,L)
  for(let k=0;k<3;k++)close(force[k]+force[k+3]+force[k+6],0)
  for(let i=0;i<r.length;i++){
   const a=r.slice(),b=r.slice(),h=1e-5
   a[i]+=h;b[i]-=h
   close(force[i],(F.compute(b,L).potential-F.compute(a,L).potential)/(2*h),1e-6)
  }
  if(potential!=='sc')for(const pair of pairParameters(p)){
   assert.deepEqual(pairValue(pair.cut,pair),[0,0])
   const [u,g]=pairValue(pair.cut-1e-7,pair)
   close(u,0);close(g,0)
  }
 }
})
test('NVE starts at the prescribed temperature, conserves momentum and total energy',()=>{
 for(const material of ['Ar','Cu','KA']){
  const p={...defaults('motion',material),ensemble:'NVE'}
  const s=simulation(p),a=s.frame();close(a.stats.temperature,p.initial)
  s.advance(160)
  const b=s.frame()
  assert.ok(Math.abs(1-b.stats.total/a.stats.total)<.0001)
  for(let k=0;k<3;k++)close(s.meta.masses.reduce((v,m,i)=>v+m*b.velocities[3*i+k],0),0)
  assert.deepEqual(a.L,b.L)
 }
})
test('thermostat, cooling schedule and pressure respond independently',()=>{
 const p=defaults('melt')
 close(thermals(p,0)[0],p.initial);close(thermals(p,.25)[0],p.hot);close(thermals(p,.5)[0],p.hot)
 close(thermals(p,1)[0],p.target)
 const state=(target,ensemble,pressure=0)=>{
  const s=simulation({...defaults(),dim:2,ensemble,pressure,target})
  s.advance(600);return s.frame()
 }
 const cold=state(30,'NVT'),hot=state(200,'NVT')
 assert.ok(hot.stats.temperature>3*cold.stats.temperature)
 assert.deepEqual(cold.L,hot.L)
 const high=state(65,'NPT',1),low=state(65,'NPT')
 assert.ok(high.stats.acceptance>0&&low.stats.volume>high.stats.volume)
 assert.deepEqual(high.r,state(65,'NPT',1).r)
})
test('fixed and mobile groups, hot and cold reservoirs, and grip displacement',()=>{
 const p=defaults('strain'),s=simulation(p),a=s.frame()
 s.advance(40)
 const b=s.frame()
 for(const [i,g] of s.meta.groups.entries()){
  if(g===1)close(a.r[3*i],b.r[3*i])
  if(g===2)assert.ok(b.r[3*i]>a.r[3*i])
 }
 const heat=defaults('heat'),h=simulation(heat)
 close(thermals(heat,0)[0]-thermals(heat,0)[1],heat.gradient)
 h.advance(450)
 assert.ok(h.frame().stats.left>h.frame().stats.right)
})
test('bicrystals meet across the interface without overlapping sites',()=>{
 for(const dim of [2,3])for(const angle of [0,15,25,35,70,90]){
  const s=simulation({...defaults('boundary'),dim,angle})
  const {r,L}=s.frame()
  let closest=Infinity
  for(let i=0;i<r.length;i+=3)for(let j=0;j<i;j+=3){
   if((r[i]-L[0]/2)*(r[j]-L[0]/2)>=0)continue
   const d=Math.hypot(r[i]-r[j],r[i+1]-r[j+1],r[i+2]-r[j+2])
   closest=Math.min(closest,d/s.meta.spacing)
  }
  assert.ok(closest>=.89&&closest<1.3)
 }
})
test('MD snapshot and trajectory exports agree with the existing analyzer',()=>{
 const p=defaults(),s=simulation(p),first=s.frame()
 s.advance(10);const frames=[first,s.frame()]
 const data=inspection(p,s.meta,frames,1)
 assert.ok(analyze(data.frames[0].atoms,first.L,data.cut).labels.every(x=>x==='FCC'))
 assert.ok(displacement(data.frames,first.L)[1].msd>0)
 for(const file of [dump(s.meta,frames),xyz(p,s.meta,frames)]){
  const parsed=parse(file)
  assert.equal(parsed.length,2)
  assert.deepEqual(parsed[1].atoms[5].r,Array.from(frames[1].r.slice(15,18)))
 }
 const {input,data:structure}=lammps(p,s.meta,first)
 assert.match(input,/lj\/smooth\/linear/);assert.match(structure,/256 atoms/)
 assert.equal(canExportInput({...p,ensemble:'NPT'},s.meta),false)
 assert.equal(inspection({...p,ensemble:'NPT'},s.meta,frames,1).frames.length,1)
 assert.ok(radial(first,s.meta,p).some(([,v])=>v>1))
})
