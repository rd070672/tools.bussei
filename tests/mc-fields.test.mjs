import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {configs,valid} from '../.vitepress/theme/tools/coupling/lattice/settings.mjs'
import {potential,phase} from '../.vitepress/theme/tools/coupling/lattice/phase.mjs'
import {mechanical,bias} from '../.vitepress/theme/tools/coupling/lattice/mechanical.mjs'
import {sample,kb} from '../.vitepress/theme/tools/coupling/lattice/cluster.mjs'
import {unpack} from '../.vitepress/theme/tools/coupling/lattice/archive.mjs'
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,a+' vs '+b)
const collect=next=>{const rows=[];for(let r;(r=next());)rows.push(r);return rows}

test('Cluster MC matches exact enumeration of all 512 configurations in a periodic field',()=>{
 const p={...configs.fem,mc:3,sweeps:50000},J=.012,h=.003
 let z=0,q=0,m=0
 for(let bits=0;bits<512;bits++){
   let bonds=0,total=0
   const spin=i=>(bits>>i&1)*2-1
   for(let i=0;i<9;i++){
     total+=spin(i)
     bonds+=spin(i)*(spin((i+3)%9)+spin(i%3===2?i-2:i+1))
   }
   const w=Math.exp((J*bonds+h*total)/(kb*p.temperature))
   z+=w;q+=w*bonds/18;m+=w*total/9
 }
 const r=sample(p,J,h,4)
 close(r.m,m/z,.008);close(r.q,q/z,.008)
 close(sample(p,0,h,3).m,Math.tanh(h/(kb*p.temperature)))
})

test('Integrated free energy and interpolated chemical potential are consistent at every knot',()=>{
 const p=configs.pf,points=Array.from({length:21},(_,key)=>({key,mu:-.002*key}))
 const model=potential(p,points)
 for(let i=1;i<20;i++){
   const x=i/20,h=1e-6
   close((model.free(x+h)-model.free(x-h))/(2*h),model.chemical(x))
   close((model.chemical(x+h)-model.chemical(x-h))/(2*h),model.curvature(x))
 }
 close(model.chemical(p.mean),0);close(model.free(p.mean),0)
})

test('Adaptive PF resamples the evolving composition range, conserves mass and dissipates energy',()=>{
 const p={...configs.pf,n:128,length:128,blocks:8,sweeps:32,warm:12}
 const rows=collect(phase(p))
 assert.ok(rows.at(-1).stats.count>rows[0].stats.count)
 for(const [i,r] of rows.entries()){
   close(r.stats.mean,p.mean)
   assert.ok(r.maps.c.every(x=>x>=r.points[0].x-1e-6&&x<=r.points.at(-1).x+1e-6))
   if(i)assert.ok(r.stats.total<=rows[i-1].stats.total+1e-10)
 }
 const noMag=collect(phase({...p,ja:0,jb:0,omega:0,blocks:4}))
 assert.ok(noMag.at(-1).stats.std<noMag[0].stats.std)
 assert.ok(noMag.at(-1).points.every(x=>x.mu===0))
})

test('MC–FEM patch limit, sign, cache reuse, equilibrium, and nonconvergence guard',()=>{
 const p={...configs.fem,n:32,blocks:8,mc:64,sweeps:32}
 const r=collect(mechanical({...p,eps:0})).at(-1)
 close(r.stats.sx,p.modulus*10*p.load)
 close(r.stats.sy,0);close(r.stats.avg,0)
 close(bias(p,-.5),-bias(p,.5))
 const a=collect(mechanical({...p,path:1}))
 assert.ok(a[0].stats.avg<0&&a[4].stats.avg>0)
 assert.equal(a.at(-1).stats.added,0)
 for(const f of a){
   assert.ok(f.stats.residual<=1.001e-6&&f.stats.gap<=p.tol)
   assert.ok(f.points.at(-1).x>=f.stats.peak-1e-6)
   assert.ok(f.maps.m.every((x,i)=>Math.abs(x)<=1&&(f.maps.active[i]||x===0)))
 }
 const fail=mechanical({...p,iterations:1})
 fail();assert.throws(fail,/iteration/)
})

for(const [kind,p] of Object.entries(configs)){
 test('Published '+kind+' example matches defaults, has complete spin fields, and is reproducible',()=>{
   assert.ok(valid(p)&&valid({...p,mc:128}))
   assert.ok(!valid({...p,temperature:-1})&&!valid({...p,n:127}))
   const bytes=Uint8Array.from(gunzipSync(readFileSync('src/public/tools/mc-'+kind+'.bin')))
   const frames=unpack(bytes,p)
   assert.throws(()=>unpack(bytes.slice(0,-5),p))
   const known=new Set()
   for(const f of frames){
     for(const [key,spin] of f.fresh){
       assert.ok(!known.has(key));known.add(key)
       assert.equal(spin.length,p.mc*p.mc)
       assert.ok(spin.every(s=>Math.abs(s)===1))
     }
     assert.ok(f.points.every(r=>known.has(r.key)))
     assert.ok(Object.values(f.stats).every(Number.isFinite))
     for(const a of Object.values(f.maps))assert.ok(a.every(Number.isFinite))
   }
   const next=kind==='pf'?phase(p):mechanical(p)
   assert.deepEqual(next().fresh,frames[0].fresh)
   assert.equal(frames.length,p.blocks+1)
 })
}

test('Endmember energies remain finite when the sampled interval reaches a pure phase',()=>{
 const p=configs.pf
 const model=potential(p,Array.from({length:21},(_,key)=>({key,mu:0})))
 assert.ok(Number.isFinite(model.free(0))&&Number.isFinite(model.free(1)))
 close(model.free(0),model.free(1))
})
