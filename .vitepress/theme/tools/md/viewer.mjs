import {parse} from '../../../../src/public/tools/crystal/parse.mjs'
import {cart,norm} from '../../../../src/public/tools/crystal/cell.mjs'
import {defaults,limits,materials,ratio} from './presets.mjs'
import {pairParameters} from './forces.mjs'

// The MD integrator implements orthogonal periodic boundaries. Never replace
// species with a generic interaction or silently remove shear from a lattice.
export function viewerInput(text,parameters){
  const {base,atoms}=parse(text,parameters)
  if(!atoms.length||atoms.length>limits.count[2]||atoms.some(a=>(a.occ??1)!==1))throw Error('structure')
  const lengths=base.map(v=>norm(v))
  const orthogonal=base.every((v,i)=>base.slice(0,i).every((u,j)=>
    Math.abs(u.reduce((s,x,k)=>s+x*v[k],0))<1e-7*lengths[i]*lengths[j]))
  const material=Object.keys(materials).find(key=>{
    const {species,frac}=materials[key]
    return !frac&&atoms.every(a=>species.includes(a.s))&&
      (species.length===1||atoms.filter(a=>a.s===species[0]).length*ratio(materials[key])===atoms.length)
  })
  const p=orthogonal&&material?defaults('motion',material):null
  const span=p?2*Math.max(...pairParameters(p).map(a=>a.cut)):0
  const repeats=lengths.map(x=>Math.floor(span/x)+1)
  const size=()=>repeats.reduce((s,x)=>s*x,atoms.length)
  while(p&&size()<64){
    const sides=lengths.map((x,i)=>x*repeats[i])
    repeats[sides.indexOf(Math.min(...sides))]++
  }
  const run=p&&size()<=limits.count[2]
  if(!run){
    // Include periodic neighbours even for cells shorter than twice the
    // analysis cutoff. If replication exceeds the cap, shorten the cutoff.
    repeats.splice(0,3,...lengths.map(x=>orthogonal?Math.floor(6.2/x)+1:1))
    if(size()>limits.count[2])repeats.fill(1)
  }
  const L=orthogonal?lengths.map((x,i)=>x*repeats[i]):null
  const sites=[]
  for(let i=0;i<repeats[0];i++)for(let j=0;j<repeats[1];j++)for(let k=0;k<repeats[2];k++){
    for(const {s,p:f} of atoms){
      const r=orthogonal?f.map((x,d)=>(x-Math.floor(x)+[i,j,k][d])*lengths[d]):cart(base,f)
      sites.push({key:sites.length+1,el:s,r})
    }
  }
  if(run){
    const viewerCell={L,repeats,sites:sites.map(a=>a.r)}
    if(materials[material].massB)viewerCell.types=sites.map(a=>materials[material].species.indexOf(a.el))
    return {motion:{...p,count:sites.length,viewerCell}}
  }
  return {cut:L?Math.min(3.1,.49*Math.min(...L)):3.1,frames:[{step:0,atoms:sites,L,origin:[0,0,0],unwrapped:false}],source:'Crystal · '+atoms.length+' × ('+repeats.join(' × ')+')'}
}
