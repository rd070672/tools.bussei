import test from 'node:test'
import assert from 'node:assert/strict'
import {preset,mesh,solver,layerTensor,mu0,tensor,materials,integrationPlan,timing} from '../.vitepress/theme/tools/magnetics.mjs'
import {exportData} from '../.vitepress/theme/tools/magnet-export.mjs'
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const small=mode=>({...preset(mode),n:8,lx:32,ly:24,dt:.01,steps:100})
test('automatic time steps tighten and recover without changing the preset or a manual step',()=>{
 for(const mode of ['single','grains','nano','layers']){
  const p=preset(mode),fine={...p,n:48}
  const a=integrationPlan(fine)
  assert.ok(a.dt<=a.limit && a.dt<p.dt)
  assert.deepEqual(timing({...p,dt:a.stepCap}),{steps:a.steps,dt:a.dt})
  assert.equal(integrationPlan({...fine,exchange:false}).stepCap,p.dt)
  assert.equal(integrationPlan(p).stepCap,p.dt)
  assert.equal(integrationPlan({...fine,manualDt:.0001}).stepCap,.0001)
  assert.ok(integrationPlan({...fine,manualDt:1}).dt>a.limit)
  assert.throws(()=>integrationPlan({...p,manualDt:''}))
 }
})
test('automatic time steps preserve waveform duration and the step used in saved results',()=>{
 for(const waveform of ['sine','sinc','triangle']){
  const p={...preset('single'),n:24,waveform,frequencyGHz:2}
  const g=integrationPlan(p),input={...p,dt:g.stepCap}
  near(g.dt*g.steps,waveform==='sinc'?1000:500)
  const first=run(input,1)
  assert.equal(first.time,g.dt)
  const {settings}=exportData(input,[first],0,g.cells)
  assert.equal(settings.dt,g.dt)
  assert.equal(settings.steps,g.steps)
 }
})
const run=(p,n=10,fast=false)=>{
 const s=solver(p,fast)
 for(let i=0;i<n;i++)s.tick()
 return s.snapshot()
}

