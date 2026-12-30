import {phase} from './phase.mjs'
import {mechanical} from './mechanical.mjs'
import {valid} from './settings.mjs'
let next
self.onmessage=({data})=>{
  try{
    if(data){
      if(!valid(data))throw Error('input')
      next=data.kind==='pf'?phase(data):mechanical(data)
    }
    const frame=next()
    self.postMessage({frame})
  }catch(e){self.postMessage({error:e.message})}
}
