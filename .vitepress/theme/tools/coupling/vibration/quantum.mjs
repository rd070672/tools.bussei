import {diamond} from '../electrons.mjs'
import {calculate} from '../../dft/scf.mjs'
export function solveCell(wasm,p,k,hot,notify=()=>{}){
 const q=k*p.spacing,smear=hot?p.hot:p.cold
 const config={...diamond(['Si','Ge','SiGe'].indexOf(p.material),p.a,q,0),cut:p.cut,mesh:p.mesh,
   bands:p.bands,xc:p.xc,tolerance:p.tolerance,iterations:p.iterations,mix:p.mix,smear,retainForceDensity:true}
 const result=calculate(wasm,config,e=>{
   if(e.stage==='iteration')notify({q,smear,it:e.step.it,residual:e.step.residual})
 },null,Infinity,true)
 if(!result.converged)throw Error('scf')
 const {forces:[a,b],grid,rho,volume,step,levels,history}=result
 const force=a.reduce((s,v,i)=>s+v-b[i],0)/(2*Math.sqrt(3))
 const ne=rho.reduce((s,v)=>s+v,0)*volume/rho.length
 if(Math.abs(ne-8)>1e-4)throw Error('charge')
 const excited=levels.reduce((s,[,occ,w,band])=>s+(band>4?occ*w:0),0)
 return {q,smear,energy:step.free,force,grid,rho,volume,ne,ef:step.mu,excited,history,levels,
   residual:step.residual,it:step.it,tail:step.tail}
}
// The first derivative of a free energy is minus the generalized force.
export function hermite(a,b,t,h){
 const d=b.energy-a.energy,A=-h*a.force,B=3*d-2*A+h*b.force,C=-2*d+A-h*b.force
 return {energy:a.energy+t*(A+t*(B+t*C)),force:-(A+t*(2*B+3*t*C))/h,stiff:(2*B+6*t*C)/(h*h)}
}
