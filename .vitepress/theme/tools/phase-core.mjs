import {plan} from './field-fft.mjs'

import {extended,gasR,orderT,landauA} from './phase-extensions.mjs'

export const field=n=>new Float64Array(n*n)
export const h=x=>x*x*(3-2*x)
export const dh=x=>6*x*(1-x)
export const clamp=x=>Math.min(1,Math.max(0,x))

export function grid(n,periodic){
 const left=[],right=[],up=[],down=[]
 for(let i=0;i<n*n;i++){
  const x=i%n, y=Math.floor(i/n), edge=periodic?n-1:0
  left.push(x?i-1:i+edge)
  right.push(x<n-1?i+1:i-edge)
  up.push(y?i-n:i+n*edge)
  down.push(y<n-1?i+n:i-n*edge)
 }
 return [left,right,up,down].map(a=>Int32Array.from(a))
}

// Scalar reduction of 2D homogeneous microelasticity. For a traceless
// eigenstrain q diag(1,-1) the incompatible transverse component is
// q_hat * (ky²-kx²)/|k|². The uniform strain can relax freely at k=0.
// The clamped model instead penalizes q at every site, including k=0.
export function elasticity({n,elastic,strength}){
 const force=field(n)
 if(!elastic||elastic==='off')return ()=>force
 if(elastic==='fixed')return q=>{
  for(let i=0;i<q.length;i++)force[i]=strength*q[i]
  return force
 }
 const imag=field(n),kernel=field(n),row=plan(n,1),column=plan(n,n)
 function fft(back){
  for(let i=0;i<n;i++)row(force,imag,i*n,back)
  for(let i=0;i<n;i++)column(force,imag,i,back)
 }
 for(let i=1;i<kernel.length;i++){
  const x=i%n,y=Math.floor(i/n),a=Math.min(x,n-x)**2,b=Math.min(y,n-y)**2
  kernel[i]=strength*((a-b)/(a+b))**2/(n*n)
 }
 return q=>{
  force.set(q);imag.fill(0);fft(false)
  for(let i=0;i<q.length;i++){force[i]*=kernel[i];imag[i]*=kernel[i]}
  fft(true)
  return force
 }
}

export function dots(n,count,radius,rng){
 // Jittered centres, sampled without replacement.
 const m=Math.ceil(Math.sqrt(count)),pitch=n/m,sites=Array.from({length:m*m},(_,i)=>i)
 return Array.from({length:count},()=>{
  const [i]=sites.splice(Math.floor(rng()*sites.length),1)
  return [(i%m+.35+.3*rng())*pitch,(Math.floor(i/m)+.35+.3*rng())*pitch,
    Math.min(.39*pitch,radius*(.55+.8*rng()))]
 })
}
export function distance(x,y,n,periodic,sites){
 let best=Infinity
 for(const [cx,cy,r] of sites){
  let a=Math.abs(x-cx),b=Math.abs(y-cy)
  if(periodic){a=Math.min(a,n-a);b=Math.min(b,n-b)}
  best=Math.min(best,Math.hypot(a,b)-r)
 }
 return best
}

// x is the solver variable, c = 0.5 + 0.35 x is the mole fraction.
export function mixingPotential(p,x,derivative=false){
 const c=.5+.35*x,rt=gasR*p.temperature
 if(!(c>0&&c<1))throw Error('濃度が範囲外です。移動度または相互作用を下げてください。')
 const L=p.interaction+p.asymmetry*(2*c-1)
 return derivative?.35*(rt*Math.log(c/(1-c))+(1-2*c)*L+2*p.asymmetry*c*(1-c)):
  rt*(c*Math.log(c)+(1-c)*Math.log1p(-c))+c*(1-c)*L
}
export function scalarPotential(p,x,step=0){
 if(p.mode==='spinodal'&&extended(p))return mixingPotential(p,x)
 // f = ax²/2 + bx⁴/4 + cx⁶/6. Same coefficients for the solver and plot.
 const [a,b,c]=coefficients(p,step)
 return x*x*(a/2+x*x*(b/4+x*x*c/6))-(p.mode==='martensite'&&extended(p)?p.stressBias*x:0)
}
export function coefficients(p,step=0){
 if(!p.useLocal)return [0,0,0]
 const a=p.mode==='order'&&extended(p)?landauA(p,step):p.a??p.quad
 return p.well==='sixth'?[a,p.quartic6,p.sixth]:[a,p.quartic,0]
}

// Four-connected precipitates on the periodic grid, thresholded at c=0.5.
function clusters(x,neighbors){
 const seen=new Uint8Array(x.length),stack=[]
 let particles=0,sum=0,largestArea=0
 for(let i=0;i<x.length;i++){
  if(seen[i]||x[i]<=0)continue
  stack.push(i);seen[i]=1
  let area=0
  while(stack.length){
   const j=stack.pop()
   area++
   for(const adj of neighbors){
    const q=adj[j]
    if(!seen[q]&&x[q]>0){stack.push(q);seen[q]=1}
   }
  }
  particles++;sum+=2*Math.sqrt(area/Math.PI)
  largestArea=Math.max(largestArea,area)
 }
 return {particles,diameter:particles?sum/particles:0,largestArea}
}

