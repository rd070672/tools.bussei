import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../.vitepress/theme/tools/xray-data.json' with { type: 'json' }
import { elementData, energyText, selection } from '../.vitepress/theme/tools/xray.mjs'
import { symbols } from '../src/public/tools/crystal/cell.mjs'

const elements=data.map(elementData)
test('118元素の周期表、吸収端と蛍光線の収録範囲', () => {
  assert.deepEqual(elements.map(e=>e.symbol),symbols)
  assert.equal(new Set(elements.map(e=>e.row+','+e.col)).size,118)
  assert.equal(new Set(elements.map(e=>e.name)).size,118)
  assert.equal(elements.flatMap(e=>e.levels).length,799)
  assert.equal(elements.flatMap(e=>e.rays).length,617)
  for (const e of elements) {
    assert.ok(e.name && e.col>=1 && e.col<=18 && e.row>=1 && e.row<=9)
    assert.equal(!!e.levels.length,e.z<=98)
    assert.equal(!!e.rays.length,e.z>=3 && e.z<=95)
    for (const l of e.levels) assert.ok(l.energy>0 && l.orbital)
    for (const r of e.rays) {
      const {edge,ray}=selection(e,r.to,r.id)
      assert.equal(ray,r)
      assert.equal(edge.label,r.target)
      assert.ok(r.energy>0 && r.source)
    }
  }
})
test('Fe K、Cu K、Au L・M の代表値、電子の向き、単位換算', () => {
  const fe=selection(elements[25],'K','Ka1')
  assert.equal(fe.edge.energy,7112)
  assert.equal(fe.ray.energy,6403.84)
  assert.equal(fe.ray.source,'L₃')
  assert.equal(energyText(fe.ray.energy,'keV'),'6.40384')
  assert.equal(selection(elements[28],'K','Kb1').ray.energy,8905.29)
  const au=selection(elements[78],'L3','La1')
  assert.equal(au.edge.energy,11919)
  assert.equal(au.ray.energy,9713.3)
  assert.equal(au.ray.source,'M₅')
  assert.equal(selection(elements[78],'M5').ray.source,'N₇')
})
test('空孔に対応する線だけを図示し、欠測をゼロで補わない', () => {
  assert.equal(selection(elements[25],'L1','Ka1').ray,undefined)
  assert.equal(selection(elements[25],'L2','Ka1').ray.label,'Lβ₁')
  assert.equal(selection(elements[0],'L3').edge.id,'K')
  assert.equal(selection(elements[0],'K').ray,undefined)
  assert.equal(selection(elements[5],'K').ray.label,'Kα')
  assert.equal(selection(elements[117],'K').edge,undefined)
})
