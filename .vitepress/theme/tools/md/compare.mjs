import {materials,choices,validate,pressureUnits} from './presets.mjs'
import {structure} from './structure.mjs'
import {simulation,stream} from './engine.mjs'
import {forces} from './forces.mjs'
import {loadEam} from './eam.mjs'
import {dpaEvaluator} from './dpa.mjs'

// Uniformly spaced atomic volumes. Only interpolate an interior, convex minimum.
export function minimum(points){
 const E=points.map(x=>x[1]),i=E.indexOf(Math.min(...E))
 if(i<1||i===points.length-1)return {}
 const h=points[i+1][0]-points[i][0],k=E[i-1]+E[i+1]-2*E[i]
 if(!(k>0))return {}
 const v0=points[i][0]+.5*h*(E[i-1]-E[i+1])/k
 return {v0,B:v0*k/(h*h)*pressureUnits(3)}
}
export function reference(p){
 validate(p)
 if(p.mode!=='motion'||p.dim!==3||materials[p.material].frac)throw Error('3D の実元素系を選んでください。')
 const sys=structure(p,stream(p.seed))
 const sites=Array.from(sys.types,(_,i)=>Array.from(sys.r.subarray(i*3,i*3+3)))
 const viewerCell={sites,L:sys.L,types:sys.types}
 return {...sys,viewerCell}
}
export async function measure(p,key,sys,nve=false){
 const q={...p,potential:key,viewerCell:sys.viewerCell,ensemble:'NVE'}
 const {n,r,L,types,vacancies}=sys
 const remote=key==='dpa'
 await loadEam(q)
 const evaluate=remote?dpaEvaluator(q):forces(q,types,true).compute
 const v=L[0]*L[1]*L[2]/n,points=[]
 const start=performance.now()
 for(let i=-4;i<=4;i++){
  const factor=1+.03*i,s=Math.cbrt(factor)
  const state=await evaluate(r.map(x=>x*s),L.map(x=>x*s),types)
  points.push([v*factor,state.potential/n,state.virial*pressureUnits(3)/(3*n*v*factor)])
 }
 const ms=(performance.now()-start)/points.length
 const result={key,points,ms,...minimum(points)}
 const mono=materials[p.material].species.length===1,perfect=!p.viewerCell&&!vacancies
 const basis={close:4,bcc:2,simple:1,diamond:8,zincblende:8,rocksalt:8,silica:24}[p.structure]
 if(perfect&&result.v0){
  result.a=Math.cbrt(basis*result.v0)
  if(mono&&!remote){
   const s=Math.cbrt(result.v0/v),box=L.map(x=>x*s),pos=r.map(x=>x*s)
   const bulk=evaluate(pos,box).potential
   const iso=forces(q,[0],false).compute([0,0,0],box).potential
   result.coh=iso-bulk/n
   result.vac=forces(q,types.slice(1),true).compute(pos.slice(3),box).potential-(n-1)*bulk/n
   // Unrelaxed cleavage normal to the actual x axis (possibly rotated FCC).
   const slab=evaluate(pos,[box[0]*2,box[1],box[2]]).potential
   result.surface=(slab-bulk)*pressureUnits(2)/(2*box[1]*box[2])
  }
 }
 if(nve){
  try{
   const run=simulation(q,remote?evaluate:undefined)
   if(remote)await run.advance(0)
   const initial=run.frame().stats.total
   await run.advance(20)
   result.drift=(run.frame().stats.total-initial)*1000
  }catch(e){result.warning=e.message}
 }
 return result
}
export async function compare(p,ml,nve,send){
 const sys=reference(p)
 for(const key of choices(p.material,p.mode,p.dim,p.eamInput)){
  if(key==='dpa'&&!ml)continue
  try{send(await measure(p,key,sys,nve))}
  catch(e){send({key,error:e.message})}
 }
}
