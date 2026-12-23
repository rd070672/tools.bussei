import {runs,reference,countRings} from './reference.mjs'
let frames
self.onmessage=async({data:{cut,periodic,id}})=>{
 try{
  frames??=Promise.all(runs.map(reference))
  const counts=(await frames).map(run=>run.map(f=>countRings(f,cut,periodic)))
  self.postMessage({id,counts})
 }catch{frames=null;self.postMessage({id,error:true})}
}
