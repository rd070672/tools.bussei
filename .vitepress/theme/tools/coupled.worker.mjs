import { solve } from './coupled.mjs'

self.onmessage=({data})=>{
  try {
    const result=solve(data,step=>self.postMessage({step}))
    self.postMessage({result})
  } catch (e) {
    self.postMessage({failed:true})
  }
}
