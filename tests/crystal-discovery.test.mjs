import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initSync} from '@spglib/moyo-wasm'
import {loadScreen,evaluateTargets} from '../src/public/chemeleon2/screen.mjs'
import {discover,scanLimit} from '../.vitepress/theme/tools/crystal-ai/discovery.mjs'
import {discoveryTargets,validateTargets} from '../.vitepress/theme/tools/crystal-ai/formula.mjs'
import {parseFormula} from '../.vitepress/theme/tools/crystal-ai/formula.mjs'
import {constrainFormula,positions} from '../.vitepress/theme/tools/crystal-ai/joint.mjs'
import {candidate} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {snapshotOf,restore} from '../.vitepress/theme/tools/crystal-ai/favorites.mjs'
initSync({module:readFileSync(new URL('./moyo_wasm_bg.wasm',import.meta.resolve('@spglib/moyo-wasm')))})
const screen=await loadScreen(path=>readFileSync(new URL('../src/public/chemeleon2/'+path,import.meta.url)))
const config={marks:{26:'must',52:'must'},size:3,group:194,maximum:20,units:0,seed:43,targets:validateTargets(discoveryTargets())}
const search=(extra={})=>discover(screen,{...config,...extra})

test('Fe + Te finds Fe3GaTe2 without supplying Ga or the formula',()=>{
  const {records,total}=search()
  assert.equal(records.length,total)
  assert.equal(new Set(records.map(r=>r.formula)).size,total)
  for(const {unit,z} of records){
    assert.equal(new Set(unit).size,3)
    assert.ok(unit.includes(26)&&unit.includes(52))
    assert.ok(unit.length*z<=20)
  }
  const hit=records.find(r=>r.formula==='Fe3GaTe2')
  assert.equal(hit.z,2)
  assert.ok(hit.match&&hit.values[1]>=.02)
  const frame={step:64,atom:parseFormula(hit.formula,hit.z).atom,base:[[5,0,0],[0,5,0],[0,0,10]],coords:Array.from({length:36},(_,i)=>.012*i)}
  const result=constrainFormula(frame,194,positions(194),null,43)
  const row={...candidate([{...result,units:2}],43),input:hit.formula,origin:'discovery',targets:config.targets,values:hit.values}
  const saved=restore(snapshotOf(row))
  assert.equal(saved.group,194)
  assert.equal(saved.input,hit.formula)
  assert.deepEqual(saved.targets,config.targets)
})

test('Wildcard substitutes once per distinct allowed element and respects fixed Z and exclusions',()=>{
  const pattern='Fe3XTe2'
  const {records}=search({pattern})
  assert.equal(records.length,screen.meta.elements.filter(Boolean).length-2)
  assert.equal(new Set(records.map(r=>r.x)).size,records.length)
  assert.ok(records.every(r=>r.z===2&&r.x!==26&&r.x!==52))
  assert.ok(!search({pattern,marks:{...config.marks,31:'omit'}}).records.some(r=>r.x===31))
  assert.deepEqual(search({pattern,marks:{...config.marks,31:'use'}}).records.map(r=>r.formula),['Fe3GaTe2'])
  assert.throws(()=>search({pattern,units:1}),/empty/)
  assert.throws(()=>search({pattern,maximum:11}),/empty/)
  assert.throws(()=>search({pattern:'Fe3GaTe2'}),/pattern/)
  assert.throws(()=>search({pattern:'Fe3XTe2',size:4}),/pattern/)
  assert.throws(()=>search({marks:{...config.marks,31:'must',32:'must'}}),/elements/)
  assert.equal(search({pattern:'Cu2XSnS4',marks:{30:'must'},group:82,size:4}).records[0].formula,'Cu2ZnSnS4')
})

test('Sample large quaternary spaces deterministically without duplicating formulas',()=>{
  const opts={size:4,group:1,marks:{},targets:[]}
  const first=search(opts)
  assert.ok(first.total>scanLimit)
  assert.equal(new Set(first.records.map(r=>r.formula)).size,scanLimit)
  assert.ok(first.records.every(r=>new Set(r.unit).size===4))
  assert.deepEqual(search(opts).records.slice(0,5),first.records.slice(0,5))
  assert.notEqual(search({...opts,seed:22}).records[0].formula,first.records[0].formula)
})

test('Energy criteria act only after generation and support negative formation energy',()=>{
  const rows=discoveryTargets()
  rows[4].lower=-.5
  const targets=validateTargets(rows)
  assert.deepEqual(evaluateTargets([0,.02,40,6,-.5,50],targets),{score:0,match:true})
  assert.equal(evaluateTargets([0,.02,40,6,.1,50],targets).match,false)
  assert.equal(evaluateTargets([0,.02,40,6,-.5,51],targets).match,false)
  assert.equal(evaluateTargets([0,.02,40,6],targets).score,Infinity)
  rows[5].lower=-1
  assert.throws(()=>validateTargets(rows))
  for(const t of rows)t.lower=t.upper=''
  assert.deepEqual(validateTargets(rows,true),[])
})
