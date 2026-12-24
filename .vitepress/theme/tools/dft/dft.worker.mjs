import wasmURL from './pw.wasm?url'
import {relax,relaxationPlan} from './relaxation.mjs'
import {calculate,series} from './scf.mjs'

self.onmessage=async ({data})=>{
  try{
    const response=await fetch(wasmURL)
    if(!response.ok)throw Error('wasm')
    const wasm=await WebAssembly.compile(await response.arrayBuffer())
    if(data.energyOnly){
      // No density or spectral postprocessing is needed for a single energy.
      const result=calculate(wasm,data.p,d=>self.postMessage(d),null,-Infinity)
      self.postMessage({stage:'result',result})
      return
    }
    if(data.fixed){
      const result=calculate(wasm,data.p,d=>self.postMessage(d),data.fixed)
      self.postMessage({stage:'plane',result})
      return
    }
    if(data.task==='volume'&&!relaxationPlan(data).isotropic){
      const {result,report}=relax(data,(p,progress,retainBelow)=>{
        self.postMessage({stage:'start',...progress,p})
        return calculate(wasm,p,d=>self.postMessage(d),null,retainBelow)
      })
      self.postMessage({stage:'result',result,report},[result.density.buffer])
      self.postMessage({stage:'end'})
      return
    }
    const batch=series(data)
    for(const [i,p] of batch.entries()){
      self.postMessage({stage:'start',i,count:batch.length,p})
      const result=calculate(wasm,p,d=>self.postMessage(d))
      self.postMessage({stage:'result',result},[result.density.buffer])
    }
    self.postMessage({stage:'end'})
  }catch(e){
    self.postMessage({stage:'error',code:e.message})
  }
}
