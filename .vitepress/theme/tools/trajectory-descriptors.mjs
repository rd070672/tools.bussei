import {diff,analyze} from './trajectory.mjs'
import {dot,norm,scale,sub,cross} from './polytope.mjs'
import {shell} from './trajectory-metrics.mjs'

export function averageFrame(rows,t,radius,manual){
 const frame=rows[t]
 if(!radius)return frame
 const lo=Math.max(0,t-radius),hi=Math.min(rows.length-1,t+radius)
 // Integrate minimum-image steps out from the center of the time window.
 const atoms=frame.atoms.map((a,i)=>{
  const sum=a.r.slice()
  let count=1
  for(const sign of [-1,1]){
   const r=a.r.slice()
   for(let j=t+sign;j>=lo&&j<=hi;j+=sign){
    const b=rows[j],d=diff(b.atoms[i].r,rows[j-sign].atoms[i].r,b.unwrapped?null:b.L||manual)
    if(frame.sample&&norm(d)>10)break
    for(let k=0;k<3;k++){r[k]+=d[k];sum[k]+=r[k]}
    count++
   }
  }
  return {...a,r:scale(sum,1/count)}
 })
 return {...frame,atoms}
}
export function angles(atoms,L,adj,a,center,b){
 const bins=Array(90).fill(0)
 let sum=0,count=0
 atoms.forEach(({el},i)=>{
  if(center&&center!==el)return
  const ids=[...adj[i]],v=shell(atoms,L,i,ids).map(x=>scale(x,1/norm(x)))
  for(let j=0;j<v.length;j++)for(let k=0;k<j;k++){
   const x=atoms[ids[j]].el,y=atoms[ids[k]].el
   if(!(((!a||a===x)&&(!b||b===y))||((!a||a===y)&&(!b||b===x))))continue
   const theta=Math.acos(Math.max(-1,Math.min(1,dot(v[j],v[k]))))*180/Math.PI
   bins[Math.min(89,Math.floor(theta/2))]++;sum+=theta;count++
  }
 })
 return {count,mean:count?sum/count:null,rows:bins.map((n,i)=>[i*2+1,n])}
}
// Conventional CSP: choose the N/2 smallest squared sums from all pairs.
export function csp(vectors,n){
 if(n%2||n<2||vectors.length<n)return null
 const shell=vectors.slice().sort((a,b)=>dot(a,a)-dot(b,b)).slice(0,n),p=[]
 for(let i=0;i<n;i++)for(let j=0;j<i;j++)p.push(shell[i].reduce((s,x,k)=>s+(x+shell[j][k])**2,0))
 return p.sort((a,b)=>a-b).slice(0,n/2).reduce((s,x)=>s+x,0)
}
// Supporting planes of a small neighbor shell. Merge coplanar triangles.
export function hullFaces(v){
 if(v.length<4||v.length>24)return []
 const faces=new Map()
 for(let i=0;i<v.length;i++)for(let j=0;j<i;j++)for(let k=0;k<j;k++){
  const normal=cross(sub(v[i],v[j]),sub(v[i],v[k])),len=norm(normal)
  if(len<1e-8)continue
  const n=scale(normal,1/len),h=dot(n,v[i]),d=v.map(x=>dot(n,x)-h)
  if(Math.min(...d)<-1e-7&&Math.max(...d)>1e-7)continue
  const ids=d.flatMap((x,m)=>Math.abs(x)<1e-7?[m]:[])
  if(ids.length===v.length)return []
  const key=ids.join(',')
  if(faces.has(key))continue
  const mid=n.map((_,a)=>ids.reduce((s,b)=>s+v[b][a],0)/ids.length)
  const u=sub(v[ids[0]],mid),w=cross(n,u)
  const angle=m=>Math.atan2(dot(w,sub(v[m],mid)),dot(u,sub(v[m],mid)))
  faces.set(key,ids.sort((a,b)=>angle(a)-angle(b)).map(m=>v[m]))
 }
 return [...faces.values()]
}
export function fieldMap(cloud,atoms,res,kind,species,orders,depth){
 const {xyz,lo,hi}=cloud
 const steps=[res,res,depth?res:1],span=hi.map((x,k)=>x-lo[k])
 const volume=span.reduce((m,x,k)=>m*x/steps[k],1)
 const bins=new Map()
 xyz.forEach((r,i)=>{
  const id=r.map((x,k)=>Math.min(steps[k]-1,Math.floor((x-lo[k])/(span[k]||1)*steps[k])))
  const key=id.join(',')
  const b=bins.get(key)||{id,count:0,sum:0,n:0}
  b.count++
  const v=kind==='組成'?Number(atoms[i].el===species):kind==='原子密度'?1:orders[i][kind==='Q₄'?0:1]
  if(v!=null){b.sum+=v;b.n++}
  bins.set(key,b)
 })
 const data=[...bins.values()].map(b=>({...b,center:b.id.map((x,k)=>lo[k]+(x+.5)*span[k]/steps[k]),
  value:kind==='原子密度'?(volume>0?b.count/volume:null):b.n?b.sum/b.n:null}))
 return {data,max:kind==='原子密度'?Math.max(0,...data.map(d=>d.value)):1,span:span.map((x,k)=>x/steps[k])}
}
export function components(labels,adj,min){
 const seen=new Set(),out=[]
 labels.forEach((label,i)=>{
  if(!label||label==='Other'||label==='Excluded'||seen.has(i))return
  const ids=new Set([i]);seen.add(i)
  for(const j of ids)for(const k of adj[j])if(!seen.has(k)&&labels[k]===label){ids.add(k);seen.add(k)}
  if(ids.size>=min)out.push({label,members:[...ids]})
 })
 return out
}
export function trackClusters(rows,n){
 let next=1,previous=[],owner=Array(n).fill(null)
 return rows.map((groups,t)=>{
  const edges=[],parents=groups.map(()=>[]),children=new Map()
  groups.forEach(({members,label},j)=>{
   const counts=new Map()
   for(const i of members){
    const p=owner[i]
    if(p?.label===label)counts.set(p,(counts.get(p)||0)+1)
   }
   for(const [p,count] of counts){
    parents[j].push(p.id);children.set(p,(children.get(p)||0)+1)
    edges.push({p,count,j})
   }
  })
  const used=new Set(),ids=[]
  for(const {p,j} of edges.sort((a,b)=>b.count-a.count||a.p.id-b.p.id||a.j-b.j)){
   if(!ids[j]&&!used.has(p)){ids[j]=p.id;used.add(p)}
  }
  const events=[],labels=Array(n).fill(0)
  owner=Array(n).fill(null)
  const clusters=groups.map((g,j)=>{
   const id=ids[j]||next++,size=g.members.length,old=previous.find(p=>p.id===id)
   const tags=[]
   if(!parents[j].length)tags.push(t?'生成':'初期')
   if(parents[j].length>1)tags.push('合体')
   if(parents[j].some(pid=>children.get(previous.find(p=>p.id===pid))>1))tags.push('分裂')
   if(old&&old.size!==size)tags.push(old.size<size?'成長':'縮小')
   const row={id,size,label:g.label,parents:parents[j],event:tags.join('・')||'維持'}
   for(const i of g.members){owner[i]=row;labels[i]=id}
   events.push(row)
   return row
  })
  for(const p of previous)if(!children.has(p))events.push({id:p.id,size:0,label:p.label,parents:[p.id],event:'消滅'})
  previous=clusters
  return {events,labels,count:clusters.length,largest:Math.max(0,...clusters.map(x=>x.size))}
 })
}
export function clusterSeries(frames,L,cut,min,teLabels){
 const rows=frames.map(({atoms,L:box},t)=>{
  if(!teLabels){
   const {adj,labels}=analyze(atoms,box||L,cut)
   return components(labels,adj,min)
  }
  const labels=teLabels[t],adj=atoms.map(()=>[])
  for(let i=0;i<atoms.length;i++)if(labels[i]!=='Excluded'&&labels[i]!=='Other')
   for(let j=0;j<i;j++)if(labels[i]===labels[j]&&norm(sub(atoms[i].r,atoms[j].r))<cut){adj[i].push(j);adj[j].push(i)}
  return components(labels,adj,min)
 })
 return trackClusters(rows,frames[0].atoms.length)
}
