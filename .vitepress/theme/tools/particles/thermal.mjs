import {grid,shuffle,stats,mean} from './grid.mjs'
import {vector} from './models.mjs'

export function spin(p,rng,s){
 const {N,near,next,coord:z,parity}=grid(p),m=p.model,vec=vector(m),three=m==='heisenberg'
 const a=new Float64Array(N),x=new Float64Array(N),y=new Float64Array(N),weight=new Float64Array(N).fill(1)
 const J=new Float64Array(near.length).fill(p.j)
 if(m==='glass')for(let k=0;k<J.length;k++){
  const i=Math.floor(k/z),j=near[k]
  if(i<j){
   const val=rng()<p.prob?-p.j:p.j
   J[k]=val
   for(let t=j*z;t<j*z+z;t++)if(near[t]===i)J[t]=val
  }
 }
 // Draw quenched disorder before spin initialization, so a change of
 // initial state at fixed seed compares exactly the same specimen.
 if(m==='dilute')for(let i=0;i<N;i++)if(rng()<p.prob)weight[i]=0
 for(let i=0;i<N;i++){
  if(!weight[i])continue
  if(m==='ferri'&&parity[i]<0)weight[i]=p.moment
  const sign=p.init==='alternating'?parity[i]:p.init==='split'?(i%p.n<p.n/2?1:-1):1
  if(!vec||p.init!=='random')a[i]=p.init==='random'?(rng()<.5?1:-1):sign
  else{
   const t=2*Math.PI*rng()
   y[i]=three?2*rng()-1:0
   const r=Math.sqrt(1-y[i]*y[i]);a[i]=r*Math.cos(t);x[i]=r*Math.sin(t)
  }
 }
 if(s){a.set(s.a);x.set(s.x);y.set(s.y)}
 const cluster=new Int32Array(N)
 const dot=(i,j)=>a[i]*a[j]+x[i]*x[j]+y[i]*y[j]
 // Index by central spin and the ordered four neighbours to preserve the sum.
 const fast=p.lattice==='square'&&p.bc==='periodic'&&!next&&['ferro','anti'].includes(m)&&p.method!=='wolff'&&p.schedule==='fixed'
  &&(!s||a.every(v=>Math.abs(v)===1))
 const bath=p.method==='bath',probability=new Float64Array(32)
 if(fast)for(let code=0;code<32;code++){
  let ha=p.field
  for(let k=0;k<4;k++)ha+=p.j*((code>>k)&1?1:-1)
  const d=2*(code&16?1:-1)*ha/p.temp
  probability[code]=bath?1/(1+Math.exp(d)):d<=0?-1:Math.exp(-d)
 }
 // The negative sentinel bypasses the RNG only for downhill/neutral
 // Metropolis trials. Even a rounded probability of one still draws otherwise.
 function fastStep(T){
  if(T!==p.temp)return step(T)
  let moves=0
  for(let q=0;q<N;q++){
   const i=Math.floor(rng()*N),k=i*4
   // Map -1/+1 to bit 0/1, with the central spin in the high bit.
   const index=((a[i]+1)<<3)|((a[near[k]]+1)>>1)|(a[near[k+1]]+1)
    |((a[near[k+2]]+1)<<1)|((a[near[k+3]]+1)<<2)
   const prob=probability[index]
   if(prob<0||rng()<prob){a[i]*=-1;moves++}
  }
  return moves/N
 }
 function wolff(T){
  const prob=-Math.expm1(-2*p.j/T)
  let count=1
  cluster[0]=Math.floor(rng()*N)
  const sign=a[cluster[0]]
  a[cluster[0]]=-sign
  for(let q=0;q<count;q++){
   const offset=cluster[q]*z
   for(let k=offset;k<offset+z;k++){
    const j=near[k]
    if(a[j]===sign&&rng()<prob){a[j]=-sign;cluster[count++]=j}
   }
  }
  return count/N
 }
 function step(T){
  if(p.method==='wolff')return wolff(T)
  let moves=0,trials=0
  for(let q=0;q<N;q++){
   const i=Math.floor(rng()*N)
   if(!weight[i])continue
   trials++
   let ha=p.field*weight[i],hx=0,hy=0
   for(let k=i*z;k<i*z+z;k++){
    const j=near[k]
    if(j<0)continue
    ha+=J[k]*a[j]
    if(vec){hx+=J[k]*x[j];hy+=J[k]*y[j]}
   }
   if(next)for(let k=i*4;k<i*4+4;k++){
    const j=next[k];if(j<0)continue
    ha+=p.j2*a[j];hx+=p.j2*x[j];hy+=p.j2*y[j]
   }
   if(!vec){
    const d=2*a[i]*ha/T
    if(p.method==='bath'?rng()<1/(1+Math.exp(d)):d<=0||rng()<Math.exp(-d)){a[i]*=-1;moves++}
   }else{
    const t=2*Math.PI*rng(),v=three?2*rng()-1:0,r=Math.sqrt(1-v*v)
    const u=r*Math.cos(t),w=r*Math.sin(t)
    const d=ha*(a[i]-u)+hx*(x[i]-w)+hy*(y[i]-v)+p.K*(a[i]**2-u*u)
    if(d<=0||rng()<Math.exp(-d/T)){a[i]=u;x[i]=w;y[i]=v;moves++}
   }
  }
  return moves/(trials||1)
 }
 function observe(){
  let ma=0,mx=0,my=0,l=0,e=0
  for(let i=0;i<N;i++){
   ma+=a[i]*weight[i];mx+=x[i];my+=y[i];l+=a[i]*weight[i]*parity[i]
   e-=p.field*a[i]*weight[i]+p.K*a[i]**2
   for(let k=i*z;k<i*z+z;k++)if(near[k]>i)e-=J[k]*dot(i,near[k])
   if(next)for(let k=i*4;k<i*4+4;k++)if(next[k]>i)e-=p.j2*dot(i,next[k])
  }
  return {M:Math.hypot(ma,mx,my)/N,signed:ma/N,stagger:Math.abs(l)/N,energy:e/N}
 }
 return {step:fast?fastStep:step,observe,snapshot:()=>({data:Float32Array.from(a),...(vec?{x:Float32Array.from(x),y:Float32Array.from(y)}:{})}),save:()=>({a,x,y})}
}

