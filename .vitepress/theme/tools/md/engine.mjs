import {kb,conversion,pressureUnits,thermals,validate} from './presets.mjs'
import {structure} from './structure.mjs'
import {forces} from './forces.mjs'

function stream(seed){
 return ()=>{
  seed=(seed+0x6D2B79F5)>>>0
  let t=Math.imul(seed^(seed>>>15),seed|1)
  t^=t+Math.imul(t^(t>>>7),t|61)
  return ((t^(t>>>14))>>>0)/4294967296
 }
}
// Track the connected loss of original nearest neighbors across the
// initial slit plane. A surviving pair arrests the estimate at that x.
function front(r,plane,d){
 const pairs=[]
 for(let i=0;i<r.length;i+=3)if(r[i+1]<plane&&r[i+1]>plane-d)
  for(let j=0;j<r.length;j+=3)if(r[j+1]>plane&&r[j+1]<plane+d){
   if(Math.hypot(r[i]-r[j],r[i+1]-r[j+1],r[i+2]-r[j+2])<1.01*d)
    pairs.push({i,j,x:.5*(r[i]+r[j])})
  }
 pairs.sort((a,b)=>a.x-b.x)
 return ()=>{
  if(!pairs.length)return 0
  const intact=pairs.find(({i,j})=>Math.hypot(r[i]-r[j],r[i+1]-r[j+1],r[i+2]-r[j+2])<=1.5*d)
  return (intact?.x??pairs.at(-1).x+.5*d)-pairs[0].x
 }
}

