import {cross,det,dot,norm,scale,sub} from './polytope.mjs'
import {diff} from './trajectory.mjs'

const axes=[0,1,2]
const unit=v=>scale(v,1/norm(v))
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
export function shell(atoms,L,i,ids){
 return Array.from(ids,j=>diff(atoms[j].r,atoms[i].r,L))
}
// Spherical harmonic addition theorem. Include diagonal terms and both pair orders.
export function order(vectors){
 const n=vectors.length
 if(!n)return [null,null]
 const u=vectors.map(unit)
 let a=n,b=n
 for(let i=0;i<n;i++)for(let j=0;j<i;j++){
  const x=dot(u[i],u[j])**2
  a+=(35*x*x-30*x+3)/4
  b+=(((231*x-315)*x+105)*x-5)/8
 }
 return [a,b].map(s=>Math.sqrt(Math.max(0,s))/n)
}
const transpose=A=>axes.map(i=>A.map(row=>row[i]))
const apply=(A,x)=>A.map(r=>dot(r,x))
const product=(A,B)=>A.map(r=>apply(transpose(B),r))
// The element filter applies only to the central atoms. Keep the same
// coordination threshold for the current distributions and the time series.
export function summarizeOrder(atoms,adj,orders,element=''){
 const hist=Array.from({length:40},(_,i)=>[(i+.5)/40,0,0])
 let count=0,q4=0,q6=0
 for(let i=0;i<atoms.length;i++){
  if(adj[i].size<3||element&&atoms[i].el!==element)continue
  const [a,b]=orders[i]
  q4+=a;q6+=b;count++
  hist[Math.min(39,Math.floor(a*40))][1]++
  hist[Math.min(39,Math.floor(b*40))][2]++
 }
 return {hist,count,mean:count?[q4/count,q6/count]:[null,null]}
}
function second(a,b){
 return axes.map(i=>axes.map(j=>a.reduce((s,r,k)=>s+r[i]*b[k][j],0)))
}
export function strain(before,after,dim=3){
 if(before.length<dim)return null
 const M=second(before,before)
 if(dim===2)M[2][2]=1
 const d=det(M)
 if(!(d>1e-10*M[0][0]*M[1][1]*M[2][2]))return null
 const inv=axes.map(k=>scale(cross(M[(k+1)%3],M[(k+2)%3]),1/d))
 const F=product(second(after,before),inv)
 if(dim===2)F[2][2]=1
 const E=product(transpose(F),F).map((row,i)=>row.map((x,j)=>(x-Number(i===j))/2))
 const hydro=mean(E.slice(0,dim).map((row,i)=>row[i]))
 const shear=Math.sqrt(E.slice(0,dim).reduce((s,row,i)=>s+row.slice(0,dim).reduce((t,x,j)=>t+(x-(i===j?hydro:0))**2,0),0)/2)
 const d2=before.reduce((s,v,k)=>s+norm(sub(apply(F,v),after[k]))**2,0)
 return {d2,shear,hydro,E}
}
export function diffusion(points,start,end,dim=3){
 if(![start,end].every(Number.isInteger)||start<0||end>=points.length||end-start<2)return null
 const rows=points.slice(start,end+1)
 if(!rows.every(([x,y],i)=>Number.isFinite(x+y)&&(!i||x>rows[i-1][0])))return null
 const x0=mean(rows.map(p=>p[0])),y0=mean(rows.map(p=>p[1]))
 let xx=0,xy=0,yy=0
 for(const [x,y] of rows){xx+=(x-x0)**2;xy+=(x-x0)*(y-y0);yy+=(y-y0)**2}
 const slope=xy/xx
 const scale=1e-8/(2*dim)
 const rss=rows.reduce((sum,[x,y])=>sum+(y-y0-slope*(x-x0))**2,0)
 return {slope,D:slope>=0?slope*scale:null,seD:slope>=0?scale*Math.sqrt(rss/(rows.length-2)/xx):null,r2:yy?xy**2/(xx*yy):null,line:rows.map(([x])=>[x,y0+slope*(x-x0)])}
}
// Equal-weight Debye sum. Bin distances at 0.005 Å to bound work for large inputs.
// A finite cluster uses all pairs. In a periodic cell integrate g(r)-1 with a Lorch window.
export function structureFactor(atoms,L){
 const n=atoms.length,dr=.005,max=L?Math.min(...L)/2:Infinity
 const bins=new Map()
 for(let i=0;i<n;i++)for(let j=0;j<i;j++){
  const r=norm(diff(atoms[i].r,atoms[j].r,L))
  if(r<max){const k=Math.floor(r/dr);bins.set(k,(bins.get(k)||0)+2/n)}
 }
 const sinc=x=>x?Math.sin(x)/x:1
 if(L){
  const rho=(n-1)/(L[0]*L[1]*L[2])
  if(max/dr>100000)throw Error('セルが大きすぎます。')
  for(let k=0;k<max/dr;k++){
   const r=(k+.5)*dr
   bins.set(k,((bins.get(k)||0)-4*Math.PI*r*r*dr*rho)*sinc(Math.PI*r/max))
  }
 }
 return Array.from({length:161},(_,j)=>{
  const q=j*.075
  let sum=1
  for(const [k,w] of bins)sum+=w*sinc(q*(k+.5)*dr)
  return [q,sum]
 })
}
export function histogram(data){
 const freq=new Map()
 for(const n of data)freq.set(n,(freq.get(n)||0)+1)
 return [...freq].sort((a,b)=>a[0]-b[0])
}
