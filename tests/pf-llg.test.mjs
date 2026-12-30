import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {defaults,presets,issue} from '../.vitepress/theme/tools/coupling/domains/settings.mjs'
import {initial,phase,diffusion} from '../.vitepress/theme/tools/coupling/domains/phase.mjs'
import {magnet} from '../.vitepress/theme/tools/coupling/domains/spin.mjs'
import {simulation,inspect,hysteresis,crossing} from '../.vitepress/theme/tools/coupling/domains/solve.mjs'
import {pack,unpack} from '../.vitepress/theme/tools/coupling/domains/archive.mjs'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {multiscale} from '../.vitepress/theme/tools/menu.mjs'
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const p={...defaults(),n:32,steps:6,inner:3,axis:26,tilt:14}
test('Header and overview use the same eight routes and names',()=>{
 assert.deepEqual(multiscale.items.slice(0,-1).map(i=>i.text),models.map(m=>m.name))
 assert.equal(models.at(-1).id,'pf-llg')
 assert.equal(existsSync('src/tool-llg-fem.md'),false)
})
test('Magnetic chemical potential and effective field match energy derivatives',()=>{
 const {c,m}=initial(p),f=magnet(p),i=17*32+15,N=c.length,eps=1e-5
 const run=()=>f.evaluate(c,m,.025,-.03,true)
 const base=run()
 const E=()=>run().stats.magnetic*N
 const perturb=(a,k)=>{
   const t=a[k];a[k]=t+eps;const hi=E();a[k]=t-eps;const lo=E();a[k]=t;return (hi-lo)/(2*eps)
 }
 close(perturb(c,i),base.muMag[i],2e-7)
 for(let j=3*i;j<3*i+3;j++)close(perturb(m,j),-base.maps.ms[i]*.001*base.B[j],2e-7)
 const d=base.maps
 close(d.exMu[i]+d.anMu[i]+d.dMu[i]+d.zMu[i],base.muMag[i])
 const step=diffusion(p)
 const full=phase(p,c,base.muMag),none=phase(p,c,new Float64Array(N))
 const u=step(c,full.mu,p.dt),v=step(c,none.mu,p.dt)
 assert.ok(u.some((x,i)=>Math.abs(x-v[i])>1e-6))
 close(u.reduce((s,v)=>s+v,0)/N,p.mean,1e-12)
})
test('No magnetic feedback for composition-independent constants',()=>{
 const q={...p,ms1:p.ms0,a1:p.a0,k1:p.k0}
 const {c,m}=initial(q)
 assert.ok(magnet(q).evaluate(c,m,.25,.1).muMag.every(v=>v===0))
})
test('Conserved diffusion, normalized LLG and energy descent in all presets',()=>{
 for(const [material,params] of Object.entries(presets)){
  const q={...p,...params,material}
  const rows=Array.from(simulation(q))
  let prev=Infinity
  for(const {stats:s} of rows){
   close(s.mean,q.mean,1e-12)
   assert.ok(s.norm<1e-12&&s.min>0&&s.max<1&&s.total<prev+1e-10)
   close(s.dMag+s.dPF,rows[0].stats.total-s.total)
   prev=s.total
  }
  const a=unpack(pack(q,rows)),final=a.rows.at(-1)
  const maps=inspect(q)(final)
  assert.deepEqual(maps.c,rows.at(-1).c)
  assert.ok(maps.wall.every(Number.isFinite))
  assert.throws(()=>unpack(pack(q,rows).slice(0,-1)))
 }
})
test('Sweeps freeze the selected composition and interpolate only genuine crossings',()=>{
 const row=simulation(p).next().value,saved=row.c.slice(),savedSpin=row.m.slice()
 const rows=Array.from(hysteresis(p,row,{angle:20,points:4,hold:3,peak:160}))
 assert.deepEqual(rows.map(x=>x.field),[160,80,0,-80,-160,-80,0,80,160])
 assert.deepEqual(row.c,saved);assert.deepEqual(row.m,savedSpin)
 assert.ok(rows.every(r=>Math.abs(r.projection)<=1.000001))
 assert.equal(crossing([{projection:1},{projection:2}]),null)
 close(crossing([{field:100,projection:1},{field:-100,projection:-.5}]),-100/3)
})
test('Archive matches the default setup and rejects invalid settings',()=>{
 const bytes=gunzipSync(readFileSync('src/public/tools/pf-llg.bin'))
 const data=unpack(Uint8Array.from(bytes).buffer)
 assert.deepEqual(data.p,defaults())
 assert.equal(data.rows.length,101)
 assert.equal(issue({...p,mean:.1,amplitude:.2}),'bounds')
 assert.equal(issue({...p,spinDt:0}),'spinDt')
})
