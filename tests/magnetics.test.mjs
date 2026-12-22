import test from 'node:test'
import assert from 'node:assert/strict'
import {factors,tensor,mesh,solver,standard,mu0} from '../.vitepress/theme/tools/magnetics.mjs'
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('SI sum, sphere, cube, prolate ellipsoid and slab',()=>{
 for(const shape of ['box','ellipsoid']){
  for(const x of factors(shape,[1,1,1]))close(x,1/3)
  const a=factors(shape,[90,27,3])
  close(a.reduce((s,x)=>s+x,0),1);assert.ok(a[0]<a[1]&&a[1]<a[2])
  close(factors(shape,[1,1,10])[2],factors(shape,[100,10,10])[0])
 }
 const e=Math.sqrt(.99)
 close(factors('ellipsoid',[10,1,1])[0],(1-e*e)*(Math.atanh(e)-e)/e**3)
 assert.throws(()=>factors('box',[1,0,1]))
})
test('cell sums reproduce the full prism, including off-diagonal symmetry',()=>{
 const sum=[0,0,0,0]
 for(let x=-5;x<=5;x++)for(let y=-3;y<=3;y++){
  const n=tensor(3,4,2,x,y)
  n.forEach((v,i)=>sum[i]+=v*(6-Math.abs(x))*(4-Math.abs(y))/24)
 }
 tensor(18,16,2).forEach((v,i)=>close(v,sum[i]))
 assert.ok(tensor(1,1,1,4,5)[3]<0)
 const p={...standard,shape:'box',start:'uniform',hy:0,n:12}
 close(solver(p).snapshot().E,mu0*(800000**2)*tensor(p.lx,p.ly,p.t)[0]/2,1e-5)
})
test('LLG magnetization length, energy decrease and time step convergence',()=>{
 for(const shape of ['ellipse','box','ring']){
  const p={...standard,shape,n:12,start:'vortex',hy:12}
  const solve=(dt,n)=>{
   const s=solver({...p,dt}),start=s.snapshot()
   for(let i=0;i<n;i++)s.tick()
   const {m,E,time}=s.snapshot()
   assert.ok(E<start.E);close(time,2)
   for(let i=0;i<m.length;i+=3)close(Math.hypot(m[i],m[i+1],m[i+2]),1)
   return m
  }
  const a=solve(.04,50),b=solve(.02,100)
  assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-4))
 }
 assert.throws(()=>mesh({...standard,t:0}))
 assert.throws(()=>solver({...standard,dt:1}))
})
test('FFT and direct fields agree for finite rectangular, ellipse and annular samples',()=>{
 for(const shape of ['box','ellipse','ring']){
  const p={...standard,shape,start:'vortex',n:17}
  const a=solver(p),b=solver(p,true)
  for(let i=0;i<10;i++){a.tick();b.tick()}
  const x=a.snapshot(),y=b.snapshot()
  close(x.E,y.E,1e-6);x.m.forEach((v,i)=>close(v,y.m[i],1e-10))
 }
 const p={...standard,n:64,start:'uniform',hy:0,lx:128,ly:128,shape:'box',dt:.002}
 const big=solver(p)
 close(big.snapshot().E,mu0*(p.ms*1000)**2*tensor(128,128,4)[0]/2,.002)
 big.tick();assert.equal(big.snapshot().m.length,3*64*64)
 assert.throws(()=>mesh({...p,n:65}))
})
test('the initial LLG torque has the correct precession sign and SI time scale',()=>{
 const p={...standard,shape:'box',n:12,lx:96,ly:96,start:'uniform',hy:0,hz:500,dt:.0001}
 const expected=.17608596*.5/(1+p.alpha**2)
 for(const fast of [false,true]){
  const s=solver(p,fast)
  s.tick()
  const {avg}=s.snapshot()
  close(avg[1]/p.dt,expected,3e-6)
  close(avg[2]/p.dt,p.alpha*expected,3e-6)
 }
})
test('Random magnetization is isotropic, normalized and reproducible, 2 T example runs 600 steps',()=>{
 const a=mesh(standard),b=mesh({...standard,seed:43})
 assert.deepEqual(a.initial,mesh(standard).initial)
 assert.notDeepEqual(a.initial,b.initial)
 assert.ok(a.limit>=standard.dt)
 const mean=[0,0,0]
 for(let j=0;j<a.initial.length;j+=3){
  close(Math.hypot(...a.initial.slice(j,j+3)),1)
  mean.forEach((_,k)=>mean[k]+=a.initial[j+k]/a.cells.length)
 }
 assert.ok(mean.every(v=>Math.abs(v)<.12))
 const run=solver(standard)
 for(let i=0;i<600;i++)run.tick()
 const end=run.snapshot()
 close(end.time,15)
 assert.ok(end.avg[1]>.5&&Number.isFinite(end.E))
})
