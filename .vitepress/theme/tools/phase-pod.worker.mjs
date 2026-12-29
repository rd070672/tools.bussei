import {trajectory,fitPOD,plan} from './phase-pod.mjs'
self.onmessage=({data})=>{
 try{
  const {p,key,index,lo,hi,count,value,retain}=data
  const values=plan(p,key,lo,hi,count,index)
  const train=value==null,total=train?count+1:1
  const start=performance.now()
  function solve(x,i){
   return trajectory({...p,[key]:x},index,f=>self.postMessage({progress:(i+f)/total}))
  }
  let model,ms
  if(train){
   const fields=values.map((v,i)=>solve(v,i).data)
   model=fitPOD(fields,values,retain)
   ms=performance.now()-start
  }
  // Held-out run takes place only after the basis and interpolant are fixed.
  const before=performance.now(),x=train?(lo+hi)/2:value
  const ref=solve(x,total-1)
  self.postMessage({model,ms,ref,refMs:performance.now()-before,x},
   [ref.data.buffer,...(model?[model.mean.buffer,...model.basis.map(u=>u.buffer)]:[])])
 }catch(e){self.postMessage({error:e.message})}
}
