import {hysteresis} from './solve.mjs'
onmessage=({data:{p,row,options}})=>{
 try{
   for(const r of hysteresis(p,row,options))postMessage({row:r},[r.spins.buffer])
   postMessage({done:true})
 }catch(e){postMessage({error:e.message})}
}
