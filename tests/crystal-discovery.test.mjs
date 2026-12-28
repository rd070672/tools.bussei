import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadScreen,evaluateTargets,rankSubstitutions} from '../src/public/chemeleon2/screen.mjs'
import {createSearch} from '../src/public/chemeleon2/search.mjs'
import {newTargets,validateTargets,substitutions,hasSubstitution} from '../.vitepress/theme/tools/crystal-ai/formula.mjs'
import {predictElastic} from '../.vitepress/theme/tools/crystal-ai/elastic.mjs'
import {candidate} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {snapshotOf,restore} from '../.vitepress/theme/tools/crystal-ai/favorites.mjs'
const read=path=>readFileSync(new URL('../src/public/chemeleon2/'+path,import.meta.url))
const screen=await loadScreen(read)
const pool=screen.meta.elements.flatMap((v,i)=>v?[i+1]:[])
const plans=substitutions('Fe3XTe2',2,pool)
const targets=[{key:1,mode:'bounds',lower:.02,upper:null,scale:.02}]

test('X substitutes a single distinct element, preserving formula, Z, parentheses and Xe',()=>{
  assert.equal(plans.length,74)
  assert.equal(new Set(plans.map(p=>p.formula)).size,74)
  assert.ok(plans.every(p=>p.atom.length===12&&new Set(p.atom).size===3))
  assert.deepEqual(plans.find(p=>p.formula==='Fe3GaTe2').atom,[26,26,26,26,26,26,31,31,52,52,52,52])
  assert.equal(hasSubstitution('XeF2'),false)
  assert.deepEqual(substitutions('Xe(XO)₂X',1,[54,26,8])[0].atom,[54,26,26,26,8,8])
  assert.throws(()=>substitutions('Fe3XTe2',4,pool))
  assert.throws(()=>substitutions('Fe3XTe2',2,[26,31]))
  assert.throws(()=>substitutions('Fe3XTe2',2,[26,52]))
  assert.throws(()=>substitutions('Fe3XX0',2,pool))
})
test('Rank by composition without discarding potential hits or using missing energy labels',()=>{
  const ranked=rankSubstitutions(screen,{plans,seed:43,targets})
  assert.equal(ranked.length,74)
  assert.ok(ranked[0].match)
  assert.deepEqual(ranked,rankSubstitutions(screen,{plans,seed:43,targets:[...targets,{key:4}]}))
  assert.ok(ranked.some(p=>p.formula==='Fe3GaTe2'))
})
test('Search spends one trial per ranked plan up to the requested count and saves the pattern',async()=>{
  const hits=[]
  let summary
  const run=createSearch(read,data=>{
    if(data.error)throw Error(data.error)
    if(data.done)summary=data
    if(data.frames)hits.push(data)
  })
  const job={seed:43,plans:plans.slice(0,4),targets,count:2,steps:64}
  await run(job)
  assert.equal(summary.attempts,job.count)
  const expected=rankSubstitutions(screen,job).slice(0,job.count)
  assert.deepEqual(hits.map(h=>h.formula),expected.map(p=>p.formula))
  assert.deepEqual(hits.map(h=>h.seed),[43,44])
  assert.equal(new Set(hits.map(h=>h.formula)).size,2)
  const row={...candidate(hits[0].frames,hits[0].seed),origin:'target',pattern:'Fe3XTe2',units:2,input:hits[0].formula,targets}
  assert.equal(restore(snapshotOf(row)).pattern,'Fe3XTe2')
  hits.length=0
  summary=undefined
  await run({...job,count:8,plans:plans.slice(0,1)})
  assert.equal(summary.attempts,1)
  assert.deepEqual(hits.map(h=>h.formula),[plans[0].formula])
})

test('Energy criteria act only after generation and support negative formation energy',()=>{
  const rows=newTargets()
  for(const t of rows)Object.assign(t,{enabled:true,mode:'bounds'})
  rows[1].lower=.02
  rows[4].upper=0
  rows[5].upper=50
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

test('Elastic estimates use volume per atom, support signed Poisson limits and reject missing estimates',()=>{
  const [g,e,nu]=predictElastic([11,17],2.82**3)
  assert.ok(Math.abs(e-2*g*(1+nu))<1e-9)
  assert.ok(Math.abs(g-10.5607184)<1e-5)
  assert.equal(predictElastic([0],10),null)
  const rows=newTargets()
  rows[0].enabled=false
  Object.assign(rows[8],{enabled:true,lower:-.2,upper:.3})
  const t=validateTargets(rows)
  assert.ok(evaluateTargets([0,0,0,0,0,0,g,e,nu],t).match)
  assert.equal(evaluateTargets([],t).match,false)
  rows[8].upper=.6
  assert.throws(()=>validateTargets(rows))
})
