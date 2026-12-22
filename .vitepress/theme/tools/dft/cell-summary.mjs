import {cart,det,dot,norm,parameters,primitive,reciprocal} from '../../../../src/public/tools/crystal/cell.mjs'
import {displayBasis} from './geometry.mjs'

// Display only. Never use the approximate symmetry here to reduce SCF k points.
const tolerance=1e-5
const orderByTrace=[2,3,4,6,1]
// Rotation counts (2-, 3-, 4-, 6-fold) after pairing inversion-related matrices.
const systems={
  '0,0,0,0':'triclinic','1,0,0,0':'monoclinic','3,0,0,0':'orthorhombic',
  '1,0,2,0':'tetragonal','5,0,2,0':'tetragonal',
  '0,2,0,0':'trigonal','3,2,0,0':'trigonal',
  '1,2,0,2':'hexagonal','7,2,0,2':'hexagonal',
  '3,8,0,0':'cubic','9,8,6,0':'cubic'
}

function mapsSites(matrix,atoms){
  const moved=atoms.map(({p})=>cart(matrix,p))
  // A rotation may require a translation, e.g. exchange of diamond sublattices.
  return atoms.some(target=>{
    if(target.s!==atoms[0].s)return false
    const shift=target.p.map((v,i)=>v-moved[0][i])
    return moved.every((v,i)=>atoms.some(b=>b.s===atoms[i].s&&v.every((x,k)=>{
      const d=x+shift[k]-b.p[k]
      return Math.abs(d-Math.round(d))<tolerance
    })))
  })
}

export function crystalSystem(base,sites){
  if(!sites.length||sites.length>24)return null
  // Reduce translations on a private copy, even when a supercell is retained for DFT.
  let cell,dual
  try{
    cell=primitive({base,atoms:sites.map(([s,p])=>({s,p}))})
    dual=reciprocal(cell.base)
  }catch{return null}
  const axes=cell.base,lengths=axes.map(norm)
  const candidates=[]
  for(const length of lengths){
    // |fractional coordinate i| <= |v| |reciprocal axis i|.
    const [a,b,c]=dual.map(u=>Math.floor(norm(u)*length*(1+tolerance)))
    if((2*a+1)*(2*b+1)*(2*c+1)>30000)return null
    const list=[]
    for(let i=-a;i<=a;i++)for(let j=-b;j<=b;j++)for(let k=-c;k<=c;k++){
      const index=[i,j,k],v=cart(axes,index)
      if(Math.abs(norm(v)-length)<length*tolerance)list.push({index,v})
    }
    candidates.push(list)
  }
  const match=(a,b,i,j)=>Math.abs(dot(a.v,b.v)-dot(axes[i],axes[j]))<tolerance*lengths[i]*lengths[j]
  const rotations=new Map()
  for(const a of candidates[0])for(const b of candidates[1]){
    if(!match(a,b,0,1))continue
    for(const c of candidates[2]){
      if(!match(a,c,0,2)||!match(b,c,1,2))continue
      const matrix=[a.index,b.index,c.index],sign=det(matrix)
      if(Math.abs(sign)!==1||!mapsSites(matrix,cell.atoms))continue
      const id=matrix.flat().map(x=>sign*x).join(',')
      rotations.set(id,orderByTrace[1+sign*(a.index[0]+b.index[1]+c.index[2])])
    }
  }
  const orders=[...rotations.values()]
  if(orders.includes(undefined)||!orders.includes(1))return null
  return systems[[2,3,4,6].map(n=>orders.filter(x=>x===n).length).join(',')]??null
}

export function cellSummary(p,primitiveView=false){
  const {axes,c,alternate}=displayBasis(p,primitiveView)
  const base=axes.map(v=>v.map(x=>x*p.a))
  const values=parameters(base)
  return {lengths:values.slice(0,3),angles:values.slice(3),volume:Math.abs(det(base)),
    alternate,atoms:c.sites.length,count:c.sites.length*(primitiveView?1:c.type==='rhombo'?3:c.type==='fcc'?4:c.type==='bcc'?2:1)}
}
export function inputSystem(p){
  const {c}=displayBasis(p,true)
  if(c.type==='rhombo')return 'trigonal'
  if(c.type==='hex')return 'hexagonal'
  if(c.type!=='custom')return 'cubic'
  return crystalSystem(c.A,c.sites)
}
