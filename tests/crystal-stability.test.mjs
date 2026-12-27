import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadNetwork} from '../src/public/chemeleon2/screen.mjs'
import {sampleCell,catalog} from '../src/public/tools/crystal/catalog.mjs'
import {loadStability,stabilityMetrics as meta,energiesFromPrediction,stabilityFields,stabilityColumns} from '../.vitepress/theme/tools/crystal-ai/stability.mjs'

const read=path=>readFile(new URL('../src/public/chemeleon2/'+path,import.meta.url))
test('MP-20 inference reproduces both signed PyTorch outputs and rejects corrupt weights',async()=>{
  const predict=await loadNetwork(await read('screen-v1/stability.bin'),meta.sha,109,2)
  const result=predict(meta.check.x)
  for(const [i,y] of meta.check.y.entries()){
    assert.ok(Math.abs(result[i]-y)<1e-4)
    assert.ok(meta.mae[i]<meta.medianBaseline[i])
  }
  await assert.rejects(loadStability(async()=>new Uint8Array(12)),/weights/)
})
test('Units and signs obey the elemental reference and the lower convex envelope',()=>{
  assert.deepEqual(energiesFromPrediction([-.32,26]),{formation:-.32,above:26})
  assert.deepEqual(energiesFromPrediction([-.5,-1]),{formation:-.5,above:0})
  assert.deepEqual(energiesFromPrediction([.12,20]),{formation:.02,above:20})
  assert.deepEqual(energiesFromPrediction([-.5,12],true),{formation:.012,above:12})
  assert.equal(energiesFromPrediction([NaN,0]),null)
  assert.equal(stabilityColumns.split(',').length,stabilityFields(null).length)
  assert.deepEqual(stabilityFields({formation:0,above:0}),[0,0])
})
test('Energy predictions use geometry, preserve chemical identity, and exclude unsupported cells',async()=>{
  const predict=await loadStability(read)
  const cell=sampleCell(catalog.findIndex(([label])=>label.includes('Fe₃GeTe₂')))
  const model={...cell,atoms:cell.atoms.map(a=>({...a,s:a.s==='Ge'?'Ga':a.s}))}
  const first=predict(model)
  assert.ok(first.formation<0&&first.above>=0)
  const reversed=predict({...model,atoms:model.atoms.slice().reverse()})
  for(const key of ['formation','above'])assert.ok(Math.abs(first[key]-reversed[key])<1e-10)
  const scaled={...model,base:model.base.map(v=>v.map(x=>x*1.05))}
  assert.notDeepEqual(first,predict(scaled))
  assert.equal(predict({...model,atoms:[...model.atoms,...model.atoms]}),null)
  for(const a of [{s:'?'},{s:'Fe',occ:.84}]){
    assert.equal(predict({...model,atoms:[a]}),null)
  }
})
