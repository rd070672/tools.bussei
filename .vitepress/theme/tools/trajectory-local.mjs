import {cellAt,diff} from './trajectory.mjs'
import {dot} from './polytope.mjs'

// Franzblau shortest-path rings. For every pair of vertices, the shorter
// path on the ring has to be a shortest path in the whole neighbor graph.
export function rings(atoms,L,adj,max=8,alternating=false){
 if(!Number.isInteger(max)||max<3||max>12)throw Error('最大員数は3〜12の整数で指定してください。')
 const n=atoms.length,edges=adj.map((ids,i)=>Array.from(ids).filter(j=>{
  if(!alternating)return true
  const a=atoms[i].el,b=atoms[j].el
  return a==='Te'?(b==='Sb'||b==='Ge'):b==='Te'&&(a==='Sb'||a==='Ge')
 }))
 const queue=new Int32Array(n)
 let work=0
 function guard(cost){
  work+=cost
  if(work>18000000)throw Error('探索量が多すぎます。最大員数または近接距離を下げてください。')
 }
 const distances=edges.map((_,i)=>{
  const d=new Uint8Array(n).fill(255)
  queue[0]=i;d[i]=0
  let tail=1
  for(let j=0;j<tail;j++){
   const u=queue[j]
   if(d[u]>=Math.floor(max/2))break
   guard(edges[u].length)
   for(const k of edges[u])if(d[k]===255){d[k]=d[u]+1;queue[tail++]=k}
  }
  return d
 })
 const groups=Array.from({length:max+1},()=>[])
 // Exclude winding loops which close only through a periodic translation.
 function closed(path){
  if(!L)return true
  const net=[0,0,0]
  for(let i=0;i<path.length;i++){
   const r=diff(atoms[path[(i+1)%path.length]].r,atoms[path[i]].r,L)
   for(let k=0;k<3;k++)net[k]+=r[k]
  }
  return net.every((x,k)=>Math.abs(x)<1e-6*L[k])
 }
 const path=[]
 let total=0
 function visit(size){
  const pos=path.length,head=path[0],links=edges[path[pos-1]]
  guard(links.length)
  next:for(const v of links){
   // Unique origin and direction. The distance checks exclude repeated vertices.
   if(v<=head||(pos===size-1&&v<=path[1]))continue
   for(let k=0;k<pos;k++){
    if(distances[v][path[k]]!==Math.min(pos-k,size-pos+k))continue next
   }
   path.push(v)
   if(pos+1<size)visit(size)
   else if(closed(path)){
    if(++total>50000)throw Error('リングが5万個を超えました。近接距離を下げてください。')
    groups[size].push(path.slice())
   }
   path.pop()
  }
 }
 for(let size=3;size<=max;size++)for(let i=0;i<n;i++){
  if(edges[i].length<2)continue
  path.push(i);visit(size);path.pop()
 }
 return groups
}

export function summarizeCells(atoms,L){
 return atoms.map((_,i)=>{
  const c=cellAt(atoms,L,i)
  if(!c)return null
  const counts=Array.from({length:6},(_,k)=>c.counts[k+3]||0)
  return {volume:c.volume,area:c.area,faces:c.faces.length,counts,more:c.faces.length-counts.reduce((s,x)=>s+x,0)}
 })
}

// Assign each current position to its nearest reference site, independent of ID.
export function occupancy(reference,atoms,L){
 const counts=new Uint32Array(reference.length)
 const assigned=atoms.map(({r})=>{
  let best=Infinity,index=-1
  for(let i=0;i<reference.length;i++){
   const d=diff(r,reference[i].r,L),sq=dot(d,d)
   if(sq<best){index=i;best=sq}
  }
  counts[index]++
  return index
 })
 const vacancies=[],extra=counts.reduce((s,v,i)=>{
  if(!v)vacancies.push(i)
  return s+Math.max(0,v-1)
 },0)
 return {assigned,counts,extra,vacancies}
}

export function coordinationDefects(coord,reference){
 return coord.map((v,i)=>v<reference[i]?'不足':v>reference[i]?'過剰':'一致')
}
export function categories(keys,palette){
 const legend=Object.entries(palette).map(([name,color])=>({name,color,count:keys.reduce((n,k)=>n+Number(k===name),0)}))
 return {legend,paint:keys.map(k=>palette[k])}
}
export function ringView(groups,atoms,size,index,only,focus){
 const all=groups[size]||[]
 const selected=only?all.filter(path=>path.includes(index)):all
 const paths=focus&&selected[focus-1]?[selected[focus-1]]:selected
 const counts=atoms.map(()=>0)
 for(const path of paths)for(const i of path)counts[i]++
 const highlighted=counts.map(n=>n>0)
 const map=categories(highlighted.map(hit=>hit?size+'員環':'対象外'),{[size+'員環']:'#35dfc2',対象外:'#8293b3'})
 return {paths,selected,counts,...map}
}
