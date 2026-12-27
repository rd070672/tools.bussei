import {calculate,referenceEV,cutoffRy,plan} from '../dft/scf.mjs'
import {prepareStructure,validateStructure} from '../dft/import.mjs'
import {det,dot,norm,reciprocal} from '../../../../src/public/tools/crystal/cell.mjs'
import {hullDistance,phaseKey} from './energy.mjs'

export const criteria={force:.01,stress:.5,scf:1e-6,strain:.003,iterations:60}
const axes=[[0,0],[1,1],[2,2],[1,2],[0,2],[0,1]]
function strain(model,delta){
  const base=model.base.map(v=>{
    const w=[...v]
    axes.forEach(([a,b],j)=>{
      if(a===b)w[a]+=delta[j]*v[b]
      else{w[a]+=delta[j]*v[b]/2;w[b]+=delta[j]*v[a]/2}
    })
    return w
  })
  return {...model,base}
}
function stress(model,evaluate){
  const h=criteria.strain,volume=Math.abs(det(model.base))
  return axes.map((_,i)=>{
    const delta=axes.map((_,j)=>i===j?h:0)
    const plus=evaluate(strain(model,delta),false).free
    const minus=evaluate(strain(model,delta.map(x=>-x)),false).free
    return (plus-minus)*160.2176634/(2*h*volume)
  })
}
export function relaxCell(start,evaluate){
  let model=start,state=evaluate(model,true)
  for(let step=0;step<=criteria.iterations;step++){
    const force=Math.max(...state.forces.map(norm))
    if(!Number.isFinite(force)||!Number.isFinite(state.free))throw Error('numeric')
    const moving=force>criteria.force
    const sigma=moving?null:stress(model,evaluate)
    if(!moving&&Math.max(...sigma.map(Math.abs))<=criteria.stress){
      return {model,force,stress:sigma,steps:step,energy:state.free/model.atoms.length}
    }
    if(step===criteria.iterations)break
    const dual=reciprocal(model.base)
    let next=null
    for(let j=0;j<9;j++){
      const factor=2**(-j)
      const trial=moving?{...model,atoms:model.atoms.map(({s,p},i)=>({
        s,p:p.map((x,k)=>x+factor*Math.min(.15,.1/force)*dot(dual[k],state.forces[i]))
      }))}:strain(model,sigma.map(s=>-factor*Math.max(-.03,Math.min(.03,s/250))))
      const ref=evaluate(trial,true)
      if(ref.free<state.free){
        next=ref
        model=trial
        break
      }
    }
    if(!next)break
    state=next
  }
  throw Error('relax')
}

export function settingsFor(model,mesh){
  if(![2,3,4,6,8].includes(mesh))throw Error('input')
  const initial=prepareStructure(model,false)
  return {cut:cutoffRy(referenceEV(initial)),mesh,xc:'PBE',spin:initial.spin,smear:.05,
    shift:false,tolerance:criteria.scf,iterations:120,bands:8}
}
function parameters(model,initial,settings){
  const {base,atoms,a}=validateStructure(model,false)
  return {...initial,...settings,material:'Custom',a,
    structure:{a,original:atoms.length,A:base.map(r=>r.map(x=>x/a)),sites:atoms.map(t=>[t.s,t.p])}}
}
export function preparePhase(model,settings){
  const initial=prepareStructure(model,false)
  const p=parameters(model,initial,settings)
  const check=plan(p,true)
  if(!check.n||check.mb>300)throw Error('memory')
  return initial
}
export function runPhase(wasm,model,settings,initial,notify){
  let calls=0
  const result=relaxCell(model,(current,forces)=>{
    const p=parameters(current,initial,settings)
    calls++
    const r=calculate(wasm,p,d=>{
      if(d.stage==='iteration')notify({calls,it:d.step.it,residual:d.step.residual})
    },null,-Infinity,true)
    if(!r.converged||!Number.isFinite(r.step.free)||!r.forces)throw Error('scf')
    return {free:r.step.free,forces:forces?r.forces:null}
  })
  return {...result,calls}
}
export function compareHull(candidate,phases){
  if(!phases.length)throw Error('pure')
  const text=phases.map(({model,energy})=>phaseKey(model)+','+energy).join('\n')
  const hull=hullDistance(candidate.model,candidate.energy,text)
  return {...hull,delta:(candidate.energy-hull.floor)*1000,stable:candidate.energy<=hull.floor+1e-9}
}
