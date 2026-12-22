import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spectrum,settings,deviceHints,loadEstimate,viewDefaults} from '../.vitepress/theme/tools/dft/session.mjs'
import {calculate,defaults} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cell,mesh,symmetry,reciprocalOps} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {pdos} from '../.vitepress/theme/tools/dft/spectra.mjs'
import {sample,surface} from '../.vitepress/theme/tools/dft/surface.mjs'

test('NSCF spectrum is shared by DOS, projections, surfaces and transport without changing SCF',()=>{
 const wasm=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
 const r=calculate(wasm,{...defaults('Al'),mesh:3,tolerance:1e-6})
 const route=mesh(6,reciprocalOps(symmetry(cell(r.p))))
 const fixed=calculate(wasm,r.p,()=>{},{density:r.density,route,mu:r.step.mu,response:true})
 r.analysis={active:true,mesh:{...fixed,n:6,count:route.length,error:fixed.pathError},view:viewDefaults()}
 const s=spectrum(r)
 assert.equal(s.p.mesh,6)
 assert.equal(s.density,r.density)
 assert.equal(s.step,r.step)
 assert.equal(s.levels,fixed.levels)
 assert.equal(s.transitions,fixed.transitions)
 assert.ok(s.transitions.length>0)
 assert.ok(surface(sample(s),0).length)
 assert.ok(s.levels.every(x=>x.weights.length===9&&Number.isFinite(x.err)))
 const graph=pdos(s,s.sites[0].ids,'split',.2,[-8,8],-1,true)
 assert.ok(graph.tracks.every(t=>t.points.every(([,y])=>Number.isFinite(y))))
 assert.equal(settings(r).scf.n,3)
 assert.equal(settings(r).fixedDensity.n,6)
 r.analysis.active=false
 assert.equal(spectrum(r),r)
 assert.equal(r.p.mesh,3)
 r.analysis.active=true
 assert.equal(spectrum(r).levels,s.levels)
})

test('load warning scales with device hints and k points, fallback remains bounded',()=>{
 const small=deviceHints({deviceMemory:2,hardwareConcurrency:2})
 const large=deviceHints({deviceMemory:8,hardwareConcurrency:12})
 const fallback=deviceHints()
 assert.ok(small.work<fallback.work&&fallback.work<large.work)
 assert.ok(small.mb<fallback.mb&&fallback.mb<large.mb)
 const p=defaults('Si')
 const light=loadEstimate(p,large,2),heavy=loadEstimate(p,small,250)
 assert.ok(light.work<heavy.work&&light.mb<=heavy.mb)
 assert.ok(heavy.highWork)
})
