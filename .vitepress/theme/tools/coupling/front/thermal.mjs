import {kb} from '../../md/presets.mjs'
import {dynamics,order} from './molecular.mjs'
import {plan} from './settings.mjs'
import {tables} from '../../md/eam.mjs'

// Two independently prepared references at equal density and temperature.
// Use a classical lattice heat capacity. This is a finite-cell estimate of
// the PF source coefficient and not an equilibrium enthalpy of fusion.
export async function calibrate(p,read,progress=()=>{}){
 const a=plan(p).a,cut=p.nep?Math.max(6,(p.outer||1)>1?tables[p.metal][1]:0):tables[p.metal][1]
 const n=Math.max(4,Math.floor(2*cut/a)+1)
 if(n>8||p.eam)throw Error('thermalFit')
 const t=.85*p.tm,config={...p,nx:n,ny:n,nz:n,heatSteps:0,under:p.tm-t,thermostat:5,rdfMax:Math.min(p.rdfMax,6)}
 const {start,block,counts}=await dynamics(config,read,true)
 const N=start.r.length/3
 const steps=fs=>5*Math.ceil(fs/(5*p.dt))
 const heat=steps(600),settle=steps(300),sample=steps(50)
 let done=0
 const run=(c,T,k)=>{
   const out=block(c,T,k,null,i=>progress('calibrate',done+i))
   done+=k
   return out
 }
 let solid=run(start,t,settle),liquid=run(run(start,2.35*p.tm,heat),t,settle)
 const differences=[]
 let qCrystal=0,qMelt=0
 for(let i=0;i<8;i++){
   solid=run(solid,t,sample)
   liquid=run(liquid,t,sample)
   qCrystal+=order(config,solid.r).Q/8
   qMelt+=order(config,liquid.r).Q/8
   differences.push((liquid.potential-solid.potential)/N)
 }
 const deltaU=differences.reduce((v,x)=>v+x/8,0),thermalK=deltaU/(3*kb)
 const thermalSD=Math.sqrt(differences.reduce((v,x)=>v+(x-deltaU)**2,0)/7)/(3*kb)
 if(!(qCrystal-qMelt>.25&&thermalK>0&&thermalK<=2000&&thermalSD<thermalK*.5))throw Error('thermalFit')
 return {thermalK,thermalSD,deltaU,qCrystal,qMelt,refT:t,refN:N,refCalls:counts().forceCalls}
}
