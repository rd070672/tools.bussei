import {cart,fraction,add,sub,scale,norm,dot,reciprocal} from '../../../../src/public/tools/crystal/cell.mjs'
import {checkImage,connect,nearest} from './images.mjs'

export const kineticDefaults={temperature:600,frequency:1e13,jumps:20,seed:225,trials:1,kick:.25,relax:40,merge:.08}
export const isKinetic=method=>method==='otf'||method==='off'
const kb=8.617333262145e-5
export const transitionRate=(p,barrier)=>p.frequency*Math.exp(-barrier/(kb*p.temperature))
const capacity=8
export function kineticBudget(p,perEdge){
  const within=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
  const integer=(n,a,b)=>Number.isInteger(n)&&within(n,a,b)
  const off=p.method==='off'
  if(!within(p.temperature,1,5000)||!within(p.frequency,1,1e17)||!integer(p.jumps,1,500)||
     !integer(p.seed,0,4294967295)||off&&(!integer(p.trials,1,8)||!within(p.kick,.01,2)||
     !integer(p.relax,1,200)||!within(p.merge,.001,1)))throw Error('kinetics')
  const n=off?capacity:2+(p.additional??0)
  const visited=Math.min(p.jumps,n)
  // Each undirected pair is evaluated at most once. Off-lattice trials may
  // converge to the same state, so this bound deliberately counts every trial.
  const edges=Math.min(n*(n-1)/2,visited*(n-1))
  return perEdge*edges+(off?(2+(p.additional??0)+visited*p.trials)*(p.relax+1):0)
}
function randomStream(seed){
  let state=seed
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296}
}
function displace(image,vectors,step){
  const {base,atoms}=image
  const moved={base,atoms:atoms.map(({s,p},i)=>({s,p:add(p,fraction(base,scale(vectors[i],step)))}))}
  checkImage(moved)
  return moved
}
// Preserve atom identities. A common translation of a periodic cell is immaterial.
export function constrained(vectors,mobile){
  return vectors.map((v,i)=>mobile[i]?v:[0,0,0])
}
function internal(vectors,mobile){
  if(mobile?.includes(false))return constrained(vectors,mobile)
  const mean=scale(vectors.reduce(add,[0,0,0]),1/vectors.length)
  return vectors.map(v=>sub(v,mean))
}
const maxNorm=vectors=>Math.max(...vectors.map(norm))
export function equivalent(a,b,tol,mobile){
  const dual=reciprocal(a.base)
  const d=a.atoms.map(({p},i)=>cart(a.base,nearest(a.base,sub(p,b.atoms[i].p),dual)))
  return maxNorm(internal(d,mobile))<tol
}
function perturb(image,p,random){
  const v=internal(image.atoms.map(()=>[random()-.5,random()-.5,random()-.5]),p.mobile)
  const largest=maxNorm(v)
  if(largest<1e-10)throw Error('identical')
  return displace(image,v,p.kick/largest)
}

// Backtrack uphill steps of the zero-translation Cartesian force descent.
export function quench(start,p,evaluate,progress,report=()=>{},measure=()=>{}){
  let image=start,best=null,rate=.018
  for(let i=0;i<=p.relax;i++){
    progress(i,image)
    const row=evaluate(image,true,report)
    if(!row.converged)return {reason:'scf',iteration:i}
    const forces=internal(row.forces,p.mobile),residual=maxNorm(forces)
    measure({iteration:i,residual,energy:row.step.free})
    if(!Number.isFinite(residual)||!Number.isFinite(row.step.free))throw Error('unstable')
    if(best&&row.step.free>best.energy+1e-7){
      rate*=.4
    }else{
      if(residual<=p.tol)return {image,residual,energy:row.step.free,iteration:i}
      if(best)rate=Math.min(.15,rate*(dot(forces.flat(),best.forces.flat())>0?1.3:.55))
      best={forces,residual,energy:row.step.free,image}
    }
    if(i===p.relax||rate<1e-7)return {reason:'relax',iteration:i,residual:best.residual}
    image=displace(best.image,best.forces,Math.min(rate,.07/best.residual))
  }
}

