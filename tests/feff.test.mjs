import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {example,presets,cluster,readModel,inputs,defaults} from '../.vitepress/theme/tools/feff/structure.mjs'
import {dftXYZ} from '../.vitepress/theme/tools/dft/xafs.mjs'
import {defaults as dft} from '../.vitepress/theme/tools/dft/scf.mjs'
import {initial,calculate,meanCurve,transform,table,contribution} from '../.vitepress/theme/tools/feff/spectra.mjs'
import {readZip,jobFor,inputZip} from '../.vitepress/theme/tools/feff/archive.mjs'
import {unzipSync,strFromU8} from 'fflate'

test('BCC and tilted hexagonal lattice images, not limited to a 3 by 3 by 3 block',()=>{
 const iron=cluster(example('fe'),0,8)
 assert.equal(iron.length,169)
 assert.equal(iron.filter(a=>Math.abs(a.r-2.4795)<.0001).length,8)
 const hex=example('fgt')
 assert.equal(hex.atoms.filter(a=>a.s==='Fe').length,6)
 assert.equal(hex.atoms.length,12)
 assert.ok(Math.abs(cluster(hex,4,8)[1].r-4.0794/Math.sqrt(3))<1e-6)
 const gst=example('gst')
 assert.deepEqual(['Ge','Sb','Te'].map(s=>gst.atoms.filter(a=>a.s===s).length),[72,72,180])
 assert.equal(cluster(gst,0,3.02).filter(t=>t.s==='Te').length,6)
})
test('DFT primitive cubic, relaxed and hexagonal lattice vectors in Å',()=>{
 for(const [m,d] of [['Si',5.431*Math.sqrt(3)/4],['Fe',2.866*Math.sqrt(3)/2],['C',2.46/Math.sqrt(3)]]){
  const settings=dft(m)
  for(const scale of [1,1.03]){
   const x=readModel(dftXYZ({...settings,a:settings.a*scale}))
   assert.ok(Math.abs(cluster(x,0,4)[1].r-d*scale)<1e-7,m)
  }
 }
})
test('MD XYZ retains the current box, unwrapped positions, and finite boundaries',()=>{
 const f='2\nLattice="10 0 0 0 10 0 0 0 10" Properties=species:S:1:pos:R:3:mass:R:1\nFe -0.5 0 0 55\nGa 11.5 0 0 69'
 const c=cluster(readModel(f),0,4)
 assert.equal(c.length,2);assert.ok(Math.abs(c[1].r-2)<1e-8)
 assert.equal(cluster(readModel(f.replace(/Lattice="[^"]+"/,'')),0,4).length,1)
 assert.throws(()=>readModel(f+'\n'+f))
 assert.throws(()=>readModel('2\nxyz\nFe NaN 0 0\nC 1 1 1'))
})
test('FEFF input retains absorber and excludes FMS from path expansion',()=>{
 const p={...defaults,edge:'L3',polarization:'0,0,2'}
 const model=example('fgt'),jobs=inputs(model,8,p)
 assert.match(jobs.xanes,/FMS 7 0/)
 assert.match(jobs.xanes,/POLARIZATION 0.00000000 0.00000000 1.00000000/)
 assert.doesNotMatch(jobs.exafs,/FMS /)
 assert.match(jobs.exafs,/EDGE L3/)
 assert.match(jobs.exafs,/POTENTIALS\n0 52 Te/)
 assert.match(jobs.exafs,/ATOMS\n0.0000000 0.0000000 0.0000000 0 Te/)
 assert.throws(()=>inputs(model,0,{...p,rpath:9}))
 assert.throws(()=>inputs(model,0,{...p,polarization:'0 0 0'}))
 assert.throws(()=>jobFor(model,[0,8],[1,1],p,'test'))
 const files=unzipSync(inputZip(jobFor(model,[8],[1],p,'test')))
 assert.equal(strFromU8(files['site0/xanes/feff.inp']),jobs.xanes)
})
test('No extrapolation of different site grids or nonmonotone input',()=>{
 assert.deepEqual(meanCurve([{weight:1,rows:[[0,2],[1,4],[2,6]]},{weight:2,rows:[[.5,0],[2.5,4]]}],1),[[1,2],[2,4]])
 assert.throws(()=>table('1 2\n1 3',2))
 const out=transform(Array.from({length:241},(_,i)=>[3+i*.05,Math.sin(2*(3+i*.05)*2.4)]),'hann')
 assert.equal(out.reduce((a,b)=>a[1]>b[1]?a:b)[0],2.4)
})
test('Fe first path agrees with Larch feffpath using linear interpolation and nonzero corrections',()=>{
 const {sites}=readZip(readFileSync(new URL('../src/public/tools/feff/fe.zip',import.meta.url)))
 const p={s02:.86,sigma2:.004,dr:.015,e0:1.5}
 const expected=[-.02495827,-.05705992,-.01090317]
 for(const [i,k] of [3,6,10].entries())assert.ok(Math.abs(contribution(sites[0].paths[0],k,p)-expected[i])<1e-8)
})
for(const p of presets)test(p.id+' • FEFF 10 SCF, raw chi.dat and independent sum of feffNNNN.dat',()=>{
 const {sites,job}=readZip(readFileSync(new URL('../src/public/tools/feff/'+p.id+'.zip',import.meta.url)))
 assert.deepEqual(job.model,example(p.id))
 assert.deepEqual(sites.map(s=>s.weight),p.weights)
 assert.deepEqual(sites.map(s=>s.paths.length),{fe:[32],fgt:[84,51],gst:[7,6,6]}[p.id])
 for(const s of sites){
  const r=calculate([s],initial)
  const calc=r.oscillations.filter(([k])=>k>=3).map(row=>row[2])
  const ref=s.chi.filter(([k])=>k>=3).map(row=>row[1])
  assert.equal(r.count,{fe:[32],fgt:[82,48],gst:[7,6,6]}[p.id][sites.indexOf(s)])
  assert.equal(calc.length,ref.length)
  const error=Math.hypot(...ref.map((x,i)=>x-calc[i]))/Math.hypot(...ref)
  assert.ok(error<.003,'relative L2 error '+error)
  assert.ok(r.near.length>60&&r.far.length>150)
  assert.ok(r.ft.flat().every(Number.isFinite))
  assert.ok(contribution(s.paths[0],5,{...initial,s02:0})===0)
  const one=calculate([s],initial,new Set(s.paths.slice(1).map(t=>t.key)),s.paths[0].key)
  assert.equal(one.count,1)
  assert.ok(one.oscillations.every((a,i)=>a[1]===one.selected[i][1]))
 }
 const r=calculate(sites,initial)
 const ix=100
 const mean=sites.reduce((v,s)=>v+calculate([s],initial).oscillations[ix][1]*s.weight,0)/sites.reduce((v,s)=>v+s.weight,0)
 assert.ok(Math.abs(r.oscillations[ix][1]-mean)<1e-9)
 if(p.id==='fe')assert.ok(Math.abs(r.ft.reduce((a,b)=>a[1]>b[1]?a:b)[0]-2.24)<.03)
})
