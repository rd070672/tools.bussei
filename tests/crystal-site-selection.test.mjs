import test from 'node:test'
import assert from 'node:assert/strict'
import meta from '../src/public/chemeleon2/screen-v1/manifest.json' with {type:'json'}
import {groupAtoms,groupPlans} from '../src/public/chemeleon2/symmetry.mjs'

test('Automatic site selection respects each of the 230 reduced compositions',()=>{
  for(let group=1;group<=230;group++){
    const options={group,seed:43,count:8}
    const plans=groupPlans({meta},options)
    assert.deepEqual(plans,groupPlans({meta},{...options,pair:[0,0]}))
    assert.equal(plans.length,8)
    const combinations=new Set()
    for(const {atom} of plans){
      const pair=[...new Set(atom)]
      assert.equal(pair.length,2)
      assert.ok(pair.every(z=>meta.elements[z-1]>0))
      assert.deepEqual(atom,groupAtoms(group,pair))
      combinations.add(pair.sort((a,b)=>a-b).join(','))
    }
    assert.equal(combinations.size,8)
  }
})

test('A and B stay on their respective sites when only the opposite site is free',()=>{
  const options={group:229,count:8,seed:123}
  const run=pair=>groupPlans({meta},{...options,pair})
  for(const z of [83,82,72,73,77,45,40,41,51,60,62,64]){
    for(const i of [0,1]){
      const pair=i?[0,z]:[z,0]
      const plans=run(pair)
      assert.equal(new Set(plans.map(p=>p.atom.join(','))).size,8)
      for(const {atom} of plans){
        const order=[...new Set(atom)]
        assert.equal(order[i],z)
        assert.deepEqual(atom,groupAtoms(229,order))
      }
    }
  }
  assert.deepEqual(run([83,82]),[{atom:groupAtoms(229,[83,82])}])
  assert.throws(()=>run([83,83]),/elements/)
  assert.throws(()=>run([0,2]),/elements/)
  assert.notDeepEqual(run([0,0]),groupPlans({meta},{...options,seed:124}))
})
