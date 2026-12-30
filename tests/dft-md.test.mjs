import {unpack as frontArchive} from '../.vitepress/theme/tools/coupling/front/archive.mjs'
import {initialField,evolve,lattice,statistics} from '../.vitepress/theme/tools/coupling/front/phase.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {simulate,weight} from '../.vitepress/theme/tools/coupling/vibration/solve.mjs'
import {defaults,issue,signature,preset} from '../.vitepress/theme/tools/coupling/vibration/settings.mjs'
import {oscillation,section} from '../.vitepress/theme/tools/coupling/vibration/analysis.mjs'
import {hermite} from '../.vitepress/theme/tools/coupling/vibration/quantum.mjs'
import {pack,unpack} from '../.vitepress/theme/tools/coupling/vibration/archive.mjs'
import {domain,initial,fit} from '../.vitepress/theme/tools/coupling/alloy/phase.mjs'
import {thermal} from '../.vitepress/theme/tools/coupling/alloy/thermal.mjs'
import {solve} from '../.vitepress/theme/tools/coupling/alloy/solve.mjs'
import {unpack as alloy} from '../.vitepress/theme/tools/coupling/alloy/archive.mjs'
import {defaults as metal,plan} from '../.vitepress/theme/tools/coupling/front/settings.mjs'
import {events} from '../.vitepress/theme/tools/coupling/front/events.mjs'
const read=f=>Uint8Array.from(gunzipSync(readFileSync('src/public/tools/'+f+'.bin'))).buffer
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('Si excitation example: charge, work, force decomposition, time and playback',()=>{
 const {p,bank,rows}=unpack(read('dft-md-si'))
 assert.deepEqual(p,defaults())
 assert.equal(rows.length,p.steps+1)
 for(const cell of Object.values(bank).flat()){
   near(cell.ne,8,1e-4)
   assert.ok(cell.residual<p.tolerance)
   near(cell.levels.reduce((s,[,occ,w])=>s+occ*w,0),8,1e-5)
 }
 for(const {stats:s} of rows){
   near(s.force,s.dft+s.environment)
   near(s.force,s.applied+s.correction+s.excitation)
   assert.ok(Math.abs(s.drift)<.2)
 }
 assert.ok(section(bank,p,rows[0].stats,1).every(x=>x===0))
 assert.ok(section(bank,p,rows[145].stats,1).some(x=>x>.0001))
 assert.ok(oscillation(rows,p.dt).periods.length>3)
 assert.equal(unpack(pack(p,bank,rows)).rows.at(-1).frame.r.length,648)
 const r=Array.from(simulate({...p,method:'tersoff',prepare:2,steps:12,onset:1},{cache:bank}))
 near(r.at(-1).row.stats.calls,0)
 assert.notEqual(r[0].row.stats.applied,rows[0].stats.applied)
})
test('Hermite force is conservative; pulse and cache boundaries',()=>{
 const p=preset(1)
 for(const i of [0,1,2])assert.equal(issue(preset(i)),'')
 assert.equal(issue({...p,hot:.05}),'temperatureRange')
 assert.equal(signature(p),signature({...p,dt:.5}))
 assert.notEqual(signature(p),signature({...p,a:5.8}))
 near(weight(p,p.onset+p.duration/2),1)
 near(weight(p,p.onset+p.delay+p.duration/2),1)
 const get=t=>hermite({energy:1,force:2},{energy:1.08,force:-3},t,.08)
 near(get(0).force,2);near(get(1).force,-3)
 near((get(.30001).energy-get(.29999).energy)/.00002/-.08,get(.3).force)
})
test('Convolved PF preserves mass, dissipates energy and matches variational derivative',()=>{
 const {p,bank}=alloy(read('dft-pf-sige'))
 Object.assign(p,{n:32,ell:1,renorm:true,steps:1})
 const offsets=[[0,0,0],[.01,0,.01],[.002,0,.003]]
 const t=thermal(offsets,p.temperature)
 near(t.sites[0].F,0);assert.ok(t.shift>0)
 const d=domain(p),model=fit(bank),c=initial(p),a=d.fields(c,model)
 const diff=u=>{const tmp=c.slice();tmp[8]+=u;return d.energy(tmp,model)}
 near((diff(1e-5)-diff(-1e-5))*c.length/2e-5,a.mu[8],1e-6)
 near(a.average.reduce((a,b)=>a+b,0)/c.length,p.mean)
 const step=d.advance(c,model)
 assert.ok(step.drop>0)
 near(d.stats(step.c,model).drift,0)
 const [{row}]=solve(p,{lookup:k=>bank[k],offsets})
 near(row.model.L0,fit(Object.fromEntries(row.model.keys.map(k=>[k,bank[k]]))).L0+t.shift)
})
test('Transitions require the same atom and consecutive observations',()=>{
 const p=metal(),N=plan(p).N
 const frames=[0,1,.5,1,1,0,0].map((q,i)=>{
   const a=new Float32Array(N);a[0]=q
   return {snapshot:{atoms:{q:a,U:a,cn:a}},stats:{mdTime:i,pfShift:i,solid:.01*i,meanT:2*i,exchange:0}}
 })
 const d=events(p,frames,2)
 assert.deepEqual(d.map(r=>r.gain-r.loss),[0,0,0,0,1,0,-1])
 near(d[4].latent,p.latent*.01);near(d[4].U,1)
})

test('Integrated Ni transport and relaxation reproduce the saved area change',()=>{
 const {p,rows}=frontArchive(read('eam/md-pf-ni'))
 if(p.autoHeat)p.latent=rows[0].stats.thermalK
 let field=initialField(p),g=lattice(p)
 for(let i=1;i<rows.length;i++){
   const s=rows[i].stats
   field=evolve(p,field,s.speed,i,g)
   near(s.transport,field.transport)
   near(s.relaxation,field.relaxation)
   near(s.area,statistics(p,field,g).area)
 }
 const s=rows[19].stats
 near(s.area-rows[18].stats.area,s.transport+s.relaxation,1e-5)
})
test('Displacement and nonlocality together stay within bounds at high Ge content',()=>{
 const {p,bank}=alloy(read('dft-pf-sige'))
 Object.assign(p,{renorm:true,ell:.6,steps:11})
 const offsets=[[.05514987,0,.03824136],[.05136002,0,.03263242],[-.01044839,0,-.03260747]]
 const list=Array.from(solve(p,{lookup:k=>bank[k],offsets}),r=>r.row.stats)
 assert.ok(list.some(s=>s.max>.98&&s.maxS>p.stabilizer))
 assert.ok(list.every(s=>s.max<1&&s.min>0&&Math.abs(s.drift)<1e-10&&s.drop>=-1e-10))
})
