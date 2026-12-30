import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {grid,mechanical,isotropic,mean,fill,zero,stress,dot,advance} from '../.vitepress/theme/tools/coupling/continuum.mjs'
import {materials} from '../.vitepress/theme/tools/magnetics.mjs'
import {magnetostriction} from '../.vitepress/theme/tools/coupling/magnetic.mjs'
import {study} from '../.vitepress/theme/tools/coupling/run.mjs'
import {studies} from '../.vitepress/theme/tools/coupling/models.mjs'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {diamond} from '../.vitepress/theme/tools/coupling/electrons.mjs'
import {calculate} from '../.vitepress/theme/tools/dft/scf.mjs'
const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const defaults=(id,overrides={})=>({id,n:16,level:0,material:studies[id].defaultMaterial,
  shape:0,drive:studies[id].range[2],steps:4,seed:17,...overrides})
const wasm=new WebAssembly.Module(readFileSync('.vitepress/theme/tools/dft/pw.wasm'))
const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')

test('All nine physical models have units and traceable diagnostics',()=>{
  assert.equal(Object.keys(studies).length,9)
  for(const {id} of models) {
    const s=studies[id]
    assert.ok(s.feedback&&s.check&&s.limit&&s.papers.length&&s.unit)
    assert.equal(s.audit.length,s.meta.length)
    assert.equal(s.columns.length,s.metrics.length)
    assert.ok(s.options[s.defaultMaterial] && s.range[2]>=s.range[0] && s.range[2]<=s.range[1])
  }
})

test('Plane-stress patch reproduces uniaxial stress, Poisson contraction and work',()=>{
  for(const n of [6,12]){
    const g=grid(n,0,true),strain=.003, nu=.31,E=181
    const r=mechanical(g)(fill(n*n,isotropic(E,nu)),fill(n*n,zero),strain)
    close(r.reaction,E*strain)
    close(r.u.at(-1),-nu*strain*n)
    close(mean(r.energy),.5*E*strain**2)
    assert.ok(r.residual<1e-10)
    for(const [xx,yy,xy] of r.sigma){
      close(xx,E*strain)
      close(yy,0)
      close(xy,0)
    }
  }
})

test('Magnetoelastic field matches an independent finite difference of elastic energy',()=>{
  for(const mat of [materials.Fe,materials.Ni]){
    const law=magnetostriction(mat), m=[.6,.8,0],eps=[.001,-.003,.004],ms=mat.ms*1000
    const strain=v=>law.eigen(v).map((x,i)=>eps[i]-x)
    const energy=v=>.5e9*dot(strain(v),stress(law.C,strain(v)))
    const B=law.field(m,stress(law.C,strain(m)),ms)
    for(let k=0;k<3;k++){
      const E=h=>energy(m.map((x,i)=>i===k?x+h:x))
      close(B[k],(E(-1e-5)-E(1e-5))/(2e-5*ms),1e-8)
    }
  }
})
test('Midpoint subdivision retries from the last accepted state',()=>{
  const start=[1]
  const a=advance(start,1,(old,mid,h)=>h>.25?null:{state:[old[0]-mid[0]*h]})
  assert.equal(a.cuts,3)
  close(a.state[0],(7/9)**4,1e-6)
  assert.equal(start[0],1)
})
test('Field coupling conserves composition and spin norm and lowers free energy',async()=>{
  for(const id of ['pf-fem','pf-llg','llg-fem']){
    const {frames}=await study(defaults(id,{shape:1}))
    for(const [i,f] of frames.entries()) {
      assert.ok(f.error<2e-7)
      if(id==='pf-fem'&&i)assert.ok(f.values[2]<=frames[i-1].values[2])
      if(id==='pf-llg')close(f.audit[0],.5,1e-12)
      if(id.includes('llg'))assert.ok(f.audit[2]<1e-12)
      if(id.includes('fem'))assert.ok(f.audit[0]<1e-9)
    }
  }
})

test('Al EAM reads the nearest-neighbor preset, conserves heat and balances bar reactions',async()=>{
  const {frames}=await study(defaults('md-pf',{material:2,shape:2,steps:2}),{read})
  close(frames[0].audit[2],frames[1].audit[2])
  assert.equal(frames[0].audit[1],512)
  assert.ok(frames[0].audit[0]>0 && frames[0].audit[0]<1)
  const tensile=await study(defaults('md-fem',{material:2,drive:.5,steps:2}),{read})
  for(const {values:[s,x],audit:[,end]} of tensile.frames)close(x+20*s/70,end,.001)
})

test('Si optical force agrees with the slope of plane-wave free energy',()=>{
  const calc=(x,force=false)=>calculate(wasm,diamond(0,5.431,x,0),()=>{},null,-Infinity,force)
  const h=.001,x=.045,r=calc(x,true),a=calc(x-h),b=calc(x+h)
  assert.ok(r.converged&&a.converged&&b.converged)
  const projected=r.forces[0].reduce((s,v,i)=>s+v-r.forces[1][i],0)/(2*Math.sqrt(3))
  close(projected,(a.step.free-b.step.free)/(2*h),.005)
})

test('Strain reversal affects Ni and Fe oppositely but leaves uncoupled Py unchanged',async()=>{
  const results=[]
  for(const material of [0,1,2]) {
    const values=[]
    for(const drive of [-.2,.2]) {
      const {frames}=await study(defaults('llg-fem',{material,shape:1,drive}))
      values.push(frames.at(-1).values[1])
    }
    results.push(values[1]-values[0])
  }
  assert.ok(results[0]<-1e-4&&results[1]>1e-4)
  close(results[2],0,1e-12)
})

test('Physical defaults increase only the six shorter runs and preserve SCF settings',()=>{
  const defaults={
    'md-pf':[12,0], 'md-fem':[12,0], 'dft-fem':[16,2,24],
    'pf-fem':[56,2,32], 'pf-llg':[96,2,32], 'llg-fem':[16,1,24],
    'dft-md':[8,0], 'dft-pf':[8,0], 'dft-llg':[8,0]
  }
  for(const [id,[steps,level,n]] of Object.entries(defaults)){
    const model=studies[id]
    assert.equal(model.defaultSteps,steps,id)
    assert.equal(model.defaultLevel,level,id)
    assert.ok(model.resolution[level])
    assert.equal(model.grids?.[level],n,id)
    if(id.startsWith('dft-')) assert.equal(model.solverLevels?.[level]??level,0,id)
  }
})
