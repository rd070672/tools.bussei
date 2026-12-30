import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {defaults,plan,issue,all} from '../.vitepress/theme/tools/coupling/front/settings.mjs'
import {crystal,order,velocity} from '../.vitepress/theme/tools/coupling/front/molecular.mjs'
import {initialField,lattice,evolve,statistics,derived,nuclei,displacement} from '../.vitepress/theme/tools/coupling/front/phase.mjs'
import {simulate} from '../.vitepress/theme/tools/coupling/front/solve.mjs'
import {pack,unpack} from '../.vitepress/theme/tools/coupling/front/archive.mjs'
const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')
const small=metal=>({...defaults(metal),nx:4,ny:4,nz:8,n:48,length:18,radius:3,heatSteps:30,relaxSteps:10,
  block:8,thermostat:4,steps:3,stride:2,ratio:2,sub:5})
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('MD–PF settings, reproducible geometry and invalid inputs',()=>{
  const p=defaults()
  assert.equal(issue(p),'')
  for(const [key] of all)assert.equal(issue({...p,[key]:NaN}),key)
  assert.equal(issue({...p,n:32}),'widthRange')
  assert.equal(issue({...p,nx:24,ny:24,nz:64}),'memory')
  assert.equal(issue({...p,qHigh:p.qLow}),'order')
  assert.equal(issue({...p,n:512,stride:4}),'')
  assert.equal(issue({...p,nx:16,ny:16,nz:64}),'')
  for(const shape of [0,1,2,3]){
    const v={...p,shape,count:9,radius:3,length:60}
    const a=initialField(v)
    assert.deepEqual(a,initialField(v))
    assert.equal(nuclei(v).length,shape===1?9:1)
    assert.ok(a.phi.some(x=>x>.95)&&a.phi.some(x=>x<.05))
  }
  assert.throws(()=>nuclei({...p,shape:1,count:100}),/packing/)
})
test('MD–PF FCC order, coordination, and two-front speed units',()=>{
  const p=small('Ni'),a=order(p,crystal(p).r)
  assert.equal(a.Q,1)
  assert.ok(a.cn.every(x=>x===12))
  const v=velocity([.3,.31,.32,.33],40,.1)
  near(v.speed,200)
  near(v.raw,200)
  near(v.scatter,0)
  near(velocity([.33,.32],40,.1).speed,-200)
})
test('MD–PF advancing and receding planar fronts and heat budget for all boundaries',()=>{
  for(const boundary of [0,1,2]){
    const p={...small('Cu'),shape:2,boundary,ratio:10,anisotropy:0,mobility:0}
    const g=lattice(p),field=initialField(p),before=statistics(p,field,g)
    for(const v of [100,-100]){
      const next=evolve(p,field,v,1,g),after=statistics(p,next,g)
      near(after.balance,before.balance)
      assert.ok(v*(after.solid-before.solid)>0)
      if(boundary===2)assert.equal(next.T[0],p.bath)
      else near(after.meanT-before.meanT,p.latent*(after.solid-before.solid))
      if(boundary===0)near((after.solid-before.solid)*p.length,v*.001*plan(p).pf,1e-5)
    }
  }
})
test('MD–PF EAM on Ni, Cu, Al, committed frames and binary round trip',async()=>{
  for(const metal of ['Ni','Cu','Al']){
    const p=small(metal),rows=[]
    for await(const row of simulate(p,{read}))rows.push(row)
    assert.deepEqual(rows.map(r=>r.stats.index),[0,1,2,3])
    assert.equal(rows[1].snapshot,null)
    near(rows[0].stats.msd,0)
    const last=rows.at(-1),s=last.snapshot
    assert.equal(s.atoms.q.length,plan(p).N)
    assert.equal(s.profile[0].reduce((a,b)=>a+b),plan(p).N)
    assert.ok(s.rdf.some(v=>v>1))
    for(const row of rows){
      assert.ok(row.stats.residual<=p.tolerance)
      near(row.stats.drift,0)
      near(row.stats.pfTime,row.stats.mdTime*p.ratio)
    }
    for(const channel of ['phi','T','under','front','slope','gradient','delta','source','velocity']){
      assert.ok(derived(p,{...s,stats:last.stats},channel,lattice(p)).every(Number.isFinite))
    }
    const data=pack(p,rows)
    assert.deepEqual(unpack(data.buffer),{p,rows})
    assert.throws(()=>unpack(data.buffer.slice(0,-4)))
  }
})
test('MD–PF packaged Ni trajectory matches current defaults and has complete converged states',()=>{
  const data=gunzipSync(readFileSync('src/public/tools/eam/md-pf-ni.bin'))
  const {p,rows}=unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  assert.deepEqual(p,defaults())
  rows.forEach((r,i)=>displacement(p,r,rows[0],rows[i-1]))
  const first=rows[0].snapshot,last=rows.at(-1)
  near(rows[0].stats.pfShift,0)
  near(last.stats.mdShift,plan(p).box[2]*(last.stats.Q-rows[0].stats.Q)/20)
  assert.ok(last.stats.pfShift>2)
  assert.ok(last.stats.solid-rows[0].stats.solid>.06)
  assert.ok(p.autoHeat&&last.stats.thermalK>0&&last.stats.thermalK!==p.latent)
  near(last.stats.meanT-rows[0].stats.meanT,last.stats.thermalK*(last.stats.solid-rows[0].stats.solid),1e-7)
  assert.ok(last.stats.Q>rows[0].stats.Q)
  assert.ok(last.stats.interfaceT>rows[0].stats.interfaceT)
  const delta=derived(p,{...last.snapshot,initial:first.phi},'difference',lattice(p))
  near(delta.reduce((a,b)=>a+b,0)/delta.length,last.stats.solid-rows[0].stats.solid)
  assert.equal(rows.length,p.steps+1)
  assert.ok(rows.every(r=>r.snapshot&&r.stats.residual<=p.tolerance&&Math.abs(r.stats.drift)<1e-8))
  assert.ok(rows.some(r=>r.stats.iterations>1))
  assert.ok(rows.some(r=>r.stats.speed>0)&&rows.some(r=>r.stats.speed<0))
})

test('MD–PF failure leaves last checkpoint intact',async()=>{
  const p={...small('Ni'),maxIter:1,tolerance:.001,ratio:10}
  const run=simulate(p,{read})
  const {value:first}=await run.next()
  const copy=structuredClone(first)
  await assert.rejects(run.next(),/iteration/)
  assert.deepEqual(first,copy)
})
