import {inspect,transitions} from './analysis.mjs'
self.onmessage=({data:{frames,cut,tol,teCut}})=>{
 const data=frames.map((f,t)=>{
  if(t%10===0)self.postMessage({progress:t})
  return inspect(f,t,cut,tol,teCut)
 })
 const {events,sums}=transitions(data,frames,cut)
 for(const row of data)delete row.keys
 self.postMessage({data,events,sums})
}
