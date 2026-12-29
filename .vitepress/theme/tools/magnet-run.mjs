import {solver,flipStep,timing,outputPlan} from './magnetics.mjs'

// Compare the two trajectories at identical saved times. Keep only the
// averages from the reference run, including for the largest stacks.
export function runMagnet(p,send,progress=()=>{}){
 const {steps,dt}=timing(p)
 const flip=flipStep(p),fast=p.demag!==false&&p.demagInterval>1
 const compare=fast&&p.checkDemag
 const reference=[],samples=[]
 let next=0,checkMs=0,sum=0,norm=0,maxField=0,maxMag=0
 // Check actual predictions on their own input, never the refreshed field.
 // Probes are read-only and do not change either anchor.
 function probe(step,accepted,M,pred,full){
  if(step<next)return
  const start=performance.now()
  next=step+Math.ceil(steps/100)
  const exact=full(M)
  let diff=0
  for(let j=0;j<M.length;j++){
   diff+=(pred[j]-exact[j])**2
   norm+=exact[j]**2
  }
  sum+=diff
  const rms=1000*Math.sqrt(diff/(M.length/3))
  maxField=Math.max(maxField,rms)
  samples.push({time:step*dt,rms,accepted})
  checkMs+=performance.now()-start
 }
 function trajectory(params,baseline){
  let start=performance.now(),ms=0
  const sim=solver(params,false,!baseline&&compare?probe:null)
  const {every}=outputPlan(params,sim.cellCount,steps)
  let index=0
  for(let i=0;i<=steps;i++){
   if(i)sim.tick()
   if(i%every&&i!==steps&&i!==flip)continue
   const row=sim.snapshot()
   ms+=performance.now()-start
   if(baseline){
    reference.push(row.avg)
    progress(i*dt)
   }else{
    if(compare){
     const ref=reference[index++]
     const delta=Math.hypot(...row.avg.map((m,j)=>m-ref[j]))
     maxMag=Math.max(maxMag,delta)
     row.reference=ref
    }
    if(i===steps&&fast){
     row.report={...sim.demag,ms:Math.max(0,ms-checkMs)}
     if(compare)Object.assign(row.report,{referenceMs,maxMag,samples,maxField,
      relative:norm>0?100*Math.sqrt(sum/norm):null})
    }
    send(row)
   }
   start=performance.now()
  }
  return ms
 }
 const referenceMs=compare?trajectory({...p,demagInterval:1},true):null
 trajectory(p,false)
}
