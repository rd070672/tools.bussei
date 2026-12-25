import {propagate} from './fdtd.mjs'
import {rt} from './spectra.mjs'
import {fem} from './fem.mjs'
import {validate,wave} from './controls.mjs'

self.onmessage=({data:{p,sweep}})=>{
 const progress=f=>self.postMessage({progress:f})
 try{
  validate(p)
  if(sweep?.refine){
    const q={...p,n:sweep.n,steps:sweep.steps}
    validate(q)
    const {metrics,warnings,energyBudget,steps,dt}=propagate(q,progress,true)
    self.postMessage({refinement:{n:q.n,metrics,steps,dt,energyBudget,warnings}})
    return
  }
  if(!sweep){
   const result=wave(p)?propagate(p,progress):fem(p,progress)
   self.postMessage({result})
   return
  }
  const {x,y,metric}=sweep,rows=[]
  let flagged=0
  for(const v of y.values)for(const u of x.values){
   const q={...p,[x.key]:u}
   if(y.key)q[y.key]=v
   validate(q)
   let z
   if(q.mode==='layers'){
    z=rt(q,q.freq)[metric]
   }else{
    const r=wave(q)?propagate(q,()=>{},true):fem(q)
    if(r.warnings.length)flagged++
    z=r.metrics[metric]
   }
   if(!Number.isFinite(z))throw Error('評価量を選び直してください。')
   rows.push([u,v,z]);progress(rows.length/(x.values.length*y.values.length))
  }
  self.postMessage({sweep:{...sweep,rows,flagged}})
 }catch(e){self.postMessage({error:e.message})}
}
