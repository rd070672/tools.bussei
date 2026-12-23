import {parse,analyze,commonNeighbors} from '../trajectory.mjs'
import {rings} from '../trajectory-local.mjs'
import {sub,norm,dot,scale} from '../polytope.mjs'

export async function loadGST(){
 const response=await fetch('/tools/gst225.xyz')
 if(!response.ok)throw Error('XYZ')
 const text=(await response.text()).replaceAll('\r\n','\n')
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!=='8f6ad557a70674c98435fe2ebac2d2624b21f6b8afc0c01028735bdb2da42ca5')throw Error('revision')
 return parse(text)
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const mean=rs=>[0,1,2].map(k=>rs.reduce((s,p)=>s+p[k],0)/rs.length)
const sortKey=ids=>ids.slice().sort((a,b)=>a-b).join('-')
const unit=v=>scale(v,1/norm(v))
const count=(sites,el)=>sites.filter(s=>s.label===el).length
export function sites(atoms,tol=.50){
 // Find octahedral cages independently of the central species.
 const te=atoms.flatMap((a,i)=>a.el==='Te'?[i]:[])
 const pairs=[],out=[],r=atoms.map(a=>a.r)
 for(const i of te)for(const j of te)if(i<j){
  const d=dist(r[i],r[j])
  if(d<5.2||d>7.2)continue
  pairs.push({i,j,c:mean([r[i],r[j]]),u:unit(sub(r[i],r[j]))})
 }
 function ok(a,b){
  return Math.abs(dot(a.u,b.u))<=.25&&dist(a.c,b.c)<=2*tol
 }
 for(let a=0;a<pairs.length;a++){
  const A=pairs[a],B=[]
  for(let b=a+1;b<pairs.length;b++){
   const p=pairs[b]
   if(Math.abs(p.c[0]-A.c[0])<=2*tol&&ok(p,A))B.push(p)
  }
  for(const p of B)for(const q of B)if(q.i>p.i&&ok(p,q)){
   const ids=[A.i,A.j,p.i,p.j,q.i,q.j]
   if(new Set(ids).size!==6)continue
   const c=mean([A.c,p.c,q.c])
   if(Math.max(...[A,p,q].map(k=>dist(c,k.c)))>tol)continue
   const ds=ids.map(i=>dist(r[i],c))
   if(Math.min(...ds)<2.55||Math.max(...ds)>3.65)continue
   if(te.some(i=>!ids.includes(i)&&dist(r[i],c)<=Math.max(...ds)))continue
   let d=Infinity,k=-1
   for(let i=0;i<r.length;i++){
    const v=dist(r[i],c)
    if(v<d){d=v;k=i}
   }
   const label=d>=2?'V':d<=1&&atoms[k].el!=='Te'?atoms[k].el:'?'
   if(out.some(s=>dist(s.c,c)<1.2))continue
   out.push({ids,c,k:label==='Ge'||label==='Sb'?k:null,label,d})
  }
 }
 return out
}

export function inspect({atoms,step},t,rc=3.5,tol=.5,teCut=5.2){
  const {adj}=analyze(atoms,null,rc)
  const g=rings(atoms,null,adj,6,true)
  const squares=g[4].filter(ids=>ids.every((i,j)=>{
   const dir=k=>unit(sub(atoms[ids[k%4]].r,atoms[i].r))
   return Math.abs(dot(dir(j+1),dir(j+3)))<=Math.sin(20*Math.PI/180)
  }))

 const row={t,r4:g[4],r6:g[6],squares,keys:new Set(g[4].map(sortKey))}
 row.fcc=commonNeighbors(atoms,null,analyze(atoms,null,teCut).adj,teCut,'Te').flatMap((r,i)=>r.label==='FCC'?[i]:[])
 row.sites=sites(atoms,tol)
 row.table=[t,step,g[4].length,g[6].length,squares.length,row.fcc.length,...['Ge','Sb','V','?'].map(el=>count(row.sites,el))]
 return row
}
export function transitions(data,frames,rc=3.5){
function continuous(ids,lo,hi){
 for(let t=lo+1;t<=hi;t++)if(ids.some(i=>dist(frames[t].atoms[i].r,frames[t-1].atoms[i].r)>10))return false
 return true
}

 const events=[],survivors=[]
 const hex=data.map(r=>new Set(r.r6.map(sortKey)))
 for(let t=1;t<data.length;t++){
  const splitKeys=new Set()
  for(const direction of [1,-1]){
   const before=direction===1?t-1:t,after=direction===1?t:t-1
   for(const six of data[before].r6){
    if(!continuous(six,t-1,t))continue
    for(let j=0;j<3;j++){
     const v=[...six.slice(j),...six.slice(0,j)]
     const a=v.slice(0,4),b=[...v.slice(3),v[0]]
     const keys=[sortKey(a),sortKey(b)]
     if(!keys.every(k=>data[after].keys.has(k)))continue
     // The same six outer edges remain. Exactly one cross-bond is present.
     const sep=(i,t)=>dist(frames[t].atoms[v[i]].r,frames[t].atoms[v[i+3]].r)
     if([1,2].some(i=>sep(i,after)<rc))continue
     if(!(sep(0,before)>=rc&&sep(0,after)<rc))continue
     if(direction===1)keys.forEach(k=>splitKeys.add(k))
     let life=0
     for(let l=after;l>=0&&l<data.length&&keys.every(k=>data[l].keys.has(k))&&continuous(six,Math.min(after,l),Math.max(after,l));l+=direction)life++
     let hexLife=0
     const hk=sortKey(six)
     for(let l=before;l>=0&&l<data.length&&hex[l].has(hk)&&continuous(six,Math.min(before,l),Math.max(before,l));l-=direction)hexLife++
     events.push({t,v,direction,life,hexLife,d1:sep(0,t-1),d2:sep(0,t)})
    }
   }
  }
  if(t+2>=data.length)continue
  for(const ids of data[t].r4){
   const k=sortKey(ids)
   if(data[t-1].keys.has(k)||!continuous(ids,t-1,t+2))continue
   const kept=data[t+1].keys.has(k)&&data[t+2].keys.has(k)
   survivors.push([t,k,Number(splitKeys.has(k)),Number(kept)])
  }
 }
 const long=[1,-1].map(s=>events.filter(e=>e.direction===s&&e.life>=3&&e.hexLife>=3).length)
 const sums=[rc,...long,...[1,-1].map(s=>events.filter(e=>e.direction===s).length),...([0,1].flatMap(s=>{
  const q=survivors.filter(r=>r[2]===s)
  return [q.length,q.filter(r=>r[3]).length]
 }))]

 return {events,survivors,sums}
}
