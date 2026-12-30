import {system} from '../../fem/mesh.mjs'
import {geometry,arm,fields} from './plate.mjs'
import {moduli} from './moduli.mjs'
import {trajectoryKey,complete,replay} from './response.mjs'
import {opening} from './opening.mjs'

// Cohesive coordinates in nm, tractions in GPa, energy per area in J/m².
export function envelope(samples,x){
 const last=samples.at(-1),h=samples[1].delta/10
 if(x>=last.delta/10)return {T:last.traction,K:0,W:last.work+last.traction*(x-last.delta/10)}
 const i=Math.max(0,Math.min(samples.length-2,Math.floor(x/h)))
 const a=samples[i],K=(samples[i+1].traction-a.traction)/h
 const u=x-i*h,T=a.traction+K*u
 return {T,K,W:a.work+.5*(T+a.traction)*u}
}
export function law(samples,x,peak){
 if(x>=peak||peak===0)return envelope(samples,x)
 const {T,W}=envelope(samples,peak),K=T/peak
 if(x<0){
   // The contact spring carries compression, but closing a damaged joint
   // must not erase the dissipation in the potential used by line search.
   const contact=envelope(samples,x)
   return {...contact,W:contact.W+W-.5*T*peak}
 }
 return {K,T:x*K,W:W+.5*K*(x*x-peak*peak)}
}
export function balance(p,{H,areas},load,start,peak,samples){
 const n=H.length
 let y=start.slice()
 function evaluate(x){
   const f=new Float64Array(n),d=f.slice()
   let energy=0,res=0
   for(let i=0;i<n;i++){
     let b=0
     for(let j=0;j<n;j++)b+=.5*H[i][j]*(x[j]-load)
     const {W,T,K}=law(samples,x[i],peak[i])
     f[i]=b+areas[i]*T;d[i]=areas[i]*K
     res=Math.max(res,Math.abs(f[i]))
     energy+=.5*b*(x[i]-load)+areas[i]*W
   }
   return {energy,f,d,res}
 }
 for(let it=1;it<=p.limit;it++){
   const cur=evaluate(y)
   if(cur.res<p.tol)return {y,it,res:cur.res}
   let reg=0,ok=false
   for(let retry=0;retry<17&&!ok;retry++){
     const K=system(n,n,new Map())
     for(let i=0;i<n;i++)for(let j=i;j<n;j++)K.add(i,j,H[i][j]*.5+(i===j?cur.d[i]+reg:0))
     let u
     try{u=K.factor()(cur.f.map(v=>-v))}catch{}
     reg=reg?reg*4:1
     if(!u)continue
     const descent=u.reduce((s,v,i)=>s+v*cur.f[i],0)
     for(let t=1;t>1e-8;t*=.5){
       const trial=y.map((v,i)=>v+t*u[i])
       const val=evaluate(trial)
       if(val.energy<=cur.energy+1e-4*t*descent+1e-12*Math.max(1,cur.energy)){
         y=trial;ok=true;break
       }
     }
   }
   if(!ok)break
 }
 throw Error('balance')
}
export async function* delamination(p,env={}){
 const fit=p.autoElastic?await moduli(p,env):null
 if(fit)p={...p,young:fit.beamE,nu:fit.beamNu}
 const reused=env.cache?.key===trajectoryKey(p)&&complete(p,env.cache.bank)
 const g=geometry(p),beam=arm(p,g),{areas,front,w}=beam
 const md=reused?replay(env.cache.bank):await opening(p,env),samples=md.records
 let y=new Float64Array(areas.length),peak=y.slice(),sent=0,last,work=0
 md.next();md.next()
 const h=p.bin/10
 for(let step=0;step<=p.steps;step++){
   const turn=p.cycle?Math.max(1,Math.min(p.steps-1,Math.round(p.turn*p.steps/100))):p.steps
   const load=p.load*(step<=turn?step/turn:1-(1-p.endLoad/100)*(step-turn)/(p.steps-turn))
   let iter=0,result
   for(;;){
     result=balance(p,beam,load,y,peak,samples)
     iter+=result.it
     const max=Math.max(...result.y)
     if(samples.at(-1).traction===0||max<=(samples.length-1)*h+1e-10)break
     // Extend the monotone MD branch at most one bin per iteration. Trial
     // peaks are discarded, and only accepted FEM states advance damage.
     md.next()
   }
   y=result.y
   const r=beam.recover(y,load)
   const a=()=>new Float32Array(y.length)
   const opening=a(),traction=a(),damage=a(),loss=a(),maximum=a()
   let tip=0,maxT=-Infinity,stored=0,diss=0,total=0,broken=0,active=0
   const K0=samples[1].traction/h
   for(let i=0;i<y.length;i++){
     peak[i]=Math.max(y[i],peak[i])
     const m=envelope(samples,peak[i]),q=law(samples,y[i],peak[i])
     const D=peak[i]?1-m.T/(K0*peak[i]):0
     const irreversible=Math.max(0,m.W-.5*m.T*peak[i])
     damage[i]=Math.max(0,D);loss[i]=irreversible
     maximum[i]=10*peak[i];opening[i]=10*y[i];traction[i]=q.T
     total+=areas[i]*q.T;diss+=areas[i]*irreversible;stored+=areas[i]*.5*q.T*y[i]
     if(q.T>maxT){maxT=q.T;tip=i}
     if(i===broken&&D>=p.failure)broken++
     if(D>1e-5&&D<p.failure)active+=areas[i]
   }
   if(last)work+=.5*(r.reaction+last.reaction)*(load-last.load)
   const crack=Math.min(p.length,(front+broken)*w)
   const stats={...fit,...md.counts(),reused:reused?samples.length:0,step,load,reaction:r.reaction,crack,advance:crack-front*w,active,maxT,tip,first:opening[0],
    maxGap:Math.max(...maximum),stored,diss,bulk:2*r.energy,work,defect:work-2*r.energy-stored-diss,
    iter,res:Math.max(result.res,r.residual),forceError:Math.abs(total-r.reaction),calls:samples.length,
    strength:Math.max(...samples.map(s=>s.traction)),separation:samples.at(-1).work}
   if(!Object.values(stats).every(Number.isFinite))throw Error('numeric')
   last=stats
   const row={stats,fields:env?.compact?{displacement:r.u}:fields(r.u,r.results),joint:{opening,traction,damage,maximum,loss}}
   const added=samples.slice(sent);sent=samples.length
   yield {row,samples:added}
 }
}
