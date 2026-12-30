import {loadEam} from '../../md/eam.mjs'
import {forces} from '../../md/forces.mjs'
import {kb,conversion,materials} from '../../md/presets.mjs'
import {visitPairs} from '../../md/neighbors.mjs'
import {box,exchange,metal} from './exchange.mjs'
import {particle,plan} from './config.mjs'

const mass=[materials.CuNi.mass,materials.CuNi.massB]
function generator(seed){
  // Mulberry32, open interval for Box-Muller
  return ()=>{
    seed=(seed+0x6D2B79F5)|0
    let t=Math.imul(seed^(seed>>>15),1|seed)
    t^=t+Math.imul(t^(t>>>7),61|t)
    return ((t^(t>>>14))>>>0)/4294967296+0.5/4294967296
  }
}

function classify(r,types,p){
  const cn=new Uint8Array(types.length)
  let unlike=0
  visitPairs(r,box,3,false,p.cut,(i,j)=>{
    cn[i]++;cn[j]++
    if(types[i]!==types[j])unlike++
  })
  let ns=0,cs=0,cu=0,bonds=0,isolated=0
  for(let i=0;i<cn.length;i++){
    if(!cn[i])isolated++
    if(cn[i]<=p.maxCN){ns++;cs+=1-types[i]}
    if(!types[i]){cu++;bonds+=cn[i]}
  }
  const n=cn.length
  return {cn,ns,cs,isolated,surface:ns?100*cs/ns:null,core:n>ns?100*(cu-cs)/(n-ns):null,
    alpha:bonds?1-unlike/(bonds*(1-cu/n)):null}
}

export async function create(p,read){
  const job=plan(p)
  if(!job||job.tooLarge)throw RangeError('MD×MC')
  await loadEam(metal,read)
  const {n,cu,trials}=job, random=generator(p.seed)
  const normal=()=>Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random())
  const r=particle(p),v=new Float64Array(3*n),types=new Uint8Array(n)
  const order=Array.from(types,(_,i)=>i)
  for(let k=n-1;k>0;k--){
    const j=Math.floor(random()*(k+1))
    ;[order[k],order[j]]=[order[j],order[k]]
  }
  const rank=i=>p.initial==='janus'?r[3*i]:(p.initial==='cuShell'?-1:1)*(r[3*i]**2+r[3*i+1]**2+r[3*i+2]**2)
  if(p.initial!=='random')order.sort((i,j)=>rank(i)-rank(j))
  for(let k=cu;k<n;k++)types[order[k]]=1
  const thermal=mass.map(m=>Math.sqrt(conversion*kb*p.T/m))
  const decay=Math.exp(-p.dt/p.tau), noise=thermal.map(s=>s*Math.sqrt(1-decay**2))
  const kick=mass.map(m=>conversion*p.dt/(2*m))
  const totalMass=mass[0]*cu+mass[1]*(n-cu)
  function project(){
    for(let k=0;k<3;k++){
      let momentum=0
      for(let i=0;i<n;i++)momentum+=mass[types[i]]*v[3*i+k]
      for(let j=k;j<v.length;j+=3)v[j]-=momentum/totalMass
    }
  }
  for(let j=0;j<v.length;j++)v[j]=thermal[types[Math.floor(j/3)]]*normal()
  project()
  const model=forces(metal,types,false)
  let state=model.compute(r,box)
  function md(){
    for(let j=0;j<r.length;j++){
      const t=types[Math.floor(j/3)]
      v[j]+=kick[t]*state.force[j]
      r[j]+=v[j]*p.dt/2
      v[j]=decay*v[j]+noise[t]*normal()
    }
    project()
    for(let j=0;j<r.length;j++)r[j]+=v[j]*p.dt/2
    state=model.compute(r,box)
    for(let j=0;j<r.length;j++)v[j]+=kick[types[Math.floor(j/3)]]*state.force[j]
  }
  let index=0,previous
  return ()=>{
    if(index>p.blocks)return null
    let accepted=0,uphill=0,du=0,residual=0
    if(index)for(let step=0;step<p.steps;step++)md()
    const before=classify(r,types,p)
    const preTypes=types.slice()
    if(index){
      const attempt=exchange(r,types)
      for(let q=0;q<trials;q++){
        const a=Math.floor(random()*cu), b=cu+Math.floor(random()*(n-cu))
        const i=order[a],j=order[b],change=attempt(i,j,p.T,random())
        if(change===null)continue
        accepted++
        if(change>0)uphill++
        du+=change
        order[a]=j;order[b]=i
        // Transport the velocity with the species: both K and P are unchanged.
        for(let k=0;k<3;k++){
          const tmp=v[3*i+k];v[3*i+k]=v[3*j+k];v[3*j+k]=tmp
        }
      }
      const start=state.potential
      state=model.compute(r,box)
      residual=state.potential-start-du
      if(!(Math.abs(residual)<1e-6))throw Error('EAM ΔU')
    }
    const after=index?classify(r,types,p):before
    let kinetic=0
    for(let j=0;j<v.length;j++)kinetic+=mass[types[Math.floor(j/3)]]*v[j]**2/(2*conversion)
    const temp=2*kinetic/((3*n-3)*kb)
    if(!Number.isFinite(temp+state.potential)||temp>10000)throw Error('MD')
    const center=[0,0,0]
    for(let j=0;j<r.length;j++)center[j%3]+=r[j]/n
    const frame={...after,index,ps:index*p.steps*p.dt/1000,temp,energy:state.potential/n,accepted,uphill,du,residual,
      rate:index?100*accepted/trials:null,mdCu:after.ns&&previous?.ns?before.surface-previous.surface:null,
      mcCu:after.ns?after.surface-before.surface:null,preTypes,types:types.slice(),
      r:Float32Array.from(r,(x,j)=>x-center[j%3]),u:Float32Array.from(state.atomEnergy)}
    previous=after
    index++
    return frame
  }
}
