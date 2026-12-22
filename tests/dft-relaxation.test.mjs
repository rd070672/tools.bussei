import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,series} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cell} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {problem} from '../.vitepress/theme/tools/dft/analysis.mjs'
import {relax,relaxationPlan,withCoordinates,cellMetrics,relaxationCSV} from '../.vitepress/theme/tools/dft/relaxation.mjs'
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y)
const params=(material,relaxMode='full')=>({...defaults(material),task:'volume',relaxMode,cut:20,mesh:1})
const values=p=>relaxationPlan(p).variables.map(x=>x.value)
const result=(p,free,converged=true)=>({p,volume:cell(p).volume,step:{free},converged})
test('PdCoO2 full: independent a, c, O z with real verification of every optimum',()=>{
 const p=params('PdCoO2'),input=structuredClone(p)
 const targets=[2.8,17.87,.115],seen=[]
 const {result:r,report}=relax(p,q=>{
   seen.push(q)
   const [a,c,z]=values(q)
   return result(q,(a-targets[0])**2+(c-targets[1])**2+120*(z-targets[2])**2)
 })
 assert.deepEqual(p,input)
 assert.equal(report.reason,'')
 assert.equal(report.calls,16)
 assert.ok(seen.includes(r.p))
 report.final.forEach((v,i)=>close(v,targets[i]))
 assert.equal(cell(r.p).type,'rhombo')
 close(cell(r.p).atoms[3].p[0],-.115)
 assert.equal(relaxationCSV(report).length,19)
})
test('positions only leaves vectors unchanged; volume only preserves coordinates and c/a',()=>{
 const p=params('PdCoO2','ions')
 const {result:r}=relax(p,q=>{
   const t=cellMetrics(q);assert.deepEqual(t.vectors,cellMetrics(p).vectors)
   return result(q,(t.sites[2][1][2]-.113)**2)
 })
 close(values(r.p)[0],.113)
 const volume={...r.p,relaxMode:'volume'}
 assert.equal(series(volume).length,5)
 for(const q of series(volume)){
   assert.deepEqual(cellMetrics(q).sites,cellMetrics(r.p).sites)
   close(cell(q).A[2][2],cell(r.p).A[2][2])
 }
})
test('preset symmetry, graphene vacuum, and independent Fe and Te coordinates',()=>{
 for(const m of ['Si','Fe','Co2MnGa','Cu','Fe4N']){
   assert.equal(relaxationPlan(params(m)).isotropic,true)
   assert.equal(problem(params(m,'ions')),'noPositions')
 }
 const carbon=withCoordinates(params('C'),[2.52])
 close(cellMetrics(carbon).vectors[2][2],12)
 const f=withCoordinates(params('Fe3GeTe2'),[4.1,16,.176,.091])
 const atoms=cell(f).atoms
 close(atoms[0].p[2],.676);close(atoms[3].p[2],-.176)
 close(atoms[8].p[2],.591);close(atoms[11].p[2],-.091)
 close(cellMetrics(f).vectors[2][2],16)
})
test('skew uploaded cell: 6 metric variables, translation removed, selected sites only',()=>{
 const p={...params('Si'),material:'Custom',a:4,structure:{a:4,
   A:[[0,1,0],[-1,.2,0],[.1,.2,1.1]],sites:[['Si',[0,0,0]],['Si',[.4,.3,.4]],['Si',[.7,.7,.7]]]}}
 const v=values(p);assert.equal(v.length,12)
 const check=withCoordinates(p,v)
 cellMetrics(check).vectors.flat().forEach((x,i)=>close(x,cellMetrics(p).vectors.flat()[i]))
 v[1]+=.12;v[4]+=1;v[9]+=.01
 values(withCoordinates(p,v)).forEach((x,i)=>close(x,v[i]))
 const ions={...p,relaxMode:'ions',mobile:2}
 assert.equal(values(ions).length,3)
 const q=withCoordinates(ions,[.41,.31,.4])
 assert.deepEqual(q.structure.A,p.structure.A)
 assert.deepEqual(q.structure.sites[2],p.structure.sites[2])
 assert.equal(q.structure.sites[1][1][0],.41)
})
test('no reuse of failed, flat or boundary scans; later sweeps stay within budget',()=>{
 const p=params('PdCoO2','ions')
 assert.equal(relax(p,q=>result(q,1,false)).report.reason,'scf')
 assert.equal(relax(p,q=>result(q,values(q)[0])).report.reason,'edge')
 assert.equal(relax(p,q=>result(q,1)).report.reason,'flat')
 const {report}=relax({...p,relaxMode:'full',cycles:3},q=>{
   const [a,c,z]=values(q)
   return result(q,(a-2.81)**2+(c-17.8)**2+10*(z-.113)**2)
 })
 assert.equal(report.reason,'')
 assert.ok(report.calls<=report.limit)
})
