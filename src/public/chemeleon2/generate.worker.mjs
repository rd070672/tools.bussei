import {loadModel} from './chemeleon.mjs'
let model
self.onmessage=async({data:{n,seed,count}})=>{
  try{
    model??=await loadModel(async path=>{
      const res=await fetch(new URL(path,import.meta.url))
      if(!res.ok)throw Error('download')
      return res.arrayBuffer()
    },fraction=>postMessage({fraction}))
    for(let i=0;i<count;i++){
      const frames=model.sample(n,seed+i,(step,snapshot)=>postMessage({step,i,snapshot}))
      postMessage({frames,seed:seed+i,i})
    }
    postMessage({done:true})
  }catch(error){postMessage({error:model?'sampling':'loading'})}
}
