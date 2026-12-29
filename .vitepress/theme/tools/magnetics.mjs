import {structure,check} from './magnet-structure.mjs'
import {prism,stackField} from './magnet-stack.mjs'
import {elasticity,compositeElasticity,keys} from './magnetoelastic.mjs'
import {demagFFT} from './field-fft.mjs'
import {demagSurrogate,intervals} from './demag-surrogate.mjs'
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
 shape:'ellipse',lx:96,ly:64,t:4,n:32,axis:'x',hx:0,hy:2000,hz:0,alpha:0.25,start:'random',seed:42,steps:3000,dt:.025}
export const disk={...standard,ly:96,t:3,n:24,hy:0,hx:2000,reverse:true,switchAt:20,steps:4200,dt:.04}
export const cycle={...standard,...materials.Fe,material:'Fe',elastic:true,boundary:'free',
 lx:36,ly:24,t:3,n:12,hx:500,hy:0,sine:true,dt:.025,steps:40000}
export function extraMaterial(material='Py'){
 return {material,...materials[material],alpha:.15,axis:'x',D:1,Ks:.4}
}
export function preset(mode){
 if(mode==='single')return {...cycle,steps:disk.steps}
 const common={...standard,mode,shape:'box',lx:48,ly:36,t:3,n:16,steps:12000,dt:.02,
  hx:150,hy:20,hz:0,structureSeed:123,texture:'isotropic',coupling:.7}
 if(mode==='grains')return {...common,...extraMaterial('Fe'),grainCount:14}
 if(mode==='nano')return {...common,diameter:10,fraction:35,others:[extraMaterial('Fe')]}
 if(mode==='layers')return {...common,start:'angles',theta:90,phi:15,hx:300,steps:8000,interlayer:true,
  others:[{...extraMaterial('Fe'),t:2,gap:1,J:-.5,invert:true}]}
 throw Error('構造モードを選択してください。')
}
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
export const maxLengthNm=10000
export const maxDivisions=p=>p.mode==='layers'?128:256

// Retain the original sampling for existing meshes. For larger models
// cap the stored magnetization arrays, not the time integration. All
// cycle counts divide 400 and retain field extrema and zero crossings.
export function outputPlan(p,count,steps){
 const cyclic=isCycle(p),flip=flipStep(p)
 let intervals=cyclic?cycleIntervals:100
 if(p.n>64){
  const capacity=Math.floor(128*1024**2/(count*3*Float64Array.BYTES_PER_ELEMENT))-2
  intervals=[400,200,100,80,40].find(n=>n<=intervals&&n<=capacity)
 }
 const every=cyclic?steps/intervals:Math.ceil(steps/intervals)
 const frames=1+Math.ceil(steps/every)+(flip!=null&&flip%every!==0?1:0)
 return {every,frames,bytes:frames*count*3*Float64Array.BYTES_PER_ELEMENT}
}
// Resolve the input ceiling before cycle alignment. Passing the rounded
// cycle dt back into timing() could add an extra block of 400 steps.
export function integrationPlan(p){
 const {manualDt,...input}=p
 if(manualDt!=null)input.dt=manualDt
 const g=mesh(input)
 if(manualDt==null)input.dt=Math.min(input.dt,Math.floor(g.limit*1e5)/1e5)
 const time=timing(input)
 return {...g,...time,stepCap:input.dt,output:outputPlan(input,g.cells.length,time.steps)}
}
export function timing(p){
 if(!isCycle(p))return {steps:p.steps,dt:p.dt}
 if(!Number.isFinite(p.dt)||p.dt<.00001||p.dt>1)throw Error('時間刻みは 0.00001 ～ 1 ps で指定してください。')
 const f=p.frequencyGHz??1
 if(!frequencies.includes(f))throw Error('周波数を選択してください。')
 const duration=(waveform(p)==='sinc'?2000:1000)/f
 const steps=cycleIntervals*Math.ceil(duration/(p.dt*cycleIntervals))
 // outputPlan retains at most 401 frames regardless of integration steps.
 return {steps,dt:duration/steps}
}

