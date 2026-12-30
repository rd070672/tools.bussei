import {simulate} from './solve.mjs'
let resume
self.onmessage=async ({data})=>{
  if(data==='resume'){resume?.();resume=null;return}
  if(data==='pause'){resume=()=>{};return}
  try{
    const progress=(phase,step,iter,sub)=>self.postMessage({phase,step,iter,sub})
    for await(const row of simulate(data.p,{progress,cache:data.cache})){
      const s=row.snapshot
      const arrays=s?[s.phi,s.T,s.change,s.rdf,...s.profile,...Object.values(s.atoms)]:[]
      self.postMessage({row},arrays.map(a=>a.buffer))
      await new Promise(resolve=>setTimeout(resolve,0))
      if(resume){
        self.postMessage({paused:true})
        await new Promise(resolve=>{resume=resolve})
      }
    }
    self.postMessage({done:true})
  }catch(e){self.postMessage({failed:e.message})}
}
