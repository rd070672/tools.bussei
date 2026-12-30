import {plan} from '../../field-fft.mjs'
import {randomSequence} from '../../coupled-local.mjs'
export const kb=8.617333262145e-5
export function initial(p){
 const {n,shape,mean,amplitude,length,seed,waves}=p
 const rand=randomSequence(seed),a=new Float64Array(n*n)
 let avg=0
 for(let i=0;i<a.length;i++){
   const x=(i%n+.5)/n,y=(Math.floor(i/n)+.5)/n,t=2*Math.PI*waves
   const dx=x-p.cx/100,dy=y-p.cy/100
   const r=length*Math.hypot(dx-Math.round(dx),dy-Math.round(dy))
   a[i]=shape===0?2*rand()-1:shape===1?Math.cos(t*x):shape===2?
     .5-.5*Math.tanh((r-p.radius)/p.width):.5*(Math.cos(t*x)+Math.cos(t*y))
   avg+=a[i]/a.length
 }
 for(let i=0;i<a.length;i++){
   a[i]=mean+amplitude*(a[i]-avg)
   if(!(a[i]>0&&a[i]<1))throw Error('bounds')
 }
 return a
}
export function range(p,c){
 const s=c.slice().sort(),k=Math.floor(p.percent*s.length/100)
 return {min:s[0],max:s.at(-1),poor:s[k],rich:s.at(-1-k)}
}
// Fit excess energies directly, so noisy dilute-limit ratios are never divided
// by x(1-x). The two reference endpoints and at least two interior samples
// are present before time integration.
export function fit(bank){
 const samples=Object.values(bank).sort((a,b)=>a.x-b.x),a=samples[0].F,b=samples.at(-1).F
 let A=0,B=0,C=0,D=0,E=0
 const points=samples.map(({x,F})=>{
   const u=x*(1-x),v=u*(2*x-1),y=F-a*(1-x)-b*x
   A+=u*u;B+=u*v;C+=v*v;D+=u*y;E+=v*y
   return {x,y,u,v}
 })
 const det=A*C-B*B
 if(!(det>1e-12))throw Error('input')
 const L0=(D*C-B*E)/det,L1=(A*E-B*D)/det
 const rms=Math.sqrt(points.reduce((s,t)=>s+(t.y-L0*t.u-L1*t.v)**2,0)/(points.length-2))
 return {L0,L1,rms,keys:samples.map(s=>s.key)}
}
export function free(x,{L0,L1},kT){
 return x*(1-x)*(L0+L1*(2*x-1))+kT*(x*Math.log(x)+(1-x)*Math.log1p(-x))
}
export const chemical=(x,{L0,L1},kT)=>(1-2*x)*(L0+L1*(2*x-1))+2*L1*x*(1-x)+kT*Math.log(x/(1-x))
export const curvature=(x,{L0,L1},kT)=>-2*L0+6*L1*(1-2*x)+kT/(x*(1-x))
// Diamond nearest-neighbour regular-solution approximation. For symmetric
// mixing Ω c(1−c), the isotropic second moment yields κ=Ω r_nn²/3.
export function gradientCoefficient(p,model){
 if(!p.autoGradient)return p.kappa
 const a=(p.si+(p.ge-p.si)*p.mean)*(1+p.strain/100)/10
 const k=model.L0*a*a/16
 if(!(k>0&&Number.isFinite(k)))throw Error('gradientFit')
 return k
}
// A tabulated equation of state can replace the analytic alloy model.
const regular={free,chemical,curvature}
export function domain(p,{free,chemical,curvature}=regular){
 const {n,length,temperature,mobility}=p,h=length/n,m=n*n,kT=temperature*kb
 const row=plan(n,1),col=plan(n,n)
 const fft=(a,b,inv=false)=>{
   for(let j=0;j<n;j++)row(a,b,j*n,inv)
   for(let j=0;j<n;j++)col(a,b,j,inv)
 }
 const left=new Int32Array(m),right=left.slice(),up=left.slice(),down=left.slice()
 const q2=new Float64Array(m),ring=new Int32Array(m)
 for(let i=0;i<m;i++){
   const x=i%n,y=Math.floor(i/n)
   left[i]=x?i-1:i+n-1;right[i]=x<n-1?i+1:i-n+1
   up[i]=y?i-n:i+m-n;down[i]=y<n-1?i+n:i+n-m
   q2[i]=4*(Math.sin(Math.PI*x/n)**2+Math.sin(Math.PI*y/n)**2)/h**2
   ring[i]=Math.round(Math.hypot(Math.min(x,n-x),Math.min(y,n-y)))
 }
 const lap=(a,i)=>(a[left[i]]+a[right[i]]+a[up[i]]+a[down[i]]-4*a[i])/h**2
 // Periodic discrete heat kernel. Leave the outer, conserved Laplacian intact.
 const scale=p.ell**2/2
 const symbol=scale?q2.map(u=>-Math.expm1(-scale*u)/scale):q2
 function penalty(c){
   if(!scale)return null
   const a=Float64Array.from(c),b=new Float64Array(m)
   fft(a,b)
   for(let i=0;i<m;i++){a[i]*=symbol[i]/m;b[i]*=symbol[i]/m}
   fft(a,b,true)
   return a
 }
 function energy(c,model,l=penalty(c)){
   const kappa=gradientCoefficient(p,model)
   let total=0
   for(let i=0;i<m;i++){
     const v=c[i]
     if(!(v>0&&v<1))return Infinity
     total+=free(v,model,kT)+.5*kappa*(l?v*l[i]:((c[right[i]]-v)**2+(c[down[i]]-v)**2)/h**2)
   }
   return total/m
 }
 function fields(c,model){
   const kappa=gradientCoefficient(p,model)
   const l=penalty(c)
   const boundary=c.map((_,i)=>kappa*(l?l[i]:-lap(c,i)))
   const mu=c.map((v,i)=>chemical(v,model,kT)+boundary[i])
   const shift=model.thermal?.shift??0
   const grad=(a,i)=>Math.hypot(a[right[i]]-a[left[i]],a[down[i]]-a[up[i]])/(2*h)
   return {c,mu,boundary,average:c.map((x,i)=>l?x-scale*l[i]:x),
     vibration:c.map(x=>shift*(1-2*x)),mixing:c.map(x=>shift*x*(1-x)),local:c.map(v=>chemical(v,model,kT)),f:c.map(v=>free(v,model,kT)),
     curve:c.map(v=>curvature(v,model,kT)),gradient:c.map((_,i)=>grad(c,i)),
     flux:c.map((_,i)=>mobility*grad(mu,i)),rate:c.map((_,i)=>mobility*lap(mu,i))}
 }
 function spectrum(c){
   const r=Float64Array.from(c),b=new Float64Array(m)
   fft(r,b)
   const y=new Float64Array(n/2),counts=y.slice()
   for(let i=1;i<m;i++){
     const k=ring[i]-1
     if(k<y.length){y[k]+=(r[i]**2+b[i]**2)/(m*m);counts[k]++}
   }
   for(let i=0;i<y.length;i++)y[i]/=counts[i]||1
   const power=Math.max(...y)
   // 0 is the archive sentinel when the DC component is the only signal.
   const peak=power>1e-28?y.indexOf(power)+1:0
   return {x:Array.from(y,(_,i)=>(i+1)/length),y,selected:Math.max(0,peak-1),wavelength:peak?length/peak:0}
 }
 // Semi-implicit finite-difference CH in a periodic FFT basis. Test each
 // candidate against the same free-energy functional, never clip composition.
 function advance(c,model,observe){
   const kappa=gradientCoefficient(p,model)
   let steps=0,halvings=0
   const r=new Float64Array(m),b=r.slice(),u=r.slice(),v=r.slice()
   const start=energy(c,model),S=p.stabilizer
   let last=start,maxS=S
   function integrate(old,dt,depth,extra=0){
     // A larger implicit linear term damps singular log derivatives near
     // the composition bounds. Retry from the unchanged accepted field.
     const stab=extra?Math.max(.08,S)*2**extra:S
     r.set(old);b.fill(0);v.fill(0)
     for(let i=0;i<m;i++)u[i]=chemical(old[i],model,kT)-stab*old[i]
     fft(r,b);fft(u,v)
     for(let i=0;i<m;i++){
       const d=dt*mobility*q2[i],den=m*(1+d*(stab+kappa*symbol[i]))
       r[i]=(r[i]-d*u[i])/den;b[i]=(b[i]-d*v[i])/den
     }
     fft(r,b,true)
     const e=energy(r,model)
     if(e<=last+1e-13){observe?.(r);last=e;steps++;maxS=Math.max(maxS,stab);return r.slice()}
     if((p.renorm||scale)&&extra<5)return integrate(old,dt,depth,extra+1)
     if(depth>=p.halves||++halvings>2048)throw Error('timestep')
     return integrate(integrate(old,dt/2,depth+1),dt/2,depth+1)
   }
   for(let i=0;i<p.sub;i++)c=integrate(c,p.interval/p.sub,0)
   return {c,steps,halvings,maxS,drop:start-last}
 }
 function stats(c,model){
   const kappa=gradientCoefficient(p,model)
   const mean=c.reduce((a,v)=>a+v,0)/m
   const l=penalty(c)
   let spread=0,unstable=0,gradient=0,muMax=-Infinity,muMin=Infinity
   for(let i=0;i<m;i++){
     spread+=(c[i]-mean)**2
     unstable+=+(curvature(c[i],model,kT)<0)
     gradient+=.5*kappa*(l?c[i]*l[i]:((c[right[i]]-c[i])**2+(c[down[i]]-c[i])**2)/h**2)
     const mu=chemical(c[i],model,kT)+kappa*(l?l[i]:-lap(c,i))
     muMax=Math.max(mu,muMax);muMin=Math.min(mu,muMin)
   }
   const total=energy(c,model,l)
   return {mean,drift:mean-p.mean,std:Math.sqrt(spread/m),unstable:unstable/m,total,gradient:gradient/m,
     bulk:total-gradient/m,muRange:muMax-muMin,curvature:curvature(mean,model,kT),wave:spectrum(c).wavelength}
 }
 return {energy,fields,stats,spectrum,advance}
}
