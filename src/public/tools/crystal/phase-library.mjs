import {basis,cell,standard} from './cell.mjs'
import {catalog,sampleCell,sampleGroup} from './catalog.mjs'

// Cubic and tetragonal HfO2 at 0 GPa, PBEsol, Musfeldt et al. Table S1 and §VI.
// https://www.physics.rutgers.edu/~dhv/pubs/supp/ss_hfop/supp.pdf
// Conventional cubic cell; explicit tetragonal sites; independent monoclinic sites.
function hafnia(){
  const z=.2085268
  return [
    cell(basis([5.016,5.016,5.016,90,90,90]),[{s:'Hf',p:[0,0,0]},{s:'O',p:[.25,.25,.25]}],
      standard[224].ops,'HfO₂（Fm-3m）'),
    cell(basis([3.548,3.548,5.102,90,90,90]),[
      [.0,0,.5],[.5,.5,0],[0,.5,1-z],[.5,0,z],[.5,0,.5+z],[0,.5,.5-z]
    ].map((p,i)=>({s:i<2?'Hf':'O',p})),null,'HfO₂（P4₂/nmc）'),
    // Monoclinic HfO2, Zhao & Vanderbilt, PRB 65, 233106, Table I (LDA).
    cell(basis([5.106,5.165,5.281,90,99.35,90]),[
      {s:'Hf',p:[.280,.043,.209]},{s:'O',p:[.076,.346,.337]},
      {s:'O',p:[.447,.759,.483]}],standard[13].ops,'HfO₂（P2₁/c）')
  ]
}
const species=items=>[...new Set(items)].sort().join('-')
function composition({atoms}){
  const counts=new Map()
  let n=0
  for(const {s,occ=1} of atoms){
    n+=occ
    counts.set(s,(counts.get(s)??0)+occ)
  }
  return [...counts.keys()].sort().map(s=>s+(counts.get(s)/n).toFixed(6)).join('')
}

// Compare atom fractions after symmetry expansion, not counts of asymmetric sites.
export function* referencesFor(model){
  const key=model&&species(model.atoms.map(a=>a.s)),formula=model&&composition(model)
  if(!model||key==='Hf-O')for(const [i,c] of hafnia().entries()){
    if(!model||composition(c)===formula)yield {model:c,number:[225,137,14][i]}
  }
  for(let i=0;i<catalog.length;i++){
    if(model&&key!==species(catalog[i][3].map(site=>site[0])))continue
    const c=sampleCell(i)
    if(!model||composition(c)===formula)yield {model:c,number:sampleGroup(i)}
  }
}
