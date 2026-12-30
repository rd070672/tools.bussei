import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {defaults,issue} from '../.vitepress/theme/tools/coupling/quantum/settings.mjs'
import {inverse,stiffness,parseShells,shellCSV} from '../.vitepress/theme/tools/coupling/quantum/exchange.mjs'
import {orientation,toCrystal,evaluate,field} from '../.vitepress/theme/tools/coupling/quantum/anis.mjs'
import {conversion,simulate,inspect} from '../.vitepress/theme/tools/coupling/quantum/solve.mjs'
import {section} from '../.vitepress/theme/tools/coupling/quantum/spectra.mjs'
import {unpack,pack} from '../.vitepress/theme/tools/coupling/quantum/archive.mjs'

const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' / '+b)
test('BCC, FCC nearest neighbors, units and Hamiltonian conventions',()=>{
 const a=2.866,J=20
 for(const fcc of [false,true]){
   const p={...defaults(),source:'csv',a,material:fcc?'Co':'Fe',csv:[a*Math.sqrt(fcc?.5:.75),fcc?12:8,J].join(',')}
   assert.equal(issue(p),'')
   const result=conversion(p)
   const A=J*1.602176634*(fcc?2:1)/a
   close(result.A,A);close(result.ax,A);close(result.ay,A)
   close(conversion({...p,double:true}).A,A*2)
   close(conversion({...p,csv:shellCSV(result.series)}).A,A)
   close(conversion({...p,eta:.2}).A,A*Math.exp(-.2*result.series[0].d))
 }
})
test('directional second moments, cutoffs and invalid input',()=>{
 const p={...defaults(),source:'csv',csv:'2,4,10,2,2,0\n3,2,-50,0,0,9',shells:1}
 const t=conversion(p)
 close(t.xyz[2],0);close(t.ax,t.ay)
 assert.equal(conversion({...p,tilt:90,shells:0}).warning,'negative')
 assert.equal(conversion({...p,angle:45,csv:'2,2,10,4,0,0'}).warning,'tensor')
 for(const text of ['','0,4,3','2,0,1','2,2,-3,1,1,1','2,4,','2,NaN,2','Infinity,2,3'])assert.throws(()=>parseShells(text))
})
test('inverse of an analytic cubic nearest-neighbor spectrum preserves multiplicity',()=>{
 const n=4,cos=i=>Math.cos(2*Math.PI*i/n)
 const jq=Array.from({length:n**3},(_,i)=>500+20*(cos(i)+cos(Math.floor(i/n))+cos(Math.floor(i/n/n))))
 const rows=inverse(jq,n,[[1,0,0],[0,1,0],[0,0,1]],3)
 assert.equal(rows[0].z,6);close(rows[0].d,3);close(rows[0].J,10)
 for(const r of rows.slice(1))close(r.J,0)
 close(stiffness(rows,27).A,5*1.602176634/3)
})
test('tilted crystal effective field is the negative energy gradient',()=>{
 const R=orientation({angle:28,tilt:37}),k=[2,1,-3,.4,.6],m=[.2,.3,.8],ms=1.65
 const B=field(k,R,...m,ms)
 for(let i=0;i<3;i++){
   const E=t=>evaluate(k,...toCrystal(R,...m.map((x,j)=>x+(j===i?t:0))))
   close(B[i+1],-(E(1e-6)-E(-1e-6))/2e-6/ms)
 }
})
const bin=gunzipSync(readFileSync(new URL('../src/public/tools/dft-llg.bin',import.meta.url)))
const {p,rows,bank:b}=unpack(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length))
test('coupled example: density, convergence, LLG and archive',()=>{
 assert.deepEqual(p,defaults())
 close(b.density.reduce((s,x)=>s+x,0)*2*b.volume/b.density.length,b.ne,1e-4)
 assert.ok(b.step.residual<p.tolerance)
 assert.equal(rows.length,p.steps+1)
 for(const [i,r] of rows.entries()){
   assert.ok(r.stats.norm<1e-9)
   if(i)assert.ok(r.stats.magnetic<=rows[i-1].stats.magnetic+1e-10)
 }
 const maps=inspect(p,b)(rows.at(-1))
 close(maps.parallel.reduce((s,v)=>s+v,0)/maps.parallel.length,rows.at(-1).stats.projection)
 assert.deepEqual(section(b,p,0,16),section(b,p,1,16))
 const data=pack(p,rows,b)
 assert.deepEqual(unpack(data).rows[5].m,rows[5].m)
 assert.throws(()=>unpack(data.slice(0,-4)))
})
test('SOC refitting and field reversal in the coupled integrator',()=>{
 const q={...p,n:32,steps:4,inner:1,hold:1,path:'loop',feedback:2,error:0}
 const result=Array.from(simulate(q,b))
 assert.deepEqual(result.map(r=>r.stats.field),[65,0,-65,0,65])
 assert.equal(result[0].stats.spinTime,q.hold*q.spinDt)
 assert.equal(result[1].stats.spinTime,(q.hold+q.inner)*q.spinDt)
 assert.equal(result.at(-1).stats.refits,2)
 assert.ok(result[2].sample)
 assert.notDeepEqual(result.at(-1).k,result[0].k)
 const zero=simulate({...q,soc:0},b).next().value
 for(const v of zero.k)close(v,0)
})
