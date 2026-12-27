import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {referencePart,assess,keyFor,sameGroup} from '../.vitepress/theme/tools/crystal-ai/sun.mjs'
import {axisViews,axisVector,angles} from '../.vitepress/theme/tools/axis-views.mjs'
import {rotate} from '../.vitepress/theme/tools/polytope.mjs'
import {initSync} from '@spglib/moyo-wasm'
import {createHash} from 'node:crypto'
import {primitiveCell,equivalent,bijective} from '../.vitepress/theme/tools/crystal-ai/periodic-match.mjs'
import {compareHull,relaxCell} from '../.vitepress/theme/tools/crystal-ai/strict-dft.mjs'
import index from '../.vitepress/theme/tools/crystal-ai/strict-index.json' with {type:'json'}
import {unpack} from '../.vitepress/theme/tools/crystal-ai/mp20.mjs'
import {basis,supercell} from '../src/public/tools/crystal/cell.mjs'
initSync({module:readFileSync(new URL('./moyo_wasm_bg.wasm',import.meta.resolve('@spglib/moyo-wasm')))})
const refs=key=>JSON.parse(readFileSync(new URL('../src/public/chemeleon2/reference-v1/'+referencePart(key)+'.json',import.meta.url)))[key]??[]

test('Reduced composition lookup is independent of atom order and formula units',()=>{
  const key=keyFor({atoms:'Ga Te Te Fe Fe Fe Ga Te Te Fe Fe Fe'.split(' ').map(s=>({s}))})
  assert.equal(key,'Fe3Ga1Te2')
  assert.ok(refs(key).some(r=>r.src==='XRD'&&r.sg===194))
  assert.ok(refs('Na1Cl1').some(r=>sameGroup(r.sg,225)&&r.gap>0))
  assert.ok(refs('Fe1').some(r=>r.id==='mp-13'&&r.above===0))
  assert.ok(sameGroup('P6_3/mmc',194))
  assert.ok(!sameGroup('P6_3/mmc',225))
  assert.equal(keyFor({atoms:[{s:'Fe',occ:.9}]}),null)
})
test('Periodic matching reduces primitive/supercells, handles origins, rotations and species assignment',()=>{
  const base=basis([3,3,3,90,90,90])
  const model={base,atoms:[{s:'Fe',p:[0,0,0]},{s:'Fe',p:[.5,.5,.5]}]}
  const prim=primitiveCell(model)
  const translated={base,atoms:model.atoms.map(a=>({...a,p:a.p.map(v=>v+.26)})).reverse()}
  assert.ok(equivalent(prim,primitiveCell(translated)))
  assert.ok(equivalent(prim,primitiveCell(supercell(model,[2,1,1]))))
  assert.ok(!equivalent(prim,primitiveCell({...model,base:basis([4,4,4,90,90,90])})))
  const ab={base,atoms:[{s:'Na',p:[0,0,0]},{s:'Cl',p:[.5,.5,.5]}]}
  const moved=structuredClone(ab)
  moved.atoms[1].p[0]=.29
  assert.ok(!equivalent(primitiveCell(ab),primitiveCell(moved)))
  assert.ok(bijective([[0,1],[0],[1,2]]))
  assert.equal(bijective([[0],[0],[1,2]]),false)
})
test('An unrelaxed prediction, failed lookup or an incomplete coordinate set cannot yield SUN',()=>{
  const match={matches:[],duplicates:[],checkedIds:['mp-13']}
  assert.deepEqual(assess(match,[],true).flags,[null,true,true])
  assert.equal(assess(match,[{id:'other'}],true).novel,null)
  assert.equal(assess({...match,matches:['mp-13']},[],true).novel,false)
  assert.equal(assess({...match,duplicates:[3]},[],true).unique,false)
  assert.equal(assess({...match,hull:{stable:true}},[],true).sun,true)
  assert.equal(assess({...match,hull:{stable:true}},null,true).sun,null)
  assert.equal(assess({...match,hull:{stable:false}},[],true).sun,false)
  assert.equal(assess(match,[],false).unique,null)
  assert.equal(assess({error:'dataset'},[],true).sun,null)
})
test('Every released coordinate partition is present, conserved and verified',()=>{
  const seen=new Set()
  for(const [i,sha] of index.parts.entries()){
    const data=readFileSync(new URL('../src/public/chemeleon2/strict-mp20/'+i+'.json',import.meta.url),'utf8').trimEnd()+'\n'
    assert.equal(createHash('sha256').update(data).digest('hex'),sha)
    for(const [system,groups] of Object.entries(JSON.parse(data))){
      assert.equal(index.systems[system],i)
      for(const [key,entries] of Object.entries(groups))for(const e of entries){
        const m=unpack(e)
        assert.equal(keyFor(m),key)
        assert.ok(!seen.has(m.id))
        seen.add(m.id)
        if(m.id==='mp-13'){
          const prim=primitiveCell(m)
          assert.equal(prim.nums.length,1)
          assert.ok(equivalent(prim,primitiveCell(supercell(m,[2,2,1]))))
        }
      }
    }
  }
  assert.equal(seen.size,45229)
})
test('Common-phase hull and relaxation require complete, converged evidence',()=>{
 const mono=s=>({atoms:[{s}]})
 const candidate={model:{atoms:[{s:'Na'},{s:'Cl'}]},energy:-1.8}
 const phases=[{model:mono('Na'),energy:-1},{model:mono('Cl'),energy:-2}]
 assert.ok(compareHull(candidate,phases).stable)
 assert.throws(()=>compareHull(candidate,phases.slice(1)),/pure/)
 const result=compareHull(candidate,[...phases,{...candidate,energy:-2}])
 assert.equal(result.stable,false)
 assert.ok(Math.abs(result.above-200)<1e-8)
 const start={base:basis([3,3,3,90,90,90]),atoms:[{s:'Al',p:[0,0,0]}]}
 assert.throws(()=>relaxCell(start,()=>({forces:[[1,0,0]],free:1})),/relax/)
 const done=relaxCell(start,()=>({forces:[[0,0,0]],free:-1}))
 assert.equal(done.energy,-1)
 assert.equal(done.force,0)
 assert.deepEqual(done.stress,[0,0,0,0,0,0])
})
test('[100] uses the actual direct a vector before [001], even in a skew cell',()=>{
  assert.deepEqual(axisViews.map(a=>a.label),['[100]','[001]','[111]'])
  const base=[[2,3,1],[-2,1,0],[1,2,6]]
  for(const {indices} of axisViews){
    const dir=axisVector(indices,base)
    const [x,y]=rotate(dir,...angles(dir,true))
    assert.ok(Math.hypot(x,y)<1e-10)
  }
  assert.deepEqual(axisVector([1,0,0],base),base[0])
})