// All material inputs are in the UI units. Convert energies to J/m³ and
// differentiate each bond with the magnetic volume of its own endpoint.
export function mesh(p){
 if(!intervals.includes(p.demagInterval??1))throw Error('反磁場の更新間隔を確認してください。')
 const bounds={lx:[5,maxLengthNm],ly:[5,maxLengthNm],n:[8,maxDivisions(p)],steps:[1,20000],dt:[.00001,1]}
 if(p.zeeman!==false){
  bounds.hx=bounds.hy=bounds.hz=[-2000,2000]
  if(isCycle(p)){bounds.hx=[.001,2000];delete bounds.steps;timing(p)}
  else if(waveform(p)==='reverse'){bounds.switchAt=[1,99];bounds.steps=[2,20000]}
  else if(waveform(p)!=='constant')throw Error('印加方法を選択してください。')
 }
 if(p.elastic)for(const k of p.boundary==='free'?[]:p.boundary==='film'?['exx','eyy','exy']:keys)bounds[k]=[-5,5]
 for(const [k,[lo,hi]] of Object.entries(bounds))check(p[k],lo,hi,k,k==='n'||k==='steps')
 const L=Math.max(p.lx,p.ly),nx=Math.round(p.n*p.lx/L),ny=Math.round(p.n*p.ly/L)
 if(Math.min(nx,ny)<4)throw Error('短辺が4セル以上になるよう分割数を増やすか縦横比を変更してください。')
 const dx=p.lx/nx,dy=p.ly/ny
 let state=p.seed??42
 if(p.start==='random')check(state,0,4294967295,'シード値',true)
 if(p.start==='angles'){check(p.theta,0,180,'極角');check(p.phi,-360,360,'方位角')}
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const plane=[],index=new Map(),initial=[]
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const x=(i+.5-nx/2)*dx,y=(j+.5-ny/2)*dy
  const r=hypot(2*x/p.lx,2*y/p.ly)
  if(p.shape!=='box'&&(r>1||p.shape==='ring'&&r<.5))continue
  index.set(i+nx*j,plane.length)
  plane.push({i,j,x,y})
  const angle=p.start==='random'?2*PI*rand():p.start==='vortex'?Math.atan2(y,x)+PI/2:p.start==='wall'?PI*(1+Math.tanh(x/(2*dx)))/2:p.start==='angles'?p.phi*PI/180:0
  const z=p.start==='random'?2*rand()-1:p.start==='vortex'?exp(-(x*x+y*y)/(2*dx*dy)):p.start==='angles'?Math.cos(p.theta*PI/180):0
  initial.push(Math.cos(angle)*sqrt(1-z*z),Math.sin(angle)*sqrt(1-z*z),z)
 }
 const geom=structure(p,plane,initial,dx,dy)
 const {cells,media,volume,planeSize:N}=geom
 const field=p.zeeman===false?[0,0,0]:[p.hx,p.hy,p.hz].map(v=>v/1000)
 const props=media.map((q,i)=>{
  const validate=(k,a,b)=>check(q[k],a,b,(media.length>1?'['+(i+1)+'] ':'')+k)
  validate('ms',50,2500);validate('alpha',.001,1)
  if(p.exchange!==false)validate('A',.1,60)
  if(p.crystal!==false){
   validate('K',-2000,2000)
   if(!['uniaxial','cubic'].includes(q.anisotropy)||!['x','y','z'].includes(q.axis))throw Error('異方性と軸を選択してください。')
  }
  if(p.dmi)validate('D',-20,20)
  if(p.surface)validate('Ks',-10,10)
  if(p.elastic){validate('B1',-100,100);validate('B2',-100,100)}
  const Ms=q.ms*1000,A=p.exchange===false?0:q.A*1e6,K=p.crystal===false?0:q.K*1e3
  const t=p.mode==='layers'?q.t:p.t
  const J=p.interlayer&&p.mode==='layers'?(Math.abs(q.J||0)+Math.abs(media[i+1]?.J||0))*1e6/t:0
  return {Ms,A,K,t,J,alpha:q.alpha,cubic:q.anisotropy==='cubic',axis:'xyz'.indexOf(q.axis),
   D:p.dmi?q.D*1e6:0,S:p.surface?q.Ks*1e6/t:0,ell:sqrt(2*A/(mu0*Ms**2))}
 })
 const coupled=!p.elastic?null:geom.stats||geom.nz>1?compositeElasticity(p,geom):elasticity(p)
 const total=volume.reduce((a,b)=>a+b),Ms=props.reduce((a,b,i)=>a+b.Ms*volume[i],0)/total
 const ell=Math.min(...props.map(q=>q.ell))
 const maxMs=Math.max(...props.map(q=>q.Ms))
 const local=cells.map(c=>props[c.group])
 const adj=cells.map(({i,j,layer,grain},a)=>{
  const neighbors=[],u=local[a]
  for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
   const k=index.get(x+y*nx)
   if(x<0||x>=nx||k==null)continue
   const b=k+N*layer,v=local[b],h=x===i?dy:dx
   const factor=grain===cells[b].grain?1:p.coupling
   const A=u.A?factor*2*u.A*v.A/(u.A+v.A):0,D=(u.D+v.D)/2
   neighbors.push({b:3*b,w:2*A/h**2,ux:(x-i)*D/dx,uy:(y-j)*D/dy})
  }
  return neighbors
 })
 let scale=0
 for(let a=0;a<cells.length;a++){
  const q=local[a]
  const bonds=adj[a].reduce((s,e)=>s+2*e.w+Math.abs(e.ux)+Math.abs(e.uy),0)
  scale=Math.max(scale,(bonds+2*q.J+2*Math.abs(q.K)*(q.cubic?3:1)+2*Math.abs(q.S))/q.Ms)
 }
 scale+=hypot(...field)+(p.demag===false?0:mu0*maxMs)+(coupled?.bound||0)
 const limit=scale?Math.min(1,.15/(.17608596*scale)):1
 if(limit<.00001)throw Error('セルが小さすぎます。試料寸法または分割数を見直してください。')
 return {...geom,index,nx,ny,dx,dy,Ms,ell,field,coupled,limit,total,props,local,adj}
}

