import {system} from './mesh.mjs'
import {region} from './model.mjs'

// P1 heat conduction. Coordinates converted to SI.
export function scalar(p,g,progress){
 const transient=p.kind==='transient'
 const size=g.nodes.length,mid=(size-1)/2,fixed=new Map()
 g.nodes.forEach((_,k)=>{
  const i=Math.floor(k/g.step)
  if(!i||i===g.nx)fixed.set(k,i?p.right:p.left)
 })
 const K=system(size,g.step+2,fixed),rhs=new Float64Array(size),mass=rhs.slice()
 for(const cell of g.cells){
  const {ids,dx,dy,area}=cell
  const source=region(p,g,cell)?p.source:0
  for(let a=0;a<3;a++){
   const i=ids[a]
   rhs[i]+=area*source/3 // MW/m³ multiplied by mm²
   if(transient)mass[i]+=area*1e-6*p.density*p.capacity*p.steps/(3*p.duration)
   for(let b=0;b<3;b++)K.add(i,ids[b],p.k*area*(dx[a]*dx[b]+dy[a]*dy[b]))
  }
 }
 mass.forEach((m,i)=>K.add(i,i,m))
 const solve=K.factor(),frames=[],steps=transient?p.steps:0
 let u=new Float64Array(size).fill(p.right)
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
   x[e]=-p.k*gx
   y[e]=-p.k*gy
  })
  const norm=x.map((v,i)=>Math.hypot(v,y[i])),peak=Math.max(...norm)
  const metrics={hot:Math.max(...u),center:u[mid],maxFlux:peak}
  if(transient)metrics.time=p.duration*step/steps
  frames.push({values:{temperature:u,flux:norm,qx:x,qy:y},metrics})
  progress(steps?step/steps:1)
 }
 return frames
}
