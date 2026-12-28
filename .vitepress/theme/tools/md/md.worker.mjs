import {snapshotStride} from './presets.mjs'
import {simulation} from './engine.mjs'
self.onmessage=({data:p})=>{
 try{
  const model=simulation(p),stride=snapshotStride(model.meta.types.length,p.steps)
  let updated=performance.now()
  for(let step=1;step<=p.steps;step++){
   model.advance(1)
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