test('uniform spin in 1 T follows analytic damped precession and Heun convergence',()=>{
 const errors=[.1,.05,.025].map(dt=>{
  const p={...small('single'),sine:false,start:'uniform',hy:0,hx:0,hz:1000,dt,
   exchange:false,demag:false,elastic:false,crystal:false}
  const r=run(p,10/dt),u=.17608596*10/(1+p.alpha**2)
  const exact=[Math.cos(u)/Math.cosh(p.alpha*u),Math.sin(u)/Math.cosh(p.alpha*u),Math.tanh(p.alpha*u)]
  return Math.hypot(...r.avg.map((x,i)=>x-exact[i]))
 })
 assert.ok(errors[0]/errors[1]>3.8&&errors[1]/errors[2]>3.8&&errors[2]<3e-6)
})
test('reproducible geometry independent of spin seed and proper crystal rotations',()=>{
 for(const mode of ['grains','nano']){
  const p=preset(mode),g=mesh(p)
  assert.deepEqual(g.cells,mesh({...p,seed:7}).cells)
  assert.notDeepEqual(g.cells,mesh({...p,structureSeed:7}).cells)
  for(const {rotation:R} of g.cells){
   for(let i=0;i<3;i++)for(let j=0;j<3;j++)near([0,1,2].reduce((s,k)=>s+R[3*i+k]*R[3*j+k],0),+(i===j))
   near(R[0]*(R[4]*R[8]-R[5]*R[7])+R[1]*(R[5]*R[6]-R[3]*R[8])+R[2]*(R[3]*R[7]-R[4]*R[6]),1)
  }
  if(mode==='nano'){
   near(g.stats.fraction,100*g.cells.filter(c=>c.group).length/g.cells.length)
   for(const a of g.stats.sites)for(const b of g.stats.sites)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=p.diameter)
  }
 }
})
test('aligned grains and identical phases recover the homogeneous film including mechanical equilibrium',()=>{
 for(const mode of ['grains','nano'])for(const boundary of ['free','film','fixed']){
  const p={...small(mode),...materials.Fe,coupling:1,texture:'aligned',elastic:true,boundary,dmi:true,surface:true,exy:.1}
  if(p.others)p.others[0].alpha=p.alpha
  const a=run(p),b=run({...p,mode:'single'})
  near(a.E,b.E,1e-6)
  a.m.forEach((v,i)=>near(v,b.m[i],1e-11))
 }
})
test('exchange uses reciprocal harmonic bonds and a switchable boundary factor',()=>{
 for(const mode of ['grains','nano']){
  const p=small(mode)
  for(const coupling of [0,.6,1]){
   const {cells,adj,local,dx,dy}=mesh({...p,coupling})
   let count=0
   adj.forEach((rows,i)=>rows.forEach(({b,w})=>{
    const j=b/3
    if(cells[i].grain===cells[j].grain)return
    count++
    const h=cells[j].i===cells[i].i?dy:dx
    near(w,4*coupling/(1/local[i].A+1/local[j].A)/h**2)
    near(w,adj[j].find(e=>e.b===3*i).w)
   }))
   assert.ok(count>0)
  }
 }
})
test('unequal adjacent slabs recover one prism in x and z and satisfy volume reciprocity',()=>{
 const p={...small('layers'),zeeman:false,crystal:false,interlayer:false}
 Object.assign(p.others[0],{gap:0,invert:false,ms:p.ms})
 for(const [theta,k] of [[90,0],[0,2]]){
  const a=run({...p,theta,phi:0},0)
  near(a.E,mu0*(p.ms*1000)**2*tensor(p.lx,p.ly,5)[k]/2,1e-5)
 }
 const g=mesh(p),A=g.cells[0],B=g.cells.at(-1)
 const ab=layerTensor(g.dx,g.dy,A,B,1,2),ba=layerTensor(g.dx,g.dy,B,A,-1,-2)
 ab.forEach((v,i)=>near(v*A.t,ba[i]*B.t))
 assert.ok(ab[4]>0&&ab[5]>0)
 near(ab[0]+ab[1]+ab[2],0)
})
test('direct and Fourier demagnetization agree for separated unequal layers and heterogeneous Ms',()=>{
 for(const mode of ['layers','nano']){
  const p={...small(mode),shape:'ellipse',start:'random'}
  if(mode==='layers')p.others.push({...p.others[0],gap:4,t:5,ms:600,invert:false})
  const a=run(p),b=run(p,10,true)
  near(a.E,b.E,1e-6)
  a.m.forEach((v,i)=>near(v,b.m[i],1e-10))
 }
})
test('signed interlayer coupling, spacer exclusion and moment-weighted magnetization',()=>{
 const p={...small('layers'),start:'uniform',demag:false,crystal:false,exchange:false,zeeman:false}
 for(const J of [-1,0,1])for(const invert of [false,true]){
  Object.assign(p.others[0],{J,invert})
  const r=run(p),s=invert?-1:1
  near(r.E,-s*J*1e6/5)
  near(r.avg[0],(2400+s*3400)/5800)
  near(r.groups[1][0],s)
 }
})
test('free composite mechanics, energy dissipation, work at step reversal, export and disabled inputs',()=>{
 for(const mode of ['grains','nano','layers']){
  const p={...small(mode),elastic:true,dmi:true,surface:true,boundary:'free',reverse:true,switchAt:10}
  const s=solver(p),a=s.snapshot()
  for(let i=0;i<10;i++)s.tick()
  const r=s.snapshot()
  r.mechanical.stress.forEach(x=>near(x,0,1e-6))
  near(r.energies.magnetoelastic,-2*r.energies.elastic,1e-5)
  near(r.work,r.jump)
  near(r.loss,a.E+r.work-r.E)
  assert.ok(r.loss>=0)
  const data=exportData(p,[a,r],1,mesh(p).cells)
  for(const id of ['structure','trajectory','magnetization','domains']){
   const [header,...rows]=data.table(id)
   assert.equal(header.length,new Set(header).size)
   assert.ok(rows.every(row=>row.length===header.length))
  }
  for(const q of [p,...p.others||[]])Object.assign(q,{A:'',D:'',Ks:'',K:'',C11:'',B1:'',J:''})
  Object.assign(p,{exchange:false,dmi:false,surface:false,crystal:false,elastic:false,interlayer:false,coupling:''})
  assert.ok(Number.isFinite(run(p).E))
 }
})

