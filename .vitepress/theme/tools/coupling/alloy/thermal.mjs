import {diamond} from '../electrons.mjs'
import {calculate} from '../../dft/scf.mjs'
import {solid} from './ml.mjs'
import {lattice} from './electronic.mjs'
import {kb} from './phase.mjs'

// Uniform relative displacement of the two sublattices. The four tetrahedral
// rotations are degenerate. Normalize the weights to remove a constant entropy.
export function displacements(p,{wasm,nep,notify=()=>{}}){
 return [0,.5,1].map((x,j)=>{
   const a=lattice(p,x)
   return [-p.displace,0,p.displace].map(q=>{
     if(p.method==='nep')return 2*solid(nep,a,j,q).F
     const cfg={...diamond([0,2,1][j],a,q,0)}
     for(const k of ['cut','mesh','bands','xc','tolerance','iterations','mix','smear'])cfg[k]=p[k]
     const r=calculate(wasm,cfg,e=>{
       if(e.stage==='iteration')notify({key:p.parts*x,j,it:e.step.it,residual:e.step.residual,q})
     },null,-Infinity)
     if(!r.converged)throw Error('scf')
     return r.step.free
   })
 })
}
export function thermal(energies,T){
 const kt=T*kb
 const sites=energies.map(([a,b,c])=>{
   const low=Math.min(a,b,c)
   const w=[4*Math.exp((low-a)/kt),Math.exp((low-b)/kt),4*Math.exp((low-c)/kt)]
   const Z=w[0]+w[1]+w[2]
   return {minus:a-b,plus:c-b,probability:1-w[1]/Z,F:(low-b-kt*Math.log(Z/9))/2}
 })
 return {sites,shift:2*sites[1].F-sites[0].F-sites[2].F}
}
