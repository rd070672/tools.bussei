import test from 'node:test'
import assert from 'node:assert/strict'
import {examples} from '../.vitepress/theme/tools/neb/examples.mjs'
import {defaults,runBand,setup} from '../.vitepress/theme/tools/neb/band.mjs'
import {connect,endpoint,interpolate} from '../.vitepress/theme/tools/neb/images.mjs'
import {nextJump,runKinetics,transitionRate} from '../.vitepress/theme/tools/neb/kinetics.mjs'
import {readProfile} from '../.vitepress/theme/tools/neb/path.mjs'
import {readNpy,checkMC} from '../.vitepress/theme/tools/particles/mc.mjs'
import {mcDefaults} from '../.vitepress/theme/tools/particles/models.mjs'
import {npy} from '../.vitepress/theme/tools/nano-image.mjs'

const base=[[6,0,0],[0,6,0],[0,0,6]]
const state=r=>({base,atoms:[-1,1].map(sign=>({s:'H',p:[.5+sign*r/12,.5,.5]}))})
const images=connect(state(1),state(2),3).images
function well({atoms}){
 const x=6*(atoms[1].p[0]-atoms[0].p[0])-1.5
 const f=4*x*(x*x-.25)
 return {converged:true,step:{free:(x*x-.25)**2},forces:[[f,0,0],[-f,0,0]]}
}
function simulate(settings={},evaluate=well,extra=[]){
 const messages=[]
 const reason=runKinetics(images,{...defaults,method:'otf',jumps:6,...settings},extra,evaluate,runBand,d=>messages.push(d))
 return {...messages.at(-1),reason}
}
test('KMC reuses the saddle in both directions and reproduces seeded residence times',()=>{
 const a=simulate()
 assert.deepEqual(a.events,simulate().events)
 assert.equal(a.reason,'kinetic')
 assert.equal(a.edges.length,1)
 assert.equal(a.events.length,6)
 for(const [i,e] of a.events.entries()){
  assert.equal(e.from,i%2)
  assert.equal(e.barrier,.0625)
  assert.ok(e.time>(a.events[i-1]?.time??0))
  assert.equal(e.rate,transitionRate(defaults,e.barrier))
 }
 assert.ok(transitionRate({...defaults,temperature:900},.0625)>a.events[0].rate)
})
test('multiple channels compete by rate, reverse barrier uses the same saddle',()=>{
 const edges=[{a:0,b:1,forward:.1,reverse:.2,status:'accepted'},{a:0,b:2,forward:.1,reverse:.3,status:'accepted'}]
 const jump=nextJump(edges,0,0,defaults,()=>.75)
 assert.equal(jump.to,2)
 assert.equal(jump.total,2*jump.rate)
 assert.equal(nextJump(edges,2,0,defaults,()=>.2).barrier,.3)
 assert.equal(nextJump(edges,2,0,{...defaults,temperature:1},()=>.2).reason,'clock')
})
test('no event is invented for unconverged electronic structure or monotone paths',()=>{
 const failed=simulate({},()=>({converged:false,step:{free:0}}))
 assert.equal(failed.edges[0].status,'scf')
 assert.equal(failed.reason,'noevent')
 assert.equal(failed.events.length,0)
 const flat=simulate({},()=>({converged:true,step:{free:0},forces:[[0,0,0],[0,0,0]]}))
 assert.equal(flat.edges[0].status,'endpoint')
 assert.equal(flat.events.length,0)
})
test('off-lattice perturbs and quenches on each first visit; equivalent candidates merge',()=>{
 const result=simulate({method:'off',kick:.01,trials:2,merge:.05})
 assert.equal(result.reason,'kinetic')
 assert.equal(result.states.length,2)
 assert.equal(result.search.filter(v=>v.reason==='duplicate').length,4)
 assert.equal(simulate({method:'off'},()=>({converged:false})).reason,'start')
})
test('example structures accept every kinetic method with fixed cells and reject invalid parameters',()=>{
 for(const example of examples)for(const method of ['otf','off']){
  const path=interpolate(example.texts,8,'initial')
  assert.ok(setup(path.images,{...defaults,method}).limit>0)
 }
 assert.throws(()=>endpoint(' '),/empty/)
 assert.throws(()=>setup(images,{...defaults,method:'off',temperature:0}),/kinetics/)
 assert.throws(()=>setup(images,{...defaults,method:'otf',steps:1}),/settings/)
})
test('CSV profile with whitespace and BOM; empty data must not silently become zero',()=>{
 assert.deepEqual(readProfile('\ufeffs_A, energy_eV\n0, -1\n1,  2\n2\t -3'),[[0,0],[1,3],[2,-2]])
 assert.throws(()=>readProfile('0,0\n1,,2\n2,2'))
})
test('oversized Nano label array requires explicit resize, preserves integer labels and obstacles',async()=>{
 const data=Int32Array.from({length:512*512},(_,i)=>i%512<10?-1:i%512<256?5:20)
 const bytes=await npy(data,{nx:512,ny:512}).arrayBuffer()
 assert.throws(()=>readNpy(bytes),e=>e.resize===true)
 const resized=readNpy(bytes,true)
 assert.equal(resized.n,192);assert.equal(resized.h,192)
 assert.deepEqual([...new Set(resized.imported)],[-1,1,2])
 checkMC({...mcDefaults('grain'),...resized})
})
