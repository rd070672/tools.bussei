import {wyckoff_positions} from '@spglib/moyo-wasm'
import {standard,basis,cell,symbols,det,norm,cart} from '../../../../src/public/tools/crystal/cell.mjs'
import {template,invariant} from '../../../../src/public/chemeleon2/symmetry.mjs'
import {random} from '../../../../src/public/chemeleon2/chemeleon.mjs'
import {identify} from './crystallography.mjs'

function counts(atom){
  const result=new Map()
  for(const z of atom)result.set(z,(result.get(z)??0)+1)
  return result
}

// The conventional Hall setting is shared with the viewer and CIF writer.
export function positions(group){
  return wyckoff_positions(template(group).hall).filter(w=>w.multiplicity<=20)
    .map(({letter,multiplicity:m,coordinates})=>({letter,m,coordinates,free:/[xyz]/.test(coordinates)}))
}

// Fixed orbits can be occupied once. A free orbit can occur at multiple
// independent parameter values. Equivalent multiplicities share a search state.
export function allocate(atom,options,rng=()=>.5){
  const needs=[...counts(atom)].sort((a,b)=>a[1]-b[1])
  const buckets=[]
  for(const w of options){
    let b=buckets.find(b=>b.m===w.m&&b.free===w.free)
    if(!b)buckets.push(b={m:w.m,free:w.free,sites:[]})
    b.sites.push(w)
  }
  const used=new Set(),failed=new Set(),plan=[]
  function visit(i,left){
    if(!left)return i+1===needs.length||visit(i+1,needs[i+1][1])
    const key=[i,left,...buckets.filter(b=>!b.free).map(b=>b.sites.filter(w=>used.has(w)).length)].join()
    if(failed.has(key))return false
    const choices=buckets.filter(b=>b.m<=left).map(b=>({b,priority:rng()*b.m})).sort((a,b)=>b.priority-a.priority)
    for(const {b} of choices){
      const sites=b.sites.filter(w=>!used.has(w))
      if(!sites.length)continue
      const w=sites[Math.floor(rng()*sites.length)]
      if(!w.free)used.add(w)
      plan.push({...w,z:needs[i][0]})
      if(visit(i,left-w.m))return true
      plan.pop()
      used.delete(w)
    }
    failed.add(key)
    return false
  }
  return visit(0,needs[0][1])?plan:null
}

export function compatibleZ(unit,options){
  const result=[]
  for(let z=1;unit.length*z<=20;z++){
    if(allocate(Array(z).fill(unit).flat(),options))result.push(z)
  }
  return result
}

// Parse the limited affine expressions in moyo, e.g. x,2x,z or -y+1/4.
export function coordinates(expression,xyz){
  return expression.split(',').map(token=>{
    const parts=token.match(/^(?:(-?)(2?)([xyz])\+?)?(?:(\d+)(?:\/(\d+))?)?$/)
    if(!parts||!token)throw Error('coordinate')
    const [,sign,factor,axis,num,den]=parts
    return (axis?(sign==='-'?-1:1)*(factor||1)*xyz['xyz'.indexOf(axis)]:0)+(num||0)/(den||1)
  })
}

function separation(model){
  let best=Math.min(...model.base.map(norm))
  const {atoms,base}=model
  for(let i=0;i<atoms.length;i++)for(let j=0;j<i;j++){
    const d=atoms[i].p.map((x,k)=>x-atoms[j].p[k])
    for(let k=0;k<3;k++)d[k]-=Math.round(d[k])
    // For the hexagonal setting also test the adjacent basal images.
    const shifts=Math.abs(base[1][0])>1e-6?1:0
    for(let u=-shifts;u<=shifts;u++)for(let v=-shifts;v<=shifts;v++)
      best=Math.min(best,norm(cart(base,[d[0]+u,d[1]+v,d[2]])))
  }
  return best
}

function projectSites(plan,frame,rng,attempt){
  const offset=new Map()
  return plan.map(w=>{
    const start=offset.get(w.z)??frame.atom.indexOf(w.z)
    offset.set(w.z,start+w.m)
    const xyz=frame.coords.slice(3*start,3*start+3).map((v,k)=>{
      if(w.center)return w.center[k]+.025*(v-.5)
      return attempt===0?v:(v+rng())%1
    })
    return {s:symbols[w.z-1],p:coordinates(w.coordinates,xyz)}
  })
}

export function constrainFormula(frame,group,options,prototype,seed){
  const {atom,base,step}=frame
  const volume=Math.abs(det(base)),rng=random(seed),required=counts(atom)
  if(!(volume>=atom.length&&volume<=250*atom.length))throw Error('volume')
  const params=template(group).params.slice()
  const [a,b,c]=base.map(norm)
  const aspect=x=>Math.exp(.12*Math.tanh(Math.log(x)))
  if(group<=74)params[1]*=aspect(b/a)
  if(group<=194)params[2]=(prototype?.ratio??params[2])*aspect(c/Math.sqrt(a*b))
  const raw=basis(params),scale=Math.cbrt(volume/det(raw))
  const lattice=raw.map(v=>v.map(x=>x*scale))
  const fixed=prototype?.sites.map(([s,letter,center])=>({
    ...options.find(w=>w.letter===letter),z:symbols.indexOf(s)+1,center
  }))
  const candidates=[]
  for(let i=0;i<(fixed?1:48);i++){
    const plan=fixed??allocate(atom,options,rng)
    if(!plan)break
    const sites=projectSites(plan,frame,rng,i)
    let model
    try{model=cell(lattice,sites,standard[group-1].ops)}catch{continue}
    if(model.atoms.length!==atom.length)continue
    const actual=counts(model.atoms.map(a=>symbols.indexOf(a.s)+1))
    if([...required].some(([z,k])=>actual.get(z)!==k))continue
    const distance=separation(model)
    if(distance>=1)candidates.push({model,distance})
  }
  // Fulfilling the operations alone would also admit higher-symmetry cells.
  for(const {model} of candidates.sort((a,b)=>b.distance-a.distance)){
    if(!invariant(model,group))continue
    try{
      const result=identify(model,.1)
      if(result.number!==group||result.count!==atom.length||identify(model,.01).number!==group)continue
    }catch{continue}
    return {step,group,assignment:prototype?'literature':'automatic',base:lattice,atom:model.atoms.map(a=>symbols.indexOf(a.s)+1),coords:model.atoms.flatMap(a=>a.p)}
  }
  throw Error('symmetry')
}
