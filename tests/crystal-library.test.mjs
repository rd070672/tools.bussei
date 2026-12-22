import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {standard} from '../src/public/tools/crystal/cell.mjs'
import {exportCIF,exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {loadScreen} from '../src/public/chemeleon2/screen.mjs'
import {constrain,groupAtoms,groupPlans,invariant,template} from '../src/public/chemeleon2/symmetry.mjs'
import {candidate,formula} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {loadFavorites,snapshotOf,updateFavorites,storageKey} from '../.vitepress/theme/tools/crystal-ai/favorites.mjs'
import demo from '../.vitepress/theme/tools/crystal-ai/demo.json' with {type:'json'}

function proposal(n,pair=[11,17]){
  const atom=groupAtoms(n,pair)
  return {atom,base:[[3,0,0],[0,3.1,0],[0,0,2*atom.length]],
    coords:atom.flatMap((_,i)=>[.24,.36,.56+i*.01]),step:64}
}
test('All 230 group constraints preserve stoichiometry, symmetry, volume per atom and CIF re-expansion',()=>{
  assert.equal(standard.length,230)
  for(const group of standard){
    const n=group.n
    assert.equal(template(n).n,n)
    const initial=proposal(n),output=constrain(initial,n)
    const {model,stats}=candidate([initial,output],43)
    assert.equal(output.atom.length,template(n).counts.reduce((a,b)=>a+b))
    assert.ok(Math.abs(stats.v-18.6)<1e-7)
    assert.ok(invariant(model,n),'group '+n)
    const cif=exportCIF(model,group),other=parse(cif)
    assert.match(cif,new RegExp('_space_group_IT_number '+n+'\\n'))
    assert.equal(formula(other),formula(model))
    assert.ok(invariant(other,n))
  }
  assert.throws(()=>groupAtoms(231,[11,17]))
  assert.throws(()=>groupAtoms(225,[26,26]))
  const {model}=candidate([constrain(proposal(225),225)],2)
  assert.equal(formula(model),'Na4Cl4')
  model.atoms[0].p[0]+=.01
  assert.equal(invariant(model,225),false)
})
test('Hybrid shortlist includes the required element and only the specified partners',async()=>{
  const screen=await loadScreen(p=>readFile(new URL('../src/public/chemeleon2/'+p,import.meta.url)))
  const plans=groupPlans(screen,{group:229,required:[26],allowed:[26,8,22],targets:[{key:0,value:1,tolerance:.3}],count:4})
  assert.equal(plans.length,4)
  for(const [i,{atom,score}] of plans.entries()){
    assert.ok(atom.includes(26)&&atom.every(k=>[8,22,26].includes(k)))
    assert.equal(atom.length,4)
    assert.ok(!i||plans[i-1].score<=score)
  }
})
test('Favorites persist final cells, goals and provenance, avoid duplicates, and remove one entry at a time',()=>{
  const storage=new Map()
  storage.getItem=storage.get
  storage.setItem=storage.set
  const initial={...candidate(demo[0],42),origin:'live'}
  const free=snapshotOf(initial)
  const csp={...candidate([constrain(proposal(225,[26,8]),225)],43),origin:'hybrid',required:26,
    values:[1,0,100,4],targets:[{key:0,value:1,tolerance:.5}],match:true}
  const saved=snapshotOf(csp)
  updateFavorites(storage,free)
  updateFavorites(storage,saved)
  updateFavorites(storage,saved)
  const rows=loadFavorites(storage)
  assert.equal(rows.length,2)
  assert.equal(rows[0].group,225)
  assert.equal(rows[0].required,26)
  assert.equal(rows[0].match,true)
  assert.deepEqual(rows[0].targets,csp.targets)
  assert.deepEqual(rows[0].values,csp.values)
  assert.equal(exportPOSCAR(rows[0].model),exportPOSCAR(csp.model))
  assert.equal(exportPOSCAR(rows[1].model),exportPOSCAR(initial.model))
  assert.equal(updateFavorites(storage,saved,true).length,1)
  assert.equal(loadFavorites(storage)[0].origin,'live')
  storage.set(storageKey,'corrupt')
  assert.throws(()=>updateFavorites(storage,saved))
  assert.equal(storage.get(storageKey),'corrupt')
})
