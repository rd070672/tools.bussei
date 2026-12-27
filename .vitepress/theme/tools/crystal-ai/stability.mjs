import {descriptor,loadNetwork} from '../../../../src/public/chemeleon2/screen.mjs'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import meta from '../../../../src/public/chemeleon2/screen-v1/stability.json' with {type:'json'}

export const stabilityMetrics=meta
export const stabilityColumns='ml_formation_eV_atom,ml_above_hull_meV_atom'
export const stabilityFields=result=>[result?.formation,result?.above]

export function energiesFromPrediction([formation,distance],singleElement){
  if(!Number.isFinite(formation)||!Number.isFinite(distance))return null
  const above=Math.max(0,distance)
  // The elemental mixture has zero formation energy. For a unary system
  // that mixture is the hull, including when the candidate is a polymorph.
  return {formation:singleElement?above/1000:Math.min(formation,above/1000),above}
}

export async function loadStability(read){
  const bytes=await read('screen-v1/stability.bin')
  const predict=await loadNetwork(bytes,meta.sha,109,2)
  const cache=new WeakMap()
  return model=>{
    if(!model||model.atoms.length<1||model.atoms.length>20)return null
    if(cache.has(model))return cache.get(model)
    const ids=model.atoms.map(a=>symbols.indexOf(a.s)+1)
    if(ids.some(z=>!meta.elements[z-1])||model.atoms.some(a=>(a.occ??1)!==1))return null
    const x=descriptor(ids,model.base,model.atoms.flatMap(a=>a.p))
    const result=energiesFromPrediction(predict(x),new Set(ids).size===1)
    cache.set(model,result)
    return result
  }
}
