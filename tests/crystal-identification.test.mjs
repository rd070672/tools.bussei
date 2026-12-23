import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initSync} from '@spglib/moyo-wasm'
import {identify} from '../.vitepress/theme/tools/crystal-ai/crystallography.mjs'
import {crystalColumns,crystalFields,siteLabel,volume} from '../.vitepress/theme/tools/crystal-ai/cellFacts.mjs'
import {referencesFor} from '../src/public/tools/crystal/phase-library.mjs'
import {matcher,measured} from '../src/public/tools/crystal/phase-match.mjs'
import {searchPhases} from '../src/public/tools/crystal/phase-search.mjs'
import {sampleCell} from '../src/public/tools/crystal/catalog.mjs'
import {powder} from '../src/public/tools/crystal/powder.mjs'
import {primitive} from '../src/public/tools/crystal/cell.mjs'
import {exampleRows} from '../.vitepress/theme/tools/crystal-ai/examples.mjs'
import {samples,localModel,decodeExample} from '../.vitepress/theme/tools/rietveld-data.mjs'

initSync({module:readFileSync(new URL('./moyo_wasm_bg.wasm',import.meta.resolve('@spglib/moyo-wasm')))})
const cubic=referencesFor().next().value.model
const options={low:10,high:90,width:.15,wave:1.54056}
test('Hafnia cells, site multiplicities and CSV remain consistent under translation and inversion of basis order',()=>{
  const phases=[...referencesFor(cubic)]
  assert.deepEqual(phases.map(x=>identify(x.model,.1).number),[225,137,14,29])
  const original=primitive(cubic)
  assert.equal(original.atoms.length,3)
  const cell={base:original.base.slice().reverse(),atoms:original.atoms.map(a=>({...a,p:a.p.slice().reverse().map(t=>t+.134)}))}
  const snapshot=JSON.stringify(cell)
  const result=identify(cell,.1)
  assert.equal(JSON.stringify(cell),snapshot)
  assert.equal(result.number,225)
  assert.equal(result.count,12)
  assert.deepEqual(result.sites.map(siteLabel),['Hf 4a','O 8c'])
  assert.ok(Math.abs(volume(result.base)/volume(cell.base)-4)<1e-7)
  for(const value of [result,{error:'analysis'}])assert.equal(crystalFields(cell,value,.1).length,crystalColumns.split(',').length)
  assert.equal(identify({...cell,atoms:[{...cell.atoms[0],occ:.4}]},.1).error,'species')
  assert.deepEqual(exampleRows('TiO2').map(r=>identify(r.model,.1).number),[166,136])
})
test('Peak matching handles background, favorites, composition filters and lattice changes',()=>{
  const p=powder(cubic,options)
  const data={x:Array.from(p.curve,(_,i)=>10+i*p.step),y:Array.from(p.curve,(y,i)=>50+i*.003+2*y)}
  const args={...options,data,filter:['Hf','O'],samples:samples.map(localModel),favorites:[]}
  const hits=searchPhases(args)
  assert.equal(hits.count,4)
  assert.match(hits.top[0].name,/Fm-3m/)
  assert.ok(hits.top[0].score>.99)
  const expanded={...cubic,base:cubic.base.map(v=>v.map(x=>x*1.01))}
  const fit=matcher(powder(expanded,options))(p)
  assert.equal(fit.scale,1.01)
  assert.ok(fit.score>.99&&fit.score>fit.raw)
  const saved=searchPhases({...args,onlySaved:true,favorites:[sampleCell(1),cubic]})
  assert.equal(saved.count,1)
  assert.equal(saved.top[0].favorite,2)
  assert.throws(()=>measured({x:[10,90],y:[30,30]},10,90),/flat/)
})
test('Published Fe measurement includes its refinement model after filtering',()=>{
  const s=samples[3]
  const data=decodeExample(s,readFileSync(new URL('../src/public/data/rietveld/'+s.path,import.meta.url)))
  const result=searchPhases({data,low:s.range[0],high:s.range[1],wave:s.wave,filter:['Fe'],samples:samples.map(localModel),favorites:[]})
  assert.ok(result.top.some(r=>r.index===3&&r.score>.85))
})
