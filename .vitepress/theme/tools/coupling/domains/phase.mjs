// Cell centres with reflecting faces. The orthonormal cosine basis exactly
// diagonalises the same no-flux Laplacian used in the chemical potential.
export function diffusion(p){
 const n=p.n,N=n*n,h=p.length/n
 const vec=()=>new Float64Array(N)
 const C=vec(),Ct=vec(),q=vec(),tmp=vec()
 for(let k=0;k<n;k++)for(let i=0;i<n;i++){
   C[n*k+i]=Ct[n*i+k]=Math.sqrt((k?2:1)/n)*Math.cos(Math.PI*(i+.5)*k/n)
   q[n*k+i]=4*(Math.sin(Math.PI*i/(2*n))**2+Math.sin(Math.PI*k/(2*n))**2)/h**2
 }
 function rows(a,b,out){
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
     let sum=0
     for(let k=0;k<n;k++)sum+=a[i*n+k]*b[j*n+k]
     out[j*n+i]=sum
   }
 }
 function transform(a,mat=C){
   const z=vec()
   rows(a,mat,tmp);rows(tmp,mat,z)
   return z
 }
 return (c,mu,dt)=>{
   // Increment form, with implicit gradient and a linear stabiliser.
   const x=transform(mu),S=Math.abs(p.slope*(p.temp-p.tc))
   for(let k=0;k<N;k++){
     const a=dt*p.mobility*q[k]
     x[k]=-a*x[k]/(1+a*(S+p.kappa*q[k]))
   }
   const change=transform(x,Ct),next=vec()
   for(let k=0;k<N;k++)next[k]=c[k]+change[k]
   return next
 }
}
export function initial(p){
 let state=p.seed
 const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 const {n,length:L,scale}=p,N=n*n,c=new Float64Array(N),m=new Float64Array(3*N)
 const points=p.shape==='single'?[[0,0]]:Array.from({length:p.count},()=>[(rnd()-.5)*L,(rnd()-.5)*L])
 let sum=0,lo=1,hi=-1
 for(let i=0;i<N;i++){
   const x=((i%n+.5)/n-.5)*L,y=((Math.floor(i/n)+.5)/n-.5)*L
   let v
   if(p.shape==='noise')v=2*rnd()-1
   else if(p.shape==='stripe')v=Math.sin(2*Math.PI*y/scale)
   else{
     let r=Infinity
     for(const [u,w] of points)r=Math.min(r,Math.hypot(x-u,y-w))
     v=Math.tanh((scale-r)/(2*L/n))
   }
   c[i]=v;sum+=v;lo=Math.min(lo,v);hi=Math.max(hi,v)
   const a=p.direction*Math.PI/180+(p.spin==='wall'?Math.PI/2*Math.tanh(x/6):p.spin==='ripple'?Math.PI*(2*rnd()-1):p.spin==='vortex'?Math.atan2(y,x)+Math.PI/2:0)
   const z=p.spin==='vortex'?Math.exp(-(x*x+y*y)/64):0
   m[3*i]=Math.cos(a)*Math.sqrt(1-z*z);m[3*i+1]=Math.sin(a)*Math.sqrt(1-z*z);m[3*i+2]=z
 }
 const amp=p.amplitude/Math.max(hi-sum/N,sum/N-lo,1e-14)
 for(let k=0;k<N;k++)c[k]=p.mean+(c[k]-sum/N)*amp
 return {c,m}
}
export function phase(p,c,muMag){
 const n=p.n,h=p.length/n,N=c.length,Q=p.kappa/(h*h)
 const mu=new Float64Array(N),grad=mu.slice(),chem=mu.slice(),inter=mu.slice()
 const L=p.slope*(p.temp-p.tc),W=p.quartic
 let chemical=0,boundary=0,avg=0,variance=0,min=1,max=0
 for(let i=0;i<N;i++){
   const v=c[i],u=v-.5,x=i%n
   const a=(x?c[i-1]:v)-v,b=(x<n-1?c[i+1]:v)-v,d=(i>=n?c[i-n]:v)-v,e=(i<N-n?c[i+n]:v)-v
   grad[i]=Math.sqrt((a*a+b*b+d*d+e*e)*.5)/h
   inter[i]=-Q*(a+b+d+e)
   chem[i]=u*(L+W*u*u)
   mu[i]=chem[i]+inter[i]+muMag[i]
   chemical+=u*u*(L*.5+W*u*u*.25)
   boundary+=Q*.5*(b*b+e*e)
   avg+=v;variance+=(v-p.mean)**2
   min=Math.min(min,v);max=Math.max(max,v)
 }
 return {mu,grad,chem,inter,stats:{chemical:chemical/N,boundary:boundary/N,mean:avg/N,deviation:Math.sqrt(variance/N),min,max}}
}
