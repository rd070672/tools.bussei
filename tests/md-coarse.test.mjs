import {test} from 'node:test'
import assert from 'node:assert/strict'
import {beadDefaults,beadSystem,beadStats,chainCounts,lengths,kg} from '../.vitepress/theme/tools/md/coarse.mjs'
import {simulation,stream} from '../.vitepress/theme/tools/md/engine.mjs'
import {forces} from '../.vitepress/theme/tools/md/forces.mjs'
import {deck} from '../.vitepress/theme/tools/md/decks.mjs'
import {beadDump} from '../.vitepress/theme/tools/md/outputs.mjs'
import {parse} from '../.vitepress/theme/tools/trajectory.mjs'
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)

test('chain construction preserves density, composition, contour and topology',()=>{
 for(const chains of chainCounts)for(const length of lengths)for(const density of [.2,.85,1]){
  const p={...beadDefaults(),length,chains,density,architecture:'block'}
  const {r,L,n,types}=beadSystem(p,stream(7))
  close(n/(L[0]*L[1]*L[2]),density)
  assert.ok(Math.min(...L)>2*kg.R0)
  for(let i=0;i<n;i++){
   assert.equal(types[i],Number(i%length>=length/2))
   if(i%length)close(Math.hypot(...r.slice(3*i,3*i+3).map((x,j)=>x-r[3*i-3+j])),.96)
  }
 }
 const s=beadSystem({...beadDefaults(),architecture:'blend'},stream(7))
 assert.equal(s.types.reduce((a,b)=>a+b,0),s.n/2)
 assert.ok(s.types.every((x,i)=>x===s.types[i-i%16]))
})
test('FENE, WCA and bending give the energy gradient and virial across a periodic face',()=>{
 const p={...beadDefaults(),length:4,bend:4,architecture:'block'},L=[6,6,6],types=[0,0,1,1,0,0,1,1]
 const r=[5.4,0,0,6.36,0,0,7.3,.17,0,8.2,.4,-.2,5.4,1,.12,6.36,1.03,0,7.3,1.21,.1,8.2,1.45,0]
 const f=forces(p,types,true),out=f.compute(r,L),h=1e-6
 const energy=(i,d)=>f.compute(r.map((x,j)=>i===j?x+d:x),L).potential
 for(let i=0;i<r.length;i++)close(out.force[i],(energy(i,-h)-energy(i,h))/(2*h),1e-6)
 const scale=t=>f.compute(r.map(x=>x*t),L.map(x=>x*t)).potential
 close(out.virial,(scale(1-h)-scale(1+h))/(2*h),1e-6)
 const broken=r.slice();broken[0]-=1
 assert.throws(()=>f.compute(broken,L),/FENE/)
})
test('distorted polymer cells match LAMMPS 22 July 2025 update 4, LJ energy per bead and first force',()=>{
 for(const [architecture,bend,e,fx] of [['homo',0,20.3373935261623,36.307220947147],['block',3,22.8739553539921,37.074025821753],['blend',5,20.9623873745637,36.307210770018]]){
  const p={...beadDefaults(),architecture,bend},s=beadSystem(p,stream(42))
  const out=forces(p,s.types,true).compute(s.r.map((v,j)=>v+.01*Math.cos(j*2.2)),s.L)
  close(out.potential/s.n,e);close(out.force[0],fx)
 }
})
test('reduced units, continuous chain dimensions, deterministic thermostat and exports',()=>{
 const p={...beadDefaults(),architecture:'block',bend:2,steps:40}
 const s=simulation(p),b=simulation(p),first=s.frame()
 close(first.stats.temperature,1)
 s.advance(40);b.advance(40)
 const last=s.frame()
 assert.deepEqual(last,b.frame())
 close(last.time,.16)
 assert.ok(last.stats.unlike>0&&last.stats.maxBond<1.5)
 const stats=beadStats({...p,chains:1,length:4},[5,0,0,6,0,0,7,0,0,8,0,0],[6,6,6],[0,0,1,1])
 close(stats.rg,Math.sqrt(1.25));close(stats.end,3)
 const text=beadDump(p,s.meta,[first,last])
 assert.match(text,/id mol type xu yu zu/)
 assert.equal(parse(text).at(-1).step,40)
 const input=deck('chains',{p,first,types:s.meta.types})
 assert.match(input,/angle_coeff 1 2/)
 assert.match(input,/pair_coeff 1 2 3 1/)
 assert.equal(input.match(/create_bonds single\/bond/g).length,p.chains*(p.length-1))
 assert.equal(input.match(/create_bonds single\/angle/g).length,p.chains*(p.length-2))
})
test('NVE conserves total energy and invalid bead inputs fail early',()=>{
 const p={...beadDefaults(),ensemble:'NVE',dt:.001}
 const s=simulation(p),e=s.frame().stats.total
 s.advance(200)
 close(s.frame().stats.total,e,.001)
 for(const bad of [{dt:.06},{chains:0},{architecture:'bad'},{ensemble:'NPT'},{density:0},{length:3.5},{bend:-1}])
  assert.throws(()=>simulation({...p,...bad}))
})
