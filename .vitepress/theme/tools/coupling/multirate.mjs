import {loadEam,tables} from '../md/eam.mjs'
import {forces} from '../md/forces.mjs'

// Reversible two-level impulse splitting: fast EAM and slow NEP − EAM.
// End an outer interval at every thermostat, observation or boundary change.
export async function integrator(metal,N,box,full,ratio,read,half,dt){
 let fast,calls=0,inner=0
 if(ratio>1){
   const input={material:metal,dim:3,potential:'eam'}
   if(Math.min(...box)<=2*tables[metal][1])throw Error('box')
   await loadEam(input,read)
   fast=forces(input,new Uint8Array(N),true).compute
 }
 const exact=r=>{calls++;return full(r,box)}
 function step(r,v,state,n,mobile,drive){
   const split=n>1
   let short=split?(state.short||fast(r,box)):state
   const kick=(f,difference)=>{
     for(let j=0;j<v.length;j++)if(!mobile||mobile[Math.floor(j/3)]){
       v[j]+=difference?half*n*(f[j]-difference[j]):half*f[j]
     }
   }
   if(split)kick(state.force,short.force)
   for(let s=1;s<=n;s++){
     kick(short.force)
     for(let j=0;j<v.length;j++)if(!mobile||mobile[Math.floor(j/3)])r[j]+=dt*v[j]
     drive?.(s)
     if(split)inner++
     short=split?fast(r,box):exact(r)
     kick(short.force)
   }
   if(!split)return short
   const result=exact(r)
   kick(result.force,short.force)
   result.short=short
   return result
 }
 return {exact,step,counts:()=>({forceCalls:calls,fastSteps:inner})}
}
export function interval(p,s,end){
 return Math.min(p.outer||1,p.thermostat-s%p.thermostat,end-s)
}
export const validRate=p=>p.outer===undefined||([1,2,4,5].includes(p.outer)&&(p.outer===1||p.dt*p.outer<=10))
