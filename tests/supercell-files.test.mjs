import assert from 'node:assert/strict'
import test from 'node:test'
import {init,prepare} from '../.vitepress/theme/tools/sqs.mjs'
import {supercell} from '../src/public/tools/crystal/cell.mjs'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {exportCIF,exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
for(const i of [0,3]){
 test('repeat '+init(i).kind+' SQS cell and preserve sites in CIF and POSCAR',()=>{
  const {g,atoms}=prepare(init(i))
  const model={base:g.cell,atoms:g.pos.map((p,j)=>({s:g.names[atoms[j]],p}))}
  const big=supercell(model,[2,1,2])
  const sites=m=>m.atoms.map(({s,p})=>s+p.map(x=>Math.round(x*1e7)%1e7).join(',')).sort()
  assert.equal(big.atoms.length,4*g.n)
  for(const text of [exportCIF(big),exportPOSCAR(big),exportPOSCAR(big,'Cartesian')]){
   const out=parse(text)
   assert.deepEqual(sites(out),sites(big))
   for(let j=0;j<3;j++)assert.ok(Math.abs(Math.hypot(...out.base[j])-Math.hypot(...big.base[j]))<1e-7)
  }
  assert.throws(()=>supercell(model,[20,20,20]))
 })
}
