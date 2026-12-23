import test from 'node:test'
import assert from 'node:assert/strict'
import {computed,shallowRef,nextTick,effectScope} from 'vue'
import {useDiffraction} from '../.vitepress/theme/tools/crystal-ai/useDiffraction.mjs'
import {exampleRows} from '../.vitepress/theme/tools/crystal-ai/examples.mjs'
import {formula} from '../.vitepress/theme/tools/crystal-ai/analysis.mjs'

test('XRD checkboxes track structures through selection, sorting, appending and changing the data set',async()=>{
  const scope=effectScope()
  try{
    const [first,second]=exampleRows('TiO2')
    const [third,fourth]=exampleRows('FePt')
    const rows=shallowRef([first,second,third]),selected=shallowRef(first),dark=shallowRef(false)
    const xrd=scope.run(()=>useDiffraction(rows,selected,r=>formula(r.model),dark))
    const visible=computed(()=>xrd.curves.value.map(s=>s.model))
    const colors=xrd.curves.value.map(s=>s.color)
    assert.equal(new Set(colors).size,3)
    assert.equal(xrd.standards.value.length,1)
    xrd.toggle(xrd.generated.value[1])
    assert.deepEqual(visible.value,[first.model,third.model])
    assert.equal(xrd.curves.value[1].color,colors[2])
    xrd.toggle(xrd.standards.value[0])
    assert.equal(xrd.curves.value.length,3)
    selected.value=third
    await nextTick()
    assert.deepEqual(visible.value,[first.model,third.model])
    rows.value=[second,first,third,fourth]
    await nextTick()
    assert.deepEqual(visible.value,[first.model,third.model,fourth.model])
    xrd.show([xrd.primary.value])
    assert.deepEqual(visible.value,[third.model])
    xrd.show([])
    assert.equal(visible.value.length,0)
    xrd.show(xrd.generated.value)
    assert.equal(visible.value.length,4)
    xrd.toggle(xrd.matches.value.find(s=>s.model===first.model))
    assert.equal(visible.value.length,3)
    dark.value=true
    await nextTick()
    assert.deepEqual(visible.value,[second.model,third.model,fourth.model])
    const replacement=exampleRows('TiO2')
    rows.value=replacement
    selected.value=replacement[0]
    await nextTick()
    assert.deepEqual(visible.value,replacement.map(r=>r.model))
  }finally{scope.stop()}
})
