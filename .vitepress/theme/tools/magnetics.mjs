import {elasticity,keys} from './magnetoelastic.mjs'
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

// Ms in kA/m, A in pJ/m, K in kJ/m³ and B1, B2 in MJ/m³.
// Interfacial coefficients depend on the stack and are separate model inputs.
export const materials={
 Py:{C11:246.5,C12:147.3,C44:127.4,ms:800,A:13,K:0,anisotropy:'uniaxial',B1:0,B2:0},
 Fe:{C11:231.4,C12:134.7,C44:116.4,ms:1700,A:21,K:48,anisotropy:'cubic',B1:-3.43,B2:7.83},
 Ni:{C11:246.5,C12:147.3,C44:127.4,ms:490,A:9,K:-5.7,anisotropy:'cubic',B1:9.38,B2:10}
}
export const standard={
 material:'Py',...materials.Py,exchange:true,demag:true,crystal:true,zeeman:true,
 dmi:false,D:1,elastic:false,boundary:'fixed',exx:.1,eyy:0,ezz:0,exy:0,eyz:0,ezx:0,
 surface:false,Ks:.4,reverse:false,sine:false,frequencyGHz:1,switchAt:30,includeElastic:true,
 shape:'ellipse',lx:96,ly:64,t:4,n:32,axis:'x',hx:0,hy:2000,hz:0,alpha:0.25,start:'random',seed:42,steps:600,dt:.025}
export const disk={...standard,ly:96,t:3,n:24,hy:0,hx:2000,reverse:true,switchAt:20,steps:4200,dt:.04}
export const cycle={...standard,...materials.Fe,material:'Fe',elastic:true,boundary:'free',
 lx:36,ly:24,t:3,n:12,hx:500,hy:0,sine:true,dt:.025,steps:40000}
// Older presets specify only sine/reverse. New inputs use one explicit waveform.
export const waveform=p=>p.waveform??(p.sine?'sine':p.reverse?'reverse':'constant')
export const frequencies=[.1,1,2,200]
export const isCycle=p=>p.zeeman!==false&&['sine','triangle','sinc'].includes(waveform(p))
export const flipStep=p=>p.zeeman!==false&&waveform(p)==='reverse'?
 Math.min(p.steps-1,Math.max(1,Math.round(p.steps*p.switchAt/100))):null

// Normalized time u runs from 0 to 1. For sinc, t - t0 spans [-1/f, 1/f].
export function driveFactor(mode,u){
 if(mode==='triangle')return 1-4*Math.abs(((u+.25)%1)-.5)
 if(mode==='sinc'){
  const q=4*u-2
  if(q===0)return 1
  return Number.isInteger(q)?0:Math.sin(PI*q)/(PI*q)
 }
 if(mode==='sine')return u===0||u===.5||u===1?0:Math.sin(2*PI*u)
 return 1
}
// Align the extrema of sine and triangle and all sinc zeros with saved samples.
export const cycleIntervals=400
export function timing(p){
 if(!isCycle(p))return {steps:p.steps,dt:p.dt}
 if(!Number.isFinite(p.dt)||p.dt<.00001||p.dt>1)throw Error('時間刻みは 0.00001 ～ 1 ps で指定してください。')
 const f=p.frequencyGHz??1
 if(!frequencies.includes(f))throw Error('周波数を選択してください。')
 const duration=(waveform(p)==='sinc'?2000:1000)/f
 const steps=cycleIntervals*Math.ceil(duration/(p.dt*cycleIntervals))
 // Only 401 frames are retained, independent of the number of integration steps.
 return {steps,dt:duration/steps}
}

