// Deterministic stream with portable checkpoints.
export function random(seed){
 let a=seed>>>0
 function next(){
  a=(a+0x6D2B79F5)>>>0
  let t=Math.imul(a^(a>>>15),1|a)
  t^=t+Math.imul(t^(t>>>7),61|t)
  return (((t^(t>>>14))>>>0)+.5)/4294967296
 }
 next.state=()=>a
 next.restore=x=>{a=x>>>0}
 next.normal=()=>Math.sqrt(-2*Math.log(next()))*Math.cos(2*Math.PI*next())
 return next
}
export function shuffle(a,rng){
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1)),v=a[i];a[i]=a[j];a[j]=v
 }
 return a
}
const origins=[[0,0,0]]
export const bases={sc:origins,bcc:[[0,0,0],[.5,.5,.5]],fcc:[[0,0,0],[.5,.5,0],[.5,0,.5],[0,.5,.5]]}
export const sites=p=>p.n*p.h*(bases[p.lattice]?p.nz*bases[p.lattice].length:1)
export function grid(p){
 const {n,h,lattice:l}=p,plane=n*h,basis=bases[l]||origins,depth=bases[l]?p.nz:1
 const N=sites(p),coord=l==='honey'?3:l==='tri'||l==='sc'?6:l==='bcc'?8:l==='fcc'?12:4
 const near=new Int32Array(N*coord).fill(-1),parity=new Int8Array(N)
 const next=l==='square'&&(p.mode==='grain'||(p.mode==='spin'?p.j2:p.second)!==0)?new Int32Array(4*N).fill(-1):null
 const cubic=basis.map(([x,y,z])=>{
  const a=[],r2=l==='bcc'?.75:l==='fcc'?.5:1
  for(let k=-1;k<=1;k++)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)basis.forEach(([u,v,w],s)=>{
   if((i+u-x)**2+(j+v-y)**2+(k+w-z)**2===r2)a.push([i,j,k,s])
  })
  return a
 })
 function id(x,y,z=0,b=0){
  if(p.bc==='open'&&(x<0||x>=n||y<0||y>=h||z<0||z>=depth))return -1
  return (x+n)%n+n*((y+h)%h)+plane*(((z+depth)%depth)*basis.length+b)
 }
 for(let i=0;i<N;i++){
  const x=i%n,y=Math.floor(i/n)%h,s=Math.floor(i/plane),b=s%basis.length,z=Math.floor(s/basis.length)
  parity[i]=(l==='bcc'?b:l==='fcc'?basis[b][2]*2:(x+y+z)%2)?-1:1
  let t=i*coord
  if(bases[l]){
   for(const [u,v,w,r] of cubic[b])near[t++]=id(x+u,y+v,z+w,r)
  }else{
   near[t++]=id(x-1,y);near[t++]=id(x+1,y)
   if(l==='honey')near[t++]=id(x,y+parity[i])
   else{
    near[t++]=id(x,y-1);near[t++]=id(x,y+1)
    if(l==='tri'){near[t++]=id(x-1,y+1);near[t++]=id(x+1,y-1)}
    if(next)next.set([id(x-1,y-1),id(x-1,y+1),id(x+1,y-1),id(x+1,y+1)],4*i)
   }
  }
 }
 return {near,next,N,parity,coord}
}
export function mean(a){return a.reduce((s,v)=>s+v,0)/a.length}
export function stats(a){
 const avg=mean(a),v=mean(a.map(x=>(x-avg)**2))
 let tau=1
 if(v>1e-20)for(let lag=1;lag<Math.min(a.length/4,300);lag++){
  let c=0
  for(let i=lag;i<a.length;i++)c+=(a[i]-avg)*(a[i-lag]-avg)
  const rho=c/((a.length-lag)*v)
  if(rho<=0)break
  tau+=2*rho
 }
 return {avg,v,tau,ess:a.length/tau,se:Math.sqrt(v*tau/a.length)}
}
export function histogram(xs,bins=22){
 let a=Infinity,b=-Infinity
 for(const v of xs){a=Math.min(a,v);b=Math.max(b,v)}
 if(!xs.length)return []
 if(a===b)return [[a,xs.length]]
 const d=(b-a)/bins,out=Array.from({length:bins},(_,i)=>[a+(i+.5)*d,0])
 for(const x of xs)out[Math.min(bins-1,Math.floor((x-a)/d))][1]++
 return out
}
