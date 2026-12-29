import {inspectFrame} from './series.mjs'
self.onmessage=({data:{frames,key,cut,threshold}})=>{
 try{postMessage({rows:frames.map(f=>inspectFrame(f,key,cut,threshold))})}
 catch(e){postMessage({error:e.message})}
}
