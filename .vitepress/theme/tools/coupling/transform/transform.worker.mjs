import {simulation} from './transform.mjs'
let paused=false,steps,timer
function advance(){
 if(paused)return
 try{
   const {done,value}=steps.next()
   if(done){postMessage({done});return}
   postMessage({row:value},[value.a.buffer,value.b.buffer,value.u.buffer])
   timer=setTimeout(advance,0)
 }catch(e){postMessage({error:e.message})}
}
onmessage=({data})=>{
 if(data==='pause'){paused=true;clearTimeout(timer);return}
 if(data==='resume'){if(!paused)return;paused=false}
 else steps=simulation(data)
 advance()
}
