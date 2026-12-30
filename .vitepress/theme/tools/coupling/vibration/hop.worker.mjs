import url from '../../dft/pw.wasm?url'
import {run} from './hop.mjs'
import {loadNEP} from '../../nep/nep.mjs'
onmessage=async({data:p})=>{
 try{
  const wasm=await WebAssembly.compile(await (await fetch(url)).arrayBuffer())
  const nep=p.method==='nep'?await loadNEP():null
  const rows=[]
  for await(const event of run(p,{wasm,nep,notify:progress=>postMessage({progress})})){
    if(event.row){
      rows.push(event.row)
      if(event.row.stats.step%50===0)postMessage({step:event.row.stats.step})
    }else postMessage(event)
  }
  postMessage({rows},rows.flatMap(r=>r.r?[r.r.buffer]:[]))
 }catch(e){postMessage({error:e.message})}
}