export function nextJump(edges,from,time,p,random){
  const choices=[]
  for(const e of edges){
    if(e.status!=='accepted'||(e.a!==from&&e.b!==from))continue
    const forward=e.a===from,barrier=forward?e.forward:e.reverse
    choices.push({from,to:forward?e.b:e.a,barrier,rate:transitionRate(p,barrier)})
  }
  if(!choices.length)return {reason:'noevent'}
  const total=choices.reduce((s,c)=>s+c.rate,0)
  if(!(total>0))return {reason:'clock'}
  let pick=random()*total
  const choice=choices.find(c=>(pick-=c.rate)<0)||choices.at(-1)
  const wait=-Math.log(random())/total
  if(!Number.isFinite(time+wait)||time+wait<=time)return {reason:'clock'}
  return {...choice,wait,time:time+wait,total}
}

// The catalogue is local to this run. Expanding a state computes its missing
// CI-NEB links once and shares the same transition energy in both directions.
export function runKinetics(images,p,extra,evaluate,band,emit){
  if(extra.length>2)throw Error('kinetics')
  const off=p.method==='off',states=[],edges=[],events=[],search=[],visited=new Set()
  const random=randomStream(p.seed),kickRandom=randomStream(p.seed^0x9e3779b9)
  const label=i=>String.fromCharCode(65+i)
  function finish(reason){
    emit({stage:'catalogue',states,edges,events,search})
    return reason
  }
  function insert(candidate,source){
    try{
      const trial=off?quench(candidate(),p,evaluate,iteration=>emit({stage:'quench',source,iteration})):{image:candidate()}
      const {image,...log}=trial
      if(!image){search.push({source,...log});return false}
      const old=states.findIndex(other=>equivalent(other,image,off?p.merge:1e-6,p.mobile))
      if(old!==-1){search.push({source,...log,state:old,reason:'duplicate'});return false}
      search.push({source,...log,state:states.length,reason:'added'})
      states.push(image)
      return true
    }catch(e){
      if(!['shape','identical'].includes(e.message))throw e
      search.push({source,reason:e.message})
      return false
    }
  }
  function link(a,b){
    const edge={a,b}
    edges.push(edge)
    emit({stage:'edge',a,b})
    let current,rows,residual,iter
    try{
      const path=connect(states[a],states[b],images.length,'linear',off&&!p.mobile?.includes(false)).images
      const status=band(path,{...p,method:'ci'},evaluate,d=>{
        if(d.stage==='round'){current=d.images;rows=d.rows;iter=d.iter}
        if(d.stage==='residual')residual=d.residual
        emit(d)
      })
      const free=rows.map(r=>r?.step.free??null)
      Object.assign(edge,{status,iter,residual,free,images:current})
      if(status!=='converged')return
      const peak=Math.max(...free.slice(1,-1)),forward=peak-free[0],reverse=peak-free.at(-1)
      if(!Number.isFinite(peak)||Math.min(forward,reverse)<=0){edge.status='endpoint';return}
      // Multiple resolved wells require separate events, not a composite rate.
      if(free.slice(1,-1).some((v,i)=>v+1e-6<Math.min(free[i],free[i+2]))){edge.status='multistep';return}
      Object.assign(edge,{status:'accepted',peak,forward,reverse})
    }catch(e){
      if(!['shape','unstable','identical'].includes(e.message))throw e
      edge.status=e.message
    }
  }
  const seeds=[images[0],images.at(-1),...extra]
  for(const [i,image] of seeds.entries()){
    if(!insert(()=>image,'入力 '+label(i))&&!i)return finish('start')
  }
  let state=0,time=0
  for(let step=0;step<p.jumps;step++){
    if(!visited.has(state)){
      visited.add(state)
      if(off)for(let j=0;j<p.trials&&states.length<capacity;j++)
        insert(()=>perturb(states[state],p,kickRandom),label(state)+' · 試行 '+(j+1))
    }
    for(let b=0;b<states.length;b++){
      if(state!==b&&!edges.some(e=>e.a===state&&e.b===b||e.a===b&&e.b===state))link(state,b)
    }
    const event=nextJump(edges,state,time,p,random)
    if(event.reason)return finish(event.reason)
    events.push(event)
    state=event.to;time=event.time
    emit({stage:'jump',event})
  }
  return finish('kinetic')
}
