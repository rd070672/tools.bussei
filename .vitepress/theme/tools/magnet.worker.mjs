import {solver,flipStep} from './magnetics.mjs'
self.onmessage=({data:p})=>{
 try{
  const sim=solver(p)
  self.postMessage(sim.snapshot())
  const every=Math.ceil(p.steps/100),flip=flipStep(p)
  for(let i=1;i<=p.steps;i++){
   sim.tick()
   if(i%every===0||i===p.steps||i===flip)self.postMessage(sim.snapshot())
  }
 }catch(e){self.postMessage({error:e.message})}
}
