import {referenceKey} from './references.mjs'
import {calibrate} from './thermal.mjs'
import {plan,issue} from './settings.mjs'
import {initialField,lattice,statistics,evolve} from './phase.mjs'
import {dynamics,order,velocity,observe} from './molecular.mjs'

// Progress events are not states. Only converged snapshots are yielded.
// Step zero is the thermally prepared checkpoint, prior to growth.
export async function* simulate(p,{read,cache,progress=()=>{}}={}) {
  const error=issue(p,p.eam?0:undefined)
  if(error)throw Error(error)
  const reused=p.autoHeat&&cache?.key===referenceKey(p)
  const thermal=!p.autoHeat?null:reused?{...cache.values,refCalls:0,refReused:1}:{...await calibrate(p,read,progress),refReused:0}
  if(thermal)p={...p,latent:thermal.thermalK}
  const {md,pf,box}=plan(p), g=lattice(p)
  let field=initialField(p),pfStats=statistics(p,field,g)
  const initialBalance=pfStats.balance
  const {start,block,counts}=await dynamics(p,read)
  const hot=p.heatSteps?block(start,p.heatRatio*p.tm,p.heatSteps,start.hot,i=>progress('heat',i)):start
  let cell=block(hot,pfStats.interfaceT,p.relaxSteps,null,i=>progress('relax',i))
  const reference=cell.r
  let local=order(p,cell.r),history=[local.Q], rate=velocity(history,box[2],md)
  for(let index=0;index<=p.steps;index++){
    const include=index%p.stride===0||index===p.steps
    const trials=[]
    let target=pfStats.interfaceT,change
    if(index){
      let low=0,high=Infinity,accepted=false
      for(let iter=1;iter<=p.maxIter;iter++) {
        progress('trial',index,iter)
        const trial=block(cell,target,p.block,null,p.block>80?i=>progress('trial',index,iter,i):null)
        const nextOrder=order(p,trial.r),window=history.concat(nextOrder.Q).slice(-p.window-1)
        const measured=velocity(window,box[2],md)
        const next=evolve(p,field,measured.speed,index,g)
        const s=statistics(p,next,g),mid=(s.interfaceT+pfStats.interfaceT)*.5
        const residual=Math.abs(mid-target)
        trials.push({iter,target,mid,residual,speed:measured.speed})
        if(residual<=p.tolerance){
          if(include)change=Float32Array.from(next.phi,(v,i)=>(v-field.phi[i])/pf)
          field=next
          cell=trial
          local=nextOrder
          history=window
          pfStats=s
          rate=measured
          accepted=true
          break
        }
        if(mid>target)low=target
        else high=target
        target=mid>low&&mid<high?mid:(low+high)*.5
      }
      if(!accepted)throw Error('iteration')
    }
    const {stats:raw,...snapshot}=observe(p,cell,reference,local,include)
    const stats={...thermal,...counts(),index,mdTime:index*md,pfTime:index*pf,...raw,...rate,...pfStats,
      transport:field.transport??0,relaxation:field.relaxation??0,
      drift:pfStats.balance-initialBalance,target,iterations:trials.length,
      residual:trials.at(-1)?.residual??0,sub:field.sub??0}
    if(!Object.values(stats).every(Number.isFinite))throw Error('numeric')
    if(include){
      snapshot.phi=Float32Array.from(field.phi)
      snapshot.T=Float32Array.from(field.T)
      snapshot.change=change??new Float32Array(field.phi.length)
    }
    yield {stats,trials,snapshot:include?snapshot:null}
  }
}
