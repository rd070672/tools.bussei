import url from './pw.wasm?url'
import {calculate,cutoffEV,maxCutoffEV} from './scf.mjs'
self.onmessage=async({data:{inputs,key,factors}})=>{
 try{
  const wasm=await WebAssembly.compile(await (await fetch(url)).arrayBuffer())
  for(const f of factors){
   const rows=[]
   for(const [i,base] of inputs.entries()){
    const p={...base,task:'scf',[key]:key==='mesh'?base.mesh+f:base[key]*f}
    const value=key==='cut'?cutoffEV(p.cut):p[key]
    if(!(p.mesh<=8&&cutoffEV(p.cut)<=maxCutoffEV&&p.smear>=.005&&p.smear<=1))throw Error('range')
    const force=p.material==='Custom'
    const r=calculate(wasm,p,e=>{
      if(e.stage==='iteration')self.postMessage({progress:{i,value,it:e.step.it,residual:e.step.residual}})
    },null,-Infinity,force)
    rows.push({value,ok:r.converged,energy:r.step.energy,free:r.step.free,it:r.step.it,forces:r.forces})
   }
   self.postMessage({rows})
  }
  self.postMessage({done:true})
 }catch(e){self.postMessage({error:e.message})}
}
