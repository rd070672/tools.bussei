import test from 'node:test'
import assert from 'node:assert/strict'
import {cycle,cycleIntervals,solver,timing,flipStep,mesh,driveFactor} from '../.vitepress/theme/tools/magnetics.mjs'
import {seriesFor,sweepRows} from '../.vitepress/theme/tools/magnet-sweep.mjs'
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('all pulse widths and frequencies match the field used by LLG and Zeeman energy',()=>{
 for(const waveform of ['sine','triangle','sinc'])for(const frequencyGHz of [.1,1,2,200]){
  const p={...cycle,waveform,frequencyGHz,n:8,dt:.83,demag:false,exchange:false,crystal:false,elastic:false,start:'uniform'}
  const {steps,dt}=timing(p),duration=(waveform==='sinc'?2000:1000)/frequencyGHz
  assert.equal(steps%cycleIntervals,0)
  assert.ok(dt<=p.dt)
  close(dt*steps,duration)
  const sim=solver(p)
  for(let i=0;i<=steps;i++){
   if(i)sim.tick()
   if(i%(steps/cycleIntervals))continue
   const r=sim.snapshot(),u=i/steps,t=2*Math.PI*u,z=2*Math.PI*(2*u-1)
   const target=waveform==='sinc'?(z===0?1:Math.sin(z)/z):
    waveform==='triangle'?2/Math.PI*Math.asin(Math.sin(t)):Math.sin(t)
   close(r.time,duration*u)
   close(r.hx,p.hx*target)
   close(r.energies.zeeman,-p.ms*r.hx)
  }
 }
 assert.throws(()=>mesh({...cycle,frequencyGHz:0}))
 assert.throws(()=>mesh({...cycle,waveform:'unknown'}))
})

test('second Heun stage sees the new field even on the first step',()=>{
 for(const waveform of ['sine','triangle','sinc']){
  const p={...cycle,waveform,frequencyGHz:200,n:8,dt:.01,demag:false,exchange:false,crystal:false,elastic:false}
  const sim=solver(p),{dt,steps}=timing(p),[x,y,z]=sim.snapshot().m
  const B=p.hx/1000*driveFactor(waveform,1/steps)
  const k=-.17608596*dt*B/(2*(1+p.alpha**2))
  const v=[x-k*p.alpha*(y*y+z*z),y+k*(z+p.alpha*x*y),z+k*(-y+p.alpha*x*z)]
  sim.tick()
  const r=sim.snapshot()
  v.forEach((a,i)=>close(r.m[i],a/Math.hypot(...v),1e-12))
 }
})

test('1 GHz drive samples 0, both extrema and one full period, including nondivisible dt',()=>{
 const p={...cycle,dt:.023,demag:false,exchange:false,crystal:false,elastic:false,start:'uniform',reverse:true}
 const {steps,dt}=timing(p)
 assert.ok(dt<=p.dt)
 assert.equal(flipStep(p),null)
 assert.throws(()=>mesh({...p,hx:0}))
 assert.throws(()=>mesh({...p,dt:.000001}))
 const sim=solver(p),frames=[sim.snapshot()]
 for(let i=1;i<=steps;i++){
  sim.tick()
  if(i%(steps/cycleIntervals)===0)frames.push(sim.snapshot())
 }
 assert.equal(frames.length,401)
 const rows=sweepRows(frames,seriesFor(p))
 for(const [i,r] of frames.entries()){
  close(r.hx,500*Math.sin(i*Math.PI/200))
  close(r.time,2.5*i)
  close(rows[i].time,r.time)
  close(r.E,-p.ms*r.hx)
  if(i%100===0&&i!==200)assert.equal(rows[i].slope.zeeman,undefined)
  else close(rows[i].slope.zeeman,-p.ms*1000,.001)
 }
})

test('100 MHz runs on fine meshes preserve the stable step and 401 samples',()=>{
 for(const waveform of ['sine','triangle','sinc'])for(const n of [24,32,64]){
  const p={...cycle,waveform,n,frequencyGHz:.1}
  p.dt=Math.floor(mesh(p).limit*1e5)/1e5
  const {steps,dt}=timing(p)
  assert.ok(dt<=mesh(p).limit&&steps>1000000)
  assert.equal(steps%cycleIntervals,0)
  close(steps*dt,waveform==='sinc'?20000:10000)
 }
})

test('energy history follows saved times even before completion or with no continuous sweep',()=>{
 for(const reverse of [false,true]){
  const p={...cycle,sine:false,reverse,steps:100,switchAt:20,dmi:true,surface:true}
  const sim=solver(p),frames=[sim.snapshot()],series=seriesFor(p)
  assert.equal(series.length,9)
  for(let i=1;i<=35;i++){
   sim.tick()
   if(i%7===0||i===flipStep(p))frames.push(sim.snapshot())
  }
  const rows=sweepRows(frames,series)
  assert.deepEqual(rows.map(r=>r.time),frames.map(f=>f.step*p.dt))
  for(const [i,row] of rows.entries()){
   close(row.energy.total,frames[i].E)
   for(const {key} of series.slice(1))close(row.energy[key],frames[i].energies[key])
  }
 }
})

test('nonuniform three-point derivative respects sweep direction and omissions',()=>{
 const frames=[0,1,3,2,-3,-1,0].map(hx=>({hx,avg:[0],E:hx*hx}))
 const rows=sweepRows(frames,[{key:'total'}])
 assert.deepEqual(rows.map(r=>r.slope.total),[undefined,2000,undefined,4000,undefined,-2000,undefined])
})

test('sum agrees with separately enabled interactions, including DMI and surface energy',()=>{
 const p={...cycle,steps:100,dmi:true,surface:true,hy:70,hz:50}
 const start=solver(p).snapshot()
 let sum=0
 for(const key of ['exchange','demag','crystal','zeeman','dmi','surface','elastic']){
  const only=solver({...p,exchange:false,demag:false,crystal:false,zeeman:false,dmi:false,surface:false,elastic:false,[key]:true}).snapshot()
  close(only.E,start.energies[key]+(key==='elastic'?start.energies.magnetoelastic:0))
  sum+=only.E
 }
 close(sum,start.E)
 close(start.energies.magnetoelastic,-2*start.energies.elastic)
})

test('fixed strain energy is a constant offset and cannot change LLG motion',()=>{
 const p={...cycle,boundary:'fixed',exy:.12}
 const a=solver(p),b=solver({...p,includeElastic:false})
 const shift=a.snapshot().energies.elastic
 assert.ok(shift>0)
 for(let i=0;i<100;i++){
  a.tick();b.tick()
  const x=a.snapshot(),y=b.snapshot()
  close(x.E-y.E,shift)
  assert.deepEqual(x.m,y.m)
 }
})
