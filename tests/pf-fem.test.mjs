import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {catalog,multiscale,overview} from '../.vitepress/theme/tools/menu.mjs'
import {models} from '../.vitepress/theme/tools/multiscale.mjs'
import {defaults,presets,issue} from '../.vitepress/theme/tools/coupling/transform/settings.mjs'
import {simulation,evaluate,inspect,seeds,localHistory} from '../.vitepress/theme/tools/coupling/transform/transform.mjs'
import {mechanics} from '../.vitepress/theme/tools/coupling/transform/elastic.mjs'
import {pack,unpack} from '../.vitepress/theme/tools/coupling/transform/archive.mjs'
const close=(x,y,d=1e-6)=>assert.ok(Math.abs(x-y)<d,x+' vs '+y)
const p={...defaults(),n:32,length:64,radius:6,steps:12,tol:1e-7}
test('Eleven coupled tools also belong to a primary field',()=>{
 assert.deepEqual(multiscale.items.slice(0,-1).map(t=>t.link),models.map(m=>'/tools/'+m.id))
 for(const t of multiscale.items.slice(0,-1))assert.equal(catalog.filter(item=>item===t).length,1)
 assert.ok(!catalog.includes(overview))
})
test('Homogeneous periodic FE patch tests, macro constraints and stress-free eigenstrain',()=>{
 const a=new Float64Array(p.n**2),b=a.slice()
 const s=mechanics(p).solve(a,b,.4).stats
 close(s.sx,p.parent*4);close(s.sy,0);close(s.yy,-p.nu*.4);close(s.elastic,p.parent*4*.002)
 const q=mechanics({...p,bc:'shear'}).solve(a,b,.7).stats
 close(q.tau,p.parent*7/(2+2*p.nu))
 const clamped=mechanics({...p,bc:'fixed'}).solve(a,b,.5).stats
 close(clamped.sy,clamped.sx*p.nu)
 a.fill(1)
 const free=mechanics({...p,bc:'relaxed',angle:45}).solve(a,b,0).stats
 close(free.elastic,0);close(free.xy,p.long-p.short);close(free.yy,(p.long+p.short)/2)
})
test('Local PF forces agree with finite differences of re-equilibrated Q4 energy',()=>{
 const q={...p,product:105,angle:27},f=mechanics(q),{a,b}=seeds(q)
 const energy=()=>evaluate(q,a,b,f.solve(a,b,.25).out,550)
 const orig=energy()
 for(const [v,g] of [[a,orig.fa],[b,orig.fb]]){
  const i=v.findIndex(x=>x>.15&&x<.45)
  assert.ok(i>=0)
  const old=v[i],d=1e-5
  v[i]=old+d;const high=energy().stats.total
  v[i]=old-d;const low=energy().stats.total
  v[i]=old
  close(g[i],-(high-low)*v.length/(2*d),.0001)
 }
})
test('Isothermal relaxation descends in energy and axial loading selects opposite variants',()=>{
 const run=bc=>Array.from(simulation({...p,shape:'pair',bc}))
 const rows=run('x'),y=run('y').at(-1).stats
 let prev=Infinity
 for(const {stats:s,a,b}of rows){
   assert.ok(s.total<prev&&s.residual<=p.tol*1.001)
   assert.ok(a.every((v,i)=>v>=0&&b[i]>=0&&v+b[i]<1.000001))
   prev=s.total
 }
 const x=rows.at(-1).stats
 assert.ok(x.phaseA>x.phaseB&&y.phaseA<y.phaseB)
})
test('Changing temperature, reversed loading, result roundtrip and map reconstruction',()=>{
 for(const [material,params]of Object.entries(presets)){
   const q={...p,...params,material,shape:'twin',path:'reverse',delta:15,angle:30}
   const rows=Array.from(simulation(q))
   const {rows:result}=unpack(pack(q,rows))
   const last=result.at(-1),s=last.stats
   close(s.balance,0);close(s.load,-q.load);close(s.temp,q.temperature+15)
   assert.ok(s.loss>=0&&s.work!==0&&s.thermal!==0)
   const maps=inspect(q)(last)
   close(Math.max(...maps.vm),s.peak,.01)
   assert.deepEqual(last.a,rows.at(-1).a)
   const k=s.fast
   const local=localHistory(q)(last,k)
   close(local.vm,maps.vm[k]);close(local.bias,maps.bias[k])
   close(maps.chemical[k]+maps.modulus[k]+maps.boundary[k]+maps.stress[k],maps.drive[k])
   assert.throws(()=>unpack(pack({...q,n:2048},[])))
 }
})
test('Saved example uses current defaults and rejects non-physical controls',()=>{
 const bytes=gunzipSync(readFileSync('src/public/tools/pf-fem.bin'))
 const data=unpack(Uint8Array.from(bytes).buffer)
 assert.deepEqual(data.p,defaults())
 assert.equal(data.rows.length,121)
 assert.equal(issue({...p,delta:-1000}),'cold')
 assert.equal(issue({...p,n:63}),'input')
 assert.equal(issue({...p,radius:80}),'size')
})
