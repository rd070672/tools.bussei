import {create} from './solve.mjs'

let next
self.onmessage=async({data})=>{
  try{
    if(data)next=await create(data)
    const frame=next()
    self.postMessage({frame},[frame.types,frame.preTypes,frame.cn,frame.r,frame.u].map(a=>a.buffer))
  }catch(error){
    self.postMessage({error:String(error)})
  }
}
