import {snapshotStride} from './presets.mjs'
import {simulation} from './engine.mjs'
import {dpaEvaluator} from './dpa.mjs'
import {loadEam} from './eam.mjs'
self.onmessage=async ({data:p})=>{
 try{
  await loadEam(p)
  const ml=p.potential==='dpa'
  const model=simulation(p,ml?dpaEvaluator(p):null),stride=snapshotStride(model.meta.types.length,p.steps)
  if(ml){
   await model.advance(0)
   self.postMessage({...model.frame(),meta:model.meta})
  }
  let updated=performance.now()
  for(let step=1;step<=p.steps;step++){
   if(ml)await model.advance(1)
   else model.advance(1)
   if(step%stride!==0&&step!==p.steps){
    if(performance.now()-updated>300){
     self.postMessage({progress:step})
     updated=performance.now()
    }
    continue
   }
   updated=performance.now()
   const frame=model.frame()
   self.postMessage(frame,[frame.r,frame.speed,frame.disp,frame.atomEnergy,frame.velocities].map(a=>a.buffer))
  }
 }catch(err){self.postMessage({error:err.message})}
}
