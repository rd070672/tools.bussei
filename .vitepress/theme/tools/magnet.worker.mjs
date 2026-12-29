import {runMagnet} from './magnet-run.mjs'
self.onmessage=({data:p})=>{
 try{
  runMagnet(p,row=>self.postMessage(row,[row.m.buffer]),referenceTime=>self.postMessage({referenceTime}))
 }catch(e){self.postMessage({error:e.message})}
}
