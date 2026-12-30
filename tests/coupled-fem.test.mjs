import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {engine} from '../.vitepress/theme/tools/nep/nep.mjs'
import {unpack,pack} from '../.vitepress/theme/tools/coupling/fracture/archive.mjs'
import {defaults,issue,material,signature} from '../.vitepress/theme/tools/coupling/fracture/settings.mjs'
import {tension,constitutive,resolved} from '../.vitepress/theme/tools/coupling/fracture/elastic.mjs'
import {strainAt} from '../.vitepress/theme/tools/coupling/fracture/fields.mjs'
import {delamination,law,envelope} from '../.vitepress/theme/tools/coupling/fracture/crack.mjs'
import {map} from '../.vitepress/theme/tools/coupling/fracture/density.mjs'
import {predict} from '../.vitepress/theme/tools/coupling/fracture/bulk.mjs'
const bytes=path=>Uint8Array.from(readFileSync(path)).buffer
const nep=engine(new WebAssembly.Module(bytes('.vitepress/theme/tools/nep/nep.wasm')),new Float64Array(bytes('src/public/tools/nep89-5.bin')))
const sample=k=>unpack(Uint8Array.from(gunzipSync(readFileSync('src/public/tools/'+k+'-fem.bin'))).buffer)
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')
test('Plane stress energy and consistent tangent at a rotated material point',()=>{
 const {p,bank}=sample('dft'),c=constitutive(p,bank)
 const e=[.012,-.006,.003],r=c.material(e),h=1e-7
 for(let i=0;i<3;i++){
   const a=e.slice(),b=e.slice();a[i]+=h;b[i]-=h
   const A=c.material(a),B=c.material(b)
   near((A.energy-B.energy)/(2*h),r.s[i])
   for(let j=0;j<3;j++)near((A.s[j]-B.s[j])/(2*h),r.C[3*j+i])
 }
 near(resolved([1,0,0],0).rss,1/Math.sqrt(6))
 near(c.K,(c.c11+2*c.c12)/3)
})
test('Free-sided uniaxial patch reproduces cubic [100] Young modulus and volume response',()=>{
 const {p,bank}=sample('dft')
 const q={...p,shape:'plain',angle:0,steps:4,load:.2,n:8}
 const {row:{stats:s,fields:f}}=Array.from(tension(q,{cache:bank})).at(-1)
 near(s.nominal,.002*s.young)
 near(s.peak,s.nominal)
 near(s.defect,0)
 for(const x of f.ey)near(x,f.ez[0])
 assert.equal(signature(q),signature(p));assert.notEqual(signature(q),signature({...p,cut:55}))
})
test('Si example: adaptive knots, charge, local direct SCF and exact replay from bank',()=>{
 const {p,bank,rows,direct}=sample('dft')
 assert.deepEqual(p,defaults('dft'));assert.ok(rows[0].stats.points<rows.at(-1).stats.points)
 const replay=Array.from(tension(p,{cache:bank})).at(-1).row
 assert.equal(replay.stats.calls,0)
 near(replay.stats.peak,rows.at(-1).stats.peak)
 assert.ok(replay.stats.concentration>2)
 for(const c of Object.values(bank))near(c.charge,8,.0001)
 for(const i of [6,12,18,24]){
   const a=rows[i],strain=strainAt(a.fields,a.stats.tip),c=direct[strain.join(',')]
   near(c.charge,8,.0001);assert.ok(c.res<p.tolerance)
   assert.ok(map(bank,p,strain,c,false).every(Number.isFinite))
 }
 assert.ok(map(bank,p,[0,0,0,0],null,false).every(x=>x===0))
})
test('NEP89: rotated shear replication and multiple plate geometries',()=>{
 for(const name of ['Si','Ge','Al']){
   const p={...defaults('dft'),...material('dft',name),method:'nep',n:8,steps:4,load:.25}
   near(predict(nep,p,'h0',[0,0,0,0]).energy,predict(nep,p,'s0',[0,0,0,1e-10]).energy,1e-6)
   for(const shape of ['circle','dumbbell','pair','slot','notch']){
     const last=Array.from(tension({...p,shape},{nep})).at(-1).row
     assert.ok(last.stats.res<=p.tol)
   }
 }
})
test('Cu DCB: balance, damage history, traction work and zero tensile traction after separation',()=>{
 const {p,bank,rows}=sample('md'),cells=Object.values(bank)
 assert.deepEqual(p,defaults('md'))
 for(const [i,r] of rows.entries()){
   assert.ok(r.stats.res<=p.tol&&r.stats.forceError<1e-5)
   if(i){
     assert.ok(r.stats.diss>=rows[i-1].stats.diss-1e-8)
     assert.ok(r.joint.damage.every((x,j)=>x>=rows[i-1].joint.damage[j]-1e-6))
   }
 }
 assert.ok(rows.at(-1).stats.advance>0)
 assert.equal(cells.at(-1).connected,0)
 near(envelope(cells,2).T,0)
 const k=.32,h=1e-7
 for(const x of [.11,.34]){
   const r=law(cells,x,k)
   near((law(cells,x+h,k).W-law(cells,x-h,k).W)/(2*h),r.T)
 }
 assert.throws(()=>unpack(pack(p,bank,rows).slice(0,-8)))
})
test('EAM and NEP89: displacement cycle, unload without healing, small mesh',async()=>{
 for(const method of ['eam','nep']){
   const p={...defaults('md'),columns:32,layersFE:5,steps:14,load:9,cycle:true,method}
   let prev
   for await(const {row} of delamination(p,{read,nep:method==='nep'?nep:null})){
     if(prev)assert.ok(row.joint.maximum.every((x,i)=>x>=prev.joint.maximum[i]))
     prev=row
   }
   assert.ok(prev.stats.load<p.load/2&&prev.stats.diss>0)
 }
 assert.equal(issue({...defaults('md'),layers:5}),'grip')
 assert.equal(issue({...defaults('dft'),n:9}),'meshError')
})
