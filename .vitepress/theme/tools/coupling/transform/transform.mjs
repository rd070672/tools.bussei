import {mechanics,h} from './elastic.mjs'
import {issue} from './settings.mjs'

export function seeds(p){
 const {n,length:L,shape,radius:R}=p,N=n*n
 let rng=p.seed
 const random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296)
 const a=new Float64Array(N),b=a.slice(),dx=L/n
 const d=Math.sqrt(2*p.kappa/p.barrier)
 const centers=shape==='single'?[[.5,.5]]:shape==='multi'?Array.from({length:p.count},()=>[random(),random()]):[[.25,.5],[.75,.5]]
 const profile=r=>1/(1+Math.exp(2*(r-R)/d))
 const wrap=x=>x-Math.round(x)
 for(let k=0;k<N;k++){
   const x=(k%n+.5)/n,y=(Math.floor(k/n)+.5)/n
   if(shape==='twin'){
     const r=wrap(x+y)/Math.SQRT2*L
     const t=profile(Math.abs(r))
     a[k]=t/(1+Math.exp(2*r/d));b[k]=t-a[k]
   }else{
     for(let i=0;i<centers.length;i++){
       const c=centers[i],v=profile(L*Math.hypot(wrap(x-c[0]),wrap(y-c[1])))
       const arr=i%2?b:a
       arr[k]=Math.max(arr[k],v)
     }
     const sum=a[k]+b[k]
     if(sum>1){a[k]/=sum;b[k]/=sum}
   }
 }
 return {a,b}
}
const turnStep=p=>Math.max(1,Math.min(p.steps-1,Math.round(p.steps*p.turn/100)))
export function loading(p,step){
 const t=step/p.steps,k=turnStep(p)
 const v=p.path==='hold'?1:p.path==='ramp'?t:step<=k?step/k:1-(p.path==='reverse'?2:1)*(step-k)/(p.steps-k)
 return {load:p.bc==='relaxed'?0:p.load*v,temp:p.temperature+p.delta*t}
}

