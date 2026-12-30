import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {conversion} from '../.vitepress/theme/tools/coupling/quantum/solve.mjs'
import {milestones,transfer} from '../.vitepress/theme/tools/coupling/milestones.mjs'

for(const [id,folder,file=id] of [
 ['dft-md','vibration','dft-md-si'],['dft-pf','alloy','dft-pf-sige'],['dft-fem','fracture'],
 ['dft-llg','quantum'],['dft-llg','quantum','dft-llg-loop'],['md-pf','front','eam/md-pf-ni'],
 ['md-fem','fracture'],['pf-fem','transform'],['pf-llg','domains']
]){
 test('Coupled response and displayable events: '+file,async()=>{
   const {unpack}=await import('../.vitepress/theme/tools/coupling/'+folder+'/archive.mjs')
   const {p,rows,bank}=unpack(Uint8Array.from(gunzipSync(readFileSync('src/public/tools/'+file+'.bin'))).buffer)
   const frames=rows.filter(r=>id==='dft-md'?r.frame:id==='md-pf'?r.snapshot:true)
   const {series,links}=milestones(id,frames,p)
   const inputs=transfer(id,p,frames.at(-1).stats,id==='dft-llg'?conversion(p,bank):null)
   assert.equal(inputs.length,2)
   assert.ok(inputs.flatMap(r=>r.numbers).every(v=>!/(NaN|—|undefined)/.test(v)))
   assert.equal(series.length,2)
   assert.ok(series.every(t=>t.points.flat().every(Number.isFinite)&&t.points.length===frames.length&&t.points.at(-1)[0]===100))
   assert.equal(links[0].i,0)
   assert.equal(links.at(-1).i,frames.length-1)
   assert.ok(links.some(t=>t.i>0&&t.i<frames.length-1))
   if(file==='dft-llg-loop'){
     const s=rows.map(r=>r.stats)
     assert.deepEqual([s[0].field,s[p.steps/2].field,s.at(-1).field],[300,-300,300])
     assert.equal(links.length,4)
     for(const {i} of links.slice(1,-1))assert.ok(s[i-1].projection*s[i].projection<0)
     assert.ok(s.every(t=>t.norm<1e-10))
   }
   if(id==='md-fem'){
     const t=rows.at(-1).stats
     assert.ok(t.advance>10&&Math.abs(t.defect)/t.work<.012)
     assert.ok(rows.every(r=>r.stats.forceError<1e-5))
   }
 })
}
test('Nonuniform frames, non-jumping vacancy and missing samples',()=>{
 const r=[0,4,5].map(step=>({stats:{step,correction:0,progress:.06,old:1,next:0}}))
 const data=milestones('vacancy',r,{spring:0})
 assert.equal(data.series[0].points[1][0],80)
 assert.equal(data.links[1].label,'中間')
 assert.equal(milestones('vacancy',r.slice(0,1),{}),null)
 delete r[1].stats.progress
 assert.equal(milestones('vacancy',r,{}),null)
})

test('PF–FEM response and selected load component agree in both readouts',()=>{
 const s={sx:10,sy:20,tau:5,phase:.2}
 for(const [bc,component,value] of [['x','σxx',10],['y','σyy',20],['shear','τxy',5]]){
   const line=transfer('pf-fem',{bc},s)[0]
   assert.equal(line.numbers[0],component+' = '+value+' MPa')
 }
})