test('layer torque uses the local thickness and Ms after the layers start canting',()=>{
 // At t=0 spins are parallel along x. Different damping creates a small relative
 // tilt. Independently integrate the two uniform moments with fourth-order RK.
 const p={...small('layers'),exchange:false,crystal:false,demag:false,hx:0,hy:500,hz:30,start:'uniform',dt:.002}
 Object.assign(p.others[0],{invert:false,J:-1.7})
 const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3])
 const slope=m=>[p,p.others[0]].flatMap((q,i)=>{
  const a=m.slice(3*i,3*i+3),b=m.slice(3-3*i,6-3*i)
  const B=b.map((v,j)=>v*1000*p.others[0].J/(q.ms*q.t)+[0,.5,.03][j])
  const c=cross(a,B),d=cross(a,c)
  return c.map((v,j)=>-.17608596*(v+q.alpha*d[j])/(1+q.alpha**2))
 })
 let m=[1,0,0,1,0,0]
 const add=(a,b,f)=>a.map((v,i)=>v+f*b[i])
 for(let k=0;k<500;k++){
  const a=slope(m),b=slope(add(m,a,p.dt/2)),c=slope(add(m,b,p.dt/2)),d=slope(add(m,c,p.dt))
  m=m.map((v,i)=>v+p.dt*(a[i]+2*b[i]+2*c[i]+d[i])/6)
 }
 const end=run(p,500)
 end.groups.flat().forEach((v,i)=>near(v,m[i],1e-8))
})

test('branch-specific parameters are validated and four layers export every region',()=>{
 const p=small('layers')
 p.others.push({...p.others[0],J:.4},{...p.others[0],gap:2,t:4})
 const r=run(p,5,true)
 assert.equal(r.groups.length,4)
 const [header,row]=exportData(p,[r],0,mesh(p).cells).table('regions')
 assert.equal(header.length,row.length)
 assert.equal(row[header.indexOf('region4_mz')],r.groups[3][2])
 p.others[2].J=''
 assert.throws(()=>mesh(p))
 p.interlayer=false
 assert.ok(mesh(p).limit>0)
 p.others[2].gap=-1
 assert.throws(()=>mesh(p))
 assert.throws(()=>mesh({...small('nano'),diameter:1}))
 assert.throws(()=>mesh({...small('grains'),grainCount:0}))
})

test('one nanocrystal can exceed the target and exports retain both percentages',()=>{
 const p={...preset('nano'),diameter:20,fraction:1}
 const {stats,cells}=mesh(p),r=run(p,0)
 const fraction=100*cells.filter(c=>c.grain===1).length/cells.length
 assert.equal(stats.count,1)
 assert.ok(fraction>p.fraction)
 near(stats.firstFraction,fraction)
 near(stats.fraction,fraction)
 const data=exportData(p,[r],0,cells)
 near(data.settings.actual_fraction_pct,fraction)
 for(const id of ['magnetization','trajectory']){
  const [header,row]=data.table(id)
  assert.equal(header.length,row.length)
  near(row[header.indexOf('actual_fraction_pct')],fraction)
  assert.equal(row[header.indexOf('fraction')],p.fraction)
 }
})
