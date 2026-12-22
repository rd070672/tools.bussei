import test from 'node:test'
import assert from 'node:assert/strict'
import {standard} from '../src/public/tools/crystal/cell.mjs'
import {spaceSymbol} from '../src/public/tools/crystal/space-symbol.mjs'
import {catalog,sampleLabel,sampleCell} from '../src/public/tools/crystal/catalog.mjs'
import {exampleRows} from '../.vitepress/theme/tools/crystal-ai/examples.mjs'
import {snapshotOf,restore} from '../.vitepress/theme/tools/crystal-ai/favorites.mjs'

test('Space-group labels preserve axes, screw indices, and the source symmetry of explicit cells',()=>{
  for(const {n,hm} of standard)assert.equal(spaceSymbol(n).normalize('NFKC'),hm)
  assert.equal(spaceSymbol(19),'P2₁2₁2₁')
  assert.equal(spaceSymbol(89),'P422')
  assert.equal(spaceSymbol(136),'P4₂/mnm')
  assert.equal(spaceSymbol(166),'R-3m')
  const i=catalog.findIndex(([,n,,,,record])=>n===1&&record?.sg===194)
  assert.ok(sampleLabel(i).endsWith('（P6₃/mmc）'))
  assert.equal(sampleCell(i).name,sampleLabel(i))
  assert.equal(sampleLabel(catalog.findIndex(([name])=>name.endsWith(' HfO₂'))),'斜方晶 HfO₂（Pca2₁）')
})
test('AI examples retain their estimated group in favorites without imposing CIF symmetry',()=>{
  for(const [material,groups] of [['TiO2',['R-3m','P4₂/mnm']],['FePt',['C2/m','C2/m']]]){
    for(const [i,row] of exampleRows(material).entries()){
      const saved=restore(snapshotOf(row))
      assert.ok(saved.model.name.includes('（'+groups[i]+'）'))
      assert.equal(saved.group,undefined)
    }
  }
})
