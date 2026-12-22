import {forces} from './forces.mjs'

export const filmTolerance=p=>['Ar','Kr'].includes(p.material)?.001:.01

// Minimize the potential of a copy of a finite film, keeping the substrate anchors.
export function relaxFilm(p,meta,frame,{tolerance=filmTolerance(p),limit=2000}={}){
 if(p.mode!=='film'||meta.periodic)throw Error('Expected a finite film')
 const {L,step}=frame,n=meta.types.length
 const mobile=Array.from(meta.groups,(g,i)=>g===1||g===2?-1:3*i).filter(k=>k>=0)
 const model=forces(p,meta.types,false)
 let r=frame.r.slice(),state=model.compute(r,L),direction=new Float64Array(3*n)
 const trace=[]
 function maxNorm(v){
  let max=0
  for(const i of mobile)max=Math.max(max,Math.hypot(v[i],v[i+1],v[i+2]))
  return max
 }
 function dot(a,b){
  let sum=0
  for(const i of mobile)for(let j=i;j<i+p.dim;j++)sum+=a[j]*b[j]
  return sum
 }
 // Polak–Ribière+ with a descent restart and Armijo backtracking.
 let beta=0
 for(let it=0;;it++){
  const f=state.force,max=maxNorm(f)
  trace.push([it,state.potential,max])
  if(max<=tolerance||it>=limit)break
  const square=dot(f,f)
  if(square+beta*dot(f,direction)<.1*square)beta=0
  for(const i of mobile)for(let j=i;j<i+p.dim;j++)direction[j]=f[j]+beta*direction[j]
  const slope=dot(f,direction)
  let alpha=.08/maxNorm(direction),accepted=false
  for(let j=0;j<24;j++,alpha*=.5){
   const trial=r.map((x,k)=>x+alpha*direction[k])
   const next=model.compute(trial,L)
   const curvature=2*(next.potential-state.potential+alpha*slope)
   const scale=alpha*slope/curvature
   if(scale>0&&scale<.85&&j<12){
    alpha*=2*Math.max(.02,scale)
    continue
   }
   if(next.potential<=state.potential-1e-4*alpha*slope){
    beta=Math.max(0,(dot(next.force,next.force)-dot(next.force,f))/square)
    state=next;r=trial;accepted=true
    break
   }
  }
  if(!accepted)break
 }
 const disp=Float64Array.from(meta.types,(_,i)=>{
  const j=3*i
  return Math.hypot(r[j]-frame.r[j],r[j+1]-frame.r[j+1],r[j+2]-frame.r[j+2])
 })
 return {trace,converged:trace.at(-1)[2]<=tolerance,
  after:{step,L,r,atomEnergy:state.atomEnergy,disp,speed:new Float64Array(n)}}
}
