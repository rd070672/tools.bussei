import {summarizeCells} from './trajectory-local.mjs'
import {clusterSeries} from './trajectory-descriptors.mjs'
import {identify,grains} from './trajectory-ptm.mjs'
import {analyze} from './trajectory.mjs'
import {shell,order} from './trajectory-metrics.mjs'
self.onmessage=({data})=>{
 try{
  if(data.kind==='cells'){
   self.postMessage(summarizeCells(data.atoms,data.L))
  }else if(data.kind==='clusters'){
   self.postMessage(clusterSeries(data.frames,data.L,data.cut,data.min,data.teLabels))
  }else if(data.frames){
   const rows=data.frames.map(({atoms,L},i)=>{
    const box=L||data.L
    const {adj}=analyze(atoms,box,data.cut)
    const valid=adj.flatMap((ids,j)=>ids.size>=3?[order(shell(atoms,box,j,ids))]:[])
    return [i,...[0,1].map(k=>valid.length?valid.reduce((s,v)=>s+v[k],0)/valid.length:null),valid.length]
   })
   self.postMessage({rows})
  }else{
   const {atoms,L,adj,limit,angle,min}=data
   const matches=identify(atoms,L,adj,limit)
   self.postMessage({matches,...grains(matches,adj,angle,min)})
  }
 }catch(e){self.postMessage({error:e.message})}
}
