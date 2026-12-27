import {basis,cell,standard,symbols,det,cart,norm,reciprocal} from '../../../../src/public/tools/crystal/cell.mjs'
import {samples} from '../../../../src/public/tools/crystal/samples.mjs'
import {strongest} from '../../../../src/public/tools/crystal/phase-match.mjs'
import {powder} from '../../../../src/public/tools/crystal/powder.mjs'
import masses from './masses.json' with {type:'json'}

export function decoded({atom,lattice,coords,base}){
  if(base){
    const model=cell(base,atom.map((z,i)=>({s:symbols[z-1],p:coords.slice(i*3,i*3+3)})))
    if(model.atoms.length!==atom.length)throw Error('sites')
    return model
  }
  const params=lattice.map((x,i)=>i<3?x*Math.cbrt(atom.length):x*180/Math.PI)
  const sites=atom.map((z,i)=>[symbols[z-1],...coords.slice(3*i,3*i+3)])
  return build({params,sites})
}
export function build({params,sites}){
  const model=cell(basis(params),sites.map(([s,...p])=>({s,p})))
  if(model.atoms.length!==sites.length||model.atoms.some(a=>!a.s))throw Error('sites')
  return model
}
const references={Fe:'体心立方 Fe',Cu:'面心立方 Cu',C:'ダイヤモンド C',Si:'ダイヤモンド型 Si',ZnS:'閃亜鉛鉱型 ZnS',NaCl:'岩塩 NaCl',TiO2:'ルチル型 TiO₂',Fe3GeTe2:'層状三元系 Fe₃GeTe₂'}
export function reference(formula){
  const row=samples.find(t=>t[0]===references[formula])
  if(!row)return null
  const [name,n,[a,c],sites]=row
  const params=[a,a,c??a,90,90,n===194?120:90]
  return cell(basis(params),sites.map(([s,...p])=>({s,p})),standard.find(t=>t.n===n).ops,name)
}
export function formula({atoms}){
  const counts=new Map()
  for(const {s,occ=1} of atoms)counts.set(s,(counts.get(s)??0)+occ)
  return Array.from(counts,([s,n])=>s+(n===1?'':Number(n.toFixed(8)))).join('')
}
export const subscript=s=>s.includes('.')?s:s.replace(/\d/g,n=>'₀₁₂₃₄₅₆₇₈₉'[n])

// Reciprocal lengths bound the fractional components of any vector shorter
// than the shortest basis vector, including images in oblique cells.
export function metrics({base,atoms}){
  const volume=Math.abs(det(base)),v=volume/atoms.reduce((sum,a)=>sum+(a.occ??1),0)
  let distance=Math.min(...base.map(norm))
  const limits=reciprocal(base).map(u=>Math.ceil(norm(u)*distance+0.5))
  if(!Number.isFinite(v)||v<1||v>250||Math.max(...limits)>6)throw Error('geometry')
  for(let i=0;i<atoms.length;i++)for(let j=0;j<=i;j++){
    const [x,y,z]=atoms[i].p.map((t,k)=>t-atoms[j].p[k]).map(t=>t-Math.round(t))
    const [a,b,c]=limits
    for(let l=-a;l<=a;l++)for(let m=-b;m<=b;m++)for(let n=-c;n<=c;n++){
      if(i===j&&!l&&!m&&!n)continue
      distance=Math.min(distance,norm(cart(base,[x+l,y+m,z+n])))
    }
  }
  const mass=atoms.reduce((s,a)=>s+(a.occ??1)*masses[symbols.indexOf(a.s)],0)
  return {density:mass*1.6605390666/volume,distance,v}
}
export function diffraction(model){
  const pattern=powder(model,{wave:1.54056,width:.15,low:10,high:90})
  const {curve,step}=pattern
  const {angle:max,d}=strongest(pattern)
  const points=Array.from(curve,(y,i)=>(i*step*10).toFixed(1)+','+(100-y).toFixed(2)).join(' ')
  return {points,max,d,pattern}
}
export function candidate(frames,seed){
  const model=decoded(frames.at(-1))
  model.credit=(frames[0].base?'Chemeleon-DNG CSP Alex-MP-20 steps '+frames.at(-1).step:'Chemeleon2 MP-20 v1 DDIM50')+' seed '+seed+' | unrelaxed'
  const {group,assignment,units}=frames.at(-1)
  if(group)model.credit+=' | symmetry constrained SG '+group
  if(assignment)model.credit+=' | '+assignment+' sites'+(units?' | Z='+units:'')
  return {model,seed,frames,stats:metrics(model),group,assignment,units}
}
