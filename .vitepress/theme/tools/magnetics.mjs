import {demagFFT} from './field-fft.mjs'
// SI convention H_d = -N M. Newell primitives for equal, axis-aligned cells in a single layer.
const {sqrt,hypot,atan,asinh,PI,log,exp}=Math
export const mu0=4*PI*1e-7
function f(x,y,z){
 const r=hypot(x,y,z)
 let v=(2*x*x-y*y-z*z)*r/6
 if(y&&(x||z))v+=y*(z*z-x*x)*asinh(y/hypot(x,z))/2
 if(z&&(x||y))v+=z*(y*y-x*x)*asinh(z/hypot(x,y))/2
 if(x*y*z)v-=x*y*z*atan(y*z/(x*r))
 return v
}
function g(x,y,z){
 if(!x||!y)return 0
 const r=hypot(x,y,z)
 let v=-x*y*r/3+y*(3*z*z-y*y)*asinh(x/hypot(y,z))/6+x*(3*z*z-x*x)*asinh(y/hypot(x,z))/6
 if(z)v+=x*y*z*asinh(z/hypot(x,y))-z**3*atan(x*y/(z*r))/6
  -z*(y*y*atan(x*z/(y*r))+x*x*atan(y*z/(x*r)))/2
 return v
}
export function tensor(a,b,c,i=0,j=0){
 const w=[1,-2,1]
 let xx=0,yy=0,zz=0,xy=0
 for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let h=0;h<=1;h++){
  const k=w[u+1]*w[v+1]*(h?2:-2)
  const x=(i+u)*a,y=(j+v)*b,z=h*c
  xx+=k*f(x,y,z); yy+=k*f(y,z,x); zz+=k*f(z,x,y)
  if(i&&j)xy+=k*g(x,y,z)
 }
 const q=-1/(4*PI*a*b*c)
 return [xx*q,yy*q,zz*q,xy*q]
}
// Logarithmic change of variables s = exp(t) in the ellipsoidal integral.
export function factors(shape,lengths){
 if(!lengths.every(v=>Number.isFinite(v)&&v>0&&v<1e12))throw Error('3方向の寸法を正の数で入力してください。')
 const d=lengths.map(x=>x/Math.max(...lengths))
 if(Math.min(...d)<.001)throw Error('長辺と短辺の比を1,000以下にしてください。')
 if(shape==='box')return tensor(...d).slice(0,3)
 const l=d.map(x=>x*x),out=[0,0,0],low=log(Math.min(...l))-32
 const dt=(24-low)/800
 for(let i=0;i<=800;i++){
  const s=exp(low+dt*i),v=l.map(x=>x+s)
  const weight=(i===0||i===800?1:i%2?4:2)*dt*s*d[0]*d[1]*d[2]/(6*sqrt(v[0]*v[1]*v[2]))
  for(let j=0;j<3;j++)out[j]+=weight/v[j]
 }
 return out
}

