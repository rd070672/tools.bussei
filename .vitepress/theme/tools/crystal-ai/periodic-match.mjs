import {analyze_cell} from '@spglib/moyo-wasm'
import {symbols,cart,det,norm,reciprocal,dot} from '../../../../src/public/tools/crystal/cell.mjs'

// Structural equality is always relative to a declared cell and site tolerance.
// No radial histogram, space-group number or learned feature decides a match.
export const limits={symprec:.001,length:.05,angle:2,distance:.1}

export function primitiveCell({base,atoms}){
  const numbers=atoms.map(a=>symbols.indexOf(a.s)+1)
  if(!atoms.length||numbers.includes(0)||atoms.some(a=>(a.occ??1)!==1))throw Error('species')
  const cell={lattice:{basis:base.flat()},numbers,positions:atoms.map(a=>a.p)}
  const data=analyze_cell(JSON.stringify(cell),limits.symprec,'Spglib')
  const p=data.prim_std_cell,v=p.lattice.basis
  const axes=[v.slice(0,3),v.slice(3,6),v.slice(6)]
  if(!(det(axes)>0)||!p.positions.length||p.positions.length!==p.numbers.length)throw Error('primitive')
  return {base:axes,nums:p.numbers,pos:p.positions}
}

const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,dot(a,b)/(norm(a)*norm(b)))))*180/Math.PI
function vectors(base,dual,length){
  const max=length*(1+limits.length)
  const [a,b,c]=dual.map(v=>Math.ceil(norm(v)*max))
  if((2*a+1)*(2*b+1)*(2*c+1)>200000)throw Error('basis')
  const out=[]
  for(let i=-a;i<=a;i++)for(let j=-b;j<=b;j++)for(let k=-c;k<=c;k++){
    const h=[i,j,k],v=cart(base,h),r=norm(v)
    if(r<=max&&length<=r*(1+limits.length))out.push({h,v})
  }
  return out
}
function near(base,dual,delta){
  // Bounds from the dual cell include every image inside the distance sphere,
  // even when the fractional nearest image is not the Cartesian nearest one.
  const [a,b,c]=dual.map(v=>norm(v)*limits.distance)
  const [x,y,z]=delta
  for(let i=Math.ceil(x-a);i<=x+a;i++)for(let j=Math.ceil(y-b);j<=y+b;j++)
    for(let k=Math.ceil(z-c);k<=z+c;k++)
      if(norm(cart(base,[x-i,y-j,z-k]))<=limits.distance)return true
  return false
}
export function bijective(edges){
  const owner=Array(edges.length).fill(-1)
  function place(i,seen){
    for(const j of edges[i]){
      if(seen.has(j))continue
      seen.add(j)
      if(owner[j]===-1||place(owner[j],seen)){owner[j]=i;return true}
    }
    return false
  }
  return edges.every((_,i)=>place(i,new Set()))
}
function sites(a,b,transform,dual){
  // Map A fractional positions into B. Try each possible origin for a site
  // of the least frequent element, then require a perfect bipartite matching.
  const pos=a.pos.map(p=>cart(transform,p))
  const allowed=a.nums.map(z=>b.nums.flatMap((t,i)=>z===t?[i]:[]))
  const anchor=allowed.reduce((best,v,i)=>v.length<allowed[best].length?i:best,0)
  for(const target of allowed[anchor]){
    const shift=b.pos[target].map((x,j)=>x-pos[anchor][j])
    const edges=[]
    for(let i=0;i<pos.length;i++){
      const row=allowed[i].filter(t=>near(b.base,dual,pos[i].map((x,j)=>x+shift[j]-b.pos[t][j])))
      if(!row.length)break
      edges.push(row)
    }
    if(edges.length===pos.length&&bijective(edges))return true
  }
  return false
}
export function equivalent(a,b){
  if(a.nums.slice().sort().join()!==b.nums.slice().sort().join())return false
  const dual=reciprocal(b.base)
  const [u,v,w]=a.base.map(axis=>vectors(b.base,dual,norm(axis)))
  const compatible=(x,y,i,j)=>Math.abs(angle(x.v,y.v)-angle(a.base[i],a.base[j]))<=limits.angle
  for(const x of u)for(const y of v){
    if(!compatible(x,y,0,1))continue
    for(const z of w){
      const m=[x.h,y.h,z.h]
      if(det(m)!==1||!compatible(y,z,1,2)||!compatible(x,z,0,2))continue
      if(sites(a,b,m,dual))return true
    }
  }
  return false
}
