import {magnet} from './spin.mjs'
import {initial,diffusion,phase} from './phase.mjs'
import {issue,sweep,invalid} from './settings.mjs'

export function direction(angle,field){
 const a=angle*Math.PI/180
 return [Math.cos(a)*field*.001,Math.sin(a)*field*.001]
}
export const stride=p=>Math.max(1,Math.ceil(p.steps/Math.floor(1600000/(p.n*p.n))))
export function diagnose(p,c,m,phi,mag){
 let G=0,W=0,C=0,mag2=0,avg=0,sq=0,along=0,across=0,overlap=0,diff=0
 const n=p.n,h=p.length/n,a=p.angle*Math.PI/180,x=Math.cos(a),y=Math.sin(a)
 const co=new Float64Array(c.length),parallel=co.slice()
 for(let i=0;i<c.length;i++){
   const wall=mag.maps.wall[i],g=phi.grad[i]
   co[i]=g*wall;overlap+=co[i];G+=g*g;W+=wall*wall
   parallel[i]=x*m[3*i]+y*m[3*i+1]
   mag2+=mag.muMag[i]**2;avg+=mag.muMag[i];sq+=(c[i]-p.mean)**2
   const dx=(c[i%n<n-1?i+1:i]-c[i%n?i-1:i])/(2*h)
   const dy=(c[i<c.length-n?i+n:i]-c[i>=n?i-n:i])/(2*h)
   along+=(dx*x+dy*y)**2;across+=(dx*y-dy*x)**2
   const u=phi.mu[i]
   diff+=((i%n?phi.mu[i-1]:u)+(i%n<n-1?phi.mu[i+1]:u)+(i>=n?phi.mu[i-n]:u)+(i<c.length-n?phi.mu[i+n]:u)-4*u)**2
   C++
 }
 return {co,parallel,stats:{overlap:G*W>1e-24?overlap/Math.sqrt(G*W):0,
   length:G>1e-20?2*Math.PI*Math.sqrt(sq/G):0,alignment:(across-along)/Math.max(1e-20,along+across),
   muRms:Math.sqrt(Math.max(0,mag2/C-(avg/C)**2)),rate:p.mobility*Math.sqrt(diff/C)/(h*h),
   projection:x*mag.stats.mx+y*mag.stats.my}}
}
export function* simulation(p){
 if(issue(p))throw Error('input')
 const f=magnet(p),next=diffusion(p),[bx,by]=direction(p.angle,p.field)
 let {c,m}=initial(p),dMag=0,dPF=0
 const get=(v,spin,detail=false)=>{
   const mag=f.evaluate(v,spin,bx,by,detail),phi=phase(p,v,mag.muMag)
   return {mag,phi,total:mag.stats.magnetic+phi.stats.chemical+phi.stats.boundary}
 }
 let cur=get(c,m,true)
 for(let step=0;step<=p.steps;step++){
   let subs=0,backs=0,it=0,cuts=0
   if(step){
     // Hold spins while solving a conservative composition increment, then
     // integrate the vector LLG at the new local composition.
     let rem=p.dt
     while(rem>p.dt*1e-10){
       if(++subs>128)throw Error('step')
       let dt=rem
       for(;;){
         const u=next(c,cur.phi.mu,dt)
         if(u.every(v=>v>0&&v<1)){
           const trial=get(u,m)
           if(trial.total<=cur.total+1e-12){
             dPF+=cur.total-trial.total;c=u;cur=trial;rem-=dt;break
           }
         }
         dt*=.5;backs++
         if(dt<p.dt*1e-7)throw Error('step')
       }
     }
     const r=f.relax(c,m,bx,by,p.inner,cur.mag)
     it=r.steps;cuts=r.cuts;m=r.m
     dMag+=cur.mag.stats.magnetic-r.state.stats.magnetic
     cur=get(c,m,true)
   }
   if(step%stride(p)&&step!==p.steps)continue
   const {mag,phi,total}=cur
   const extra=diagnose(p,c,m,phi,mag)
   const stats={step,time:step*p.dt,spinTime:step*p.spinDt*p.inner,...phi.stats,...mag.stats,...extra.stats,
     total,dMag,dPF,subs,backs,it,cuts}
   yield {c:Float32Array.from(c),m:Float32Array.from(m),stats}
 }
}
export function inspect(p){
 const f=magnet(p),[bx,by]=direction(p.angle,p.field)
 return ({c,m})=>{
   const mag=f.evaluate(c,m,bx,by,true),phi=phase(p,c,mag.muMag)
   const {co,parallel}=diagnose(p,c,m,phi,mag)
   const {mu,grad,chem,inter}=phi
   return {c,mu,grad,chem,inter,co,parallel,muMag:mag.muMag,...mag.maps}
 }
}
export function* hysteresis(p,row,options){
 if(issue(p)||invalid(options,sweep))throw Error('input')
 const f=magnet(p),{points,peak,hold,angle}=options
 const [x,y]=direction(angle,1000)
 let m=row.m
 for(let i=0;i<=2*points;i++){
   const field=peak*(2*Math.abs(1-i/points)-1),[bx,by]=direction(angle,field)
   const run=f.relax(row.c,m,bx,by,i===0?hold*6:hold)
   m=run.m
   const s=run.state.stats
   yield {spins:Float32Array.from(m),field,projection:x*s.mx+y*s.my,torque:s.torque,magnetic:s.magnetic,spinTime:(i+6)*hold*p.spinDt}
 }
}
export function crossing(rows){
 let a=null,zero=null
 for(const b of rows){
   if(Math.abs(b.projection)<=1e-12){
     if(a&&zero===null)zero=b.field
     continue
   }
   if(a&&a.projection*b.projection<0){
     return zero??(a.field+(b.field-a.field)*a.projection/(a.projection-b.projection))
   }
   a=b;zero=null
 }
 return null
}
