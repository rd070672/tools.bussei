import {field,h,dh,clamp} from './phase-core.mjs'

// Fixed reference grid. C is the total oxygen per unit initial volume.
// At fixed C, differentiating A(C−νh)²/2 + Aν ce h gives Aν(ce−c) h'.
// The reservoir supplies mobile oxygen only at the top row.
export function oxidationModel(p,[l,r,u,d]){
 const {n,mobility}=p,size=n*n
 const phi=field(n),total=field(n),free=field(n),lap=field(n)
 const A=p.useOxygen?p.curvature:0,nu=p.useOxygen?p.uptake:0
 const ce=p.useOxygen?p.equilibrium:0,D=p.useOxygen?p.diffusion:0
 const bath=p.supply==='surface'
 const W=p.useBarrier?p.barrier:0,ratio=p.useExpansion?p.pbr-1:0
 const B=p.useExpansion?p.bulk:0
 // Limit the explicit step when a large misfit makes the local penalty stiff.
 const dt=Math.min(.06,1.6/(18+6*B*ratio*ratio))
 // Decompose K into nonnegative bonds along x, y and one diagonal.
 // Array rows increase downwards. A missing bond has zero normal flux.
 const k=p.useGradient?p.kappa:0,alpha=k?p.anisotropy:0
 const angle=alpha?p.axis*Math.PI/90:0
 const cross=k*alpha*Math.sin(angle),kd=Math.abs(cross)
 const kx=k*(1+alpha*Math.cos(angle))-kd,ky=k*(1-alpha*Math.cos(angle))-kd
 const vertical=cross>=0?u:d,diag=new Int32Array(size)
 for(let i=0;i<size;i++){
  diag[i]=r[i]===i||vertical[i]===i?i:vertical[r[i]]
  const x=i%n+.5-n/2,y=Math.floor(i/n)+.5
  const distance=Math.hypot(x,y-(bath?0:n/2))
  phi[i]=.5*(1-Math.tanh((distance-p.radius)/1.2))
  free[i]=p.useOxygen&&(!bath||i<n)?p.oxygen:0
  total[i]=free[i]+nu*h(phi[i])
 }
 function bond(i,j,weight){
  const flux=weight*(phi[j]-phi[i])
  lap[i]+=flux;lap[j]-=flux
 }
 function gradient(){
  lap.fill(0)
  for(let i=0;i<size;i++){
   bond(i,r[i],kx);bond(i,d[i],ky)
   if(kd)bond(i,diag[i],kd)
  }
 }
 function step(){
  gradient()
  for(let i=0;i<size;i++){
   const v=phi[i],c=free[i],s=h(v)
   const driving=A*nu*(c-ce)-B*ratio*ratio*s
   let next=clamp(v+dt*mobility*(lap[i]+driving*dh(v)-2*W*v*(1-v)*(1-2*v)))
   if(!p.useOxygen||!bath||i>=n){
    total[i]+=dt*D*(free[l[i]]+free[r[i]]+free[u[i]]+free[d[i]]-4*c)
    // Project onto νh ≤ C without inventing oxygen or clipping the inventory.
    if(nu*h(next)>total[i]){
     let lo=0,hi=next
     for(let j=0;j<32;j++){
      const mid=(lo+hi)/2
      if(nu*h(mid)<=total[i])lo=mid
      else hi=mid
     }
     next=lo
    }
   }else total[i]=p.oxygen+nu*h(next)
   phi[i]=next
  }
  for(let i=0;i<size;i++)free[i]=total[i]-nu*h(phi[i])
 }
 function frame(){
  gradient()
  let oxide=0,inventory=0,energy=0,elasticEnergy=0
  const dilation=field(n),pressure=field(n)
  for(let i=0;i<size;i++){
   const v=phi[i],s=h(v)
   oxide+=s;inventory+=total[i]
   dilation[i]=100*ratio*s;pressure[i]=B*ratio*s
   elasticEnergy+=.5*B*(ratio*s)**2
   energy+=A*(free[i]**2/2+nu*ce*s)+W*v*v*(1-v)**2-.5*v*lap[i]
  }
  const fields=[phi],metrics={oxide:100*oxide/size,energy:(energy+elasticEnergy)/size}
  if(p.useOxygen){fields.push(free);metrics.inventory=inventory/size}
  if(p.useExpansion){
   fields.push(dilation,pressure)
   metrics.expansion=100*ratio*oxide/size
   metrics.pressure=B*ratio*oxide/size
   metrics.elasticEnergy=elasticEnergy/size
  }
  return {fields,metrics}
 }
 return {step,frame,dt}
}
