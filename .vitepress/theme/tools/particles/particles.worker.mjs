import {particles} from './particles.mjs'
import {snapshotStride} from '../md/presets.mjs'
self.onmessage=({data:p})=>{
 try{
  const s=particles(p),stride=snapshotStride(s.meta.types.length,p.steps)
  for(let at=0;at<p.steps;at+=stride){
   s.advance(Math.min(stride,p.steps-at))
   const frame=s.frame()
   self.postMessage(frame,[frame.r.buffer,frame.disp.buffer])
  }
 }catch(e){self.postMessage({error:e.message})}
}
