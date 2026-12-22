import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadCSP} from '../src/public/chemeleon2/csp.mjs'
import {loadScreen,descriptor,proposals,difference} from '../src/public/chemeleon2/screen.mjs'
import {parseFormula,newTargets,validateTargets} from '../.vitepress/theme/tools/crystal-ai/formula.mjs'
import {candidate,formula} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {viewerInput} from '../.vitepress/theme/tools/md/viewer.mjs'
import ref from './csp-reference.json' with {type:'json'}

const read=p=>readFile(new URL('../src/public/chemeleon2/'+p,import.meta.url))
function close(a,b,tol){
  assert.equal(a.length,b.length)
  a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<tol,[x,b[i],i].join(' ')))
}

test('Formula parser preserves element counts including parentheses, subscripts and Z',()=>{
  assert.deepEqual(parseFormula('TiO₂',2),{formula:'TiO2',atom:[22,22,8,8,8,8]})
  assert.deepEqual(parseFormula('Ca(OH)2').atom,[20,8,8,1,1])
  assert.equal(parseFormula('Ca3(PO4)2').atom.length,13)
  assert.equal(parseFormula('Fe',20).atom.length,20)
  for(const input of ['','Ca()','Ab','naCl','(Fe','Fe)O','0','3Fe','Ti0O','Ti01','Na0.5Cl','(OH)11','Fm','Fe@'])
    assert.throws(()=>parseFormula(input),input)
  for(const z of [0,1.5,7,NaN])assert.throws(()=>parseFormula('TiO2',z))
})

test('CSP agrees with quantized PyTorch and generates a transferable NaCl cell',async()=>{
  const net=await loadCSP(read)
  const result=net.predict(ref.atom,ref.t,ref.p,ref.L)
  for(const key of ['coords','lattice'])close(result[key],ref[key],.005)
  for(const a of [[],[0],[100],Array(21).fill(8)])assert.throws(()=>net.sample(a,43,64))
  assert.throws(()=>net.sample([11,17],43,32))
  let progress=0
  const medium=net.sample([11,17],43,128,step=>assert.equal(step,++progress))
  assert.equal(progress,128)
  assert.deepEqual(medium.map(f=>f.step),[1,16,32,48,64,80,96,112,128])
  assert.equal(formula(candidate(medium,43).model),'NaCl')
  const updates=[]
  const frames=net.sample([11,17],43,64,(step,snapshot)=>{
    assert.equal(snapshot.step,step)
    updates.push(structuredClone(snapshot))
  })
  assert.equal(updates.length,64)
  assert.deepEqual(frames.map(f=>updates[f.step-1]),frames)
  assert.notDeepEqual(updates[0].coords,updates.at(-1).coords)
  assert.deepEqual(frames.map(f=>f.step),[1,8,16,24,32,40,48,56,64])
  for(const f of frames)assert.deepEqual(f.atom,[11,17])
  const {model,stats}=candidate(frames,43)
  assert.equal(formula(model),'NaCl')
  assert.ok(stats.density>0)
  const file=exportPOSCAR(model)
  assert.deepEqual(fromText(file,false).structure.sites.map(a=>a[0]),['Na','Cl'])
  assert.deepEqual(viewerInput(file).frames[0].atoms.map(a=>a.el),['Na','Cl'])
  const {atom,base,coords}=frames.at(-1)
  const features=descriptor(atom,base,coords)
  assert.equal(features.length,109)
  close(features,descriptor(atom,base,coords.map(x=>x+1)),1e-10)
  assert.ok((await loadScreen(read)).structure(features).every(Number.isFinite))
})

test('Property models agree with Python and use a normalized multi-target distance',async()=>{
  const screen=await loadScreen(read)
  for(const key of ['composition','structure']){
    const {x,y}=screen.meta[key].check
    close(screen[key](x),y,.0002)
  }
  const targets=newTargets()
  targets[3].enabled=true
  const active=validateTargets(targets)
  assert.equal(active.length,2)
  assert.equal(difference([2,0,0,5],active),0)
  assert.ok(Math.abs(difference([2.3,0,0,4.5],active)-1)<1e-10)
  assert.throws(()=>validateTargets([]))
  targets[3].tolerance=0
  assert.throws(()=>validateTargets(targets))
})

test('Property targets change the shortlist while preserving constraints and seed reproducibility',async()=>{
  const screen=await loadScreen(read)
  const options={allowed:[8,16,26,22,23,28,12,99],required:[26],maximum:6,seed:43,count:4,
    targets:[{key:0,value:3,tolerance:.3}]}
  const pick=proposals(screen,options)
  assert.equal(pick.length,4)
  assert.deepEqual(proposals(screen,options),pick)
  assert.notDeepEqual(proposals(screen,{...options,targets:[{key:1,value:.12,tolerance:.01}]}).map(p=>p.atom),pick.map(p=>p.atom))
  for(const {atom,score} of pick){
    assert.ok(atom.includes(26)&&atom.length<=6&&new Set(atom).size<=4)
    assert.ok(atom.every(z=>options.allowed.includes(z)&&z!==99))
    assert.ok(Number.isFinite(score)&&score>=pick[0].score)
  }
  assert.deepEqual(proposals(screen,{...options,maximum:1})[0].atom,[26])
  assert.deepEqual(proposals(screen,{...options,required:[1]}),[])
})
