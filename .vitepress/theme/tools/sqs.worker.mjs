import {search} from './sqs.mjs'
self.onmessage=({data:{p,text}})=>{
 try{
  const result=search(p,text,point=>self.postMessage(point))
  self.postMessage({...result,done:true})
 }catch(e){self.postMessage({failure:e.message})}
}