export const standard={shape:'ellipse',lx:96,ly:64,t:4,n:32,ms:800,A:13,K:0,axis:'x',hx:0,hy:2000,hz:0,alpha:0.25,start:'random',seed:42,steps:600,dt:.025}
export function mesh(p){
 const bounds={lx:[5,1000],ly:[5,1000],t:[.5,30],ms:[50,2500],A:[.1,60],K:[0,2000],hx:[-2000,2000],hy:[-2000,2000],hz:[-2000,2000],alpha:[.001,1],n:[8,64],steps:[1,3000],dt:[.00001,1]}
 for(const [k,[lo,hi]] of Object.entries(bounds)){
  if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw Error(k+' は '+lo+' ～ '+hi+' の範囲で入力してください。')
 }
 if(!Number.isInteger(p.n)||!Number.isInteger(p.steps))throw Error('分割数とステップ数は整数で指定してください。')
 if(Math.min(p.lx,p.ly)<p.t*2)throw Error('厚さは短辺の半分以下にしてください。')
 const L=Math.max(p.lx,p.ly),nx=Math.round(p.n*p.lx/L),ny=Math.round(p.n*p.ly/L)
 if(Math.min(nx,ny)<4)throw Error('短辺が4セル以上になるよう分割数を増やすか縦横比を変更してください。')
 const dx=p.lx/nx,dy=p.ly/ny
 if(Math.max(dx,dy,p.t)/Math.min(dx,dy,p.t)>40)throw Error('セルの縦横比が大きすぎます。寸法や分割数を見直してください。')
 let state=p.seed??42
 if(p.start==='random'&&(!Number.isInteger(state)||state<0||state>4294967295))throw Error('シード値は0〜4294967295の整数で指定してください。')
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const cells=[],index=new Map(),initial=[]
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const x=(i+.5-nx/2)*dx,y=(j+.5-ny/2)*dy
  const r=hypot(2*x/p.lx,2*y/p.ly)
  if(p.shape!=='box'&&(r>1||p.shape==='ring'&&r<.5))continue
  index.set(i+nx*j,cells.length)
  cells.push({i,j,x,y})
  const angle=p.start==='random'?2*PI*rand():p.start==='vortex'?Math.atan2(y,x)+PI/2:p.start==='wall'?PI*(1+Math.tanh(x/(2*dx)))/2:0
  const z=p.start==='random'?2*rand()-1:p.start==='vortex'?exp(-(x*x+y*y)/(2*dx*dy)):0
  initial.push(Math.cos(angle)*sqrt(1-z*z),Math.sin(angle)*sqrt(1-z*z),z)
 }
 const Ms=p.ms*1e3,ell=sqrt(2*p.A*1e-12/(mu0*Ms**2))*1e9
 const ex=2*p.A*1e6/Ms,anis=2*p.K*1e3/Ms
 const field=[p.hx,p.hy,p.hz].map(v=>v/1000)
 const limit=.15/(.17608596*(4*ex*(1/dx**2+1/dy**2)+mu0*Ms+anis+hypot(...field)))
 if(limit<.00001)throw Error('セルが小さすぎます。試料寸法または分割数を見直してください。')
 return {cells,index,nx,ny,dx,dy,Ms,ell,ex,anis,field,limit,initial:Float64Array.from(initial)}
}
export function solver(p,forceFFT=false){
 const {cells,index,nx,ny,dx,dy,Ms,ex,anis,field,limit,initial}=mesh(p)
 if(p.dt>limit)throw Error('時間刻みを '+(Math.floor(limit*1e5)/1e5)+' ps 以下にしてください。')
 const n=cells.length,m=initial,axis='xyz'.indexOf(p.axis)
 const fast=p.n>32||forceFFT
 const convolve=fast?demagFFT(nx,ny,cells,(x,y)=>tensor(dx,dy,p.t,x,y).map(v=>-mu0*Ms*v)):null
 // Store the translation-invariant tensor by signed displacement.
 // Start each row at its target offset and subtract the source offset.
 const width=2*nx-1,center=nx-1+width*(ny-1)
 const D=fast?null:new Float64Array(4*width*(2*ny-1))
 const offsets=fast?null:Int32Array.from(cells,({i,j})=>4*(i+j*width))
 if(!fast)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const k=tensor(dx,dy,p.t,x,y).map(v=>-mu0*Ms*v)
  for(const u of [x,-x])for(const v of [y,-y]){
   const q=4*(center+u+v*width)
   D[q]=k[0];D[q+1]=k[1];D[q+2]=k[2];D[q+3]=u*v<0?-k[3]:k[3]
  }
 }
 const adj=cells.map(({i,j})=>{
  const neighbors=[]
  for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
   const b=index.get(x+y*nx)
   if(x>=0&&x<nx&&b!=null)neighbors.push([3*b,ex/(x===i?dy:dx)**2])
  }
  return neighbors
 })
 const k1=m.slice(),k2=m.slice(),temp=m.slice()
 // Effective field in tesla. Exchange at free boundaries uses only interior bonds.
 function rhs(v,out){
  const B=convolve?.(v)
  let E=0
  for(let a=0;a<n;a++){
   let X=0,Y=0,Z=0
   if(B){X=B[3*a];Y=B[3*a+1];Z=B[3*a+2]}
   else for(let b=0,j=0,base=4*center+offsets[a];b<v.length;b+=3,j++){
    const q=base-offsets[j]
    X+=D[q]*v[b]+D[q+3]*v[b+1]
    Y+=D[q+3]*v[b]+D[q+1]*v[b+1]
    Z+=D[q+2]*v[b+2]
   }
   const i=3*a,x=v[i],y=v[i+1],z=v[i+2]
   for(const [b,w] of adj[a]){
    X+=w*(v[b]-x);Y+=w*(v[b+1]-y);Z+=w*(v[b+2]-z)
   }
   if(axis===0)X+=anis*x
   if(axis===1)Y+=anis*y
   if(axis===2)Z+=anis*z
   E+=anis/2-(X*x+Y*y+Z*z)/2-field[0]*x-field[1]*y-field[2]*z
   X+=field[0];Y+=field[1];Z+=field[2]
   const cx=y*Z-z*Y,cy=z*X-x*Z,cz=x*Y-y*X
   const h=-.17608596/(1+p.alpha**2)
   out[i]=h*(cx+p.alpha*(y*cz-z*cy))
   out[i+1]=h*(cy+p.alpha*(z*cx-x*cz))
   out[i+2]=h*(cz+p.alpha*(x*cy-y*cx))
  }
  return E*Ms/n
 }
 function advance(dst,first,second){
  for(let i=0;i<m.length;i+=3){
   const d=p.dt/2
   const x=m[i]+d*(first[i]+second[i]),y=m[i+1]+d*(first[i+1]+second[i+1]),z=m[i+2]+d*(first[i+2]+second[i+2])
   const l=sqrt(x*x+y*y+z*z)
   dst[i]=x/l;dst[i+1]=y/l;dst[i+2]=z/l
  }
 }
 let step=0,E=rhs(m,k1)
 function tick(){
  advance(temp,k1,k1);rhs(temp,k2);advance(m,k1,k2)
  E=rhs(m,k1);step++
 }
 function snapshot(){
  const avg=[0,0,0]
  for(let i=0;i<m.length;i++)avg[i%3]+=m[i]/n
  return {step,time:step*p.dt,avg,E,m:m.slice()}
 }
 return {tick,snapshot}
}
