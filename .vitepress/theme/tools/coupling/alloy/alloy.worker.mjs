import wasmURL from '../../dft/pw.wasm?url'
import {solve} from './solve.mjs'
import {loadNEP} from '../../nep/nep.mjs'
import {predict} from './ml.mjs'
import {sample} from './electronic.mjs'
// Nine converged two-site calculations for the built-in example only.
const example={"p":{"mean":0.5,"temperature":405,"amplitude":0.045,"seed":37,"waves":6,"radius":6,"width":1,"cx":50,"cy":50,"percent":10,"si":5.431,"ge":5.658,"strain":0,"cut":40,"mesh":2,"bands":4,"smear":0.05,"mix":0.5,"iterations":60,"tolerance":0.00001,"length":64,"kappa":0.065,"mobility":10,"steps":28,"interval":1.6,"sub":10,"stabilizer":0.16,"halves":8,"parts":10,"retries":6,"n":128,"shape":0,"xc":"PBE","method":"dft","displace":0.08},"E":[[-211.7392764409417,-211.79442631557043,-211.75618495680348],[-211.3186908976672,-211.37005091442805,-211.33741849820757],[-211.0323796148039,-211.02193121999346,-211.05453868526976]]}
let paused=false,resume
self.onmessage=async({data})=>{
 if(data==='pause'){paused=true;return}
 if(data==='resume'){paused=false;resume?.();return}
 try{
   const {p,cache}=data
   const ml=p.method==='nep'
   const wasm=ml?null:await WebAssembly.compile(await (await fetch(wasmURL)).arrayBuffer())
   const nep=ml?await loadNEP():null
   const notify=progress=>self.postMessage({progress})
   const lookup=k=>ml?predict(nep,p,k):cache?.[k]??sample(wasm,p,k,notify)
   const use=cache&&!ml&&['displace','si','ge','strain','cut','mesh','bands','xc','smear','mix','iterations','tolerance'].every(k=>p[k]===example.p[k])
   for(const frame of solve(p,{wasm,nep,lookup,notify,offsets:use?example.E:null})){
     // Densities stay in the worker for bond diagnostics on later steps.
     self.postMessage(frame,[frame.row.c.buffer])
     await new Promise(r=>setTimeout(r,0))
     if(paused){
       self.postMessage({paused:true})
       await new Promise(r=>{resume=r})
     }
   }
   self.postMessage({done:true})
 }catch(e){self.postMessage({error:e.message})}
}
