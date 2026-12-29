import {system} from './mesh.mjs'
import {region} from './model.mjs'

// P1 diffusion, electrostatics and magnetostatics. Coordinates converted to SI.
export function scalar(p,g,progress){
 const heat=p.mode==='heat',transient=p.kind==='transient',mag=p.kind==='magnetic'
 const size=g.nodes.length,mid=(size-1)/2,fixed=new Map()
 g.nodes.forEach((_,k)=>{
  const i=Math.floor(k/g.step),j=k%g.step
  if(mag){
   if(!i||i===g.nx||!j||j===g.ny)fixed.set(k,0)
  }else if(!i||i===g.nx)fixed.set(k,heat?(i?p.right:p.left):(i?0:p.voltage))
 })
 const K=system(size,g.step+2,fixed),rhs=new Float64Array(size),mass=rhs.slice()
 let current=0
 for(const cell of g.cells){
  const {ids,dx,dy,area}=cell,tag=region(p,g,cell),core=tag===1
  // Electrostatics is divided through by the constant vacuum permittivity.
  const coeff=heat?p.k:mag?1/(4e-7*Math.PI*(core?p.mu:1)):(core?p.epsilon:1)
  const source=heat&&core?p.source:mag&&tag>=2?(tag===2?p.current:-p.current):0
  if(tag===2)current+=source*area
  for(let a=0;a<3;a++){
   const i=ids[a]
   rhs[i]+=area*source/3 // MW/m³ or A/mm² multiplied by mm²
   if(transient)mass[i]+=area*1e-6*p.density*p.capacity*p.steps/(3*p.duration)
   for(let b=0;b<3;b++)K.add(i,ids[b],coeff*area*(dx[a]*dx[b]+dy[a]*dy[b]))
  }
 }
 mass.forEach((m,i)=>K.add(i,i,m))
 const solve=K.factor(),frames=[],steps=transient?p.steps:0
 let u=new Float64Array(size).fill(heat?p.right:0)
 for(const [k,v] of fixed)u[k]=v
 for(let step=0;step<=steps;step++){
  if(step||!transient)u=solve(rhs.map((v,i)=>v+mass[i]*u[i]))
  const x=new Float64Array(g.cells.length),y=x.slice()
  g.cells.forEach(({ids,dx,dy},e)=>{
   let gx=0,gy=0
   for(let a=0;a<3;a++){
    const du=(u[ids[a]]-u[ids[0]])*1000
    gx+=dx[a]*du;gy+=dy[a]*du
   }
   x[e]=mag?gy:heat?-p.k*gx:-gx
   y[e]=mag?-gx:heat?-p.k*gy:-gy
  })
  const norm=x.map((v,i)=>Math.hypot(v,y[i])),peak=Math.max(...norm)
  if(heat){
   const metrics={hot:Math.max(...u),center:u[mid],maxFlux:peak}
   if(transient)metrics.time=p.duration*step/steps
   frames.push({values:{temperature:u,flux:norm,qx:x,qy:y},metrics})
  }else if(mag)frames.push({values:{magnetic:norm,bx:x,by:y,vector:u},metrics:{maxB:peak,current}})
  else frames.push({values:{potential:u,electric:norm,ex:x,ey:y},metrics:{maxE:peak,centerV:u[mid]}})
  progress(steps?step/steps:1)
 }
 return frames
}
