import {createModel} from './phase-models.mjs'
self.onmessage=({data:p})=>{
 try{
  const model=createModel(p),stride=Math.ceil(p.steps/60)
  for(let t=0;t<p.steps;t+=stride){
   model.advance(Math.min(p.steps-t,stride))
   const frame=model.frame()
   self.postMessage(frame,frame.fields.map(a=>a.buffer))
  }
 }catch(e){self.postMessage({error:e.message})}
}
