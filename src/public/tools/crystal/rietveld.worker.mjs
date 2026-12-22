import { refine } from './rietveld.mjs'
self.onmessage=({data})=>{
  try {
    const result=refine(data,update=>self.postMessage({update}))
    self.postMessage({result})
  }catch(e){self.postMessage({error:e.message})}
}