export function layerTensor(dx,dy,A,B,x,y){
 return A.layer===B.layer?[...tensor(dx,dy,A.t,x,y),0,0]:prism(dx,dy,A.t,B.t,x,y,A.z-B.z,f,g)
}
function strayField(grid,fast){
 const {nx,ny,nz,dx,dy,cells}=grid
 if(nz>1)return stackField(grid,(A,B,x,y)=>layerTensor(dx,dy,A,B,x,y).map(v=>-mu0*v),fast)
 const kernel=(x,y)=>tensor(dx,dy,cells[0].t,x,y).map(v=>-mu0*v)
 if(fast)return demagFFT(nx,ny,cells,kernel)
 const width=2*nx-1,center=nx-1+width*(ny-1)
 const D=new Float64Array(4*width*(2*ny-1))
 const offsets=Int32Array.from(cells,({i,j})=>4*(i+j*width))
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const k=kernel(x,y)
  for(const u of [x,-x])for(const v of [y,-y]){
   const q=4*(center+u+v*width)
   D[q]=k[0];D[q+1]=k[1];D[q+2]=k[2];D[q+3]=u*v<0?-k[3]:k[3]
  }
 }
 const out=new Float64Array(3*cells.length)
 return M=>{
  for(let a=0;a<cells.length;a++){
   let X=0,Y=0,Z=0
   for(let b=0,j=0,base=4*center+offsets[a];b<M.length;b+=3,j++){
    const q=base-offsets[j]
    X+=D[q]*M[b]+D[q+3]*M[b+1];Y+=D[q+3]*M[b]+D[q+1]*M[b+1];Z+=D[q+2]*M[b+2]
   }
   out[3*a]=X;out[3*a+1]=Y;out[3*a+2]=Z
  }
  return out
 }
}
export function solver(p,forceFFT=false,probe=null){
 const grid=mesh(p)
 const {cells,local,media,volume,adj,planeSize:N,total,Ms,field,coupled,limit,initial:m}=grid
 const {dt,steps}=timing(p),mode=isCycle(p)?waveform(p):null,amplitude=field[0]
 if(dt>limit)throw Error('時間刻みを '+(Math.floor(limit*1e5)/1e5)+' ps 以下にしてください。')
 const n=cells.length,flip=flipStep(p)
 if(flip!==null)field[0]*=-1
 if(mode)field[0]=amplitude*driveFactor(mode,0)
 const convolve=p.demag===false?null:strayField(grid,forceFFT||n>320)
 const surrogate=convolve&&p.demagInterval>1?demagSurrogate(convolve,grid,
  t=>tensor(grid.dx,grid.dy,t).slice(0,3).map(v=>-mu0*v),p.demagInterval,flip,probe):null
 const k1=m.slice(),k2=m.slice(),temp=m.slice(),M=m.slice()
 const inter=p.mode==='layers'&&p.interlayer
 let mechanical,energies,torque2,meanX
 function rhs(v,out,record=true){
  if(record){torque2=0;meanX=0}
  mechanical=coupled?.solve(v)
  if(convolve)for(let a=0;a<n;a++){
   const s=local[a].Ms,i=3*a
   M[i]=s*v[i];M[i+1]=s*v[i+1];M[i+2]=s*v[i+2]
  }
  const B=surrogate?surrogate.evaluate(M,step,record):convolve?.(M)
  let demag=0,exchange=0,dmi=0,crystal=0,surface=0,zeeman=0,interlayer=0
  for(let a=0;a<n;a++){
   const i=3*a,x=v[i],y=v[i+1],z=v[i+2],q=local[a],s=q.Ms,t=q.t
   let X=B?B[i]:0,Y=B?B[i+1]:0,Z=B?B[i+2]:0
   if(record){
    demag-=t*s*(X*x+Y*y+Z*z)/2
    surface+=t*q.S*(1-z*z)
    zeeman-=t*s*(field[0]*x+field[1]*y+field[2]*z)
    meanX+=t*s*x
   }
   for(const {b,w,ux,uy} of adj[a]){
    const dx=v[b]-x,dy=v[b+1]-y,dz=v[b+2]-z
    if(record&&b>i){
     exchange+=t*w/2*(dx*dx+dy*dy+dz*dz)
     dmi+=t*(ux*(z*v[b]-x*v[b+2])+uy*(z*v[b+1]-y*v[b+2]))
    }
    X+=(w*dx+ux*v[b+2])/s;Y+=(w*dy+uy*v[b+2])/s;Z+=(w*dz-ux*v[b]-uy*v[b+1])/s
   }
   if(inter){
    for(let d=-1;d<=1;d+=2){
     const b=i+3*N*d
     if(b<0||b>=v.length)continue
     const J=media[cells[a].layer+(d>0?1:0)].J*1e6
     if(record&&d>0)interlayer-=J*(x*v[b]+y*v[b+1]+z*v[b+2])
     const factor=J/(s*t)
     X+=factor*v[b];Y+=factor*v[b+1];Z+=factor*v[b+2]
    }
   }
   const tensorField=coupled?.fields?.[a]??mechanical?.field
   if(tensorField){
    const [xx,yy,zz,xy,yz,zx]=tensorField
    X+=xx*x+xy*y+zx*z;Y+=xy*x+yy*y+yz*z;Z+=zx*x+yz*y+zz*z
   }
   Z+=2*q.S*z/s
   if(q.K){
    const R=cells[a].rotation,k=2*q.K/s
    if(!q.cubic){
     const j=q.axis*3,u=R[j]*x+R[j+1]*y+R[j+2]*z
     if(record)crystal+=t*q.K*(1-u*u)
     X+=k*u*R[j];Y+=k*u*R[j+1];Z+=k*u*R[j+2]
    }else{
     const u=R[0]*x+R[1]*y+R[2]*z,h=R[3]*x+R[4]*y+R[5]*z,l=R[6]*x+R[7]*y+R[8]*z
     if(record)crystal+=t*q.K*(u*u*h*h+h*h*l*l+l*l*u*u)
     const U=-k*u*(h*h+l*l),H=-k*h*(l*l+u*u),L=-k*l*(u*u+h*h)
     X+=R[0]*U+R[3]*H+R[6]*L;Y+=R[1]*U+R[4]*H+R[7]*L;Z+=R[2]*U+R[5]*H+R[8]*L
    }
   }
   X+=field[0];Y+=field[1];Z+=field[2]
   const cx=y*Z-z*Y,cy=z*X-x*Z,cz=x*Y-y*X
   if(record)torque2=Math.max(torque2,cx*cx+cy*cy+cz*cz)
   const alpha=q.alpha,h=-.17608596/(1+alpha*alpha)
   out[i]=h*(cx+alpha*(y*cz-z*cy))
   out[i+1]=h*(cy+alpha*(z*cx-x*cz))
   out[i+2]=h*(cz+alpha*(x*cy-y*cx))
  }
  if(!record)return
  meanX/=total
  energies={exchange:exchange/total,demag:demag/total,crystal:crystal/total,
   zeeman:zeeman/total,dmi:dmi/total,surface:surface/total,
   magnetoelastic:mechanical?.magnetoelastic??0,
   elastic:p.boundary==='fixed'&&p.includeElastic===false?0:mechanical?.elastic??0}
  if(inter)energies.interlayer=interlayer/total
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
 let step=0,E=rhs(m,k1),work=0,jump=0
 const E0=E
 function tick(){
  const prev=meanX,oldField=field[0]
  advance(temp,k1,k1)
  step++
  if(mode)field[0]=amplitude*driveFactor(mode,(step>steps&&mode!=='sinc'?step%steps:step)/steps)
  rhs(temp,k2,false);advance(m,k1,k2)
  if(step===flip)field[0]*=-1
  E=rhs(m,k1)
  jump=step===flip?-2*meanX*field[0]:0
  work+=step===flip?jump:-(prev+meanX)/2*(field[0]-oldField)
  if(!Number.isFinite(E))throw Error('計算が不安定です。時間刻みを小さくしてください。')
 }
 function snapshot(){
  const avg=[0,0,0],groups=media.map(()=>[0,0,0])
  let minDot=1
  for(let a=0;a<n;a++){
   const i=3*a,q=local[a],g=cells[a].group
   for(let k=0;k<3;k++){
    avg[k]+=m[i+k]*q.t*q.Ms/(total*Ms)
    groups[g][k]+=m[i+k]*q.t/volume[g]
   }
   for(const {b,w} of adj[a])if(b>i&&w)minDot=Math.min(minDot,m[i]*m[b]+m[i+1]*m[b+1]+m[i+2]*m[b+2])
  }
  const angle=Math.acos(Math.max(-1,minDot))*180/PI
  return {step,time:step*dt,avg,groups,E,energies,angle,work,loss:E0+work-E,
   maxTorque:sqrt(torque2),mechanical,hx:field[0]*1000,jump,m:m.slice()}
 }
 return {tick,snapshot,demag:surrogate?.stats,cellCount:n,get mx(){return meanX/Ms}}
}

// Unique sign change of the transverse average, interpolated in nm.
export function wallCenter(grid,m,component,layer=0){
 const sums=new Float64Array(grid.nx),counts=new Uint32Array(grid.nx)
 grid.cells.forEach(({i,layer:l=0,group=0},j)=>{if(l===layer){sums[i]+=m[3*j+component]*(grid.props?.[group].Ms??1);counts[i]++}})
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
