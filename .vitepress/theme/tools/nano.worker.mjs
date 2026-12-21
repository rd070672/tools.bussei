import {simulate} from './nano.mjs'
self.onmessage=({data})=>{
  try{
    const m=simulate(data)
    self.postMessage(m,[m.owner.buffer,m.arrival.buffer,m.contact.buffer,m.sorted.buffer])
  }catch(e){ self.postMessage({error:e.message}) }
}
