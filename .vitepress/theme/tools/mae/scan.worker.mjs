import wasmURL from '../dft/pw.wasm?url'
import {forceScan,settings} from './force.mjs'
import {localScan} from './spinor.mjs'

self.onmessage=async({data:{raw,path,yig,mode,options,soc}})=>{
  try{
    if(mode==='local'){
      self.postMessage({energies:localScan(raw,path,yig,soc)})
      return
    }
    const p=settings(raw,options)
    const response=await fetch(wasmURL)
    if(!response.ok)throw Error('計算モジュールを読み込めません。')
    const wasm=await WebAssembly.compile(await response.arrayBuffer())
    self.postMessage(forceScan(wasm,p,path,soc,msg=>{
      if(msg.stage==='iteration'||msg.stage==='soc')self.postMessage(msg)
    }))
  }catch(e){self.postMessage({error:e.message})}
}
