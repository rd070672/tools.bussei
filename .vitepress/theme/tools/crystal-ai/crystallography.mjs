import {analyze_cell,wyckoff_positions} from '@spglib/moyo-wasm'
import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'

// Translate a copy so independent generations with different random origins
// start at the same first site. Preserve handedness, lattice and atom order.
export function identify({base,atoms},tolerance){
  const numbers=atoms.map(a=>symbols.indexOf(a.s)+1)
  if(!atoms.length||numbers.includes(0)||atoms.some(a=>(a.occ??1)!==1))return {error:'species'}
  const positions=atoms.map(a=>a.p.map((x,i)=>x-atoms[0].p[i]))
  const input={lattice:{basis:base.flat()},positions,numbers}
  const d=analyze_cell(JSON.stringify(input),tolerance,'Spglib')
  const multiplicities=new Map(wyckoff_positions(d.hall_number).map(w=>[w.letter,w.multiplicity]))
  const seen=new Set(),sites=[]
  for(const [i,orbit] of d.orbits.entries()){
    if(seen.has(orbit))continue
    seen.add(orbit)
    const letter=d.wyckoffs[i],m=multiplicities.get(letter)
    if(!m)throw Error('wyckoff')
    sites.push({element:atoms[i].s,m,letter,symmetry:d.site_symmetry_symbols[i]})
  }
  const count=d.std_cell.numbers.length
  if(sites.reduce((sum,w)=>sum+w.m,0)!==count)throw Error('multiplicity')
  const v=d.std_cell.lattice.basis
  return {number:d.number,sites,precision:d.symprec,count,base:[v.slice(0,3),v.slice(3,6),v.slice(6)]}
}
