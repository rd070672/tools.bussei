import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from '../.vitepress/theme/tools/md/presets.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'
import {relaxFilm,filmTolerance} from '../.vitepress/theme/tools/md/relax.mjs'

for(const [material,dim,potential] of [['Cu',3,'sc'],['Ar',2,'lj'],['Ni',2,'morse']]){
 test('Film relaxation preserves trajectory and anchors: '+potential,()=>{
  const p={...defaults('film',material),dim,potential}
  const model=simulation(p)
  model.advance(20)
  const frame=model.frame(),before=frame.r.slice()
  const {after,trace,converged}=relaxFilm(p,model.meta,frame)
  assert.deepEqual(frame.r,before)
  assert.ok(trace.length>1)
  assert.ok(Math.abs(trace[0][1]/model.meta.types.length-frame.stats.potential)<1e-10)
  assert.ok(trace.slice(1).every((row,i)=>row[1]<trace[i][1]))
  assert.ok(converged&&trace.at(-1)[2]<=filmTolerance(p))
  assert.equal(relaxFilm(p,model.meta,frame,{limit:1}).converged,false)
  assert.ok(model.meta.groups.includes(1))
  model.meta.groups.forEach((group,i)=>{
   if(group===1)assert.equal(after.disp[i],0)
   if(dim===2)assert.equal(after.r[3*i+2],before[3*i+2])
  })
 })
}
