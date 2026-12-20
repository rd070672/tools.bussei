import test from 'node:test'
import assert from 'node:assert/strict'
import {jarvisSamples,jarvisCredit} from '../src/public/tools/crystal/jarvis.mjs'
import {basis,cell,standard,det} from '../src/public/tools/crystal/cell.mjs'
import {exportCIF,exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import records from '../src/public/tools/crystal/jarvis.json' with {type:'json'}

test('全423件の JARVIS 計算セルで体積、原子数と構造ファイルの出典を保つ',()=>{
 assert.equal(new Set(jarvisSamples.map(r=>r[5].jid)).size,423)
 for(const [i,[name,n,params,sites,note,record]] of jarvisSamples.entries()){
  assert.equal(n,1)
  const input=cell(basis(params),sites.map(([s,...p])=>({s,p})),standard[0].ops,name,note)
  assert.equal(input.atoms.length,sites.length)
  assert.ok(Math.abs(det(input.base)-det(records[i][5]))<1e-6)
  input.credit=jarvisCredit(record.jid)
  for(const text of [exportCIF(input),exportPOSCAR(input)]){
   assert.ok(text.includes(record.jid)&&text.includes('creativecommons.org/licenses/by/4.0/'))
   assert.equal(parse(text).atoms.length,sites.length)
  }
 }
})
