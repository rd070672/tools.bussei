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
export function simulation(p){
 validate(p)
 const random=stream(p.seed),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
 const sys=structure(p,random)
 const {n,types,masses,groups,r,L,periodic,spacing}=sys,{dim,mode,ensemble,dt}=p
 const potential=forces(p,types,periodic),v=new Float64Array(r.length)
 const moving=Array.from(types,(_,i)=>i).filter(i=>groups[i]!==1&&groups[i]!==2)
 const volume=()=>L[0]*L[1]*(dim===3?L[2]:1)
 const mass=moving.reduce((s,i)=>s+masses[i],0)
 const gripCenter=id=>{
  let x=0,count=0
  groups.forEach((g,i)=>{if(g===id){x+=r[3*i];count++}})
  return x/count
 }
 const gauge=mode==='strain'?gripCenter(2)-gripCenter(1):0
 const initial=r.slice(),box=L.slice(),units=pressureUnits(dim)
 let state=potential.compute(r,L),step=0,accepted=0,trials=0
 function removeDrift(){
  for(let k=0;k<dim;k++){
   let momentum=0
   for(const i of moving)momentum+=v[3*i+k]*masses[i]
   for(const i of moving)v[3*i+k]-=momentum/mass
  }
 }
 function kinetic(i){
  const j=3*i
  return .5*masses[i]*(v[j]**2+v[j+1]**2+v[j+2]**2)/conversion
 }
 for(const i of moving)for(let k=0;k<dim;k++)v[3*i+k]=normal()*Math.sqrt(conversion*kb*p.initial/masses[i])
 removeDrift()
 if(p.initial>0){
  const ratio=Math.sqrt((moving.length-1)*dim*kb*p.initial/(2*moving.reduce((s,i)=>s+kinetic(i),0)))
  for(let j=0;j<v.length;j++)v[j]*=ratio
 }
 for(let i=0;i<n;i++){
  if(groups[i]===3)v[i*3+1]=-Math.sqrt(2*p.impact*conversion/masses[i])
  if(groups[i]===2){
   if(mode==='friction')v[3*i]=p.slide*1e-5
   else v[3*i+(p.loading==='shear'?1:0)]=(p.loading==='compression'?-1:1)*p.strain*gauge/(p.steps*p.dt)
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
   if(groups[i]===3||mode==='heat'&&!groups[i])continue
   const temp=targets[groups[i]===5?1:0]
   const sd=Math.sqrt((1-damping*damping)*conversion*kb*temp/masses[i])
   for(let j=3*i;j<3*i+dim;j++)v[j]=v[j]*damping+sd*normal()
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
   meanV[k]+=masses[i]*v[j]/mass
   shift[k]+=masses[i]*(r[j]-initial[j]*L[k]/box[k])/mass
  }
  const internal=Math.max(0,energy-.5*mass*meanV.reduce((s,x)=>s+x*x,0)/conversion)
  const temperature=2*internal/((moving.length-1)*dim*kb)
  const speed=new Float64Array(n),disp=new Float64Array(n)
  let msd=0,force=0,hot=0,cold=0,nh=0,nc=0
  for(let i=0;i<n;i++){
   let sq=0,s=0
   for(let k=0;k<dim;k++){
    const j=3*i+k
    sq+=(r[j]-initial[j]*L[k]/box[k]-shift[k])**2
    s+=(v[j]-meanV[k])**2
   }
   disp[i]=Math.sqrt(sq);speed[i]=Math.sqrt(s)*1e5
   if(groups[i]===2)force-=state.force[3*i+(mode==='strain'&&p.loading==='shear'?1:0)]
   if(groups[i]===4){hot+=kineticByAtom[i];nh++}
   if(groups[i]===5){cold+=kineticByAtom[i];nc++}
  }
  for(const i of moving)msd+=disp[i]**2
  const stats={temperature,kinetic:energy/n,potential:state.potential/n,total:(energy+state.potential)/n,msd:msd/moving.length}
  if(periodic){
   stats.pressure=(2*energy+state.virial)*units/(dim*volume())
   stats.volume=volume()
  }
  if(ensemble==='NPT')stats.acceptance=trials?100*accepted/trials:0
  if(mode==='strain'){
   stats.strain=(p.loading==='compression'?-1:1)*p.strain*step/p.steps
   stats.stress=force*units/(box[1]*(dim===3?box[2]:1))
  }
  if(mode==='friction')stats.force=force*1.602176634
  if(mode==='heat'){stats.left=2*hot/(dim*kb*nh);stats.right=2*cold/(dim*kb*nc)}
  if(mode==='separation'||mode==='glass')stats.like=100*state.like
  const [target]=thermals(p,step/p.steps)
  if(target!=null&&mode!=='heat')stats.target=target
  if(!Object.values(stats).every(Number.isFinite)||temperature>1e6)throw Error('計算が不安定です。時間刻みを小さくしてください。')
  return {step,time:step*dt/1000,stats,r:r.slice(),L:L.slice(),speed,disp,atomEnergy:state.atomEnergy.slice(),velocities:v.slice()}
 }
 return {frame,advance(count){for(let i=0;i<count;i++)tick()},
  meta:{types,groups,masses,spacing,periodic,cutoff:potential.cutoff}}
}
