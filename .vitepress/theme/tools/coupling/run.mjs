import {atoms} from './atoms.mjs'
import {electrons} from './electrons.mjs'
import {magnetic} from './magnetic.mjs'
import {transformation} from './continuum.mjs'

export async function study(o,{wasm,read,report=()=>{}}={}) {
  const {id,steps}=o
  const scf=id.startsWith('dft-')?electrons(o,wasm,report):null
  const model=id.includes('llg')?magnetic(o,scf):scf??
    (id==='pf-fem'?transformation(o):await atoms(o,report,read))
  const frames=[]
  let state=model.initial
  for(let step=1;step<=steps;step++){
    const {state:next,error,iterations,cuts=0,fields,values,audit}=model.step(state,step)
    if(![error,...values,...audit].every(Number.isFinite)||
      fields?.some(a=>a.some(x=>x!==null&&!Number.isFinite(x)))) throw Error('numeric')
    state=next
    frames.push({time:model.dt*step,values,fields,audit,error,iterations,cuts})
    report({step})
  }
  return {frames,n:model.n,samples:model.samples,options:o}
}
