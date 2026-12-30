import wasmURL from '../../dft/pw.wasm?url'
import {simulate} from './solve.mjs'
import {loadNEP} from '../../nep/nep.mjs'
let paused=false,resume
self.onmessage=async({data})=>{
 if(data==='pause'){paused=true;return}
 if(data==='resume'){paused=false;resume?.();return}
 try{
   const {p,cache}=data
   const wasm=await WebAssembly.compile(await (await fetch(wasmURL)).arrayBuffer())
   const nep=p.method==='nep'?await loadNEP():null
   const notify=progress=>self.postMessage({progress})
   let rows=[],samples=[]
   for(const r of simulate(p,{wasm,nep,cache:cache??{},notify})){
     rows.push(r.row);samples.push(...r.samples)
     if(r.row.frame||rows.length>=16){
       self.postMessage({rows,samples})
       rows=[];samples=[]
       await new Promise(r=>setTimeout(r,0))
       if(paused){
         self.postMessage({paused:true})
         await new Promise(r=>{resume=r})
       }
     }
   }
   self.postMessage({done:true})
 }catch(e){self.postMessage({error:e.message})}
}
