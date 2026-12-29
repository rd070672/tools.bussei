import {analyze,diff,parse} from '../trajectory.mjs'

export const materials={
 Al:{label:'Al · FCC',model:'Al_mm.eam.fs',hot:1850,cold:550,cut:3.45,target:'FCC',count:384},
 Fe:{label:'Fe · BCC',model:'Fe_mm.eam.fs',hot:3300,cold:900,cut:3.45,target:'BCC',count:400},
 Si:{label:'Si · 四面体',model:'Si.sw',hot:3200,cold:1100,cut:2.85,target:'Si₄',count:360}
}
export const folder='/tools/structure-samples/'
// Public links use zero-based frame numbers and one-based atom IDs.
// Missing parameters must not turn into a selection of frame zero.
export function selectionFromQuery(query,frames,defaultFrame,defaultCenter){
 const number=name=>/^\d+$/.test(query.get(name))?Number(query.get(name)):NaN
 const frame=number('frame'),center=number('atom')-1
 const t=frames[frame]?frame:defaultFrame
 return {t,center:frames[t].atoms[center]?center:defaultCenter,pair:query.get('pair')==='1'}
}
export function decode(text,key){
 const rows=parse(text)
 if(rows.length!==61||rows.some((f,t)=>f.step!==400*t||!f.L||f.atoms.length!==materials[key].count||
    f.atoms.some((a,i)=>a.el!==key||a.key!==i+1)))throw Error('MD 軌跡の元素・原子番号・ステップが一致しません。')
 for(const f of rows)f.time=f.step*.001 // metal units, 1 fs integration step
 return rows
}

export function tetrahedral(vectors){
 if(vectors.length!==4)return null
 let sum=0
 for(let i=0;i<4;i++)for(let j=0;j<i;j++){
  const a=vectors[i],b=vectors[j]
  const cos=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/(Math.hypot(...a)*Math.hypot(...b))
  sum+=(cos+1/3)**2
 }
 return 1-3*sum/8
}
export function inspectFrame({atoms,L},key,cut,threshold){
 const {labels,coord,adj}=analyze(atoms,L,cut)
 const q=key==='Si'?atoms.map(({r},i)=>{
  const order=tetrahedral(Array.from(adj[i],j=>diff(atoms[j].r,r,L)))
  labels[i]=order!==null&&order>=threshold?'Si₄':'Other'
  return order
 }):null
 const count=labels.filter(l=>l===materials[key].target).length
 return {labels,coord,q,count,mean:coord.reduce((a,b)=>a+b,0)/atoms.length}
}
export function shell({atoms,L},center,cut){
 return atoms.map((a,i)=>{
  const v=diff(a.r,atoms[center].r,L)
  return {id:a.key,i,v,d:Math.hypot(...v)}
 }).filter(a=>a.i!==center&&a.d<cut).sort((a,b)=>a.d-b.d)
}
