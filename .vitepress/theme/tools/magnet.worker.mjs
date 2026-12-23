import {solver,flipStep,timing,isCycle,cycleIntervals} from './magnetics.mjs'
self.onmessage=({data:p})=>{
 try{
  const sim=solver(p)
  self.postMessage(sim.snapshot())
  const {steps}=timing(p),every=isCycle(p)?steps/cycleIntervals:Math.ceil(steps/100),flip=flipStep(p)
  for(let i=1;i<=steps;i++){
   sim.tick()
   if(i%every===0||i===steps||i===flip)self.postMessage(sim.snapshot())
  }
 }catch(e){self.postMessage({error:e.message})}
}