export function scalarModel(p,neighbors,rng){
 const {n,mode,mobility}=p,kappa=p.useGradient?p.kappa:0,[l,r,u,d]=neighbors
 const conserved=mode==='spinodal'||mode==='precip', order=mode==='order'
 const mixing=mode==='spinodal'&&extended(p),variable=mode==='precip'&&extended(p)
 const scheduled=order&&extended(p),biased=mode==='martensite'&&extended(p)
 const stress=biased?p.stressBias:0
 const [,b,c]=coefficients(p)
 let stepIndex=0
 // Preserve the original time scale at the reference coefficients.
 const stiff=conserved?(c>1||b>1||b<0||p.strength>1&&p.elastic!=='off'):
  (c>0&&c<1||order&&p.elastic!=='off'&&p.strength>1)
 const dt=mixing?.009:scheduled&&p.well==='sixth'?.045:conserved?(stiff?.009:.019):(stiff?.05:.09)
 const x=field(n),mu=field(n),q=field(n),elastic=elasticity(p)
 const sites=mode==='precip'?dots(n,p.count,p.radius,rng):[]
 let mean=0
 for(let i=0;i<x.length;i++){
  if(sites.length){
   const dist=distance(i%n+.5,Math.floor(i/n)+.5,n,true,sites)
   x[i]=p.matrix+(1-p.matrix)*.5*(1-Math.tanh(dist/Math.sqrt(2*(kappa||.65))))
  }else x[i]=(2*rng()-1)*p.noise
  mean+=x[i]
 }
 if(mode==='spinodal')for(let i=0;i<x.length;i++)x[i]+=(p.mean-.5)/.35-mean/x.length
 const initial=sites.length?x.slice():null
 const localM=mixing||variable?field(n):null
 const increments=localM?field(n):null
 function transfer(i,j){
  const a=localM[i],b=localM[j]
  const flux=dt*2*a*b/(a+b)*(mu[j]-mu[i])
  increments[i]+=flux;increments[j]-=flux
 }

 function evaluate(snapshot){
  let energy=0,strain=0,total=0,sq=0,amount=0,positive=0
  const [a]=coefficients(p,stepIndex)
  for(let i=0;i<x.length;i++)q[i]=order?x[i]*x[i]:x[i]
  const force=elastic(q)
  for(let i=0;i<x.length;i++){
   const v=x[i],z=v*v,lap=x[l[i]]+x[r[i]]+x[u[i]]+x[d[i]]-4*v
   mu[i]=(mixing?mixingPotential(p,v,true):v*(a+z*(b+c*z)))-stress-kappa*lap+force[i]*(order?2*v:1)
   if(localM)localM[i]=mobility*(mixing?1-.49*z:1+(p.mobilityRatio-1)*h(clamp((v+1)/2)))
   if(snapshot){
    energy+=(mixing?mixingPotential(p,v):z*(a/2+z*(b/4+z*c/6)))-stress*v-.5*kappa*v*lap
    if(v>0)positive++
    strain+=.5*q[i]*force[i]
    total+=v;sq+=z;amount+=conserved?Number(v>0):Math.abs(v)
   }
  }
  if(!snapshot)return
  const size=x.length,m=total/size
  const metrics=conserved?{
   ...(sites.length?clusters(x,neighbors):{}),
   deviation:.35*Math.sqrt(Math.max(0,sq/size-m*m)),mean:.5+.35*m,rich:100*amount/size
  }:{amplitude:amount/size,meanEta:m}
  const fields=[conserved?x.map(v=>.5+.35*v):x,mu]
  if(initial)fields.push(x.map((v,i)=>.35*(v-initial[i])))
  if(p.elastic!=='off')fields.push(force)
  if(localM)fields.push(localM)
  if(biased)metrics.positive=100*positive/size
  if(scheduled){metrics.scheduleT=orderT(p,stepIndex);metrics.landau=a}
  return {fields,metrics:{
   ...metrics,energy:(energy+strain)/size,elasticEnergy:strain/size}}
 }
 return {dt,frame:()=>evaluate(true),step(t){
  stepIndex=t
  evaluate(false)
  if(localM){
   increments.fill(0)
   for(let i=0;i<x.length;i++){transfer(i,r[i]);transfer(i,d[i])}
   for(let i=0;i<x.length;i++)x[i]+=increments[i]
   return
  }
  for(let i=0;i<x.length;i++)x[i]+=dt*mobility*(conserved?
   mu[l[i]]+mu[r[i]]+mu[u[i]]+mu[d[i]]-4*mu[i]:-mu[i])
 }}
}
