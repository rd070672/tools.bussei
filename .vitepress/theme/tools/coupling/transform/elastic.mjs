import {plan} from '../../field-fft.mjs'

// Periodic Q4 mesh, one cell-constant eigenstrain and modulus per PF pixel.
// The exact reference stiffness is block diagonal in Fourier space. Only
// the preconditioner assumes homogeneous elasticity, never the FE residual.
function reference(n,nu,E,free){
 const N=n*n,A=E/(1-nu*nu),B=A*nu,G=E/(2+2*nu)
 const row=plan(n,1),col=plan(n,n)
 const vec=()=>new Float64Array(N)
 const xx=vec(),xy=vec(),yy=vec(),x=vec(),y=vec(),i=vec(),j=vec()
 for(let k=1;k<N;k++){
   const u=Math.PI*(k%n)/n,v=Math.PI*Math.floor(k/n)/n
   const a=4*Math.sin(u)**2,b=4*Math.sin(v)**2
   const p=a*(1-b/6),q=b*(1-a/6)
   const l=A*p+G*q,r=G*p+A*q,t=(B+G)*Math.sin(2*u)*Math.sin(2*v)
   const det=N*(l*r-t*t)
   xx[k]=r/det;yy[k]=l/det;xy[k]=-t/det
 }
 function fft(a,b,inv){
   for(let k=0;k<n;k++)row(a,b,k*n,inv)
   for(let k=0;k<n;k++)col(a,b,k,inv)
 }
 return (r,z)=>{
   x.set(r.subarray(0,N));y.set(r.subarray(N,2*N));i.fill(0);j.fill(0)
   fft(x,i,false);fft(y,j,false)
   for(let k=0;k<N;k++){
     const a=x[k],b=i[k]
     x[k]=a*xx[k]+y[k]*xy[k];y[k]=a*xy[k]+y[k]*yy[k]
     i[k]=b*xx[k]+j[k]*xy[k];j[k]=b*xy[k]+j[k]*yy[k]
   }
   fft(x,i,true);fft(y,j,true)
   z.set(x);z.set(y,N)
   const m=2*N
   z[m]=free[0]?(free[1]?(r[m]-nu*r[m+1])/E:r[m]/A)/N:0
   z[m+1]=free[1]?(free[0]?(r[m+1]-nu*r[m])/E:r[m+1]/A)/N:0
   z[m+2]=free[2]?r[m+2]/(G*N):0
 }
}
export const h=x=>x*x*(3-2*x)
function dot(a,b){
 let v=0
 for(let i=0;i<a.length;i++)v+=a[i]*b[i]
 return v
}
export function mechanics(p){
 const {n,nu}=p,N=n*n,m=N*2
 const free={x:[0,1,1],y:[1,0,1],fixed:[0,0,0],shear:[1,1,0],relaxed:[1,1,1]}[p.bc]
 const E=p.parent*1000,dE=(p.product-p.parent)*1000
 const A=1/(1-nu*nu),B=nu*A,G=.5/(1+nu),H=(A+G)/12
 const pre=reference(n,nu,E+dE/2,free)
 const c=Math.cos(p.angle*Math.PI/180),s=Math.sin(p.angle*Math.PI/180)
 const X=(p.long*c*c+p.short*s*s)/100,Y=(p.long*s*s+p.short*c*c)/100,T=2*s*c*(p.long-p.short)/100
 const buf=()=>new Float64Array(m+3),r=buf(),z=buf(),dir=buf(),K=buf()
 const cell=()=>new Float64Array(N)
 const E0=cell(),ex=cell(),ey=cell(),g=cell()
 const out=Object.fromEntries(['sx','sy','tau','vm','xx','yy','xy','eigen','energy','workA','workB','contrast'].map(k=>[k,cell()]))
 // On a unit square, u = u0 + ux*x + uy*y + w*x*y about its centre.
 // Integrate the two linear strain fluctuations exactly (<x²>=<y²>=1/12).
 function assemble(u,f,actual,record,point=-1){
   if(point<0)f.fill(0)
   let Sx=0,Sy=0,St=0,energy=0
   for(let k=point<0?0:point;k<(point<0?N:point+1);k++){
     const l=k%n===n-1?k+1-n:k+1,t=(k+n)%N,b=(l+n)%N
     const wx=u[k]-u[l]-u[t]+u[b],wy=u[N+k]-u[N+l]-u[N+t]+u[N+b]
     const x=u[m]+u[l]-u[k]+wx*.5,y=u[m+1]+u[N+t]-u[N+k]+wy*.5
     const shear=u[m+2]+u[t]-u[k]+u[N+l]-u[N+k]+(wx+wy)*.5
     const a=actual?x-ex[k]:x,d=actual?y-ey[k]:y,e=actual?shear-g[k]:shear
     const C=E0[k],sx=C*(A*a+B*d),sy=C*(B*a+A*d),st=C*G*e
     const hx=C*H*wx,hy=C*H*wy
     Sx+=sx;Sy+=sy;St+=st
     const ax=.5*(sx+st),bx=.5*(sx-st),ay=.5*(st+sy),by=.5*(st-sy)
     f[k]+=hx-ax;f[l]+=bx-hx;f[t]-=bx+hx;f[b]+=ax+hx
     f[N+k]+=hy-ay;f[N+l]+=by-hy;f[N+t]-=by+hy;f[N+b]+=ay+hy
     if(record){
       const w=.5*(sx*a+sy*d+st*e+hx*wx+hy*wy)
       energy+=w
       out.sx[k]=sx;out.sy[k]=sy;out.tau[k]=st
       out.xx[k]=100*x;out.yy[k]=100*y;out.xy[k]=100*shear
       out.eigen[k]=100*ex[k];out.energy[k]=w
       out.vm[k]=Math.sqrt(sx*sx+sy*sy-sx*sy+3*st*st)
       out.workA[k]=sx*X+sy*Y+st*T
       out.workB[k]=sx*Y+sy*X-st*T
       out.contrast[k]=-w*dE/C
     }
   }
   if(point>=0)return
   f[m]=Sx*free[0];f[m+1]=Sy*free[1];f[m+2]=St*free[2]
   if(record)return {elastic:energy/N,sx:Sx/N,sy:Sy/N,tau:St/N,xx:100*u[m],yy:100*u[m+1],xy:100*u[m+2]}
 }
 function residual(){
   let v=0
   for(let j=0;j<m;j++)v=Math.max(v,Math.abs(r[j]))
   return Math.max(v,Math.abs(r[m])/N,Math.abs(r[m+1])/N,Math.abs(r[m+2])/N)
 }
 function solve(a,b,load,initial,readOnly=false,point=-1){
   for(let k=point<0?0:point;k<(point<0?N:point+1);k++){
     const u=h(a[k]),v=h(b[k])
     E0[k]=E+dE*(u+v)
     ex[k]=X*u+Y*v;ey[k]=Y*u+X*v;g[k]=T*(u-v)
   }
   if(point>=0){
     assemble(initial,r,true,true,point)
     return {vm:out.vm[point],bias:out.workA[point]-out.workB[point]}
   }
   const u=initial?.slice()??buf()
   if(!free[0])u[m]=load*.01
   if(!free[1])u[m+1]=p.bc==='fixed'?0:load*.01
   if(!free[2])u[m+2]=p.bc==='shear'?load*.01:0
   if(readOnly){assemble(u,r,true,true);return out}
   assemble(u,r,true,false)
   let it=0,last=0
   while(residual()>p.tol){
     if(it>=100)throw Error('equilibrium')
     pre(r,z)
     const rz=dot(r,z),beta=it?rz/last:0
     for(let k=0;k<u.length;k++)dir[k]=z[k]+beta*dir[k]
     assemble(dir,K,false,false)
     const alpha=rz/dot(dir,K)
     if(!Number.isFinite(alpha)||alpha<=0)throw Error('equilibrium')
     for(let k=0;k<u.length;k++){u[k]-=alpha*dir[k];r[k]-=alpha*K[k]}
     last=rz;it++
   }
   const stats=assemble(u,r,true,true)
   if(!(residual()<=p.tol*1.001))throw Error('equilibrium')
   return {u,out,stats:{...stats,it,residual:residual()}}
 }
 return {solve}
}
