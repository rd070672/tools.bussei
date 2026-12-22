import {cell,transform} from './crystal.mjs'
import {norm,cross} from '../polytope.mjs'

export function surfaceArea(p){
  const {A}=cell(p)
  return norm(cross(transform(A,[1,0,0],p.a),transform(A,[0,1,0],p.a)))
}

// All references are totals in eV, with matched stoichiometry. A is the
// area of one face in angstrom squared for a symmetric two-sided slab.
export function difference(mode,energy,ref,other,area){
  if(![energy,ref].every(Number.isFinite))return null
  if(mode==='surface')return Number.isFinite(area)&&area>0?(energy-ref)*16.02176634/(2*area):null
  if(!Number.isFinite(other))return null
  if(mode==='vacancy')return energy-ref+other
  if(mode==='adsorption')return energy-ref-other
  return null
}
