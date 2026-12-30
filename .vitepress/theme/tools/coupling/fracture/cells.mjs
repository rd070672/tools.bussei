import {defaults,calculate} from '../../dft/scf.mjs'
import {dimensions} from '../../dft/crystal.mjs'
export const unit=160.2176634
export function tensor(mode,x){
 return mode==='h'?[x,x,x,0]:mode==='d'?[x,-x,0,0]:[0,0,0,x]
}
export function config(p,[ex,ey,ez,t]){
 const transform=([x,y,z])=>[x*(1+ex)+t*y,y*(1+ey)+t*x,z*(1+ez)]
 const A=[[0,.5,.5],[.5,0,.5],[.5,.5,0]].map(transform)
 // The SCF kernel expects fractional coordinates. A already includes
 // the deformation gradient, so clamped-ion sites must stay fixed.
 const sites=p.material==='Al'?[['Al',[0,0,0]]]:[.125,-.125].map(v=>[p.material,[v,v,v]])
 const q={...defaults(p.material),material:'Custom',structure:{A,sites}}
 for(const k of ['a','xc','cut','mesh','bands','mix','smear','tolerance','iterations'])q[k]=p[k]
 return q
}
export function cell(wasm,p,key,strain,notify=()=>{}){
 const c=calculate(wasm,config(p,strain),e=>{
  if(e.stage==='iteration')notify({key,it:e.step.it,res:e.step.residual})
 })
 if(!c.converged)throw Error('scf')
 const {density,volume,step,levels}=c
 const charge=density.reduce((a,b)=>a+b,0)*volume/density.length
 if(Math.abs(charge-(p.material==='Al'?3:8))>1e-4)throw Error('charge')
 const gap=p.material==='Al'?null:Math.min(...levels.filter(t=>t.band===5).map(t=>t.e))-Math.max(...levels.filter(t=>t.band===4).map(t=>t.e))
 return {key,strain,energy:step.free,it:step.it,res:step.residual,charge,gap,volume,mu:step.mu,
  history:c.history.map(t=>[t.free,t.residual]),rho:Float32Array.from(density),grid:dimensions(c.n)}
}
