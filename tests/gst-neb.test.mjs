import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {parse} from '../.vitepress/theme/tools/trajectory.mjs'
import {inspect,transitions,sites} from '../.vitepress/theme/tools/gst/analysis.mjs'
import {runs,countRings,stats} from '../.vitepress/theme/tools/gst/reference.mjs'
import {field,defaults as p,solvePath,saddle,readProfile,walk,kB} from '../.vitepress/theme/tools/neb/path.mjs'
import {discover,surface} from '../.vitepress/theme/tools/neb/discover.mjs'
import {avrami} from '../.vitepress/theme/tools/gst/avrami.mjs'
const file=name=>readFileSync(new URL('../src/public/tools/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('GST225 · candidate cages and ambiguous centers',()=>{
 const te=[[3,0,0],[-3,0,0],[0,3,0],[0,-3,0],[0,0,3],[0,0,-3]].map(r=>({el:'Te',r}))
 assert.equal(sites(te)[0].label,'V')
 assert.equal(sites(te.slice(1)).length,0)
 for(const el of ['Ge','Sb'])assert.equal(sites([...te,{el,r:[0,0,0]}])[0].label,el)
 assert.equal(sites([...te,{el:'Sb',r:[1.3,0,0]}])[0].label,'?')
})
test('Temperature series · conservation across slabs and recovery of a known exponent',()=>{
 const results=JSON.parse(file('gst/temperature.json'))
 const sum=a=>a.reduce((s,x)=>s+x,0)
 for(const [key,n,frames,first,last,exponent] of [['600K',7992,1397,30,7316,3.52747],['610K',12960,1201,1921,12617,.96932]]){
  const d=results[key]
  assert.equal(d.n,n)
  assert.equal(d.rows.length,frames)
  assert.equal(d.rows[0][0],first)
  assert.equal(d.rows.at(-1)[0],last)
  for(const [total,pop,active] of d.rows){
   assert.equal(pop.length,32)
   assert.equal(sum(pop),n)
   assert.equal(sum(active),total)
   assert.ok(active.every((v,i)=>v>=0&&v<=pop[i]))
  }
  close(avrami(d.rows.map(r=>r[0]/n),0).exponent,exponent,1e-5)
 }
 const f=Array.from({length:121},(_,i)=>1-.8*Math.exp(-.001*i*i))
 close(avrami(f,0).exponent,2)
 assert.equal(avrami(f,200),null)
 assert.equal(avrami(f.map(()=>.9),0),null)
})
test('GST225 · same six atoms, both directions, and final local environments',()=>{
 const text=file('gst225.xyz')
 assert.equal(createHash('sha256').update(text).digest('hex'),'8f6ad557a70674c98435fe2ebac2d2624b21f6b8afc0c01028735bdb2da42ca5')
 const frames=parse(text)
 const data=frames.map((f,t)=>inspect(f,t))
 assert.deepEqual(data[240].table.slice(5,9),[19,31,14,5])
 assert.ok(data[240].sites.some(s=>s.label==='V'&&s.ids.includes(58)))
 const {events,sums}=transitions(data,frames)
 console.log('GST counts',sums)
 assert.deepEqual(sums.slice(1,5),[11,11,3761,3791])
 const e=events.find(e=>e.t===180&&e.v.includes(166)&&e.v.includes(240)&&e.direction===1&&e.d1>4.5)
 close(e.d2,3.06,.01)
 assert.equal(data[180].sites.filter(s=>e.v.includes(s.k)).length,3)
})
test('GST225 · replicate means, periodic vs open',()=>{
 const trajectories=runs.map(n=>parse(file('gst/'+n+'.xyz')))
 for(const run of trajectories){
  assert.equal(run.length,21)
  for(const [i,f] of run.entries()){
   assert.equal(f.step,50*i)
   assert.deepEqual(f.L,[21.651,21.651,21.651])
   assert.deepEqual(['Ge','Sb','Te'].map(el=>f.atoms.filter(a=>a.el===el).length),[70,70,175])
  }
 }
 for(const pbc of [true,false]){
  const counts=trajectories.map(run=>run.map(f=>countRings(f,3.5,pbc)))
  for(const start of [0,5])console.log('GAP',pbc,runs[start],[0,1].map(i=>stats(counts.slice(start,start+5).map(rs=>rs.map(r=>r[i])))))
  if(!pbc)assert.deepEqual(counts[0][0],inspect(trajectories[0][0],0).table.slice(2,4))
 }
})
test('Analytic forces, path endpoints, peak, convergence and import',()=>{
 const v=[.1,.2],h=1e-5
 for(let k=0;k<2;k++){
  const at=sign=>field(v.map((x,i)=>i===k?x+h*sign:x),p).energy
  close((at(-1)-at(1))/(2*h),field(v,p).force[k])
 }
 for(const m of ['neb','ci','string']){
  const r=solvePath(p,m)
  assert.ok(r.converged)
  assert.deepEqual(r.final.points[0],[-1,0])
  assert.deepEqual(r.final.points.at(-1),[1,0])
  if(m==='ci')close(r.barrier,saddle(p))
  close(r.barrier-r.reverse,p.offset)
 }
 assert.equal(solvePath({...p,steps:1}).converged,false)
 assert.throws(()=>solvePath({...p,images:0}))
 assert.deepEqual(readProfile('s_A,energy_eV\n0,-2\n1,-1\n2,-3'),[[0,0],[1,1],[2,-1]])
 assert.throws(()=>readProfile('0,0\n1,1\n1,0'))
})
test('KMC · shared saddles, deterministic seed, downhill verification',()=>{
 const r=walk(p,600,60,225)
 assert.deepEqual(r,walk(p,600,60,225))
 const exit=e=>e.from<e.to?e.right:e.left
 const i=r.findIndex((e,j)=>j>0&&e.to===r[j-1].from)
 const e=r[i]
 close(Math.log(exit(e).k/exit(r[i-1]).k),(e.from%2?p.offset:-p.offset)/(kB*600))
 for(const a of discover(600,60,225,80)){
  assert.equal(a.exits.length,2)
  assert.ok(surface(a.peak).det<0)
  assert.ok(Math.hypot(...surface(a.peak).g)<1e-7)
  assert.ok(surface(a.to).low>0&&a.barrier>0&&a.wait>0)
 }
})
