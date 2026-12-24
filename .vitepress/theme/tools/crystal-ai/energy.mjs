import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import {parseFormula} from './formula.mjs'

function counts(model){
  const c=new Map()
  for(const {s,occ=1} of model.atoms){
    if(occ!==1||!symbols.includes(s))throw Error('sites')
    c.set(s,(c.get(s)??0)+1)
  }
  return c
}
export function phaseKey(model){
  const c=counts(model)
  const gcd=(x,y)=>y?gcd(y,x%y):x
  const d=[...c.values()].reduce(gcd)
  return symbols.filter(s=>c.has(s)).map(s=>s+(c.get(s)/d)).join('')
}

export function singlePointSettings(base,mesh,spin,moment){
  if(!Number.isInteger(mesh)||mesh<0||mesh>8||!['auto','on','off'].includes(spin))throw Error('settings')
  const polarized=spin==='auto'?base.spin:spin==='on'
  return {...base,mesh:mesh||base.mesh,spin:polarized,
    moment:polarized?(spin==='auto'?base.moment:moment):0}
}

export function energyResult(result,count){
  const {step,converged,p}=result
  const n=p.structure.sites.length
  if(!converged||!Number.isFinite(step.energy)||!n||count%n!==0)return null
  const atom=step.energy/n
  return {atom,total:atom*count,n,cut:p.cut,mesh:p.mesh,spin:p.spin,initialMoment:p.moment,smear:p.smear,iterations:step.it}
}

export const energyColumns='dft_total_eV_cell,dft_eV_atom,dft_scf_atoms,dft_cut_Ry,dft_k_mesh,dft_spin,dft_smearing_eV,dft_initial_moment_muB'
export function energyFields(r){
  return [r?.total,r?.atom,r?.n,r?.cut,r?.mesh,r?.spin,r?.smear,r?.initialMoment]
}

// Minimize the atomic-fraction weighted energy at the target composition.
// Pure element columns provide a feasible initial basis. Bland's pivot rule
// resolves degeneracy when several polymorphs have the same composition.
export function hullDistance(model,energy,text){
  if(!Number.isFinite(energy)||text.length>32000)throw Error('input')
  const c=counts(model),elements=[...c.keys()]
  const columns=text.trim().split(/\r?\n/).filter(s=>s.trim()).map(line=>{
    const [name,value,extra]=line.trim().split(/[,\s]+/)
    const e=Number(value)
    if(!value||extra!=null||!Number.isFinite(e)||Math.abs(e)>1e7)throw Error('input')
    const {atom}=parseFormula(name)
    const ids=atom.map(z=>symbols[z-1])
    if(ids.some(s=>!c.has(s)))throw Error('element')
    const x=elements.map(s=>ids.filter(t=>t===s).length/ids.length)
    return {x,e,name}
  })
  if(columns.length>500)throw Error('input')
  const basis=elements.map((s,i)=>columns.findIndex(t=>t.x[i]===1))
  if(basis.includes(-1))throw Error('pure')
  const b=elements.map(s=>c.get(s)/model.atoms.length)
  const rows=elements.map((_,i)=>columns.map(t=>t.x[i]))
  const eps=1e-10
  for(let iter=0;iter<2000;iter++){
    const price=basis.map(j=>columns[j].e)
    const enter=columns.findIndex(({e},j)=>!basis.includes(j)&&
      e-price.reduce((sum,u,i)=>sum+u*rows[i][j],0)<-eps)
    if(enter<0){
      const floor=price.reduce((sum,u,i)=>sum+u*b[i],0)
      const mixture=basis.flatMap((j,i)=>b[i]>eps?[{name:columns[j].name,fraction:b[i]}]:[])
      return {floor,mixture,above:Math.max(0,energy-floor)*1000}
    }
    let leave=-1,ratio=Infinity
    for(const [i,row] of rows.entries()){
      if(row[enter]<=eps)continue
      const r=b[i]/row[enter]
      if(r<ratio-eps||(Math.abs(r-ratio)<=eps&&basis[i]<basis[leave])){
        leave=i
        ratio=r
      }
    }
    if(leave<0)break
    const pivot=rows[leave][enter]
    rows[leave]=rows[leave].map(v=>v/pivot)
    b[leave]/=pivot
    for(const [i,row] of rows.entries()){
      if(i===leave)continue
      const factor=row[enter]
      rows[i]=row.map((v,j)=>v-factor*rows[leave][j])
      b[i]-=factor*b[leave]
      if(Math.abs(b[i])<eps)b[i]=0
    }
    basis[leave]=enter
  }
  throw Error('solver')
}
