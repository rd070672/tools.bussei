import {test} from 'node:test'
import assert from 'node:assert/strict'
import {preset,solver,timing,standard} from '../.vitepress/theme/tools/magnetics.mjs'
import {readFileSync} from 'node:fs'
import {loopRun,predictLoop,fieldAt,loopStats,sampleValues,loopError,loopRows} from '../.vitepress/theme/tools/magnet-loop.mjs'
const demo=JSON.parse(readFileSync(new URL('../.vitepress/theme/tools/magnet-loop-example.json',import.meta.url)))
test('held-out Fe loops are separate from training, with two aligned crossings',()=>{
 for(const [key,y] of Object.entries(demo.test)){
  const hx=Number(key),p={...demo.base,hx}
  const a=predictLoop(demo.train,hx)
  assert.equal(a.anchor,false)
  assert.equal(a.aligned,2)
  assert.ok(loopError(a.mx,y).rmse<.002)
  const m=loopStats(p,a.mx),ref=loopStats(p,y)
  assert.ok(Math.abs(m.hc-ref.hc)<.25)
  assert.ok(m.rd>.99&&m.ru<-.99)
  const rows=loopRows(p,0,'hx',hx,a,y)
  assert.equal(rows.length,402)
  assert.ok(rows.every(row=>row.length===rows[0].length))
  assert.deepEqual([0,100,200,300,400].map(i=>rows[i+1][2]),[hx,0,-hx,0,hx])
 }
 assert.equal(predictLoop(demo.train,420),null)
 assert.equal(predictLoop(demo.train,NaN),null)
 assert.equal(predictLoop(demo.train,440).anchor,true)
})
test('uncertain, repeated or absent crossings do not give coercivity',()=>{
 const m=Array.from({length:401},(_,i)=>Math.abs(200-i)-100)
 const p=demo.base
 assert.equal(loopStats(p,m).hc,0)
 m[50]=-1
 assert.equal(loopStats(p,m).hc,null)
 assert.equal(loopStats(p,m.fill(1)).hc,null)
 const pred=predictLoop([{value:1,mx:m},{value:2,mx:m.map(()=>-1)}],1.5)
 assert.equal(pred.aligned,0)
 assert.ok(pred.mx.every(v=>v===0))
})
test('decimal knots are training points even after rounding in manual input',()=>{
 const values=sampleValues(demo.base,'alpha',.1,.4,4)
 const knots=demo.train.map((k,i)=>({...k,value:values[i]}))
 for(const x of [.3,.3+Number.EPSILON]){
  const pred=predictLoop(knots,x)
  assert.equal(pred.anchor,true)
  assert.equal(pred.mx,knots[2].mx)
 }
 assert.equal(predictLoop(knots,.3+1e-8).anchor,false)
 assert.equal(predictLoop(knots,.4+Number.EPSILON),null)
 assert.throws(()=>sampleValues(demo.base,'alpha',.1,.1+1e-15,4))
})
test('an unsupported branch cannot contribute a spurious switching field',()=>{
 const mx=demo.train[0].mx
 for(const [i,left] of [mx.map(()=>1),mx.map((v,j)=>j>200?-1:v)].entries()){
  const pred=predictLoop([{value:0,mx:left},{value:1,mx}],.75)
  assert.ok(loopStats(demo.base,pred.mx).hc>0)
  const stats=loopStats(demo.base,pred.mx,pred.supported)
  assert.equal(stats.hc,null)
  assert.equal(stats.hu,null)
  assert.equal(stats.hd==null,i===0)
 }
})
test('full solver runs through second positive peak for every structure and both drives',()=>{
 for(const mode of ['single','layers','grains','nano']){
  const p={...preset(mode),waveform:mode==='single'?'sine':'triangle',frequencyGHz:200,dt:.0125,n:12}
  const {steps}=timing(p),sim=solver(p),result=loopRun({...p,demagInterval:4})
  assert.equal(result.mx.length,401)
  assert.equal(result.steps,steps)
  for(let i=0;i<=steps*5/4;i++){
   if(i)sim.tick()
   if(i>=steps/4&&(i-steps/4)%(steps/400)===0){
    const j=(i-steps/4)/(steps/400),r=sim.snapshot()
    assert.ok(Math.abs(fieldAt(p,j)-r.hx)<1e-9)
    assert.ok(Math.abs(result.mx[j]-r.avg[0])<1e-12)
   }
  }
 }
 assert.throws(()=>loopRun(standard))
 assert.throws(()=>sampleValues(standard,'hx',0,500,4))
 assert.throws(()=>sampleValues(standard,'t',1,50,4))
 assert.deepEqual(sampleValues(standard,'hx',440,560,4),[440,480,520,560])
})
