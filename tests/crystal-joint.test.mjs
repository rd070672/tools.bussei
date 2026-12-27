import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initSync} from '@spglib/moyo-wasm'
import {parseFormula} from '../.vitepress/theme/tools/crystal-ai/formula.mjs'
import {prototypes,prototypeFor} from '../.vitepress/theme/tools/crystal-ai/prototypes.mjs'
import {identify} from '../.vitepress/theme/tools/crystal-ai/crystallography.mjs'
import {positions,constrainFormula,allocate,compatibleZ,coordinates} from '../.vitepress/theme/tools/crystal-ai/joint.mjs'
import {candidate} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'
import {snapshotOf,restore} from '../.vitepress/theme/tools/crystal-ai/favorites.mjs'
import {standard,basis,cell} from '../src/public/tools/crystal/cell.mjs'
import {exportCIF,exportPOSCAR} from '../src/public/tools/crystal/export.mjs'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {template,invariant} from '../src/public/chemeleon2/symmetry.mjs'

initSync({module:readFileSync(new URL('./moyo_wasm_bg.wasm',import.meta.resolve('@spglib/moyo-wasm')))})
test('Wyckoff multiplicities use the viewer Hall settings in every space group',()=>{
  for(let n=1;n<=230;n++){
    const raw=basis(template(n).params)
    for(const w of positions(n)){
      const p=coordinates(w.coordinates,[.125327,.238782,.475679])
      assert.equal(cell(raw,[{s:'Fe',p}],standard[n-1].ops).atoms.length,w.m,n+w.letter)
    }
  }
})

test('Fe3GaTe2 requires Z=2 in 194. Fixed sites cannot repeat, variable sites can',()=>{
  const unit=parseFormula('Fe3GaTe2').atom
  assert.deepEqual(compatibleZ(unit,positions(194)),[2])
  assert.equal(allocate(unit,positions(194)),null)
  assert.equal(allocate([1,2],[{m:1,free:false}]),null)
  assert.equal(allocate([1,2],positions(1)).length,2)
  assert.deepEqual(compatibleZ(parseFormula('Cu2ZnSnS4').atom,positions(82)),[2])
  assert.equal(prototypeFor(194,parseFormula('Te4Ga2Fe6').atom),prototypes[0])
  assert.equal(prototypeFor(194,parseFormula('Fe3GeTe2',2).atom),undefined)
  assert.deepEqual(compatibleZ(parseFormula('LiFePO4').atom,positions(225)),[])
})

const cases=[...prototypes,{formula:'Fe3GeTe2',z:2,group:194},{formula:'BaTiO3',z:1,group:221},
  {formula:'LiMgAlSi',z:4,group:216},{formula:'Cu2ZnSnSe4',z:2,group:82},{formula:'LiFePO4',z:2,group:1}]
for(const {formula,z,group} of cases){
  test(formula+' preserves formula and requested symmetry through favorites and export',()=>{
    const {atom}=parseFormula(formula,z)
    const frame={atom,base:[[5,0,0],[0,5,0],[0,0,.8*atom.length]],
      coords:atom.flatMap((z,i)=>[.21+i*.07,.31+i*.05,.83-i*.03]),step:64}
    const guide=prototypeFor(group,atom)
    const project=()=>constrainFormula(frame,group,positions(group),guide,43)
    const final=project()
    assert.deepEqual(final,project())
    assert.deepEqual([...final.atom].sort(),[...atom].sort())
    const row={...candidate([{...final,units:z}],43),origin:'formula',input:formula}
    const saved=restore(JSON.parse(JSON.stringify(snapshotOf(row))))
    assert.equal(saved.group,group)
    assert.equal(saved.assignment,guide?'literature':'automatic')
    assert.equal(saved.units,z)
    const model=saved.model
    const cif=exportCIF(model,standard[group-1])
    assert.ok(cif.includes(saved.assignment+' sites | Z='+z))
    for(const cell of [model,parse(cif),parse(exportPOSCAR(model))]){
      assert.equal(cell.atoms.length,atom.length)
      assert.ok(invariant(cell,group))
      assert.equal(identify(cell,.1).number,group)
      assert.equal(identify(cell,.01).number,group)
      assert.deepEqual(cell.atoms.map(a=>a.s).sort(),model.atoms.map(a=>a.s).sort())
    }
    if(formula==='Fe3GaTe2'){
      assert.equal((cif.match(/^Fe\d+ Fe /gm)||[]).length,2)
      assert.ok(model.atoms.some(a=>a.s==='Fe'&&Math.abs(a.p[0]-2/3)<1e-6&&Math.abs(a.p[2]-.75)<1e-6))
    }
  })
}
