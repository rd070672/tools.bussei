import {computeMC,monteCarlo} from './mc.mjs'
import {computePlasma} from './plasma.mjs'
import {mean} from './grid.mjs'
let paused=false
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))
self.onmessage=async({data})=>{
 if('pause' in data){paused=data.pause;return}
 const {p,plasma,scan,checkpoint}=data
 let t=0
 function progress(f,frame){
  const now=performance.now()
  if(now-t>=120){self.postMessage({progress:f,frame});t=now}
 }
 try{
  if(scan){
   const {x,y,key,reps,steps}=scan,rows=[]
   let flagged=0
   for(const b of y.values)for(const a of x.values){
    const values=[]
    for(let j=0;j<reps;j++){
     const q={...p,[x.key]:a,seed:(p.seed+j)>>>0}
     if(y.key)q[y.key]=b
     if(steps!=null)q.steps=steps
     const track=f=>progress((rows.length+(j+f)/reps)/(x.values.length*y.values.length))
     const r=plasma?computePlasma(q,track,true):computeMC(q,track,null,true)
     if(r.warnings.length)flagged++
     const v=r.metrics[key]
     if(!Number.isFinite(v))throw Error('この条件では評価量を求められません。')
     values.push(v)
    }
    const avg=mean(values)
    rows.push([a,b,avg,reps>1?Math.sqrt(mean(values.map(v=>(v-avg)**2))/(reps-1)):0])
   }
   self.postMessage({scan:{...scan,rows,flagged}})
  }else if(plasma){
   self.postMessage({result:computePlasma(p,progress)})
  }else{
   const model=monteCarlo(p,checkpoint),frames=p.mode==='perc'?[]:[model.frame()]
   let last
   while(!model.done()){
    last=model.advance();frames.push(last)
    progress((last.step-(checkpoint?.step||0))/p.steps,last)
    if(performance.now()-t<5)await yieldTask()
    while(paused)await new Promise(resolve=>setTimeout(resolve,70))
   }
   self.postMessage({result:{frames,...model.finish(last)}})
  }
 }catch(e){self.postMessage({error:e.message})}
}
