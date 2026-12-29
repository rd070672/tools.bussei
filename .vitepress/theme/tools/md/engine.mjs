import {kb as atomicKB,conversion as atomicConversion,pressureUnits,thermals,validate} from './presets.mjs'
import {beadSystem,beadStats} from './coarse.mjs'
import {structure} from './structure.mjs'
import {forces} from './forces.mjs'
import {visitPairs} from './neighbors.mjs'

export function stream(seed){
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

// Preserve the axial momentum of every original lattice plane during
// each Langevin step. Only interatomic forces transmit the tensile load.
function crackLayers(r,v,moving,masses,groups,L,dim,d){
 const planes=new Map(),bonds=[[],[],[]]
 for(const i of moving){
  const y=r[3*i+1]
  if(!planes.has(y))planes.set(y,{indices:[],mass:0})
  const layer=planes.get(y)
  layer.indices.push(i)
  layer.mass+=masses[i]
 }
 visitPairs(r,L,dim,false,1.01*d,(i,j)=>{
  if(groups[i]!==groups[j]&&(!groups[i]||!groups[j]))
   bonds[groups[i]+groups[j]].push([3*i,3*j])
 })
 const axial=new Float64Array(masses.length)
 function means(){
  for(const {indices,mass} of planes.values()){
   let sum=0
   for(const i of indices)sum+=masses[i]*v[3*i+1]
   const u=sum/mass
   for(const i of indices)axial[i]=u
  }
  return axial
 }
 function center(restore=false){
  for(const {indices,mass} of planes.values()){
   let sum=0
   for(const i of indices)sum+=masses[i]*v[3*i+1]
   const delta=(restore?axial[indices[0]]:0)-sum/mass
   for(const i of indices)v[3*i+1]+=delta
  }
 }
 function retained(id){
  const pairs=bonds[id]
  let intact=0
  for(const [i,j] of pairs)
   if((r[i]-r[j])**2+(r[i+1]-r[j+1])**2+(r[i+2]-r[j+2])**2<=(1.5*d)**2)intact++
  return pairs.length?100*intact/pairs.length:0
 }
 return {means,center,retained,extraDof:planes.size-1}
}

export function simulation(p,evaluate){
 const cg=p.mode==='cg',kb=cg?1:atomicKB,conversion=cg?1:atomicConversion
 if(!cg)validate(p)
 const random=stream(p.seed),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
 const sys=cg?beadSystem(p,random):structure(p,random)
 const {n,types,masses,groups,r,L,periodic,spacing}=sys,{dim,mode,ensemble,dt}=p
 const side=mode==='crack'?Uint8Array.from(types,(_,i)=>Number(r[i*3+1]>sys.midplane)):null
 const remote=p.potential==='dpa'
 const potential=remote&&evaluate?{cutoff:6,compute:(coords,box)=>evaluate(coords,box,types)}:forces(p,types,periodic,side,groups)
 const v=new Float64Array(r.length)
 const friction=mode==='friction',split=Math.ceil(n/2)
 const driftX=i=>friction&&i>=split?p.slide*1e-5:0
 const driftY=i=>friction&&i>=split?p.velocityY*1e-5:0
 const moving=Array.from(types,(_,i)=>i).filter(i=>groups[i]!==1&&groups[i]!==2)
 const volume=()=>L[0]*L[1]*(dim===3?L[2]:1)
 const mass=moving.reduce((s,i)=>s+masses[i],0)
 const thermal=moving.filter(i=>groups[i]!==3)
 const thermalMass=thermal.reduce((s,i)=>s+masses[i],0)
 const crack=mode==='crack',gripAxis=crack?1:0,driveAxis=crack||mode==='strain'&&p.loading==='shear'?1:0
 const layers=crack?crackLayers(r,v,moving,masses,groups,L,dim,spacing):null
 const dof=(moving.length-1)*dim-(layers?.extraDof??0)
 const advanceFront=crack?front(r,sys.midplane,spacing):null
 const gripCenter=id=>{
  let x=0,count=0
  groups.forEach((g,i)=>{if(g===id){x+=r[3*i+gripAxis];count++}})
  return x/count
 }
 const gauge=crack||mode==='strain'?gripCenter(2)-gripCenter(1):0
 const initial=r.slice(),box=L.slice(),units=cg?1:pressureUnits(dim)
 // Track the original opposing faces, including atoms transferred during sliding.
 const face=friction?[split-1,split].map((tip,k)=>moving.filter(i=>(i>=split)===!!k&&r[3*i+1]===r[3*tip+1])):null
 let state,step=0,accepted=0,trials=0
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
 layers?.center()
 if(p.initial>0){
  const ratio=Math.sqrt(((thermal.length-1)*dim-(layers?.extraDof??0))*kb*p.initial/(2*thermal.reduce((s,i)=>s+kinetic(i),0)))
  for(let j=0;j<v.length;j++)v[j]*=ratio
 }
 // A compatible initial velocity field avoids an impulsive jump at the grip.
 if(crack){
  const y0=gripCenter(1),rate=p.strain/(p.steps*p.dt)
  for(const i of moving)v[3*i+1]+=(r[3*i+1]-y0)*rate
 }
 for(let i=0;i<n;i++){
  if(friction){v[3*i]+=driftX(i);v[3*i+1]+=driftY(i)}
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
  layers?.means()
  for(const i of moving){
   if(groups[i]===3)continue
   const temp=targets[0]
   const sd=Math.sqrt((1-damping*damping)*conversion*kb*temp/masses[i])
   // Apply the thermostat to fluctuations in the support frame.
   for(let j=3*i;j<3*i+dim;j++)v[j]=v[j]*damping+sd*normal()
   if(friction){
    v[3*i]+=(1-damping)*driftX(i)
    v[3*i+1]+=(1-damping)*driftY(i)
   }
  }
  layers?.center(true)
 }
 // Symmetric proposals in volume, not log volume. Momenta are unchanged.
 const increment=volume()*.02
 function* barostat(){
  trials++
  const oldV=volume(),change=(2*random()-1)*increment
  const scale=(1+change/oldV)**(1/dim)
  if(L.slice(0,dim).some(x=>x*scale<=(remote?3:2*potential.cutoff)))return
  const box2=L.map((x,k)=>k<dim?x*scale:x),trial=r.map(x=>x*scale)
  const proposal=yield potential.compute(trial,box2)
  const delta=proposal.potential-state.potential+p.pressure/units*change
  const threshold=n*Math.log1p(change/oldV)-delta/(kb*thermals(p,step/p.steps)[0])
  if(Math.log(random())<threshold){
   accepted++;r.set(trial)
   for(let k=0;k<dim;k++)L[k]=box2[k]
   state=proposal
  }
 }
 // Yield only force evaluations so both execution paths use identical
 // integration, including rejected MC volume moves and the initial state.
 function* integrate(count){
  if(!state)state=yield potential.compute(r,L)
  for(let i=0;i<count;i++){
   step++
   kick();drift();bath();drift()
   state=yield potential.compute(r,L)
   kick()
   if(ensemble==='NPT'&&step%10===0)yield* barostat()
  }
 }
 function advance(count){
  const steps=integrate(count)
  for(let x=steps.next();!x.done;x=steps.next(x.value)){}
 }
 async function advanceAsync(count){
  const steps=integrate(count)
  for(let x=steps.next();!x.done;x=steps.next(await x.value)){}
 }
 function frame(){
  const kineticByAtom=Float64Array.from(types,(_,i)=>kinetic(i))
  const energy=moving.reduce((s,i)=>s+kineticByAtom[i],0)
  const meanV=[0,0,0],shift=[0,0,0],axial=layers?.means()
  const flow=(i,k)=>k===0?driftX(i):k===1?(axial?axial[i]:driftY(i)):0
  for(const i of moving)for(let k=0;k<dim;k++){
   const j=3*i+k
   meanV[k]+=masses[i]*(v[j]-flow(i,k))/mass
   shift[k]+=masses[i]*(r[j]-initial[j]*L[k]/box[k])/mass
  }
  const thermalEnergy=friction||crack?moving.reduce((s,i)=>{
   const x=flow(i,0),y=flow(i,1)
   return s+.5*masses[i]*((v[3*i]-x)**2+(v[3*i+1]-y)**2+v[3*i+2]**2)/conversion
  },0):energy
  const internal=Math.max(0,thermalEnergy-.5*mass*meanV.reduce((s,x)=>s+x*x,0)/conversion)
  const temperature=2*internal/(dof*kb)
  const speed=new Float64Array(n),disp=new Float64Array(n)
  let msd=0,force=0
  for(let i=0;i<n;i++){
   let sq=0,s=0
   for(let k=0;k<dim;k++){
    const j=3*i+k
    sq+=(r[j]-initial[j]*L[k]/box[k]-shift[k])**2
    s+=(v[j]-flow(i,k)-meanV[k])**2
   }
   disp[i]=Math.sqrt(sq);speed[i]=Math.sqrt(s)*(cg?1:1e5)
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
   stats.pressure=(2*(cg?internal:energy)+state.virial)*units/(dim*volume())
   stats.volume=volume()
  }
  if(ensemble==='NPT')stats.acceptance=trials?100*accepted/trials:0
  if(mode==='strain'||crack){
   if(crack){
    stats.advance=advanceFront()
    stats.gripTop=layers.retained(2)
    stats.gripBottom=layers.retained(1)
   }
   stats.strain=(p.loading==='compression'?-1:1)*p.strain*step/p.steps
   stats.stress=force*units/(box[1-gripAxis]*(dim===3?box[2]:1))
  }
  if(friction){
   stats.force=force*1.602176634
   stats.travel=p.slide*1e-5*step*dt
   stats.travelY=p.velocityY*1e-5*step*dt
   // Sum over the original upper body. Internal forces cancel, including
   // for many-body potentials. Positive y is an upward contact force.
   let normal=0
   for(let i=split;i<n;i++)normal+=state.force[3*i+1]
   stats.normalForce=normal*1.602176634
   const dx=ids=>ids.reduce((sum,i)=>sum+r[3*i]-initial[3*i],0)/ids.length
   stats.upper=dx(face[1]);stats.lower=dx(face[0])
   stats.slip=stats.upper-stats.lower
  }
  if(p.frac>0||p.material==='CuNi'&&!remote)stats.like=100*state.like
  if(cg)Object.assign(stats,beadStats(p,r,L,types))
  const [target]=thermals(p,step/p.steps)
  if(target!=null)stats.target=target
  if(!Object.values(stats).every(Number.isFinite)||temperature>1e6)throw Error('計算が不安定です。時間刻みを小さくしてください。')
  return {step,time:step*dt/(cg?1:1000),stats,r:r.slice(),L:L.slice(),speed,disp,atomEnergy:state.atomEnergy.slice(),velocities:v.slice()}
 }
 if(!remote)advance(0)
 return {frame,advance:remote?advanceAsync:advance,
  meta:{material:p.material,gripSpeed:crack?1e5*p.strain*gauge/(p.steps*dt):0,leftShift:sys.leftShift,minOffsetY:sys.minOffsetY,compressed:sys.compressed,registered:sys.registered,flightSteps:sys.flightSteps,vacancies:sys.vacancies,types,groups,masses,spacing,periodic,cutoff:potential.cutoff}}
}
