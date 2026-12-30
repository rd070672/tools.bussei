import wasmURL from '../../dft/pw.wasm?url'
import {cell} from './cells.mjs'
import {loadNEP} from '../../nep/nep.mjs'
import {tension} from './elastic.mjs'
import {delamination} from './crack.mjs'
import {clean} from './settings.mjs'
let paused=false,resume
self.onmessage=async({data})=>{
 if(data==='pause'){paused=true;return}
 if(data==='resume'){paused=false;resume?.();return}
 try{
   const p=clean(data.p),cache=data.cache
   const wasm=p.method==='dft'?await WebAssembly.compile(await (await fetch(wasmURL)).arrayBuffer()):null
   const nep=p.method==='nep'?await loadNEP():null
   const notify=progress=>self.postMessage({progress})
   if(data.strain){
     const sample=cell(wasm,p,data.strain.join(','),data.strain,notify)
     self.postMessage({sample});return
   }
   const solve=p.kind==='dft'?tension:delamination
   for await(const frame of solve(p,{nep,wasm,cache,notify})){
     self.postMessage(frame)
     await new Promise(r=>setTimeout(r,0))
     if(paused){self.postMessage({paused:true});await new Promise(r=>{resume=r})}
   }
   self.postMessage({done:true})
 }catch(e){self.postMessage({error:e.message})}
}
