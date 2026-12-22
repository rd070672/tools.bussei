import {vibrations} from './thermal.mjs'
self.onmessage=({data})=>{
  try{self.postMessage({result:vibrations(data)})}
  catch(e){self.postMessage({error:e.message})}
}
