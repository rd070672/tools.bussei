import {tensor,mu0} from '../../magnetics.mjs'
import {demagFFT} from '../../field-fft.mjs'

// M in MA/m, B in T, A in pJ/m, distances in nm, energy in MJ/m³.
// Nearest-neighbour bonds use the arithmetic mean of the two local A.
export function magnet(p,crystal=null){
 const {n,thickness,alpha}=p,N=n*n,h=p.length/n
 const cells=Array.from({length:N},(_,k)=>({i:k%n,j:Math.floor(k/n)}))
 const field=demagFFT(n,n,cells,(x,y)=>tensor(h,h,thickness,x,y).map(v=>-mu0*1e6*v))
 const dMs=(p.ms1-p.ms0)/1000,dK=(p.k1-p.k0)/1000,dA=(p.a1-p.a0)/(h*h)
 const theta=p.axis*Math.PI/180,t=p.tilt*Math.PI/180
 const tx=Math.cos(theta)*Math.cos(t),ty=Math.sin(theta)*Math.cos(t),tz=Math.sin(t)
 const vec=()=>new Float64Array(N),xyz=()=>new Float64Array(3*N)
 const Ms=vec(),A=vec(),K=vec(),M=xyz(),predict=xyz(),trial=xyz()
 const neighbors=cells.map(({i,j},k)=>[i?k-1:-1,i<n-1?k+1:-1,j?k-n:-1,j<n-1?k+n:-1].filter(x=>x>=0))
 function evaluate(c,m,bx,by,detail=false){
   const B=xyz(),muMag=vec()
   const maps=detail?Object.fromEntries(['mx','my','mz','ms','exchange','demag','anis','zeeman','wall','torque','exMu','anMu','dMu','zMu','bx','by','magnetic','stiff','ku'].map(k=>[k,vec()])):null
   for(let i=0;i<N;i++){
     const s=Ms[i]=p.ms0*.001+dMs*c[i]
     A[i]=p.a0/(h*h)+dA*c[i];K[i]=p.k0*.001+dK*c[i]
     for(let j=3*i;j<3*i+3;j++)M[j]=m[j]*s
   }
   const Hd=field(M)
   let exchange=0,anis=0,demag=0,zeeman=0,torque=0,mx=0,my=0,mz=0,totalMs=0,norm=0
   for(let i=0;i<N;i++){
     const k=3*i,x=m[k],y=m[k+1],z=m[k+2],s=Ms[i],a=x*tx+y*ty+z*tz
     const d=x*Hd[k]+y*Hd[k+1]+z*Hd[k+2],b=x*bx+y*by+z*(crystal?.bz??0)
     let ex=0,sq=0
     const local=crystal?.anis(x,y,z,s)
     const g=2*K[i]*a/s
     let X=Hd[k]+bx+(local?.[1]??g*tx),Y=Hd[k+1]+by+(local?.[2]??g*ty),Z=Hd[k+2]+(local?.[3]??g*tz)+(crystal?.bz??0)
     for(const j of neighbors[i]){
       const dx=m[3*j]-x,dy=m[3*j+1]-y,dz=m[3*j+2]-z
       const r=dx*dx+dy*dy+dz*dz,w=crystal?2*(Math.abs(i-j)===1?crystal.ax:crystal.ay)/(h*h):A[i]+A[j]
       X+=w*dx/s;Y+=w*dy/s;Z+=w*dz/s
       ex+=.25*w*r;sq+=.5*r
     }
     B[k]=X;B[k+1]=Y;B[k+2]=Z
     const u=Math.hypot(y*Z-z*Y,z*X-x*Z,x*Y-y*X)
     const an=local?.[0]??K[i]*(1-a*a),hd=-.5*s*d,ze=-s*b
     exchange+=ex;anis+=an;demag+=hd;zeeman+=ze
     torque=Math.max(torque,u);norm=Math.max(norm,Math.abs(Math.hypot(x,y,z)-1))
     mx+=x*s;my+=y*s;mz+=z*s;totalMs+=s
     // The self-adjoint nonlocal term contributes the full field derivative.
     muMag[i]=dA*sq+dK*(1-a*a)-dMs*(d+b)
     if(detail){
       maps.mx[i]=x;maps.my[i]=y;maps.mz[i]=z;maps.ms[i]=1000*s
       maps.stiff[i]=A[i]*h*h;maps.ku[i]=1000*K[i]
       maps.exchange[i]=ex;maps.anis[i]=an;maps.demag[i]=hd;maps.zeeman[i]=ze
       maps.wall[i]=Math.sqrt(sq)/h;maps.torque[i]=u*1000
       maps.dMu[i]=-dMs*d;maps.exMu[i]=dA*sq;maps.anMu[i]=dK*(1-a*a);maps.zMu[i]=-dMs*b
       maps.bx[i]=1000*Hd[k];maps.by[i]=1000*Hd[k+1];maps.magnetic[i]=ex+an+hd+ze
     }
   }
   return {B,muMag,maps,stats:{exchange:exchange/N,anis:anis/N,demag:demag/N,zeeman:zeeman/N,magnetic:(exchange+anis+demag+zeeman)/N,
      torque:torque*1000,mx:mx/totalMs,my:my/totalMs,mz:mz/totalMs,norm,Ms:1000*totalMs/N}}
 }
 const gamma=-.176085963/(1+alpha*alpha)
 function slope(m,B){
   const out=xyz()
   for(let i=0;i<m.length;i+=3){
     const x=m[i],y=m[i+1],z=m[i+2],a=y*B[i+2]-z*B[i+1],b=z*B[i]-x*B[i+2],d=x*B[i+1]-y*B[i]
     out[i]=gamma*(a+alpha*(y*d-z*b));out[i+1]=gamma*(b+alpha*(z*a-x*d));out[i+2]=gamma*(d+alpha*(x*b-y*a))
   }
   return out
 }
 function advance(m,dt,f,g,out){
   for(let i=0;i<m.length;i+=3){
     let r=0
     for(let j=i;j<i+3;j++){const v=m[j]+.5*dt*(f[j]+g[j]);out[j]=v;r+=v*v}
     const inv=1/Math.sqrt(r)
     for(let j=i;j<i+3;j++)out[j]*=inv
   }
 }
 function relax(c,initial,bx,by,count,start){
   const m=Float64Array.from(initial)
   let state=start??evaluate(c,m,bx,by),steps=0,cuts=0,time=count*p.spinDt,dt=p.spinDt
   while(time>1e-10){
     if(++steps>count*512)throw Error('spin')
     const f=slope(m,state.B)
     dt=Math.min(dt,time)
     for(;;){
       advance(m,dt,f,f,predict)
       const g=slope(predict,evaluate(c,predict,bx,by).B)
       advance(m,dt,f,g,trial)
       // Bound the local predictor-corrector discrepancy in addition to
       // checking global dissipation during a rapid reversal.
       let error=0
       for(let j=0;j<trial.length;j++)error=Math.max(error,Math.abs(predict[j]-trial[j]))
       if(error>.005){
         dt*=.5;cuts++
         if(dt<1e-8)throw Error('spin')
         continue
       }
       const next=evaluate(c,trial,bx,by)
       if(next.stats.magnetic<=state.stats.magnetic+1e-13){
         m.set(trial);state=next;time-=dt;dt=Math.min(dt*1.25,p.spinDt);break
       }
       cuts++;dt*=.5
       if(dt<1e-8)throw Error('spin')
     }
   }
   return {m,state,steps,cuts}
 }
 return {evaluate,relax}
}
