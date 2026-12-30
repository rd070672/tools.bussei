import url from '../../dft/pw.wasm?url'
import {electronic} from './electronic.mjs'
import {signature,issue} from './settings.mjs'
import {simulate} from './solve.mjs'

let paused=false,run
function next(){
 if(paused)return
 try{
   const {value,done}=run.next()
   if(done){postMessage({done});return}
   postMessage({row:value},[value.m.buffer])
   setTimeout(next,0)
 }catch(e){postMessage({error:e.message})}
}
onmessage=async({data})=>{
 if(data==='pause'){paused=true;return}
 if(data==='resume'){paused=false;next();return}
 try{
   const {p}=data
   if(issue(p))throw Error('input')
   const report=progress=>postMessage({progress})
   let b=data.bank
   if(!b||b.key!==signature(p)){
     b=electronic(await WebAssembly.compile(await (await fetch(url)).arrayBuffer()),p,report)
     b.key=signature(p)
     postMessage({bank:b})
   }
   run=simulate(p,b,report)
   next()
 }catch(e){postMessage({error:e.message})}
}
