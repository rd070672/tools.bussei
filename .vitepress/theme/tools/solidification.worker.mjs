import {simulation} from './solidification.mjs'
self.onmessage=({data:p})=>{
 try{
  const solver=simulation(p)
  const stride=Math.ceil(p.steps/75)
  for(let step=1;step<=p.steps;step++){
   solver.tick()
   if(step%stride===0||step===p.steps){
    const frame=solver.frame()
    self.postMessage(frame,frame.fields.map(v=>v.buffer))
   }
  }
 }catch(e){self.postMessage({error:e.message})}
}
