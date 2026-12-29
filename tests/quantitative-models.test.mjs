import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stress,initialStress} from '../.vitepress/theme/tools/stress.mjs'
import {skin,mu0} from '../.vitepress/theme/tools/physics.mjs'
import {solidFront,boundaryDefaults} from '../.vitepress/theme/tools/stefan.mjs'
import {multislice} from '../src/public/tools/crystal/multislice.mjs'
import {ovitoPTM} from '../.vitepress/theme/tools/trajectory-ovito.mjs'
import {beadStats,beadDefaults} from '../.vitepress/theme/tools/md/coarse.mjs'
const close=(a,b,rtol=1e-9)=>assert.ok(Math.abs(a-b)<=rtol*Math.max(1,Math.abs(a),Math.abs(b)),a+' vs '+b)

test('bilayer inversion satisfies force and moment balance at equal thickness',()=>{
 const p={...initialStress(),laminate:true,ms:100,ef:80,nu:.2,tf:500000,as:10,af:20,before:3}
 const result=stress(p)
 // With equal thickness and stiffness, free bending relaxes 7/8 of the
 // stress that a completely rigid, flat substrate would impose.
 close(result.slope,-.125)
 const {s,k}=result.stages[1]
 close(s,100e3*500e-6*k/6)
 close(stress({...p,mode:'stress',intrinsic:result.intrinsic}).stages[1].change,2)
 const thin=stress({...p,tf:1})
 close(thin.slope,-1,1e-5)
})
test('propagation constant and impedance satisfy both Maxwell curl equations',()=>{
 for(const rho of [1.72e-8,.5,1e6]){
  const omega=2*Math.PI*1e9,eps=8.8541878128e-12*10
  const a=skin(1e9,rho,1,10).map(x=>x[1])
  const [,,,alpha,beta,,re,im]=a
  close(2*alpha*beta,omega*mu0/rho)
  close(beta*beta,alpha*alpha+omega**2*mu0*eps)
  close(re*alpha,im*beta)
  close(re*beta+im*alpha,omega*mu0)
  close(a[0]*alpha,1e6)
 }
 assert.throws(()=>skin(1,1,1,0))
})
test('enthalpy conservation, grid convergence and similarity scaling of the Stefan problem',()=>{
 const p=boundaryDefaults(),coarse=solidFront({...p,n:32}),fine=solidFront(p)
 assert.ok(fine.balance<1e-10&&Math.abs(fine.error)<.1&&Math.abs(fine.error)<Math.abs(coarse.error))
 close(fine.exact,1.65021594523)
 close(solidFront({...p,time:p.time*4}).exact,2*fine.exact)
 assert.ok(fine.profile.every(([,t,f])=>t>=p.wall&&t<=p.tm&&f>=0&&f<=1))
 assert.throws(()=>solidFront({...p,wall:p.tm}))
})
test('straight chain gives unit shape anisotropy and n-bond characteristic ratio',()=>{
 const p={...beadDefaults(),length:4,chains:1}
 const r=beadStats(p,[0,0,0,1,0,0,2,0,0,3,0,0],[10,10,10],[0,0,0,0])
 close(r.shape,1);close(r.characteristic,3)
})
test('microscopy export uses actual vacancies and rejects fractional sites and inverted detectors',()=>{
 const parent={base:[[2,0,0],[0,2,0],[0,0,2]],atoms:[{s:'Si',p:[0,0,0]},{s:'Ge',p:[.5,.5,.5]}]}
 const current={vacancies:[parent.atoms[1]]},opt={inner:50,outer:150,aperture:25,configs:3,pixels:32}
 const run=()=>multislice(parent,current,[1,1,0],opt)
 assert.ok(run().includes('Si')&&!run().includes('Ge'))
 assert.throws(()=>multislice(parent,current,[1,1,0],{...opt,outer:40}))
 parent.atoms[0].occ=.4
 assert.throws(run)
 const frame={step:22,atoms:[{el:'Fe',r:[0,0,0]}]}
 assert.match(ovitoPTM(frame,[3,3,3],.12),/PolyhedralTemplateMatchingModifier/)
 assert.throws(()=>ovitoPTM(frame,[1,0,2],.12))
})
