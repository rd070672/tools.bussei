import wasmURL from '../dft/pw.wasm?url'
import {study} from './run.mjs'

self.onmessage=async ({data})=>{
  try {
    let wasm
    if(data.id.startsWith('dft-')){
      const r=await fetch(wasmURL)
      if(!r.ok) throw Error('wasm')
      wasm=await WebAssembly.compile(await r.arrayBuffer())
    }
    const result=await study(data,{wasm,report:event=>self.postMessage(event)})
    self.postMessage({result})
  }catch(e){
    self.postMessage({failed:true,code:e.message})
  }
}
