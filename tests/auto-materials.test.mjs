import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {defaults as front,issue} from '../.vitepress/theme/tools/coupling/front/settings.mjs'
import {referenceKey,referenceData} from '../.vitepress/theme/tools/coupling/front/references.mjs'
import {simulate} from '../.vitepress/theme/tools/coupling/front/solve.mjs'
import {defaults as beam,material} from '../.vitepress/theme/tools/coupling/fracture/settings.mjs'
import {unpack} from '../.vitepress/theme/tools/coupling/fracture/archive.mjs'
import {unpack as alloy} from '../.vitepress/theme/tools/coupling/alloy/archive.mjs'
import {unpack as solidification} from '../.vitepress/theme/tools/coupling/front/archive.mjs'
import {trajectoryKey} from '../.vitepress/theme/tools/coupling/fracture/response.mjs'
import {delamination} from '../.vitepress/theme/tools/coupling/fracture/crack.mjs'
import {moduli} from '../.vitepress/theme/tools/coupling/fracture/moduli.mjs'
import {integrator} from '../.vitepress/theme/tools/coupling/multirate.mjs'
import {solve} from '../.vitepress/theme/tools/coupling/alloy/solve.mjs'
import {domain,gradientCoefficient} from '../.vitepress/theme/tools/coupling/alloy/phase.mjs'
import {engine} from '../.vitepress/theme/tools/nep/nep.mjs'
const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')
const file=name=>Uint8Array.from(gunzipSync(readFileSync('src/public/tools/'+name+'.bin'))).buffer
const wasm=new WebAssembly.Module(readFileSync('.vitepress/theme/tools/nep/nep.wasm'))
const nep=engine(wasm,new Float64Array(Uint8Array.from(readFileSync('src/public/tools/nep89-5.bin')).buffer))
test('FCC moduli have cubic stability, two strain checks and isotropic consistency',async()=>{
 for(const name of ['Cu','Ni','Al'])for(const method of ['eam','nep']){
   const p={...beam('md'),...material('md',name),method}
   const {K,G,c11,c12,c44,beamE,beamNu,elasticSpread}=await moduli(p,{nep:method==='nep'?nep:null,read})
   assert.ok(c11>c12&&c44>0&&K>0&&G>0&&elasticSpread<.02)
   assert.ok(Math.abs(beamE-2*G*(1+beamNu))<1e-9)
 }
})
test('Reusing an interface history changes only the MD cost, not the FEM load response',async()=>{
 const {p,bank}=unpack(file('md-fem'))
 const q={...p,columns:40,layersFE:6,steps:12,load:9}
 const key=trajectoryKey(p)
 assert.equal(trajectoryKey(q),key)
 for(const override of [{temperature:177},{seed:78},{method:'nep'},{outer:4},{defect:'clean'}])assert.notEqual(trajectoryKey({...p,...override}),key)
 const result=async cfg=>{
   let last
   for await(const {row} of delamination(cfg,{cache:{key,bank},read}))last=row.stats
   assert.equal(last.forceCalls,0)
   return last
 }
 const fit=await result({...q,young:70,nu:.21})
 const manual=await result({...q,autoElastic:false,young:fit.beamE,nu:fit.beamNu})
 assert.equal(fit.reaction,manual.reaction)
 assert.notEqual((await result({...q,autoElastic:false,young:70})).reaction,fit.reaction)
})
test('Saved Ni calibration is applied to PF, independent of manual latent coefficient',async()=>{
 const {p,rows}=solidification(file('eam/md-pf-ni'))
 const cache=referenceData(p,rows[0].stats)
 const q={...p,n:80,nx:4,ny:4,nz:8,steps:2,heatSteps:30,relaxSteps:10,block:8,ratio:2}
 assert.equal(referenceKey(q),cache.key)
 for(const override of [{tm:1560},{seed:19},{nep:true},{dilation:1}])assert.notEqual(referenceKey({...q,...override}),cache.key)
 async function result(cfg){
   let last
   for await(const row of simulate(cfg,{read,cache}))last=row
   return last
 }
 const auto=await result({...q,latent:0})
 const direct=await result({...q,autoHeat:false,latent:cache.values.thermalK})
 assert.equal(auto.stats.refReused,1)
 assert.deepEqual(auto.snapshot.T,direct.snapshot.T)
 assert.notDeepEqual(auto.snapshot.T,(await result({...q,autoHeat:false,latent:0})).snapshot.T)
 assert.equal(issue({...q,nep:true,dt:3,outer:4}),'rate')
})
test('NEP minus EAM outer impulses are reversible and sample the actual final forces',async()=>{
 const box=[14.4,14.4,14.4],r=new Float64Array([5,5,5,7.6,5,5]),v=new Float64Array([0,.001,0,0,-.001,0])
 const a=r.slice(),b=v.slice(),calc=x=>nep(x,box,'Cu')
 const solver=await integrator('Cu',2,box,calc,4,read,.0001,1)
 const end=solver.step(r,v,solver.exact(r),4)
 assert.deepEqual(end.force,calc(r).force)
 assert.equal(solver.counts().forceCalls,2)
 const reverse=v.map(x=>-x)
 solver.step(r,reverse,end,4)
 assert.ok(r.every((x,i)=>Math.abs(x-a[i])<1e-10))
 assert.ok(reverse.every((x,i)=>Math.abs(x+b[i])<1e-10))
})
test('SiGe nearest-neighbour gradient coefficient feeds the field and the energy',()=>{
 const {p,bank}=alloy(file('dft-pf-sige'))
 const q={...p,length:16,interval:.05,autoGradient:true}
 const rows=Array.from(solve(q,{lookup:k=>bank[k]}),x=>x.row)
 const end=rows.at(-1)
 assert.ok(end.stats.std>.2&&Math.abs(end.stats.drift)<1e-10)
 assert.ok(end.stats.gradientK>0&&end.stats.gradientK<.003)
 assert.notEqual(end.stats.gradientK,rows[0].stats.gradientK)
 const manual=domain({...q,autoGradient:false,kappa:end.stats.gradientK})
 assert.equal(manual.stats(end.c,end.model).gradient,domain(q).stats(end.c,end.model).gradient)
 assert.throws(()=>gradientCoefficient(q,{L0:-1}),/gradientFit/)
})
test('NEP89 coupling reduces full force calls without skipping reaction samples or checkpoints',async()=>{
 const get=name=>name==='nep89'?nep:read(name)
 const trajectories=[]
 for(const outer of [1,4]){
   const p={...front(),nep:true,outer,autoHeat:false,nx:4,ny:4,nz:8,n:80,heatSteps:8,relaxSteps:4,thermostat:4,block:8,ratio:2,steps:2}
   let last
   for await(const row of simulate(p,{read:get}))last=row.stats
   assert.ok(Math.abs(last.drift)<1e-8&&last.residual<=p.tolerance)
   const q={...beam('md'),method:'nep',outer,autoElastic:false,columns:32,layersFE:4,steps:5,load:2}
   let end
   for await(const {row} of delamination(q,{nep,read}))end=row.stats
   trajectories.push({last,end})
 }
 const [a,b]=trajectories
 assert.ok(b.last.forceCalls<a.last.forceCalls&&b.end.forceCalls<a.end.forceCalls)
 assert.ok(Math.abs(b.last.solid-a.last.solid)<.01)
 assert.ok(Math.abs(b.end.reaction/a.end.reaction-1)<.02)
})
