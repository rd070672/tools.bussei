import test from 'node:test'
import assert from 'node:assert/strict'
import {mesh,solver,preset,standard,flipStep} from '../.vitepress/theme/tools/magnetics.mjs'
import {demagSurrogate,tolerance} from '../.vitepress/theme/tools/demag-surrogate.mjs'
import {runMagnet} from '../.vitepress/theme/tools/magnet-run.mjs'
import {exportData} from '../.vitepress/theme/tools/magnet-export.mjs'

const run=p=>{const rows=[];runMagnet(p,r=>rows.push(r));return rows}
const short={...standard,n:8,steps:60,dt:.005,start:'uniform',hy:90}

test('反磁場の自己項は現在値、他セルの項は不等間隔の二次外挿を使う',()=>{
 const vector=x=>Float64Array.of(x,0,0)
 const grid={cells:[{}],initial:vector(0),local:[{Ms:1,t:1}]}
 const shared=vector(0)
 const s=demagSurrogate(v=>{shared[0]=5*v[0];return shared},grid,()=>[2,0,0],4,null)
 for(const i of [0,1,2,6])s.evaluate(vector(i*i/100),i,true)
 const v=vector(.49+tolerance/2)
 const value=s.evaluate(v,7,false)
 assert.ok(Math.abs(value[0]-(5*.49+tolerance))<1e-12)
 assert.equal(s.stats.predicted,1)
 assert.equal(s.evaluate(vector(.2),7,true)[0],1)
 assert.equal(s.stats.fallback,1)
 assert.equal(s.stats.full,5)
})

test('通常計算、反磁場なし、無効な間隔、初期履歴不足',()=>{
 assert.deepEqual(run({...short,demagInterval:1,checkDemag:true}),run(short))
 assert.deepEqual(run({...short,demagInterval:8,checkDemag:true,demag:false}),run({...short,demag:false}))
 assert.throws(()=>mesh({...short,demagInterval:3}),/更新間隔/)
 const {report}=run({...short,demagInterval:2,steps:2,checkDemag:true}).at(-1)
 assert.equal(report.predicted,0)
 assert.equal(report.relative,null)
 assert.equal(report.samples.length,0)
 assert.equal(report.maxMag,0)
})

test('反転時は履歴を初期化し、Heun の仮状態を履歴に混ぜない',()=>{
 const p={...short,waveform:'reverse',hx:100,switchAt:30,demagInterval:4}
 const flip=flipStep(p),calls=[]
 const sim=solver(p,false,(i,accepted)=>calls.push([i,accepted]))
 for(let i=0;i<p.steps;i++)sim.tick()
 assert.ok(calls.some(([i])=>i<flip))
 assert.ok(calls.some(([i])=>i>flip+2))
 assert.ok(!calls.some(([i,accepted])=>i===flip&&accepted||i>flip&&i<=flip+2))
 assert.equal(sim.demag.predicted+sim.demag.full,2*p.steps+1)
})

test('4構造の通常解と同じ時刻を比較し、追加検証が予測を変えない',()=>{
 for(const mode of ['single','grains','nano','layers']){
  const p={...preset(mode),n:mode==='layers'?16:12,steps:25,dt:.002,
   waveform:'constant',start:'uniform',hy:70,hx:20,demagInterval:4}
  const fast=run(p),checked=run({...p,checkDemag:true}),direct=run({...p,demagInterval:1})
  const report=checked.at(-1).report
  assert.ok(report.predicted>0&&report.samples.length>0)
  assert.ok(report.relative<.01&&report.maxMag<1e-5)
  assert.equal(report.full+report.predicted,2*p.steps+1)
  checked.forEach((r,i)=>{
   assert.deepEqual(r.m,fast[i].m)
   assert.equal(r.time,direct[i].time)
   assert.deepEqual(r.reference,direct[i].avg)
   for(let k=0;k<r.m.length;k+=3)
    assert.ok(Math.abs(Math.hypot(r.m[k],r.m[k+1],r.m[k+2])-1)<1e-12)
  })
 }
})

test('検証点の RMS と通常計算の平均磁化列を保存する',()=>{
 const p={...short,demagInterval:4,checkDemag:true}
 const frames=run(p),data=exportData(p,frames,1,mesh(p).cells)
 const [header,...rows]=data.table('trajectory')
 assert.deepEqual(header.slice(-3),['reference_mx','reference_my','reference_mz'])
 assert.ok(rows.every(r=>r.length===header.length&&r[header.indexOf('demag_max_interval')]===4))
 assert.deepEqual(rows[0].slice(-3),frames[0].reference)
 assert.ok(data.settings.demag_report.samples.every(r=>Number.isFinite(r.rms)&&r.rms>=0))
 assert.equal(data.settings.demag_report.maxField,Math.max(...frames.at(-1).report.samples.map(r=>r.rms)))
})
