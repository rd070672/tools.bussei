import init from '@spglib/moyo-wasm'
import url from '@spglib/moyo-wasm/moyo_wasm_bg.wasm?url'
import {identify} from './crystallography.mjs'

let ready
self.onmessage=async({data:{id,model,tolerance}})=>{
  try{
    await (ready??=init({module_or_path:url}))
    postMessage({id,result:identify(model,tolerance)})
  }catch{
    postMessage({id,result:{error:'analysis'}})
  }
}