export function alloy(p,rng,s){
 const {N,near,coord:z,next,parity}=grid(p),a=new Uint8Array(N),bias=new Float64Array(N)
 const pairs=[0,p.ab,p.ac,p.ab,0,p.bcost,p.ac,p.bcost,0]
 const nb=Math.round(N*p.b/100),nc=p.model==='ternary'?Math.round(N*p.cc/100):0
 const ids=Array.from({length:N},(_,i)=>i)
 if(p.init==='random')shuffle(ids,rng)
 else ids.sort((i,j)=>p.init==='split'?i%p.n-j%p.n:parity[i]-parity[j])
 for(let i=0;i<nb+nc;i++)a[ids[i]]=i<nb?1:2
 if(s)a.set(s.a)
 for(let i=0;i<N;i++){
  if(p.model==='surface'&&(i%p.n===0||i%p.n===p.n-1)||p.model==='boundary'&&i%p.n===Math.floor(p.n/2))bias[i]=p.seg
 }
 // Both local changes omit their shared bond: a swap leaves its energy invariant.
 function cost(i,b,skip){
  const old=a[i]
  let e=bias[i]*(old-b)
  for(let k=i*z;k<i*z+z;k++){
   const j=near[k];if(j<0||j===skip)continue
   e+=pairs[3*b+a[j]]-pairs[3*old+a[j]]
  }
  if(next)for(let k=4*i;k<4*i+4;k++){
   const j=next[k];if(j<0||j===skip)continue
   e+=p.second*(Number(a[j]!==b)-Number(a[j]!==old))
  }
  return e
 }
 function step(T){
  let count=0
  for(let q=0;q<N;q++){
   const i=Math.floor(rng()*N),u=a[i]
   if(p.ensemble==='semi'){
    const d=cost(i,1-u,-1)-p.chem*(1-2*u)
    if(d<=0||rng()<Math.exp(-d/T)){a[i]=1-u;count++}
   }else{
    const j=p.swap==='global'?Math.floor(rng()*N):near[i*z+Math.floor(rng()*z)]
    if(j<0||a[j]===u)continue
    const d=cost(i,a[j],j)+cost(j,u,i)
    if(d<=0||rng()<Math.exp(-d/T)){a[i]=a[j];a[j]=u;count++}
   }
  }
  return count/N
 }
 // On a periodic binary square lattice each unlike bond has one A end
 // and one B end. Count it once, keeping the original order of energy sums.
 const simple=p.model==='binary'&&p.lattice==='square'&&p.bc==='periodic'&&!next
 function observeBinary(){
  let e=0,b=0,ab=0,l=0
  for(let i=0;i<N;i++){
   const u=a[i]
   b+=u;l+=parity[i]*u
   for(let k=4*i;k<4*i+4;k++){
    const j=near[k]
    if(j>i&&a[j]!==u){ab++;e+=p.ab}
   }
  }
  const ends=4*(N-b)
  return {alpha:b&&ends?1-ab*N/(ends*b):0,order:2*Math.abs(l)/N,energy:e/N,fraction:b/N}
 }
 function observe(){
  let e=0,b=0,ab=0,ends=0,l=0,on=0,total=0
  for(let i=0;i<N;i++){
   if(a[i]===1){b++;l+=parity[i];e-=bias[i]}
   if(bias[i]){total++;on+=Number(a[i]===1)}
   for(let k=i*z;k<i*z+z;k++){
    const j=near[k];if(j<0)continue
    if(!a[i]){ends++;ab+=Number(a[j]===1)}
    if(j>i)e+=pairs[a[i]*3+a[j]]
   }
   if(next)for(let k=4*i;k<4*i+4;k++)if(next[k]>i&&a[i]!==a[next[k]])e+=p.second
  }
  return {alpha:b&&ends?1-ab*N/(ends*b):0,order:2*Math.abs(l)/N,energy:e/N,fraction:b/N,...(total?{local:on/total}:{})}
 }
 return {step,observe:simple?observeBinary:observe,snapshot:()=>({data:a.slice()}),save:()=>({a})}
}

export function summarize(p,rows,N){
 const a=rows.map(r=>p.model==='anti'?r.stagger:r.M??r.alpha),e=rows.map(r=>r.energy),q=stats(a),v=stats(e)
 const metrics=p.mode==='spin'?{M:mean(rows.map(r=>r.M))}:{alpha:q.avg,order:mean(rows.map(r=>r.order)),fraction:mean(rows.map(r=>r.fraction))}
 if(rows[0].local!=null)metrics.local=mean(rows.map(r=>r.local))
 if(p.mode==='spin'){
  metrics.stagger=mean(rows.map(r=>r.stagger))
  metrics.chi=N*q.v/p.temp
  const m2=mean(a.map(x=>x*x))
  if(!vector(p.model)&&m2)metrics.binder=1-mean(a.map(x=>x**4))/(3*m2*m2)
 }
 metrics.energy=v.avg
 if(p.ensemble!=='semi')metrics.cv=N*v.v/p.temp**2
 return {...metrics,accept:mean(rows.map(r=>r.accept)),err:q.se,ess:q.ess,tau:q.tau}
}
