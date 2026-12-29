import {test} from 'node:test'
import assert from 'node:assert/strict'
import {particles,models,defaults,interaction,network} from '../.vitepress/theme/tools/particles/particles.mjs'
import {trajectory,chainSettings} from '../.vitepress/theme/tools/particles/exchange.mjs'
import {pairParameters,pairValue} from '../.vitepress/theme/tools/md/forces.mjs'
import {beadDump,dump} from '../.vitepress/theme/tools/md/outputs.mjs'
import {parse} from '../.vitepress/theme/tools/trajectory.mjs'
const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
test('old MD polymer links preserve variable-length controls and reject partial data',()=>{
 const cells=[7,2,3,1,0].map(v=>['s',v])
 cells.push(...[.84,3,5,1,1,1,123,.004,81].map(v=>['n',String(v)]))
 const read=()=>chainSettings('#settings='+encodeURIComponent(JSON.stringify([2,cells])))
 const p=read()
 assert.deepEqual([p.architecture,p.length,p.chains,p.ab,p.steps,p.seed],['block',12,16,5,123,81])
 cells[4][1]=1
 cells.splice(9,2)
 assert.equal(read().ensemble,'NVE')
 cells.pop()
 assert.throws(read)
})
function run(mode,params={}){
 const p={...defaults(mode),...params},s=particles(p)
 s.advance(p.steps)
 return s.frame().stats
}
test('all seven particle models reproduce trajectories regardless of sampling',()=>{
 for(const mode of Object.keys(models)){
  const p={...defaults(mode),steps:40},s=particles(p),b=particles(p)
  assert.throws(()=>particles({...p,steps:-1}))
  const first=s.frame()
  s.advance(20);s.frame();s.advance(20);b.advance(40)
  const last=s.frame()
  assert.deepEqual(last,b.frame())
  assert.ok(Object.values(last.stats).every(Number.isFinite))
  const data=trajectory(p,s.meta,[first,last],1,5)
  close(data.frames[1].atoms[0].r[0],last.r[0]*50)
  assert.equal(data.frames[1].time,undefined)
  if(s.meta.species){
   const text=dump(s.meta,[first,last])
   assert.doesNotMatch(text,/mass|element/)
   assert.equal(parse(text).at(-1).step,40)
  }
  assert.throws(()=>trajectory(p,s.meta,[first],0,null))
 }
})
test('regularized DLVO and dipole forces agree with the negative energy gradient',()=>{
 for(const mode of ['colloid','magnet'])for(const x of [.84,.92,1.12,1.84]){
  const p=defaults(mode),r=[x,.24,.31],f=[],h=1e-6
  interaction(p,...r,2,.7,f)
  const outside=[1,1,1]
  assert.equal(interaction(p,2.1,0,0,2,.7,outside),0)
  assert.deepEqual(outside,[0,0,0])
  for(let k=0;k<3;k++){
   const u=d=>interaction(p,...r.map((v,j)=>j===k?v+d:v),2,.7,[])
   close(f[k],(u(-h)-u(h))/(2*h),1e-5)
  }
 }
})
test('conduction requires winding, not a single seam contact or an insulating bridge',()=>{
 const edges=[[0,1,1],[1,2,0],[2,0,0]]
 assert.equal(network([1,1,1],edges.slice(0,2),true).spanning,0)
 assert.equal(network([1,1,0],edges,true).spanning,0)
 assert.deepEqual(network([1,1,1],edges,true),{largest:100,spanning:1})
})
test('fixed seed examples distinguish screening, alignment, compression and neck growth',()=>{
 assert.ok(run('colloid',{screen:.03}).coord>run('colloid',{screen:.3}).coord)
 assert.ok(run('magnet').order>run('magnet',{field:0}).order)
 close(run('powder').packing,63)
 const a=run('sinter'),b=run('sinter',{shrinkage:0})
 assert.ok(b.neck>0&&a.shrink>b.shrink)
 assert.ok(run('electrode',{additive:45}).spanning>run('electrode',{additive:15}).spanning)
})
test('composite fillers have no molecule ID, with differentiable attraction only at the interface',()=>{
 const p=defaults('composite'),s=particles(p),pair=pairParameters(p)[1]
 const rows=beadDump(p,s.meta,[s.frame()]).trim().split('\n').slice(9)
 assert.equal(rows.filter(row=>row.split(' ')[1]==='0').length,p.filler*p.length)
 for(const r of [1.07,1.21,1.49]){
  const h=1e-6
  close(pairValue(r,pair)[1],(pairValue(r+h,pair)[0]-pairValue(r-h,pair)[0])/(2*h))
 }
 assert.deepEqual(pairValue(1.5,pair),[0,0])
})
