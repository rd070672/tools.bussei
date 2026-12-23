import test from 'node:test'
import assert from 'node:assert/strict'
import {elasticity} from '../.vitepress/theme/tools/magnetoelastic.mjs'
import {standard,materials,solver,mesh} from '../.vitepress/theme/tools/magnetics.mjs'
const p={...standard,...materials.Fe,elastic:true,boundary:'free',n:8,dt:.00001,exchange:false,crystal:false,demag:false,zeeman:false}
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('Opposite domains retain the cubic [100] strain, free shear uses tensor components',()=>{
 const s=elasticity(p)
 const r=s.solve([1,0,0,-1,0,0])
 close(r.strain[0]*1e6,3430*2/3/(231.4-134.7))
 close(r.strain[1],-r.strain[0]/2)
 const d=s.solve([Math.SQRT1_2,Math.SQRT1_2,0])
 close(d.strain[3]*1e6,-7830/(4*116.4))
 for(const a of [r,d])a.stress.forEach(x=>close(x,0))
 assert.throws(()=>mesh({...p,C11:10}))
})
test('Substrate fixes in-plane strain and leaves out-of-plane traction free',()=>{
 const r=elasticity({...p,boundary:'film'}).solve([1,0,0])
 close(r.strain[0],.001)
 for(const j of [2,4,5])close(r.stress[j],0,1e-6)
 assert.ok(r.stress[0]>1e8)
})
test('Magnetization torque follows minimized elastic energy for both boundary conditions',()=>{
 for(const boundary of ['free','film']){
  const opt={...p,boundary},s=solver(opt),first=s.snapshot(),m=first.m.slice(),n=m.length/3
  const energy=()=>{
   const [x,y,z,h,k,l]=elasticity(opt).solve(m).strain
   let E=n*1e9*(opt.C11*(x*x+y*y+z*z)/2+opt.C12*(x*y+y*z+z*x)+2*opt.C44*(h*h+k*k+l*l))
   for(let i=0;i<m.length;i+=3){
    const [a,b,c]=m.slice(i,i+3)
    E+=1e6*(opt.B1*(x*a*a+y*b*b+z*c*c-(x+y+z)/3)+2*opt.B2*(h*a*b+k*b*c+l*c*a))
   }
   return E
  }
  close(first.E,energy()/n,1e-6)
  s.tick()
  const last=s.snapshot()
  assert.notDeepEqual(first.mechanical.strain,last.mechanical.strain)
  const [x,y,z]=m,h=1e-5
  function rotate(t){m[0]=x*Math.cos(t)-y*Math.sin(t);m[1]=x*Math.sin(t)+y*Math.cos(t);return energy()}
  const slope=(rotate(h)-rotate(-h))/(2*h)
  const [a,b,c]=last.m
  close((c-z+opt.alpha*(y*a-x*b))/opt.dt,.17608596*slope/(p.ms*1e3),2e-8)
  assert.ok(last.E<=first.E+1e-8)
 }
})