export function mesh(p){
 const bounds={lx:[5,1000],ly:[5,1000],t:[.5,30],ms:[50,2500],alpha:[.001,1],n:[8,64],steps:[1,20000],dt:[.00001,1]}
 if(p.exchange!==false)bounds.A=[.1,60]
 if(p.crystal!==false)bounds.K=[-2000,2000]
 if(p.zeeman!==false){
  bounds.hx=bounds.hy=bounds.hz=[-2000,2000]
  if(isCycle(p)){bounds.hx=[.001,2000];delete bounds.steps;timing(p)}
  else if(waveform(p)==='reverse'){bounds.switchAt=[1,99];bounds.steps=[2,20000]}
  else if(waveform(p)!=='constant')throw Error('印加方法を選択してください。')
 }
 if(p.dmi)bounds.D=[-20,20]
 if(p.surface)bounds.Ks=[-10,10]
 if(p.elastic){
  bounds.B1=bounds.B2=[-100,100]
  for(const k of p.boundary==='free'?[]:p.boundary==='film'?['exx','eyy','exy']:keys)bounds[k]=[-5,5]
 }
 for(const [k,[lo,hi]] of Object.entries(bounds)){
  if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw Error(k+' は '+lo+' ～ '+hi+' の範囲で入力してください。')
 }
 if(!Number.isInteger(p.n)||(!isCycle(p)&&!Number.isInteger(p.steps)))throw Error('分割数とステップ数は整数で指定してください。')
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
 const Ms=p.ms*1e3,A=p.exchange===false?0:p.A
 const ell=sqrt(2*A*1e-12/(mu0*Ms**2))*1e9
 const ex=2*A*1e6/Ms,anis=p.crystal===false?0:2*p.K*1e3/Ms
 const field=p.zeeman===false?[0,0,0]:[p.hx,p.hy,p.hz].map(v=>v/1000)
 // Coefficients of B_eff = -(1/Ms) dF/dm. Strains are tensor components in %.
 const dmi=p.dmi?p.D*1e6/Ms:0,surface=p.surface?2*p.Ks*1e6/(Ms*p.t):0
 const coupled=p.elastic?elasticity(p):null
 const extra=(coupled?.bound||0)+2*Math.abs(dmi)*(1/dx+1/dy)+Math.abs(surface)
 const scale=4*ex*(1/dx**2+1/dy**2)+(p.demag===false?0:mu0*Ms)+Math.abs(anis)*(p.anisotropy==='cubic'?3:1)+hypot(...field)+extra
 const limit=scale ? .15/(.17608596*scale):1
 if(limit<.00001)throw Error('セルが小さすぎます。試料寸法または分割数を見直してください。')
 return {cells,index,nx,ny,dx,dy,Ms,ell,ex,anis,field,dmi,surface,coupled,limit,initial:Float64Array.from(initial)}
}
export function solver(p,forceFFT=false){
 const {cells,index,nx,ny,dx,dy,Ms,ex,anis,field,dmi,surface,coupled,limit,initial}=mesh(p)
 const {dt,steps}=timing(p),mode=isCycle(p)?waveform(p):null,amplitude=field[0]
 if(dt>limit)throw Error('時間刻みを '+(Math.floor(limit*1e5)/1e5)+' ps 以下にしてください。')
 const n=cells.length,m=initial,axis='xyz'.indexOf(p.axis)
 const demag=p.demag!==false,cubic=p.anisotropy==='cubic',flip=flipStep(p)
 if(flip!==null)field[0]*=-1
 if(mode)field[0]=amplitude*driveFactor(mode,0)
 const fast=demag&&(p.n>32||forceFFT)
 const convolve=fast?demagFFT(nx,ny,cells,(x,y)=>tensor(dx,dy,p.t,x,y).map(v=>-mu0*Ms*v)):null
 // Store the translation-invariant tensor by signed displacement.
 // Start each row at its target offset and subtract the source offset.
 const width=2*nx-1,center=nx-1+width*(ny-1)
 const D=fast||!demag?null:new Float64Array(4*width*(2*ny-1))
 const offsets=D===null?null:Int32Array.from(cells,({i,j})=>4*(i+j*width))
 if(D)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const k=tensor(dx,dy,p.t,x,y).map(v=>-mu0*Ms*v)
  for(const u of [x,-x])for(const v of [y,-y]){
   const q=4*(center+u+v*width)
   D[q]=k[0];D[q+1]=k[1];D[q+2]=k[2];D[q+3]=u*v<0?-k[3]:k[3]
  }
 }
 const adj=cells.map(({i,j})=>{
  const neighbors=[]
  if(!ex&&!dmi)return neighbors
  for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
   const b=index.get(x+y*nx)
   if(x>=0&&x<nx&&b!=null)neighbors.push([3*b,ex/(x===i?dy:dx)**2,(x-i)*dmi/dx,(y-j)*dmi/dy])
  }
  return neighbors
 })
 const k1=m.slice(),k2=m.slice(),temp=m.slice()
 // Effective field in tesla. Exchange at free boundaries uses only interior bonds.
 let mechanical,energies,torque2
 function rhs(v,out,record=true){
  if(record)torque2=0
  mechanical=coupled?.solve(v)
  const tensorField=mechanical?.field
  const B=convolve?.(v)
  let demagE=0,exchangeE=0,dmiE=0,crystalE=0,surfaceE=0,zeemanE=0
  for(let a=0;a<n;a++){
   let X=0,Y=0,Z=0
   if(B){X=B[3*a];Y=B[3*a+1];Z=B[3*a+2]}
   else if(D)for(let b=0,j=0,base=4*center+offsets[a];b<v.length;b+=3,j++){
    const q=base-offsets[j]
    X+=D[q]*v[b]+D[q+3]*v[b+1]
    Y+=D[q+3]*v[b]+D[q+1]*v[b+1]
    Z+=D[q+2]*v[b+2]
   }
   const i=3*a,x=v[i],y=v[i+1],z=v[i+2]
   if(record){
    demagE-=(X*x+Y*y+Z*z)/2
    surfaceE+=surface/2*(1-z*z)
    zeemanE-=field[0]*x+field[1]*y+field[2]*z
    if(!cubic)crystalE+=anis/2*(1-v[i+axis]**2)
   }
   for(const [b,w,ux,uy] of adj[a]){
    // Count each bond once, with the same orientation as its torque.
    if(record&&b>i){
     exchangeE+=w/2*((v[b]-x)**2+(v[b+1]-y)**2+(v[b+2]-z)**2)
     dmiE+=ux*(z*v[b]-x*v[b+2])+uy*(z*v[b+1]-y*v[b+2])
    }
    X+=w*(v[b]-x);Y+=w*(v[b+1]-y);Z+=w*(v[b+2]-z)
    // Oriented bonds include edge torques without a fictitious outside spin.
    if(dmi){X+=ux*v[b+2];Y+=uy*v[b+2];Z-=ux*v[b]+uy*v[b+1]}
   }
   if(tensorField){
    const [xx,yy,zz,xy,yz,zx]=tensorField
    X+=xx*x+xy*y+zx*z;Y+=xy*x+yy*y+yz*z;Z+=zx*x+yz*y+zz*z
   }
   if(surface)Z+=surface*z
   if(!cubic){
    if(axis===0)X+=anis*x
    if(axis===1)Y+=anis*y
    if(axis===2)Z+=anis*z
   }
   if(cubic&&anis){
    const xx=x*x,yy=y*y,zz=z*z
    if(record)crystalE+=anis/2*(xx*yy+yy*zz+zz*xx)
    X-=anis*x*(yy+zz);Y-=anis*y*(zz+xx);Z-=anis*z*(xx+yy)
   }
   X+=field[0];Y+=field[1];Z+=field[2]
   const cx=y*Z-z*Y,cy=z*X-x*Z,cz=x*Y-y*X
   if(record)torque2=Math.max(torque2,cx*cx+cy*cy+cz*cz)
   const h=-.17608596/(1+p.alpha**2)
   out[i]=h*(cx+p.alpha*(y*cz-z*cy))
   out[i+1]=h*(cy+p.alpha*(z*cx-x*cz))
   out[i+2]=h*(cz+p.alpha*(x*cy-y*cx))
  }
  if(!record)return
  const scale=Ms/n
  energies={exchange:exchangeE*scale,demag:demagE*scale,crystal:crystalE*scale,
   zeeman:zeemanE*scale,dmi:dmiE*scale,surface:surfaceE*scale,
   magnetoelastic:mechanical?.magnetoelastic??0,
   elastic:p.boundary==='fixed'&&p.includeElastic===false?0:mechanical?.elastic??0}
  return Object.values(energies).reduce((sum,value)=>sum+value,0)
 }
 function advance(dst,first,second){
  for(let i=0;i<m.length;i+=3){
   const d=dt/2
   const x=m[i]+d*(first[i]+second[i]),y=m[i+1]+d*(first[i+1]+second[i+1]),z=m[i+2]+d*(first[i+2]+second[i+2])
   const l=sqrt(x*x+y*y+z*z)
   dst[i]=x/l;dst[i+1]=y/l;dst[i+2]=z/l
  }
 }
 let step=0,E=rhs(m,k1)
 function tick(){
  advance(temp,k1,k1)
  // Continuous drives use the endpoint field in the second Heun stage.
  // For a discontinuous switch both stages still use the preceding field.
  step++
  if(mode)field[0]=amplitude*driveFactor(mode,step/steps)
  rhs(temp,k2,false);advance(m,k1,k2)
  if(step===flip)field[0]*=-1
  E=rhs(m,k1)
  if(!Number.isFinite(E))throw Error('計算が不安定です。時間刻みを小さくしてください。')
 }
 function snapshot(){
  const avg=[0,0,0]
  for(let i=0;i<m.length;i++)avg[i%3]+=m[i]/n
  // At reversal m is continuous. Only the x Zeeman term jumps, in J/m³.
  const jump=step===flip?-2*Ms*field[0]*avg[0]:0
  return {step,time:step*dt,avg,E,energies,maxTorque:Math.sqrt(torque2),mechanical,hx:field[0]*1000,jump,m:m.slice()}
 }
 return {tick,snapshot}
}

// Unique sign change of the transverse average, interpolated in nm.
export function wallCenter(grid,m,component){
 const sums=new Float64Array(grid.nx),counts=new Uint32Array(grid.nx)
 grid.cells.forEach(({i},j)=>{sums[i]+=m[3*j+component];counts[i]++})
 let prev=null,center=null
 for(let i=0;i<sums.length;i++){
  if(!counts[i]){prev=null;continue}
  const v=sums[i]/counts[i],x=(i+.5-grid.nx/2)*grid.dx
  if(Math.abs(v)<1e-7)continue
  if(prev&&prev.v*v<0){
   if(center!==null)return null
   center=prev.x+(x-prev.x)*prev.v/(prev.v-v)
  }
  prev={v,x}
 }
 return center
}
