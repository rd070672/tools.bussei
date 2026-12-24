import wasmURL from '../dft/pw.wasm?url'
import {compareElectronic} from './electronic.mjs'
import {runDFT} from './band.mjs'

self.onmessage=async({data:{images,options,extra,entries,indices,site}})=>{
  try{
    const response=await fetch(wasmURL)
    if(!response.ok)throw Error('wasm')
    const wasm=await WebAssembly.compile(await response.arrayBuffer())
    if(indices){
      const results=compareElectronic(wasm,images,options,indices,site,d=>self.postMessage(d))
      self.postMessage({stage:'compared',results})
      return
    }
    const reason=runDFT(wasm,images,options,d=>self.postMessage(d),extra,entries)
    self.postMessage({stage:'end',reason})
  }catch(e){
    self.postMessage({stage:'error',code:e.message})
  }
}
