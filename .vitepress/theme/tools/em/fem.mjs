import {fieldGrid,isCoil,isShield} from './field-models.mjs'
import {eps0} from './wave-models.mjs'
const mu0=Math.PI*4e-7

// In-place complex symmetric band elimination. P1 triangles on a structured
// grid couple at most one row plus one node away. No conjugation in LDL^T.
function solve(A,B,r,s,bw){
 const N=r.length
 for(let i=0;i<N;i++){
  const start=i*bw,ar=A[start],ai=B[start],den=ar**2+ai**2
  if(!(den>0))throw Error('境界条件と材料定数を確認してください。')
  const stop=Math.min(bw,N-i)
  for(let d=1;d<stop;d++){
   const x=A[start+d],y=B[start+d]
   if(!x&&!y)continue
   const u=(ar*x+ai*y)/den,v=(ar*y-ai*x)/den,j=i+d
   r[j]-=u*r[i]-v*s[i];s[j]-=v*r[i]+u*s[i]
   for(let k=start+d,l=j*bw;k<start+stop;k++,l++){
    A[l]-=u*A[k]-v*B[k];B[l]-=v*A[k]+u*B[k]
   }
  }
 }
 for(let i=N-1;i>=0;i--){
  const start=i*bw,a=A[start],b=B[start],det=a*a+b*b
  let x=r[i],y=s[i]
  for(let d=1;d<Math.min(bw,N-i);d++){
   x-=A[start+d]*r[i+d]-B[start+d]*s[i+d]
   y-=A[start+d]*s[i+d]+B[start+d]*r[i+d]
  }
  r[i]=(x*a+y*b)/det;s[i]=(y*a-x*b)/det
 }
}
// Static systems have real coefficients and excitation. Keep the complex
// solver's operation order (including the squared pivots) for identical rounding.
function solveReal(A,r,bw){
 const N=r.length
 for(let i=0;i<N;i++){
  const start=i*bw,ar=A[start],den=ar**2
  if(!(den>0))throw Error('境界条件と材料定数を確認してください。')
  const stop=Math.min(bw,N-i)
  for(let d=1;d<stop;d++){
   const x=A[start+d]
   if(!x)continue
   const u=(ar*x)/den,j=i+d
   r[j]-=u*r[i]
   for(let k=start+d,l=j*bw;k<start+stop;k++,l++)A[l]-=u*A[k]
  }
 }
 for(let i=N-1;i>=0;i--){
  const start=i*bw,a=A[start],det=a*a
  let x=r[i]
  for(let d=1;d<Math.min(bw,N-i);d++)x-=A[start+d]*r[i+d]
  r[i]=(x*a)/det
 }
}
function assemble(p,g){
 const {n,h,mag,axis,ac,fixed}=g,N=fixed.length,bw=n+2,d=g.dx*.001
 const A=new Float64Array(N*bw),B=ac?new Float64Array(N*bw):null,r=new Float64Array(N),s=new Float64Array(N)
 for(let i=0;i<N;i++)if(Number.isFinite(fixed[i])){A[i*bw]=1;r[i]=fixed[i]}
 // Right-angle vertex followed by its horizontal and vertical neighbors.
 const gx=[-1,1,0],gy=[1,0,-1],sign=axis?-1:1
 for(let j=0,k=0;j<h;j++)for(let i=0;i<n;i++,k++){
  const origin=j*(n+1)+i
  for(const dir of [1,-1]){
   const o=dir===1?origin:origin+n+2,ids=[o,o+dir,o+dir*(n+1)]
   // Pair both triangles at the radial midpoint (exact for uniform axial B).
   const rad=axis?(i+.5)*d:1
   const weight=mag?1/(mu0*g.mu[k]*rad):p.mode==='electro'?eps0*g.eps[k]:g.sigma[k]
   for(let a=0;a<3;a++){
    const row=ids[a]
    if(Number.isFinite(fixed[row]))continue
    if(mag)r[row]+=g.J[k]*d*d/6+sign*dir*d*weight*.5*(gy[a]*g.mx[k]-gx[a]*g.my[k])
    if(ac)B[row*bw]+=2*Math.PI*p.freq*g.sigma[k]*d*d/(6*rad)
    for(let b=0;b<3;b++){
     const col=ids[b],v=.5*weight*(gx[a]*gx[b]+gy[a]*gy[b])
     if(Number.isFinite(fixed[col]))r[row]-=v*fixed[col]
     else if(col>=row)A[row*bw+col-row]+=v
    }
   }
  }
 }
 if(ac)solve(A,B,r,s,bw)
 else solveReal(A,r,bw)
 return [r,s]
}
function derive(p,g,[real,imag]){
 const {n,h,mag,axis,ac,mu,sigma,eps,J,sec}=g,d=g.dx*.001,w=2*Math.PI*p.freq
 const names=mag?['B','Bx','By','H','A','flux','J','loss']:['V','E','Ex','Ey',...(p.mode==='current'?['J','loss']:['D'])]
 const values={},quadrature={}
 for(const key of names){values[key]=new Float64Array(n*h);quadrature[key]=new Float64Array(n*h)}
 const put=(key,k,a,b=0)=>{values[key][k]=a;quadrature[key][k]=b}
 let energy=0,power=0,link=0,linkI=0,mutual=0,mutualI=0,force=0
 for(let j=0,k=0;j<h;j++)for(let i=0;i<n;i++,k++){
  const a=j*(n+1)+i,b=a+1,c=a+n+1,e=c+1
  const radius=axis?(i+.5)*d:1,dV=d*d*(axis?2*Math.PI*radius:p.depth*.001)
  function gradients(q){
   return [(q[a]+q[b]+q[c]+q[e])*.25,(q[b]-q[a]+q[e]-q[c])/(2*d),(q[a]-q[c]+q[b]-q[e])/(2*d),
    ((q[b]-q[a])**2+(q[c]-q[a])**2+(q[c]-q[e])**2+(q[b]-q[e])**2)/(2*d*d)]
  }
  const [v,x,y,sq]=gradients(real),[vi,xi,yi]=gradients(imag)
  if(mag){
   const sign=axis?-1:1,bx=sign*y/radius,by=-sign*x/radius,ix=sign*yi/radius,iy=-sign*xi/radius
   const B=Math.hypot(bx,by,ix,iy),A=v/radius,Ai=vi/radius
   // Use the same nodal weights as the two P1 triangles in assemble().
   // Squaring the cell average loses power where the current changes rapidly.
   const avg=q=>(q[a]+2*q[b]+2*q[c]+q[e])/(6*radius)
   const norm2=i=>real[i]**2+imag[i]**2
   const loss=ac&&sigma[k]?.5*sigma[k]*w*w*(norm2(a)+2*norm2(b)+2*norm2(c)+norm2(e))/(6*radius**2):0
   put('B',k,B);put('Bx',k,bx,ix);put('By',k,by,iy);put('flux',k,v,vi);put('A',k,A,Ai)
   put('H',k,Math.hypot(bx-g.mx[k],by-g.my[k],ix,iy)/(mu0*mu[k]))
   put('J',k,J[k]+sigma[k]*w*Ai,-sigma[k]*w*A);put('loss',k,loss)
   energy+=.5*B*B/(mu0*mu[k])*dV
   power+=loss*dV
   if(J[k]){link+=J[k]*avg(real)*dV;linkI+=J[k]*avg(imag)*dV}
   if(sec[k]){mutual+=sec[k]*avg(real)*dV;mutualI+=sec[k]*avg(imag)*dV}
   if(p.model==='pair'&&j===h/2)force+=(by*by-bx*bx)*d*p.depth*.001/(2*mu0)
  }else{
   const E=Math.hypot(x,y)
   put('V',k,v);put('Ex',k,-x);put('Ey',k,-y);put('E',k,E)
   if(p.mode==='electro'){
    put('D',k,E*eps0*eps[k]);energy+=.5*eps0*eps[k]*sq*dV
   }else{
    put('J',k,E*sigma[k]);put('loss',k,sq*sigma[k]);power+=sq*sigma[k]*dV
   }
  }
 }
 const center=Math.floor(h/2)*n+(axis?0:Math.floor(n/2))
 const metrics={}
 if(mag){
  metrics.center=values.B[center];metrics.maxB=Math.max(...values.B)
  if(isCoil(p)){
   metrics.L=link/p.current**2
   if(ac){metrics.Rac=-w*linkI/p.current**2;metrics.X=w*metrics.L}
   if(p.model==='transformer'){
    metrics.M=Math.hypot(mutual,mutualI)/p.current
    metrics.emf=w*metrics.M*p.current
   }
   const samples=[]
   for(let j=0;j<h;j++)if(Math.abs(j+.5-h/2)<.05*h)samples.push(values.B[j*n+(axis?0:Math.floor(n/2))])
   metrics.uniform=100*(Math.max(...samples)-Math.min(...samples))/(metrics.center||1)
  }
  if(p.model==='pair')metrics.force=force
  if(isShield(p))metrics.shield=p.external*.001/(metrics.center||1e-30)
  if(ac){
   metrics.power=power
   if(sigma.some(v=>v>0))metrics.skin=1000/Math.sqrt(Math.PI*p.freq*mu0*Math.max(...mu)*Math.max(...sigma))
  }
 }else if(p.mode==='electro'){
  metrics.C=2*energy/p.voltage**2;metrics.energy=energy;metrics.maxE=Math.max(...values.E)
 }else{
  metrics.I=power/p.voltage;metrics.R=p.voltage/metrics.I;metrics.power=power
  if(p.model!=='four')metrics.conductivity=1/(metrics.R*p.depth*.001)
  if(p.model==='four')metrics.R4=(real[g.four[1]]-real[g.four[2]])/metrics.I
 }
 return {values,quadrature,metrics}
}
function effectiveMu(B,points){
 const index=points.findIndex(q=>q[1]>=B)
 if(index<0){
  const [H,b]=points.at(-1)
  return B/(mu0*H+B-b)
 }
 if(index===0)return points[1][1]/(mu0*points[1][0])
 const [x,y]=points[index-1],[u,v]=points[index]
 return B/(mu0*(x+(B-y)*(u-x)/(v-y)))
}
// Exact harmonic diffusion for individually insulated, infinitely long
// sheets. Scale cosh and sinh to keep both exponents non-positive.
function sheet(p,g){
 const {n,h,dx,tag}=g,N=n*h
 const period=p.thick/(p.model==='skin'?1:p.layers)
 const a=period*(p.model==='skin'?.5:.39)*.001
 const delta=1/Math.sqrt(Math.PI*p.freq*mu0*p.mu*p.sigma),H=p.external*.001/mu0
 const values={},quadrature={}
 for(const k of ['B','Bx','By','H','J','loss','flux']){
  values[k]=new Float64Array(N);quadrature[k]=new Float64Array(N)
 }
 const decay=x=>[Math.exp(-x)*Math.cos(x),-Math.exp(-x)*Math.sin(x)]
 const [u,v]=decay(2*a/delta),den=(1+u)**2+v*v
 let power=0,fr=0,fi=0
 for(let i=0;i<n;i++){
  const x=(((i+.5-n/2)*dx+p.thick/2)%period-period/2)*.001
  let hr=H,hi=0,jr=0,ji=0
  if(tag[i]&&Number.isFinite(delta)){
   const [b,c]=decay(Math.max(0,(a-x)/delta)),[e,f]=decay(Math.max(0,(a+x)/delta))
   const re=(z,t)=>H*(z*(1+u)+t*v)/den,im=(z,t)=>H*(t*(1+u)-z*v)/den
   hr=re(b+e,c+f);hi=im(b+e,c+f)
   const r=re(b-e,c-f),s=im(b-e,c-f)
   jr=(r-s)/delta;ji=(r+s)/delta
  }
  const mu=g.mu[i]*mu0,loss=tag[i]&&p.sigma?(jr*jr+ji*ji)/(2*p.sigma):0
  fr-=mu*hr*dx*.001;fi-=mu*hi*dx*.001
  for(let k=i;k<N;k+=n){
   values.H[k]=Math.hypot(hr,hi);values.B[k]=values.H[k]*mu
   values.By[k]=hr*mu;quadrature.By[k]=hi*mu
   values.J[k]=jr;quadrature.J[k]=ji;values.loss[k]=loss
   values.flux[k]=fr;quadrature.flux[k]=fi
  }

 }
 // Integrate the two surface fluxes analytically, even for a subcell skin depth.
 if(p.sigma>0){
  const t=2*a/delta,z=Math.exp(-t)
  const factor=t<.001?t**3/6:(1-z*z-2*z*Math.sin(t))/(1+z*z+2*z*Math.cos(t))
  power=H*H*factor/(p.sigma*delta)*p.width*p.depth*1e-6*(p.model==='skin'?1:p.layers)
 }
 const metrics={power,maxB:Math.max(...values.B),center:values.B[n/2]}
 if(Number.isFinite(delta))metrics.skin=delta*1000
 return {values,quadrature,metrics,warnings:g.warnings}
}
export function fem(p,progress=()=>{}){
 if(['skin','laminate'].includes(p.model))return sheet(p,fieldGrid(p))
 const g=fieldGrid(p),nonlinear=p.muModel==='bh',limit=nonlinear?p.maxIter:1
 let result,residual=0
 for(let iter=1;iter<=limit;iter++){
  result=derive(p,g,assemble(p,g))
  progress(iter/limit)
  if(!nonlinear)break
  residual=0
  for(let k=0;k<g.mu.length;k++)if(g.tag[k]===2){
   const next=effectiveMu(result.values.B[k],p.bh)
   residual=Math.max(residual,Math.abs(next/g.mu[k]-1))
   g.mu[k]=Math.exp(.75*Math.log(g.mu[k])+.25*Math.log(next))
  }
  result.metrics.iterations=iter;result.metrics.residual=residual
  if(residual<p.tolerance)break
 }
 if(residual>p.tolerance)g.warnings.push('非線形反復が許容誤差に達していません。反復上限を増やしてください。')
 if(!Object.values(result.metrics).every(Number.isFinite))throw Error('解析結果が不定です。寸法と励磁条件を確認してください。')
 return {...result,warnings:g.warnings}
}
