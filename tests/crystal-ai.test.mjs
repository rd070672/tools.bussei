import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadModel} from '../src/public/chemeleon2/chemeleon.mjs'
import {build,candidate,metrics,diffraction,reference,formula} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import examples from '../.vitepress/theme/tools/crystal-ai/examples.json' with {type:'json'}
import demo from '../.vitepress/theme/tools/crystal-ai/demo.json' with {type:'json'}
import pytorch from './chemeleon-reference.json' with {type:'json'}
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {exportCIF,exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {viewerInput} from '../.vitepress/theme/tools/md/viewer.mjs'
import {destinations,openStructure} from '../.vitepress/theme/tools/structure-transfer.mjs'

test('MP-20 browser denoiser and decoder agree with quantized PyTorch reference',async()=>{
  const net=await loadModel(path=>readFile(new URL('../src/public/chemeleon2/'+path,import.meta.url)))
  const z=Float32Array.from(pytorch.z)
  const result={noise:net.noise(z,23),...net.decode(z)}
  assert.deepEqual(result.atom,pytorch.atom)
  for(const key of ['noise','coords','lattice']){
    assert.equal(result[key].length,pytorch[key].length)
    result[key].forEach((v,i)=>assert.ok(Math.abs(v-pytorch[key][i])<.001,key+' '+i))
  }
  assert.throws(()=>net.sample(21,42))
  const updates=[]
  const frames=net.sample(3,83,(step,snapshot)=>{
    if(!snapshot)return
    assert.equal(snapshot.step,step)
    updates.push(structuredClone(snapshot))
  })
  assert.deepEqual(updates,frames)
  assert.deepEqual(frames.map(f=>f.step),[1,5,10,15,20,25,30,35,40,45,50])
  assert.equal(candidate(frames,83).model.atoms.length,3)
})

test('Every example is a periodic cell and survives both file formats',()=>{
  assert.equal(Object.keys(examples).length,21)
  for(const rows of Object.values(examples)){
    assert.equal(rows.length,2)
    assert.equal(formula(build(rows[0])),formula(build(rows[1])))
    for(const r of rows)assert.ok(r.group && [r.energy,r.moment,r.force].every(Number.isFinite))
  }
  for(const s of [...demo.map((f,i)=>candidate(f,i+42).model),...Object.values(examples).flat().map(build)]){
    const values=metrics(s)
    assert.ok(values.density>0 && values.distance>0)
    for(const file of [exportCIF(s),exportPOSCAR(s)]){
      const other=parse(file)
      assert.equal(formula(other),formula(s))
      assert.ok(Math.abs(metrics(other).v-values.v)<1e-6)
    }
  }
})
test('Fe3GeTe2 candidates and ideal reference differ in XRD and reach DFT and MD intact',()=>{
  const cells=examples.Fe3GeTe2.map(build)
  const ideal=reference('Fe3GeTe2')
  assert.equal(ideal.atoms.length,12)
  assert.deepEqual([...cells,ideal].map(s=>+diffraction(s).max.toFixed(2)),[33.44,31.38,30.48])
  for(const s of cells){
    const file=exportPOSCAR(s)
    const input=fromText(file,false)
    assert.equal(input.structure.sites.length,12)
    const md=viewerInput(file)
    assert.equal(md.frames[0].atoms.length,12)
    assert.deepEqual(md.frames[0].atoms.map(a=>a.el),input.structure.sites.map(a=>a[0]))
  }
})
test('Transfer the chosen POSCAR only to the new tab, including /crystal/ trailing slash',()=>{
  const text=exportPOSCAR(build(examples.Fe3GeTe2[1]))
  try{
    for(const target of Object.keys(destinations)){
      let url
      const child={sessionStorage:new Map(),location:{replace:value=>url=value}}
      child.sessionStorage.setItem=child.sessionStorage.set
      global.window={open:()=>child}
      global.document={documentElement:{lang:'ja'}}
      openStructure(target,text,'crystal-ai')
      assert.equal(child.opener,null)
      assert.equal(url,'/tools/'+target+(target==='crystal'?'/':'')+'?from=crystal-ai')
      assert.equal(child.sessionStorage.get('bussei:'+target+':input'),text)
    }
    assert.throws(()=>openStructure('unknown',text,'crystal-ai'))
  }finally{delete global.window;delete global.document}
})
