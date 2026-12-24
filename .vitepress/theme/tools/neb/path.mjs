// x,y in Å. Each segment connects two minima at (-1,0) and (1,0).
export const defaults={height:.62,offset:-.16,bend:.65,spring:2,images:8,tol:.001,steps:1600}
const length=v=>Math.hypot(...v)
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const along=(a,b,w)=>a.map((v,i)=>v+b[i]*w)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]
export function field([x,y],{height,offset,bend}){
 const q=1-x*x,d=y-bend*q
 return {energy:height*q*q+offset*(.5+.75*x-.25*x**3)+1.5*d*d,
  force:[4*height*x*q-.75*offset*q-6*bend*x*d,-3*d]}
}
export function saddle(p){
 const x=3*p.offset/(16*p.height)
 return field([x,p.bend*(1-x*x)],p).energy
}
export function arc(points){
 const d=[0]
 for(let i=1;i<points.length;i++)d.push(d[i-1]+length(sub(points[i],points[i-1])))
 return d
}
function uniform(points){
 const d=arc(points)
 let j=1
 return points.map((v,i)=>{
  if(!i||i===points.length-1)return v
  const s=d.at(-1)*i/(points.length-1)
  while(j<d.length-1&&d[j]<s)j++
  return along(points[j-1],sub(points[j],points[j-1]),(s-d[j-1])/(d[j]-d[j-1]))
 })
}
export function tangent(a,b,left,right){
 // Energy-weighted tangent at a local extremum, uphill segment elsewhere.
 const hi=Math.max(Math.abs(left),Math.abs(right)),lo=Math.min(Math.abs(left),Math.abs(right))
 let v=left<0&&right>0?b:left>0&&right<0?a:
  along(a.map(x=>x*(right>left?lo:hi)),b,right>left?hi:lo)
 if(length(v)<1e-12)v=along(a,b,1)
 return v.map(x=>x/length(v))
}
export function solvePath(p,method='ci',keep=true){
 const {height,offset,bend,spring,images,tol,steps}=p
 if(![height,offset,bend,spring,images,tol,steps].every(Number.isFinite)
   ||height<.1||height>2||Math.abs(offset)>height||Math.abs(bend)>1||spring<.2||spring>6
   ||!Number.isInteger(images)||images<5||images>31||tol<1e-5||tol>.1
   ||!Number.isInteger(steps)||steps<1||steps>6000||!['neb','ci','string'].includes(method))throw Error('range')
 let points=Array.from({length:images},(_,i)=>[2*i/(images-1)-1,0])
 const history=[]
 let climb=false
 for(let iter=0;iter<=steps;iter++){
  const states=points.map(v=>field(v,p)),energies=states.map(v=>v.energy)
  const peak=energies.indexOf(Math.max(...energies.slice(1,-1)),1)
  let residual=0
  const forces=points.map((v,i)=>{
   if(!i||i===images-1)return [0,0]
   const a=sub(v,points[i-1]),b=sub(points[i+1],v)
   const u=tangent(a,b,energies[i-1]-energies[i],energies[i+1]-energies[i])
   const f=states[i].force
   const parallel=climb&&i===peak?-2*dot(u,f):(method==='string'?0:spring*(length(b)-length(a)))-dot(u,f)
   const total=along(f,u,parallel)
   residual=Math.max(residual,length(total))
   return total
  })
  if(!Number.isFinite(residual))throw Error('unstable')
  const converged=residual<=tol&&(method!=='ci'||climb)
  const done=converged||iter===steps
  if(done||keep&&iter%10===0)history.push({iter,points,energies,peak,residual,climb})
  if(done){
   const barrier=Math.max(...energies)
   return {method,history,barrier,reverse:barrier-offset,converged,final:history.at(-1)}
  }
  if(method==='ci'&&!climb&&(iter>=60||residual<=tol)){climb=true;continue}
  const dt=Math.min(.032,.065/Math.max(residual,1e-9))
  points=points.map((v,i)=>along(v,forces[i],dt))
  if(method==='string')points=uniform(points)
 }
}
export const kB=8.617333262e-5
// The event topology is given. Compute saddle energies lazily, caching the
// same transition state for both directions so that detailed balance holds.
export function walk(p,temperature,steps,seed){
 if(!Number.isInteger(seed)||!Number.isInteger(steps)||steps<1||steps>500||temperature<250||temperature>1200||!Number.isFinite(temperature))throw Error('range')
 let state=seed>>>0,x=0,time=0
 function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296}
 const cache=new Map(),events=[]
 const energy=i=>i%2?p.offset:0
 function rate(next){
  const i=Math.min(x,next)
  if(!cache.has(i)){
   const segment={...p,offset:energy(i+1)-energy(i),height:p.height*(.90+.10*Math.cos(i*1.62))}
   if(segment.height<Math.abs(p.offset)||segment.height<.1)throw Error('range')
   const r=solvePath(segment,'ci',false)
   if(!r.converged)throw Error('convergence')
   cache.set(i,energy(i)+r.barrier)
  }
  const barrier=cache.get(i)-energy(x)
  return {barrier,k:1e13*Math.exp(-barrier/(kB*temperature))}
 }
 for(let i=0;i<steps;i++){
  const left=rate(x-1),right=rate(x+1),total=left.k+right.k
  const sign=random()*total<left.k?-1:1
  const wait=-Math.log(random())/total
  time+=wait
  events.push({from:x,to:x+sign,time,wait,left,right,computed:cache.size})
  x+=sign
 }
 return events
}
export function readProfile(text){
 const rows=text.trim().split(/\r?\n/).filter(s=>s.trim()&&!s.trim().startsWith('#'))
 if(/^\s*s_A(?:\s*,\s*|\s+)energy_eV\s*$/i.test(rows[0]))rows.shift()
 const data=rows.map(s=>s.trim().split(/\s*,\s*|\s+/).map(v=>v===''?NaN:Number(v)))
 if(data.length<3||data.length>5000||data.some((r,i)=>r.length!==2||!r.every(Number.isFinite)||i>0&&r[0]<=data[i-1][0]))throw Error('profile')
 return data.map(([s,e])=>[s,e-data[0][1]])
}