// Energy density in MJ/m³ = MPa. κ in pJ/m divided by dx² in nm²
// is numerically in MJ/m³. The same edge sum defines energy and gradient.
export function evaluate(p,a,b,out,temp,detail=false){
 const n=p.n,N=n*n,C=p.kappa*(n/p.length)**2,W=p.barrier,P=p.penalty,D=p.entropy*(temp-p.reference)
 const make=()=>new Float64Array(N)
 const fa=make(),fb=make(),maps=detail?Object.fromEntries(['variant','fraction','chem','gradient','drive','chemical','boundary','modulus','stress','bias'].map(k=>[k,make()])):null
 let phaseA=0,phaseB=0,chemical=0,gradient=0,peak=0,hot=0,rate=0,fast=0,elastic=0,avgA=0,avgB=0
 for(let k=0;k<N;k++){
   const l=k%n===0?k+n-1:k-1,r=k%n===n-1?k-n+1:k+1,t=(k+N-n)%N,v=(k+n)%N
   const x=a[k],y=b[k],u=h(x),w=h(y),dx=6*x*(1-x),dy=6*y*(1-y)
   const chem=W*((x*(1-x))**2+(y*(1-y))**2)+P*x*x*y*y+D*(u+w)
   const grad=.25*C*((x-a[r])**2+(x-a[v])**2+(y-b[r])**2+(y-b[v])**2+(x-a[l])**2+(x-a[t])**2+(y-b[l])**2+(y-b[t])**2)
   const ca=-2*x*(W*(1-x)*(1-2*x)+P*y*y)-D*dx
   const cb=-2*y*(W*(1-y)*(1-2*y)+P*x*x)-D*dy
   const ga=C*(a[l]+a[r]+a[t]+a[v]-4*x)
   const gb=C*(b[l]+b[r]+b[t]+b[v]-4*y)
   fa[k]=ca+ga+dx*(out.workA[k]+out.contrast[k])
   fb[k]=cb+gb+dy*(out.workB[k]+out.contrast[k])
   if(detail){
     maps.variant[k]=u-w;maps.fraction[k]=u+w
     maps.chem[k]=chem;maps.gradient[k]=grad;maps.drive[k]=fa[k]
     maps.chemical[k]=ca;maps.boundary[k]=ga;maps.modulus[k]=dx*out.contrast[k]
     maps.stress[k]=dx*out.workA[k];maps.bias[k]=out.workA[k]-out.workB[k]
   }
   phaseA+=u;phaseB+=w;chemical+=chem;gradient+=grad;elastic+=out.energy[k]
   avgA+=u*out.sx[k];avgB+=w*out.sx[k]
   if(out.vm[k]>peak){peak=out.vm[k];hot=k}
   const force=Math.max(Math.abs(fa[k]),Math.abs(fb[k]))
   if(force>rate){rate=force;fast=k}
 }
 const stats={phaseA:phaseA/N,phaseB:phaseB/N,phase:(phaseA+phaseB)/N,
   chemical:chemical/N,gradient:gradient/N,elastic:elastic/N,total:(chemical+gradient+elastic)/N,peak,hot,fast,
   avgA:phaseA>1e-10?avgA/phaseA:0,avgB:phaseB>1e-10?avgB/phaseB:0}
 return {stats,fa,fb,maps}
}
function project(x,y){
 x=Math.max(0,x);y=Math.max(0,y)
 if(x+y>1){x=Math.min(1,Math.max(0,(1+x-y)/2));y=1-x}
 return [x,y]
}
export function increment(p,a,b,field,dt){
 const x=new Float64Array(a.length),y=x.slice(),f=p.mobility*dt
 let gain=0,max=0
 for(let i=0;i<a.length;i++){
   const u=field.fa[i],v=field.fb[i]
   ;[x[i],y[i]]=project(a[i]+u*f,b[i]+v*f)
   gain+=u*(x[i]-a[i])+v*(y[i]-b[i])
   max=Math.max(max,Math.abs(x[i]-a[i]),Math.abs(y[i]-b[i]))
 }
 return {x,y,max,gain:gain/a.length}
}
export const stride=p=>Math.max(1,Math.ceil(p.steps/Math.floor(2000000/(p.n*p.n))))
// Never drop the load reversal when spatial output is subsampled.
export function savedSteps(p){
 const every=stride(p),turn=['unload','reverse'].includes(p.path)?turnStep(p):-1
 const steps=[]
 for(let i=0;i<=p.steps;i++)if(i%every===0||i===turn||i===p.steps)steps.push(i)
 return steps
}
export function* simulation(p){
 if(issue(p))throw Error('input')
 const fem=mechanics(p)
 let {a,b}=seeds(p),mech,pf,prev,work=0,thermal=0,loss=0,origin=0,previousLoad=NaN
 const save=new Set(savedSteps(p)),limit=.42/(p.mobility*(p.barrier+4*p.kappa*(p.n/p.length)**2))
 for(let step=0;step<=p.steps;step++){
   const {load,temp}=loading(p,step)
   let iterations=0,sub=0,backs=0,change=0
   if(load!==previousLoad){
     mech=fem.solve(a,b,load,mech?.u)
     iterations+=mech.stats.it
     previousLoad=load
   }
   pf=evaluate(p,a,b,mech.out,temp)
   if(step===0)origin=pf.stats.total
   else{
     // First change the imposed displacement and temperature with the phase
     // held fixed (linear elastic work is then exact), then relax the PF.
     work+=pf.stats.elastic-prev.elastic
     thermal+=prev.phase*p.entropy*(temp-prev.temp)
     const start=pf.stats.total
     let remaining=p.dt
     while(remaining>p.dt*1e-10){
       if(++sub>2048)throw Error('step')
       let dt=Math.min(remaining,limit)
       for(;;){
         if(dt<1e-12)throw Error('step')
         const trial=increment(p,a,b,pf,dt)
         if(trial.max<=.12){
           const next=fem.solve(trial.x,trial.y,load,mech.u)
           iterations+=next.stats.it
           const candidate=evaluate(p,trial.x,trial.y,next.out,temp)
           if(candidate.stats.total<=pf.stats.total-.01*trial.gain+1e-11){
             a=trial.x;b=trial.y;mech=next;pf=candidate
             remaining-=dt;change=Math.max(change,trial.max)
             break
           }
         }
         backs++;dt*=.5
       }
     }
     loss+=start-pf.stats.total
   }
   const stats={step,time:step*p.dt,load,temp,...mech.stats,...pf.stats,iterations,sub,backs,change,work,thermal,loss,
      balance:pf.stats.total-origin-work-thermal+loss}
   prev=stats
   if(save.has(step))yield {stats,a:Float32Array.from(a),b:Float32Array.from(b),u:Float32Array.from(mech.u)}
 }
}
export function localHistory(p){
 const fem=mechanics(p)
 return (row,i)=>fem.solve(row.a,row.b,row.stats.load,row.u,true,i)
}
export function inspect(p){
 const fem=mechanics(p)
 return ({a,b,u,stats})=>{
   const out=fem.solve(a,b,stats.load,u,true)
   const {maps,fb}=evaluate(p,a,b,out,stats.temp,true)
   return {...out,...maps,a,b,driveB:fb}
 }
}
