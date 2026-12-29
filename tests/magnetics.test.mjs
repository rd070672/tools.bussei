import test from 'node:test'
import assert from 'node:assert/strict'
import {factors,tensor,mesh,solver,standard,mu0,disk,materials,flipStep} from '../.vitepress/theme/tools/magnetics.mjs'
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
 assert.equal(mesh({...p,n:65}).nx,65)
 assert.throws(()=>mesh({...p,n:257}))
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

test('random disk first aligns along -x and then reverses along +x',()=>{
 const s=solver(disk),flip=flipStep(disk)
 assert.equal(flip,840)
 assert.equal(s.snapshot().hx,-2000)
 for(let i=0;i<flip;i++)s.tick()
 const reversed=s.snapshot()
 assert.equal(reversed.hx,2000)
 assert.ok(reversed.avg[0]<-.95)
 for(let i=flip;i<disk.steps;i++)s.tick()
 const last=s.snapshot()
 assert.ok(last.avg[0]>.95)
 assert.equal(last.time,168)
})
test('a disabled term contributes neither field nor energy, including the FFT path',()=>{
 const p={...disk,exchange:false,crystal:false,zeeman:false,demag:false,
  A:NaN,K:NaN,hx:NaN,hy:NaN,hz:NaN,start:'uniform'}
 assert.equal(flipStep(p),null)
 for(const n of [12,40]){
  const s=solver({...p,n})
  const first=s.snapshot()
  s.tick()
  assert.equal(first.E,0)
  assert.equal(first.hx,0)
  assert.deepEqual(s.snapshot().m,first.m)
 }
})
test('magnetoelastic strain and interface anisotropy have SI energy densities',()=>{
 const base={...disk,...materials.Fe,exchange:false,crystal:false,zeeman:false,
  demag:false,elastic:true,surface:true,start:'uniform',Ks:.6,t:3,exx:.1}
 const a=solver(base).snapshot()
 close(a.energies.surface,200000,1e-7)
 close(a.energies.magnetoelastic,-3430*2/3,1e-7)
 close(a.energies.elastic,231.4e9*.001**2/2,1e-7)
 close(a.E,200000-3430*2/3+115700,1e-7)
 const b=solver({...base,...materials.Ni}).snapshot()
 close(b.E,200000+9380*2/3+123250,1e-7)
 assert.throws(()=>mesh({...base,exy:NaN}))
 assert.throws(()=>mesh({...base,dmi:true,D:NaN}))
})
test('DMI, cubic anisotropy, magnetoelastic and surface torques match energy derivatives',()=>{
 const base={...disk,...materials.Ni,n:8,lx:64,ly:64,dt:.00001,
  exchange:false,demag:false,crystal:false,zeeman:false,
  exx:.14,eyy:-.17,ezz:.08,exy:.09,eyz:-.04,ezx:.13}
 for(const term of ['dmi','crystal','elastic','surface']){
  const p={...base,[term]:true}
  const {cells,index,dx,dy,Ms}=mesh(p)
  const s=solver(p),first=s.snapshot(),m=first.m.slice()
  // Direct bond sum for +x and +y, independently of the field implementation.
  function sum(){
   let e=0
   for(let a=0;a<cells.length;a++){
    const {i,j}=cells[a],x=m[3*a],y=m[3*a+1],z=m[3*a+2]
    if(p.dmi)for(const [d,h] of [[0,dx],[1,dy]]){
     if(!d&&i===7)continue
     const b=index.get(i+8*j+(d?8:1))
     if(b!=null)e+=p.D*1e6/h*(z*m[3*b+d]-m[3*a+d]*m[3*b+2])
    }
    if(p.crystal)e+=p.K*1e3*((x*y)**2+(x*z)**2+(y*z)**2)
    if(p.elastic)e+=1e4*(p.B1*(x*x*p.exx+y*y*p.eyy+z*z*p.ezz)+2*p.B2*(x*y*p.exy+y*z*p.eyz+z*x*p.ezx))
    if(p.surface)e+=p.Ks*1e6/p.t*(1-z*z)
   }
   if(p.elastic){
    const {exx:x,eyy:y,ezz:z,exy:h,eyz:k,ezx:l}=p
    e+=cells.length*(1e5*(p.C11*(x*x+y*y+z*z)/2+p.C12*(x*y+y*z+z*x)+2*p.C44*(h*h+k*k+l*l))-1e4*p.B1*(x+y+z)/3)
   }
   return e
  }
  close(first.E,sum()/cells.length,1e-7)
  s.tick()
  const last=s.snapshot(),h=1e-5
  for(const a of [0,Math.floor(cells.length/2),cells.length-1]){
   const B=[0,1,2].map(k=>{
    const j=3*a+k,u=m[j]
    m[j]=u+h;const high=sum()
    m[j]=u-h;const low=sum()
    m[j]=u
    return (low-high)/(2*h*Ms)
   })
   const v=Array.from(m.slice(3*a,3*a+3))
   const cross=(x,y)=>[0,1,2].map(k=>x[(k+1)%3]*y[(k+2)%3]-x[(k+2)%3]*y[(k+1)%3])
   const c=cross(v,B),d=cross(v,c)
   for(let k=0;k<3;k++)close((last.m[3*a+k]-v[k])/p.dt,
    -.17608596*(c[k]+p.alpha*d[k])/(1+p.alpha**2),2e-6)
  }
 }
})
