import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {engine} from '../.vitepress/theme/tools/nep/nep.mjs'
import {sample,blend,at} from '../.vitepress/theme/tools/coupling/alloy/electronic.mjs'
import {defaults,preset,issue} from '../.vitepress/theme/tools/coupling/alloy/settings.mjs'
import {solve} from '../.vitepress/theme/tools/coupling/alloy/solve.mjs'
import {predict} from '../.vitepress/theme/tools/coupling/alloy/ml.mjs'
import {domain,initial,chemical,curvature,free} from '../.vitepress/theme/tools/coupling/alloy/phase.mjs'
import {pack,unpack} from '../.vitepress/theme/tools/coupling/alloy/archive.mjs'
import {defaults as md} from '../.vitepress/theme/tools/coupling/front/settings.mjs'
import {simulate} from '../.vitepress/theme/tools/coupling/front/solve.mjs'
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const bytes=path=>Uint8Array.from(readFileSync(path)).buffer
const nep=engine(new WebAssembly.Module(bytes('.vitepress/theme/tools/nep/nep.wasm')),
 new Float64Array(bytes('src/public/tools/nep89-5.bin')))
const read=()=>unpack(Uint8Array.from(gunzipSync(readFileSync('src/public/tools/dft-pf-sige.bin'))).buffer)

test('NEP89 displaced periodic crystals against NEP_CPU, units eV and Å',()=>{
 // Per-atom total, energy of displaced atom and its three force components.
 const reference=[
 [-4.0193602206103,-4.0105826120157,-.35199922613508,-.17647567918331,0],
 [-4.9091129354231,-5.381858325034,-.74919422397324,-.37927103376264,-.088536093498355],
 [-5.9281691917854,-5.9111212222096,-.71185142563706,-.35905858883321,0],
 [-4.2853658804922,-4.272428449201,-.53703189619738,-.27125281989003,0],
 [-4.5395829649071,-4.5191465019457,-.9059508890118,-.46019991627362,-.12832756625467]]
for(const t of [2,3,0,1,4]){
 let a=[4.05,5.54,3.52,3.61,5.54][t],types=[],r=[],m=a<4.05?6:3
 for(let i=0;i<m;i++)for(let j=0;j<m;j++)for(let k=0;k<m;k++)
 for(let s=0;s<4;s++)for(let f=0;f<=+(t===1||t===4);f++){
   let bump=i%3===0&&j%3===0&&k%3===0&&!s&&!f
   r.push((i+(s>=2?.5:0)+.25*f)*a+(bump?.08:0),(j+(s==1||s==3?.5:0)+.25*f)*a+(bump?.04:0),(k+(s==1||s==2?.5:0)+.25*f)*a)
   types.push(f?4:t)
 }
 let q=nep(r,Array(3).fill(m*a),types)

 const actual=[q.potential/types.length,q.atomEnergy[0],...q.force.slice(0,3)]
 actual.forEach((v,i)=>near(v,reference[t][i],1e-10))
 for(let d=0;d<3;d++)near(q.force.reduce((s,v,i)=>s+(i%3===d?v:0),0),0)
 const energy=l=>nep(r.map(v=>v*l),Array(3).fill(m*a*l),types).potential
 const h=1e-6
 near(-(energy(1+h)-energy(1-h))/(2*h),q.virial,.0001)
 }
})
test('SiGe packed DFT run, charge, enrichment, feedback, and thermal control',()=>{
 const {p,rows,bank}=read()
 assert.deepEqual(p,defaults())
 assert.equal(rows.length,p.steps+1)
 assert.ok(rows.at(-1).stats.rich>.9&&rows.at(-1).stats.poor<.2)
 assert.ok(rows.some(r=>r.stats.trials>1))
 assert.ok(rows.at(-1).stats.calls>rows[0].stats.calls)
 assert.ok(rows.every(r=>Math.abs(r.stats.drift)<1e-10&&r.stats.drop>=-1e-11))
 for(const t of Object.values(bank))for(const c of t.cells.filter(Boolean)){
   near(c.ne,8,1e-5)
   assert.ok(c.residual<p.tolerance)
   near(c.rho.reduce((a,b)=>a+b)*c.volume/c.rho.length,8,1e-5)
 }
 const a=blend(bank,.55,p)
 near(a.reduce((s,v)=>s+v.w,0),1)
 near(at(a,0,0,0),at(a,1,0,0))
 const hot=Array.from(solve(preset(2),{lookup:k=>bank[k]}))
 assert.ok(hot.at(-1).row.stats.std<hot[0].row.stats.std*.01)
})
test('DFT reference recomputation and SCF failure',()=>{
 const wasm=new WebAssembly.Module(bytes('.vitepress/theme/tools/dft/pw.wasm'))
 const {bank,p}=read()
 near(sample(wasm,p,0).F,bank[0].F,1e-6)
 assert.throws(()=>sample(wasm,{...p,iterations:2},0),/scf/)
})
test('Composition derivatives, conserved uniform state and invalid inputs',()=>{
 const model={L0:.1,L1:.02},kT=.036,h=1e-6,x=.4,p=defaults(),g=domain(p)
 near(chemical(x,model,kT),(free(x+h,model,kT)-free(x-h,model,kT))/(2*h))
 near(curvature(x,model,kT),(chemical(x+h,model,kT)-chemical(x-h,model,kT))/(2*h))
 const c=initial(p).fill(.5)
 assert.deepEqual(g.advance(c,model).c,c)
 assert.equal(issue({...p,n:80}),'input')
 assert.equal(issue({...p,temperature:-2}),'temperature')
 assert.equal(issue({...p,method:'invalid'}),'input')
})
test('NEP89–PF energy-only path, conservation and archive',()=>{
 const p={...defaults(),method:'nep',temperature:835,interval:.6,stabilizer:.42}
 const rows=[],bank={}
 for(const {row,samples} of solve(p,{lookup:k=>predict(nep,p,k)})){
   rows.push(row)
   for(const t of samples)bank[t.key]=t
   assert.ok(!('rhoHi' in row.stats)&&Number.isFinite(row.stats.pressureHi))
   near(row.stats.mean,p.mean)
 }
 assert.ok(rows.at(-1).stats.std>.2)
 const buf=pack(p,bank,rows)
 assert.deepEqual(unpack(buf),{p,bank,rows})
 assert.throws(()=>unpack(buf.slice(0,-16)))
})
test('NEP89 force backend in MD–PF, no EAM dependency',async()=>{
 const p={...md(),nep:true,nx:4,ny:4,nz:8,n:80,heatSteps:15,relaxSteps:5,block:5,steps:2}
 let count=0
 for await(const r of simulate(p,{read:key=>{assert.equal(key,'nep89');return nep}})){
   near(r.stats.drift,0)
   assert.equal(r.snapshot.atoms.U.length,512)
   count++
 }
 assert.equal(count,3)
})
