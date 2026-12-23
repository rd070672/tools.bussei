import {summarizeCells} from './trajectory-local.mjs'
import {clusterSeries,averageFrame} from './trajectory-descriptors.mjs'
import {identify,grains} from './trajectory-ptm.mjs'
import {analyze} from './trajectory.mjs'
import {shell,order,summarizeOrder} from './trajectory-metrics.mjs'
self.onmessage=({data})=>{
 try{
  if(data.kind==='cells'){
   self.postMessage(summarizeCells(data.atoms,data.L))
  }else if(data.kind==='clusters'){
   self.postMessage(clusterSeries(data.frames,data.L,data.cut,data.min,data.teLabels))
  }else if(data.frames){
   const rows=data.frames.map((_,i)=>{
    const {atoms,L}=averageFrame(data.frames,i,data.avg,data.L)
    const box=L||data.L
    const {adj}=analyze(atoms,box,data.cut)
    const orders=adj.map((ids,j)=>order(shell(atoms,box,j,ids)))
    const {mean,count}=summarizeOrder(atoms,adj,orders,data.element)
    return [i,...mean,count]
   })
   self.postMessage({rows})
  }else{
   const {atoms,L,adj,limit,angle,min}=data
   const matches=identify(atoms,L,adj,limit)
   self.postMessage({matches,...grains(matches,adj,angle,min)})
  }
 }catch(e){self.postMessage({error:e.message})}
}
