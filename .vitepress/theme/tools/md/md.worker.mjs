import {simulation} from './engine.mjs'
self.onmessage=({data:p})=>{
 try{
  const model=simulation(p),stride=Math.ceil(p.steps/100)
  for(let i=0;i<p.steps;i+=stride){
   model.advance(Math.min(stride,p.steps-i))
   const frame=model.frame()
   self.postMessage(frame,[frame.r,frame.speed,frame.disp,frame.atomEnergy,frame.velocities].map(a=>a.buffer))
  }
 }catch(err){self.postMessage({error:err.message})}
}
