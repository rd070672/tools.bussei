import {compare} from './compare.mjs'
self.onmessage=async ({data:{p,ml,nve}})=>{
 try{
  await compare(p,ml,nve,row=>self.postMessage({row}))
  self.postMessage({done:true})
 }catch(e){self.postMessage({error:e.message})}
}
