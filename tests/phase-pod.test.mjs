import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,modes,createModel} from '../.vitepress/theme/tools/phase-models.mjs'
import {parameters} from '../.vitepress/theme/tools/solidification.mjs'
import {trajectory,plan,variables,variable,targets,fitPOD,compare,reconstruct,average} from '../.vitepress/theme/tools/phase-pod.mjs'
test('POD recovers affine fields, handles constant fields and never extrapolates',()=>{
 const values=[0,1,2,3],p={mode:'order',n:2}
 for(const factor of [0,1]){
  const field=x=>Float32Array.of(1+factor*x,2,3-2*factor*x,4)
  const model=fitPOD(values.map(field),values)
  assert.equal(model.basis.length,factor)
  const y=reconstruct(model,1.4,p,0,'a').data
  assert.ok(compare(y,field(1.4)).max<1e-6)
  assert.equal(reconstruct(model,3.1,p,0,'a'),null)
 }
 assert.equal(compare([1,2],[1,1]).r2,null)
})
for(const mode of Object.keys(modes))test('POD preserves the time grid and finite values for '+mode,()=>{
 const p={...(mode==='solid'?parameters():defaults(mode)),steps:27,n:64}
 const key=variables(p)[0],v=p[key],[,a,b]=variable(key)
 const lo=Math.max(a,v*.95),hi=Math.min(b,v*1.05),x=(lo+hi)/2
 for(const [index] of targets(p)){
  const values=plan(p,key,lo,hi,4,index)
  assert.ok(!values.includes(x))
  const samples=values.map(z=>trajectory({...p,[key]:z},index).data)
  const model=fitPOD(samples,values,1),ref=trajectory({...p,[key]:x},index)
  assert.equal(ref.steps.length,21)
  assert.equal(ref.steps.at(-1),27)
  assert.ok(model.retained>.9999999)
  const result=reconstruct(model,x,p,index,key)
  assert.equal(result.data.length,21*p.n**2)
  assert.ok(result.data.every(Number.isFinite))
  if(result.drift!=null)assert.ok(result.drift<1e-6)
  if(mode==='corrosion'&&index===1){
   assert.equal(result.drift,null)
   assert.ok(result.data.slice(-(p.n**2),-(p.n**2)+p.n).every(v=>v===0))
  }
  if(mode==='crack')for(let i=p.n**2;i<result.data.length;i++)assert.ok(result.data[i]>=result.data[i-p.n**2])
  if(mode!=='solid'){
   const normal=createModel({...p,[key]:x});normal.advance(p.steps)
   assert.deepEqual(ref.data.slice(-(p.n**2)),normal.frame().fields[index])
  }
 }
})
test('independent spinodal evolution has correct prescribed mean and low field error',()=>{
 const p=defaults('spinodal'),key='mobility',values=plan(p,key,.95,1,4,0)
 const model=fitPOD(values.map(mobility=>trajectory({...p,mobility},0).data),values)
 const {data}=reconstruct(model,.975,p,0,key),ref=trajectory({...p,mobility:.975},0)
 assert.ok(compare(data,ref.data).rmse<.001)
 assert.ok(Math.abs(average(data)-.5)<1e-7)
 assert.throws(()=>plan(p,key,1,.9,4,0))
 assert.throws(()=>plan(p,'seed',0,1,4,0))
})
test('unseen initial fields match the requested notch, concentration and temperature',()=>{
 for(const [mode,key,lo,hi,index] of [
  ['crack','notch',.1,.6,0],['precip','kappa',.4,1,0],['precip','matrix',-1,-.6,0],
  ['spinodal','mean',.3,.7,0],['solid','under',4,15,2]
 ]){
  const p={...(mode==='solid'?parameters():defaults(mode)),steps:24,n:64}
  const values=plan(p,key,lo,hi,4,index),x=(lo+hi)/2,size=p.n**2
  const model=fitPOD(values.map(z=>trajectory({...p,[key]:z},index).data),values,.99)
  const {data,drift}=reconstruct(model,x,p,index,key)
  const initial=trajectory({...p,[key]:x},index).data.slice(0,size)
  assert.deepEqual(data.slice(0,size),initial)
  if(mode==='precip')for(let i=0;i<data.length;i+=size)
   assert.ok(Math.abs(average(data.subarray(i,i+size))-average(initial))<=drift+1e-12)
  if(mode==='crack')for(let i=size;i<data.length;i++)assert.ok(data[i]>=data[i-size])
 }
})
