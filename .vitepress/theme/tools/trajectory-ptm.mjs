// Limited PTM for distance-ordered shells. Require every template edge on
// the measured convex hull, allowing either diagonal on quadrilateral faces.
import {cross,det,dot,norm,scale,sub} from './polytope.mjs'
import {diff} from './trajectory.mjs'
const axes=[0,1,2],signs=[-1,1]
const unit=v=>scale(v,1/norm(v))
const transpose=A=>axes.map(i=>A.map(r=>r[i]))
const mul=(A,B)=>A.map(r=>transpose(B).map(c=>dot(r,c)))
const apply=(A,v)=>A.map(r=>dot(r,v))
function basis(a,b){
 const x=unit(a),z=unit(cross(x,b))
 return [x,cross(z,x),z]
}
function centered(v){
 const center=axes.map(d=>v.reduce((s,r)=>s+r[d],0)/v.length)
 return v.map(r=>sub(r,center))
}
// Orthogonal polar factor of sum y x^T. Reflections are excluded.
function fit(x,y){
 let R=axes.map(i=>axes.map(j=>y.reduce((s,r,k)=>s+r[i]*x[k][j],0)*3/y.length))
 if(det(R)<1e-8)return null
 for(let n=0;n<7;n++){
  const d=det(R)
  R=axes.map(i=>{
   const c=cross(R[(i+1)%3],R[(i+2)%3])
   return R[i].map((v,j)=>(v+c[j]/d)*.5)
  })
 }
 const p=x.map(v=>apply(R,v))
 const a=p.reduce((s,v,k)=>s+dot(v,y[k]),0)/y.reduce((s,v)=>s+dot(v,v),0)
 const rms=Math.sqrt(p.reduce((s,v,k)=>s+norm(sub(v,scale(y[k],a)))**2,0)/x.length)
 return {R,rms}
}
function hull(v){
 const edges=v.map(()=>new Set())
 for(let i=0;i<v.length;i++)for(let j=0;j<i;j++)for(let k=0;k<j;k++){
  const normal=cross(sub(v[i],v[k]),sub(v[j],v[k])),h=dot(normal,v[k])
  if(Math.abs(h)<1e-10)continue
  let ok=true
  for(const p of v)if((dot(normal,p)-h)*Math.sign(h)>1e-7){ok=false;break}
  if(ok)for(const a of [i,j,k])for(const b of [i,j,k])if(a!==b)edges[a].add(b)
 }
 return edges
}
function template(label,v){
 const edge=Math.min(...v.slice(1).map(r=>norm(sub(v[0],r))))
 const pairs=v.flatMap((r,i)=>v.flatMap((s,j)=>i<j&&norm(sub(r,s))<edge*1.001?[[i,j]]:[]))
 const [i,j]=pairs[0],base=basis(v[i],v[j])
 const T={label,v,pairs,base,i,j,center:centered([...v,[0,0,0]])}
 T.sym=match(T,v,hull(v),true)
 return T
}
function match(T,v,edges,sym=false){
 const rotations=[]
 let best=null
 for(let i=0;i<v.length;i++)for(const j of edges[i]){
  if(Math.abs(dot(unit(v[i]),unit(v[j]))-dot(unit(T.v[T.i]),unit(T.v[T.j])))>.34)continue
  const R=mul(transpose(basis(v[i],v[j])),T.base)
  const ids=[],used=new Set()
  for(const x of T.v){
   const p=apply(R,x)
   let min=.38,id=-1
   for(let k=0;k<v.length;k++){
    const r=v[k],d=(p[0]-r[0])**2+(p[1]-r[1])**2+(p[2]-r[2])**2
    if(d<min){id=k;min=d}
   }
   if(id<0||used.has(id))break
   ids.push(id);used.add(id)
  }
  if(ids.length!==v.length||!T.pairs.every(([a,b])=>edges[ids[a]].has(ids[b])))continue
  const result=fit(T.center,centered([...ids.map(k=>v[k]),[0,0,0]]))
  if(!result)continue
  if(sym){if(result.rms<1e-7)rotations.push(result.R)}
  else if(!best||result.rms<best.rms){
   best={...result,label:T.label}
   if(best.rms<1e-7)return best
  }
 }
 return sym?rotations:best
}
const sc=axes.flatMap(i=>signs.map(s=>axes.map(k=>k===i?s:0)))
const fcc=axes.flatMap(i=>signs.flatMap(a=>signs.map(b=>{
 const r=[a,b];r.splice(i,0,0);return unit(r)
})))
const hcp=Array.from({length:12},(_,k)=>{
 const angle=k<6?k*Math.PI/3:Math.PI/6+2*k*Math.PI/3,r=k<6?1:1/Math.sqrt(3)
 return [r*Math.cos(angle),r*Math.sin(angle),k<6?0:Math.sign(k-8.5)*Math.sqrt(2/3)]
})
const bcc=signs.flatMap(a=>signs.flatMap(b=>signs.map(c=>unit([a,b,c])))).concat(sc.map(r=>scale(r,2/Math.sqrt(3))))
const templates=[template('SC',sc),template('FCC',fcc),template('HCP',hcp),template('BCC',bcc)]
// The two alternating HCP layers have shell orientations 60 degrees apart.
const hex=templates.find(t=>t.label==='HCP')
hex.sym.push(...hex.sym.map(R=>mul(R,[[.5,-Math.sqrt(.75),0],[Math.sqrt(.75),.5,0],[0,0,1]])))
export function ptm(vectors,limit=.12,includeSC=true){
 const sorted=vectors.map(v=>({v,d:norm(v)})).sort((a,b)=>a.d-b.d)
 let best={label:'Other',rms:null}
 for(const T of templates){
  if(!includeSC&&T.label==='SC')continue
  const n=T.v.length
  if(sorted.length<n)continue
  const shell=sorted.slice(0,n),factor=T.v.reduce((s,v)=>s+norm(v),0)/shell.reduce((s,p)=>s+p.d,0)
  if(shell.some(({d},k)=>Math.abs(d*factor-norm(T.v[k]))>.43))continue
  const v=shell.map(p=>scale(p.v,factor)),edges=hull(v)
  if(edges.some(e=>e.size<(n===12?4:3)))continue
  const result=match(T,v,edges)
  if(result&&result.rms<=limit&&(best.rms===null||result.rms<best.rms))best=result
 }
 return best
}
function aligned(a,b,cos){
 if(!a.R||a.label!==b.label)return false
 const R=mul(transpose(a.R),b.R)
 return templates.find(t=>t.label===a.label).sym.some(S=>{
  const trace=dot(R[0],S[0])+dot(R[1],S[1])+dot(R[2],S[2])
  return (trace-1)/2>=cos-1e-8
 })
}
export function grains(matches,adj,angle=10,min=3){
 const cos=Math.cos(angle*Math.PI/180),seen=new Set(),ids=matches.map(()=>0),sizes=[]
 matches.forEach((m,i)=>{
  if(!m.R||seen.has(i))return
  const group=new Set([i])
  seen.add(i)
  for(const j of group)for(const k of adj[j])if(!seen.has(k)&&aligned(matches[j],matches[k],cos)){
   group.add(k);seen.add(k)
  }
  if(group.size<min)return
  sizes.push(group.size)
  for(const k of group)ids[k]=sizes.length
 })
 return {ids,sizes}
}
export function identify(atoms,L,adj,limit){
 return atoms.map(({r},i)=>ptm(Array.from(adj[i],j=>diff(atoms[j].r,r,L)),limit))
}
