import {field,h,dh,clamp} from './phase-core.mjs'

import {extended,dissolutionDrive} from './phase-extensions.mjs'

// Mode III. Relax the unit-load displacement, then scale by the imposed
// shear. Each bond uses the mean stiffness of its endpoints. Its energy
// derivative is split consistently between both damage degrees of freedom.
export function fractureModel(p,[l,r,u,d]){
 const {n,length,gc,steps,notch}=p,at1=p.law==='at1',factor=gc/(at1?8/3:2)
 const load=p.useStrain?p.load:0,G=p.useStrain?p.shear:0
 const localCost=p.useFracture?factor/length:0,gradientCost=p.useGradient?factor*length:0
 const size=n*n,z=field(n),damage=field(n),g=field(n),psi=field(n),delta=field(n)
 // Bound the explicit damage step for the largest eigenvalue of -laplacian (8).
 const layered=extended(p)
 const weight=Float64Array.from({length:size},(_,i)=>
  layered&&Math.abs((i%n+.5)/n-p.layerX)<=p.layerWidth/2?p.toughRatio:1)
 const stableStep=1.8/(16*gradientCost+(at1?0:2*localCost))
 const dt=Math.min(.08,stableStep)
 // Keep the same load duration when the toughest layer needs smaller steps.
 const substeps=layered?Math.max(1,Math.ceil(dt*p.toughRatio/stableStep)):1
 let strain=0
 for(let i=0;i<size;i++){
  const y=Math.floor(i/n)
  z[i]=(n-1)/2-y
  if(Math.abs(y-(n-1)/2)<1&&i%n<notch*n)damage[i]=1
 }
 function relax(){
  if(!G)return
  for(let i=0;i<size;i++)g[i]=(1-damage[i])**2+.0001
  for(let sweep=0;sweep<10;sweep++)for(let i=n;i<size-n;i++){
   const a=l[i],b=r[i],c=u[i],e=d[i]
   const A=a===i?0:g[i]+g[a], B=i===b?0:g[i]+g[b], C=g[i]+g[c], D=g[i]+g[e]
   z[i]+=1.8*((A*z[a]+B*z[b]+C*z[c]+D*z[e])/(A+B+C+D)-z[i])
  }
  for(let i=0;i<size;i++){
   const v=z[i]
   psi[i]=G*.25*((z[l[i]]-v)**2+(z[r[i]]-v)**2+(z[u[i]]-v)**2+(z[d[i]]-v)**2)
  }
 }
 relax()
 function damageStep(t){
  strain=load*Math.min(1,t/(steps*.7))
  for(let i=0;i<size;i++){
   const v=damage[i],w=weight[i]
   // Face coefficients match the derivative of the bond energies in frame().
   const lap=(w+weight[l[i]])*(damage[l[i]]-v)+(w+weight[r[i]])*(damage[r[i]]-v)
    +(w+weight[u[i]])*(damage[u[i]]-v)+(w+weight[d[i]])*(damage[d[i]]-v)
   delta[i]=Math.max(0,2*(1-v)*strain**2*psi[i]-w*localCost*(at1?1:2*v)+gradientCost*lap)
  }
  for(let i=0;i<size;i++)damage[i]=clamp(damage[i]+dt/substeps*delta[i])
  // Return displacement and energy for the updated damage, not the previous step.
  relax()
 }
 function step(t){
  for(let j=1;j<=substeps;j++)damageStep(t-1+j/substeps)
 }
 function frame(){
  let tip=0,energy=0,elasticEnergy=0,mean=0
  const local=field(n)
  for(let i=0;i<size;i++){
   const v=damage[i]
   if(v>=.8)tip=Math.max(tip,i%n+1)
   mean+=v
   local[i]=((1-v)**2+.0001)*strain**2*psi[i];elasticEnergy+=local[i]
   energy+=weight[i]*localCost*(at1?v:v*v)+.5*gradientCost*((weight[i]+weight[r[i]])*(damage[r[i]]-v)**2+
    (weight[i]+weight[d[i]])*(damage[d[i]]-v)**2)
  }
  const fields=[damage,z.map(v=>v*strain),local]
  if(layered)fields.push(weight.map(w=>gc*w))
  return {fields,metrics:{
   tip,strain,damage:mean/size,energy:(energy+elasticEnergy)/size,elasticEnergy:elasticEnergy/size}}
 }
 return {dt,step,frame}
}

// Dissolving metal (phi=1) in contact with electrolyte (phi=0).
// An open bath at the top fixes c=0. All remaining faces have zero flux.
export function corrosionModel(p,[l,r,u,d]){
 const {n,pit,mobility}=p,size=n*n,dt=.075
 const phi=field(n),c=field(n),mu=field(n),rate=field(n)
 const sat=p.sat,A=p.useMix?p.curvature:0,delta=1-sat
 const drive=dissolutionDrive(p),diffusion=p.useMix?p.diffusion:0
 const k=p.useGradient?p.kappa:0,W=p.useBarrier?p.barrier:0
 let initial=0
 for(let i=0;i<size;i++){
  const x=i%n+.5-n/2,y=Math.floor(i/n)+.5-n*.23
  const depth=Math.max(0,pit*pit-x*x)**.5
  phi[i]=.5*(1+Math.tanh((y-depth)/1.2))
  c[i]=i<n?0:h(phi[i]);initial+=h(phi[i])
 }
 function chemical(){
  for(let i=0;i<size;i++)mu[i]=A*(c[i]-sat-delta*h(phi[i]))
 }
 function step(){
  chemical()
  for(let i=0;i<size;i++){
   const v=phi[i],lap=phi[l[i]]+phi[r[i]]+phi[u[i]]+phi[d[i]]-4*v
   rate[i]=mobility*(k*lap-2*W*v*(1-v)*(1-2*v)+dh(v)*(delta*mu[i]-drive))
   c[i]=i<n?0:c[i]+dt*diffusion*(mu[l[i]]+mu[r[i]]+mu[u[i]]+mu[d[i]]-4*mu[i])
  }
  for(let i=0;i<size;i++)phi[i]=clamp(phi[i]+dt*rate[i])
 }
 function frame(){
  chemical()
  let energy=0,metal=0,solute=0,depth=0
  for(let i=0;i<size;i++){
   const v=phi[i]
   metal+=h(v);solute+=c[i]
   if(v<.5)depth=Math.max(depth,Math.floor(i/n)+1-n*.23)
   energy+=W*v*v*(1-v)**2+drive*h(v)+(A?mu[i]**2/(2*A):0)+k/2*((phi[r[i]]-v)**2+(phi[d[i]]-v)**2)
  }
  return {fields:[phi,c,mu],metrics:{loss:100*(initial-metal)/initial,depth,mean:solute/size,energy:energy/size}}
 }
 return {dt,step,frame}
}
