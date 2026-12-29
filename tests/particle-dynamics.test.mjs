import {test} from 'node:test'
import assert from 'node:assert/strict'
import {particles,models,defaults,interaction,network} from '../.vitepress/theme/tools/particles/particles.mjs'
import {dipole,rotors,rotate} from '../.vitepress/theme/tools/particles/dipoles.mjs'
import {conductivity,coalescence} from '../.vitepress/theme/tools/particles/transport.mjs'
import {beadDefaults} from '../.vitepress/theme/tools/md/coarse.mjs'
import {contact} from '../.vitepress/theme/tools/particles/contacts.mjs'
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
// The physics checks use small, short samples; the shipped defaults are larger.
const quick={colloid:{side:4,steps:3000},magnet:{side:4,steps:3000},powder:{side:4,steps:1500},sinter:{side:4},electrode:{side:4,steps:1500}}
function run(mode,params={}){
 const p={...defaults(mode),...quick[mode],...params},s=particles(p)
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
test('sphere DLVO and arbitrary dipole directions agree with the negative energy gradient',()=>{
 for(const mode of ['colloid','magnet'])for(const x of [.84,.92,1.12,1.84,2.1]){
  const p=defaults(mode),r=[x,.24,.31],f=[0,0,0],h=1e-6,u=[.6,.8,0,0,.8,-.6]
  const H=new Float64Array(6)
  const energy=(q,m=u,g=[],field=new Float64Array(6))=>mode==='colloid'?interaction(p,...q,2,g):dipole(m,field,0,3,...q,2,p.coupling,g)
  energy(r,u,f,H)
  for(let k=0;k<3;k++){
   const e=d=>energy(r.map((v,j)=>j===k?v+d:v))
   close(f[k],(e(-h)-e(h))/(2*h),1e-5)
  }
  if(mode==='magnet')for(let k=0;k<6;k++){
   const e=d=>energy(r,u.map((v,j)=>j===k?v+d:v))
   close(H[k],(e(-h)-e(h))/(2*h),1e-5)
  }
 }
 const u=rotors(5,()=>.25)
 rotate(u,new Float64Array(15),3,.001,()=>.2)
 for(let i=0;i<15;i+=3)close(Math.hypot(...u.slice(i,i+3)),1)
})
test('Hertz compression, Coulomb sliding and paired torques',()=>{
 const p=defaults('powder'),history=new Map(),spin=new Float64Array(6),torque=spin.slice(),force=[]
 contact(p,history,1,spin,torque,0,3,[0,10,0,0,0,0],.99,0,0,.99,true,force)
 close(force[0],.001)
 close(force[1],-p.friction*.001)
 close(torque[2]+torque[5],-.99*force[1])
})
test('conductivity matches three series resistors in a periodic cubic box',()=>{
 const result=conductivity([1,1,1],[[0,1,0],[1,2,0],[2,0,1]],[0,0,0,1,0,0,2,0,0],[3,3,3],100,10,.5)
 close(result.sigmaX,1/(9*10*100e-9))
 assert.ok(result.residual<1e-10)
 const uneven=conductivity([1,1,1],[[0,1,0],[1,2,0],[2,0,1]],[0,0,0,.99,0,0,2,0,0],[3,3,3],100,10,.5)
 close(uneven.sigmaX,1/(3*10*100e-9*(2+Math.exp(2))))
 assert.ok(uneven.residual<1e-10)
})
test('two-sphere coalescence conserves volume and starts with x²/R² proportional to time',()=>{
 for(const time of [0,1e-6,.3,1,10]){
  const {radius,neck,distance}=coalescence(time),c=distance/radius
  close((2-c)*(1+c)**2*radius**3,4)
  close(neck**2+distance**2,radius**2)
  if(time===1e-6)close(neck**2/time,1,2e-6)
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
 const a=run('sinter'),b=run('sinter',{viscosity:1e7})
 assert.ok(b.neck>0&&a.shrink>b.shrink)
 const coarse=run('sinter',{steps:80})
 close(a.shrink,coarse.shrink,.0001)
 close(a.neck,coarse.neck,.00001)
 close(coarse.seconds,1)
 assert.ok(run('electrode',{additive:45}).spanning>run('electrode',{additive:15}).spanning)
})
test('the default electrode percolates and sintering stops before pores vanish',()=>{
 const full=run('electrode',{side:defaults('electrode').side,steps:defaults('electrode').steps})
 assert.equal(full.spanning,1);assert.ok(full.sigmaX>0)
 const end=run('sinter',{surface:.45})
 assert.ok(end.packing>85&&end.packing<100)
 assert.throws(()=>particles({...defaults('sinter'),surface:.46}),/0\.45/)
})
test('a semidilute stiff chain opens wider than a flexible chain',()=>{
 const size=bend=>run('cg',{bend,length:8,steps:4000}).end
 assert.ok(size(5)>1.3*size(0))
 for(const a of ['blend','block'])assert.equal(beadDefaults(a).density,.85)
 assert.equal(defaults('composite').density,.85)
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
