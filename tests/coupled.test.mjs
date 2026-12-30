import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {experiments,ranges} from '../.vitepress/theme/tools/experiments.mjs'
import {solve,tolerance} from '../.vitepress/theme/tools/coupled.mjs'
import {shear,dimer} from '../.vitepress/theme/tools/coupled-local.mjs'

function run(id,options={}) {
  const p={id,steps:12,drive:ranges[id][2],shape:0,material:1,...options}
  return solve(p).frames
}
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const close=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)

test('All legacy coupled routes have an experiment, documentation and a working iteration',()=>{
  assert.deepEqual(Object.keys(experiments).sort(),models.filter(m=>!m.id.split('-').includes('mc')).map(m=>m.id).sort())
  for(const id of Object.keys(experiments)){
    const exp=experiments[id], source=readFileSync('src/tool-'+id+'.md','utf8')
    assert.ok(source.includes('toolPath: /tools/'+id))
    assert.ok(id==="dft-llg" ? source.includes("<Quantum />") : id==="pf-llg" ? source.includes("<Domains />") : id==="pf-fem" ? source.includes("<Transform />") : id.endsWith("-fem") && ["dft-fem","md-fem"].includes(id) ? source.includes('<Workbench kind="'+id.split('-')[0]+'" />') : id==="md-pf" ? source.includes("<Front />") : id==="dft-md" ? source.includes("<Vibration />") : id==="dft-pf" ? source.includes("<Alloy />") : source.includes('<Coupled id="'+id+'"'))
    assert.ok(exp.theory && exp.feedback && exp.check && exp.papers[0][1].startsWith('https://'))
    const frames=run(id,{steps:4,shape:1})
    assert.equal(frames.length,4)
    for(const frame of frames) {
      assert.ok(frame.error<=tolerance && frame.iterations>0)
      assert.equal(frame.values.length,exp.metrics.length)
      assert.ok(frame.values.every(Number.isFinite))
      for(const a of frame.fields??[]) assert.ok(a.every(v=>v===null||Number.isFinite(v)))
    }
    assert.notDeepEqual(frames[0].values,frames.at(-1).values)
  }
})
test('MD–PF conserves enthalpy with latent heat and responds to particle mass',()=>{
  const frames=run('md-pf'), other=run('md-pf',{material:2,steps:1})
  const h=({fields:[p,t]})=>mean(t)-.36*mean(p)
  for(const f of frames) close(h(f),h(frames[0]))
  assert.ok(frames.at(-1).values[2]>frames[0].values[2])
  assert.notEqual(frames[0].values[0],other[0].values[0])
  assert.notEqual(frames[0].values[2],other[0].values[2])
})
test('Charge and bond order give the energy derivatives of a self-consistent dimer',()=>{
  const h=1e-5, {q,bond}=dimer(1,.8)
  close(q,(dimer(1,.8+h).energy-dimer(1,.8-h).energy)/(2*h),1e-8)
  close(-bond,(dimer(1+h,.8).energy-dimer(1-h,.8).energy)/(2*h),1e-8)
  close(q+(.8+2*q)/Math.hypot(2,.8+2*q),0)
})
test('DFT–PF and PF–LLG preserve solute even near pure phases',()=>{
  for(const id of ['dft-pf','pf-llg']){
    const frames=run(id,{material:2,steps:48,drive:id==='dft-pf'?.45:.25})
    for(const f of frames){
      assert.ok(f.fields[0].every(x=>x>0&&x<1))
      close(mean(f.fields[0]),mean(frames[0].fields[0]))
    }
  }
})
test('Uniform shear patch, traction-free hole and balanced free nodes',()=>{
  const a=Array(64).fill(true),G=Array(64).fill(3),e=Array(64).fill(.04)
  const plate=shear(8,a,G,e,.14)
  for(const x of plate.stress) close(x,.3)
  a[27]=false
  const hole=shear(8,a,G,e,.14)
  assert.equal(hole.stress[27],0)
  assert.ok(hole.residual<=1e-8 && Math.max(...hole.stress)>.3)
})
test('MD–FEM equilibrium and separation work after converged increments',()=>{
  let gap=0,work=0
  for(const {time,values:[force,x,w]} of run('md-fem',{steps:48})){
    close(4*(.095*time-x),force,1e-4)
    work+=force*(x-gap)
    close(work,w)
    gap=x
  }
})