export function simulation(p){
 validate(p)
 const random=stream(p.seed),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
 const sys=structure(p,random)
 const {n,types,masses,groups,r,L,periodic,spacing}=sys,{dim,mode,ensemble,dt}=p
 const side=mode==='crack'?Uint8Array.from(types,(_,i)=>Number(r[i*3+1]>sys.midplane)):null
 const potential=forces(p,types,periodic,side),v=new Float64Array(r.length)
 const friction=mode==='friction',split=Math.ceil(n/2)
 const driftX=i=>friction&&i>=split?p.slide*1e-5:0
 const moving=Array.from(types,(_,i)=>i).filter(i=>groups[i]!==1&&groups[i]!==2)
 const volume=()=>L[0]*L[1]*(dim===3?L[2]:1)
 const mass=moving.reduce((s,i)=>s+masses[i],0)
 const thermal=moving.filter(i=>groups[i]!==3)
 const thermalMass=thermal.reduce((s,i)=>s+masses[i],0)
 const crack=mode==='crack',gripAxis=crack?1:0,driveAxis=crack||mode==='strain'&&p.loading==='shear'?1:0
 const advanceFront=crack?front(r,sys.midplane,spacing):null
 const gripCenter=id=>{
  let x=0,count=0
  groups.forEach((g,i)=>{if(g===id){x+=r[3*i+gripAxis];count++}})
  return x/count
 }
 const gauge=crack||mode==='strain'?gripCenter(2)-gripCenter(1):0
 const initial=r.slice(),box=L.slice(),units=pressureUnits(dim)
 // Track the original opposing faces, including atoms transferred during sliding.
 const face=friction?[split-1,split].map((tip,k)=>moving.filter(i=>(i>=split)===!!k&&r[3*i+1]===r[3*tip+1])):null
 let state=potential.compute(r,L),step=0,accepted=0,trials=0
 function removeDrift(){
  for(let k=0;k<dim;k++){
   let momentum=0
   for(const i of thermal)momentum+=v[3*i+k]*masses[i]
   for(const i of thermal)v[3*i+k]-=momentum/thermalMass
  }
 }
 function kinetic(i){
  const j=3*i
  return .5*masses[i]*(v[j]**2+v[j+1]**2+v[j+2]**2)/conversion
 }
 for(const i of thermal)for(let k=0;k<dim;k++)v[3*i+k]=normal()*Math.sqrt(conversion*kb*p.initial/masses[i])
 removeDrift()
 if(p.initial>0){
  const ratio=Math.sqrt((thermal.length-1)*dim*kb*p.initial/(2*thermal.reduce((s,i)=>s+kinetic(i),0)))
  for(let j=0;j<v.length;j++)v[j]*=ratio
 }
 for(let i=0;i<n;i++){
  if(friction)v[3*i]+=driftX(i)
  if(groups[i]===3)v[i*3+1]=-Math.sqrt(2*p.impact*conversion/masses[i])
  if(groups[i]===2&&!friction){
   v[3*i+driveAxis]=(p.loading==='compression'?-1:1)*p.strain*gauge/(p.steps*p.dt)
  }
 }
 function kick(){
  for(const i of moving){
   const factor=.5*dt*conversion/masses[i]
   for(let k=i*3;k<i*3+dim;k++)v[k]+=factor*state.force[k]
  }
 }
 function drift(){
  for(let j=0;j<r.length;j++)r[j]+=v[j]*dt*.5
 }
 const damping=Math.exp(-dt/p.tau)
 function bath(){
  const targets=thermals(p,step/p.steps)
  if(!targets.length)return
  for(const i of moving){
   if(groups[i]===3)continue
   const temp=targets[0]
   const sd=Math.sqrt((1-damping*damping)*conversion*kb*temp/masses[i])
   // Apply the thermostat to fluctuations in the support frame.
   for(let j=3*i;j<3*i+dim;j++)v[j]=v[j]*damping+sd*normal()
   if(friction)v[3*i]+=(1-damping)*driftX(i)
  }
 }
 // Symmetric proposals in volume, not log volume. Momenta are unchanged.
 const increment=volume()*.02
 function barostat(){
  trials++
  const oldV=volume(),change=(2*random()-1)*increment
  const scale=(1+change/oldV)**(1/dim)
  if(L.slice(0,dim).some(x=>x*scale<=2*potential.cutoff))return
  const box2=L.map((x,k)=>k<dim?x*scale:x),trial=r.map(x=>x*scale)
  const proposal=potential.compute(trial,box2)
  const delta=proposal.potential-state.potential+p.pressure/units*change
  const threshold=n*Math.log1p(change/oldV)-delta/(kb*thermals(p,step/p.steps)[0])
  if(Math.log(random())<threshold){
   accepted++;r.set(trial)
   for(let k=0;k<dim;k++)L[k]=box2[k]
   state=proposal
  }
 }
 function tick(){
  step++
  kick();drift();bath();drift()
  state=potential.compute(r,L);kick()
  if(ensemble==='NPT'&&step%10===0)barostat()
 }
 function frame(){
  const kineticByAtom=Float64Array.from(types,(_,i)=>kinetic(i))
  const energy=moving.reduce((s,i)=>s+kineticByAtom[i],0)
  const meanV=[0,0,0],shift=[0,0,0]
  for(const i of moving)for(let k=0;k<dim;k++){
   const j=3*i+k
   meanV[k]+=masses[i]*(v[j]-(k===0?driftX(i):0))/mass
   shift[k]+=masses[i]*(r[j]-initial[j]*L[k]/box[k])/mass
  }
  const thermalEnergy=friction?moving.reduce((s,i)=>{
   const u=driftX(i)
   return s+masses[i]*u*(u/2-v[3*i])/conversion
  },energy):energy
  const internal=Math.max(0,thermalEnergy-.5*mass*meanV.reduce((s,x)=>s+x*x,0)/conversion)
  const temperature=2*internal/((moving.length-1)*dim*kb)
  const speed=new Float64Array(n),disp=new Float64Array(n)
  let msd=0,force=0
  for(let i=0;i<n;i++){
   let sq=0,s=0
   for(let k=0;k<dim;k++){
    const j=3*i+k
    sq+=(r[j]-initial[j]*L[k]/box[k]-shift[k])**2
    s+=(v[j]-(k===0?driftX(i):0)-meanV[k])**2
   }
   disp[i]=Math.sqrt(sq);speed[i]=Math.sqrt(s)*1e5
   if(groups[i]===2)force-=state.force[3*i+driveAxis]
  }
  for(const i of moving)msd+=disp[i]**2
  const stats={temperature,kinetic:energy/n,potential:state.potential/n,total:(energy+state.potential)/n,msd:msd/moving.length}
  if(mode==='film'){
   let K=thermal.reduce((s,i)=>s+kineticByAtom[i],0)
   for(let k=0;k<dim;k++){
    const momentum=thermal.reduce((s,i)=>s+masses[i]*v[3*i+k],0)
    K-=.5*momentum**2/(thermalMass*conversion)
   }
   stats.substrate=2*Math.max(0,K)/((thermal.length-1)*dim*kb)
  }
  if(periodic){
   stats.pressure=(2*energy+state.virial)*units/(dim*volume())
   stats.volume=volume()
  }
  if(ensemble==='NPT')stats.acceptance=trials?100*accepted/trials:0
  if(mode==='strain'||crack){
   if(crack)stats.advance=advanceFront()
   stats.strain=(p.loading==='compression'?-1:1)*p.strain*step/p.steps
   stats.stress=force*units/(box[1-gripAxis]*(dim===3?box[2]:1))
  }
  if(friction){
   stats.force=force*1.602176634
   stats.travel=p.slide*1e-5*step*dt
   const dx=ids=>ids.reduce((sum,i)=>sum+r[3*i]-initial[3*i],0)/ids.length
   stats.upper=dx(face[1]);stats.lower=dx(face[0])
   stats.slip=stats.upper-stats.lower
  }
  if(p.frac>0)stats.like=100*state.like
  const [target]=thermals(p,step/p.steps)
  if(target!=null)stats.target=target
  if(!Object.values(stats).every(Number.isFinite)||temperature>1e6)throw Error('計算が不安定です。時間刻みを小さくしてください。')
  return {step,time:step*dt/1000,stats,r:r.slice(),L:L.slice(),speed,disp,atomEnergy:state.atomEnergy.slice(),velocities:v.slice()}
 }
 return {frame,advance(count){for(let i=0;i<count;i++)tick()},
  meta:{material:p.material,leftShift:sys.leftShift,registered:sys.registered,flightSteps:sys.flightSteps,vacancies:sys.vacancies,types,groups,masses,spacing,periodic,cutoff:potential.cutoff}}
}
