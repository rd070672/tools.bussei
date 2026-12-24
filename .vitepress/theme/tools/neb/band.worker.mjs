import wasmURL from '../dft/pw.wasm?url'
import {runDFT} from './band.mjs'

self.onmessage=async({data:{images,options,extra}})=>{
  try{
    const response=await fetch(wasmURL)
    if(!response.ok)throw Error('wasm')
    const wasm=await WebAssembly.compile(await response.arrayBuffer())
    const reason=runDFT(wasm,images,options,d=>self.postMessage(d),extra)
    self.postMessage({stage:'end',reason})
  }catch(e){
    self.postMessage({stage:'error',code:e.message})
  }
}
