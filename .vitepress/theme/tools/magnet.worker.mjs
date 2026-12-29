import {runMagnet} from './magnet-run.mjs'
import {loopRun} from './magnet-loop.mjs'
self.onmessage=({data:p})=>{
 try{
  if(p.task==='hysteresis'){
   const {base,key,values,warm}=p
   const knots=values.map((value,i)=>{
    let last=-1
    const {mx,steps,dt}=loopRun({...base,[key]:value},warm,fraction=>{
     const percent=Math.floor(100*fraction)
     if(percent!==last){last=percent;self.postMessage({index:i,percent})}
    })
    return {value,mx,steps,dt}
   })
   self.postMessage({knots})
   return
  }
  runMagnet(p,row=>self.postMessage(row,[row.m.buffer]),referenceTime=>self.postMessage({referenceTime}))
 }catch(e){self.postMessage({error:e.message})}
}
