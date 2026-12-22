import {mass,checkPlasma} from './plasma-models.mjs'
import {random,histogram,mean} from './grid.mjs'
export const e=1.602176634e-19,me=9.1093837139e-31,eps0=8.8541878188e-12,u=1.66053906892e-27
const tau=2*Math.PI
export function scales(p){
 const m=p.species==='electron'?me:u*(mass[p.species]||p.amu)
 const vt=Math.sqrt(p.te*e/me),omega=Math.sqrt(p.density*e**2/(me*eps0))
 return {vt,omega,lambda:vt/omega,m}
}
function orbit(p,progress,brief){
 const {m}=scales(p),q=p.species==='electron'?-e:e,B=p.bz*.001
 const w=Math.abs(q)*B/m,dt=tau/(w*p.res),N=p.res*p.cycles
 const v0=Math.sqrt(2*e*p.energy/m),vperp=v0*Math.sin(p.pitch*Math.PI/180)
 let vx=vperp*Math.cos(p.phase*Math.PI/180),vy=vperp*Math.sin(p.phase*Math.PI/180),vz=v0*Math.cos(p.pitch*Math.PI/180)
 const t=q*B*dt/(2*m),s=2*t/(1+t*t),kick=q*dt/(2*m)
 const frames=[],path=[],stride=Math.ceil(N/150),sample=Math.ceil(N/6000)
 let x=0,y=0,z=0,peak=0
 for(let i=0;i<=N;i++){
  const speed=Math.hypot(vx,vy,vz)
  peak=Math.max(peak,speed)
  if(i%sample===0||i%stride===0||i===N)path.push([x*1000,y*1000,z*1000,i*dt*1e9])
  if(i%stride===0||i===N){
   frames.push({step:i,point:path.length-1,stats:{ns:i*dt*1e9,energy:m*speed**2/(2*e),speed,x:x*1e3,y:y*1e3,z:z*1e3}})
   if(!brief)progress(i/N)
  }
  if(i===N)break
  // Symmetric position split around Boris kick-rotate-kick.
  x+=vx*dt/2;y+=vy*dt/2;z+=vz*dt/2
  const a=vx+kick*p.ex,b=vy
  vx=a+s*(b-t*a)+kick*p.ex
  vy=b-s*(a+t*b)
  vz+=2*kick*p.ez
  x+=vx*dt/2;y+=vy*dt/2;z+=vz*dt/2
 }
 const warnings=[]
 if(peak>=.1*299792458)warnings.push('速度が光速の1割を超えます。非相対論近似に注意してください。')
 const radius=Math.hypot(vperp*Math.cos(p.phase*Math.PI/180),vperp*Math.sin(p.phase*Math.PI/180)+p.ex/B)/w*1e3
 return {frames,path,metrics:{radius,gyro:w/tau,drift:-p.ex/B,measuredDrift:y/(N*dt),energy:frames.at(-1).stats.energy},warnings}
}

// 1D1V electrostatic PIC in Debye lengths, electron thermal speeds
// and inverse plasma frequencies. Immobile ions neutralize the mean.
function pic(p,progress,brief){
 const rng=random(p.seed),{omega,vt,lambda}=scales(p)
 const {cells:n,particles:N,length:L,dt}=p,h=L/n,K=tau*p.k/L
 const x=new Float64Array(N),v=x.slice(),density=new Float64Array(n),field=density.slice()
 const frames=[],warnings=[],history=[],stride=Math.ceil(p.steps/90),take=Math.ceil(N/1800)
 const two=p.model==='two',cold=p.model==='cold',beam=p.model==='beam'
 const sample=two?N/2:N
 for(let i=0;i<N;i++){
  const a=(i%sample+.5)*L/sample
  x[i]=(a+p.perturb*Math.sin(K*a)/K+L)%L
  v[i]=cold?0:two?(i<sample?p.drift:-p.drift)+.12*rng.normal():rng.normal()
 }
 if(beam)for(let i=0;i<N;i++)if(rng()<p.beam/100)v[i]=p.drift+.15*rng.normal()
 const drift=mean(v)
 for(let i=0;i<N;i++)v[i]-=drift
 const cell=new Int32Array(N),frac=new Float64Array(N),dv=new Float64Array(N)
 const sine=Float64Array.from(field,(_,j)=>Math.sin(K*j*h))
 function solve(){
  density.fill(0)
  for(let i=0;i<N;i++){
   const a=x[i]/h,j=Math.floor(a)%n,b=a-Math.floor(a)
   cell[i]=j;frac[i]=b
   density[j]+=1-b;density[j+1===n?0:j+1]+=b
  }
  let face=0,avg=0
  for(let j=0;j<n;j++){
   density[j]*=n/N
   const delta=h*(1-density[j])
   field[j]=face+delta/2;face+=delta;avg+=field[j]
  }
  for(let j=0;j<n;j++)field[j]-=avg/n
 }
 // The two kicks bordering a saved state use the same field and positions.
 // Cache the increment, but subtract it twice to retain the original rounding.
 function prepareKick(){
  for(let i=0;i<N;i++){
   const j=cell[i],b=frac[i]
   dv[i]=.5*dt*((1-b)*field[j]+b*field[j+1===n?0:j+1])
  }
 }
 let initial=0,maxError=0,maxField=0,peakSpeed=0
 solve();prepareKick()
 for(let step=0;step<=p.steps;step++){
  if(step){
   for(let i=0;i<N;i++){
    v[i]-=dv[i]
    x[i]+=dt*v[i]
    if(x[i]>=L||x[i]<0)x[i]-=L*Math.floor(x[i]/L)
   }
   solve();prepareKick()
   for(let i=0;i<N;i++)v[i]-=dv[i]
  }
  let e2=0,sig=0
  for(let j=0;j<n;j++){e2+=field[j]**2;sig+=field[j]*sine[j]}
  history.push([step*dt,2*sig/n])
  let kin=0
  for(let i=0;i<N;i++){kin+=v[i]*v[i];peakSpeed=Math.max(peakSpeed,Math.abs(v[i]))}
  const electric=p.te*e2/(2*n),kinetic=p.te*kin/(2*N),total=electric+kinetic
  if(!step)initial=total
  maxError=Math.max(maxError,100*Math.abs(total/initial-1));maxField=Math.max(maxField,electric)
  if(step%stride&&step!==p.steps)continue
  const stats={ns:step*dt/omega*1e9,electric,kinetic,total,modeE:2*sig/n}
  if(!brief){
   const points=[]
   for(let i=0;i<N;i+=take)points.push(x[i],v[i])
   frames.push({step,stats,points:new Float32Array(points),field:Float32Array.from(field),density:Float32Array.from(density)})
   progress(step/p.steps)
  }
 }
 if(maxError>3||h>1||dt*peakSpeed>h)warnings.push('エネルギー変化、デバイ長の分割、粒子の移動幅を確認し、時間刻みを小さくして比較してください。')
 if(peakSpeed*vt>.1*299792458)warnings.push('速度が光速の1割を超えます。非相対論近似に注意してください。')
 if(N/n<40)warnings.push('1セル40粒子未満です。粒子数を増やして数値雑音を確認してください。')
 const crossings=[]
 for(let i=1;i<history.length;i++)if(history[i-1][1]<0&&history[i][1]>=0)crossings.push((i-1-history[i-1][1]/(history[i][1]-history[i-1][1]))*dt)
 const metrics={plasmaHz:omega/tau,lambda:lambda*1e6,maxError,maxField,velocity:vt}
 if(cold&&crossings.length>1)metrics.ratio=tau*(crossings.length-1)/(crossings.at(-1)-crossings[0])
 if(!Number.isFinite(maxError))throw Error('刻みを小さくしてください。')
 return {frames,metrics,history,warnings,peakSpeed,distribution:histogram(v,52)}
}

export function sheath(p){
 const {lambda,m}=scales(p),cs=Math.sqrt(p.te*e/m),M=p.mach,linear=p.model==='debye'
 const drop=p.model==='floating'?p.te*Math.log(Math.sqrt(m/(tau*me))/M):p.voltage
 const edge=p.edge,eta=drop/p.te
 const profile=[],warnings=[]
 if(linear&&eta>.2)warnings.push('電位が大きいため線形遮蔽近似には適しません。')
 // First integral of Poisson's equation, cold ion continuity and Boltzmann electrons.
 const slope=t=>Math.sqrt(Math.max(0,edge**2+2*(2*t/(Math.sqrt(1+2*t/(M*M))+1)+Math.expm1(-t))))
 let distance=0
 for(let i=0;i<=p.n;i++){
  const t=linear?eta*Math.exp(-8*(1-i/p.n)):eta*(i/p.n)**3
  if(linear)distance=8*i/p.n
  else if(i){
   // Integrate in the cubic coordinate to resolve the sheath edge at small fields.
   const ds=1/p.n,mid=(i-.5)*ds,offset=ds/Math.sqrt(12)
   const dxds=u=>3*eta*u*u/slope(eta*u**3)
   distance+=.5*ds*(dxds(mid-offset)+dxds(mid+offset))
  }
  const speed=cs*Math.sqrt(M*M+2*t)
  profile.push({distance:distance*lambda*1e3,potential:-p.te*t,ne:linear?1-t:Math.exp(-t),ni:linear?1:M*cs/speed,
   E:p.te*(linear?t:slope(t))/lambda,...(linear?{}:{speed,energy:.5*p.te*M*M+p.te*t})})
 }
 const wall=profile.at(-1)
 const metrics={lambda:lambda*1e6,drop,width:wall.distance,wallE:wall.E,...(linear?{}:{bohm:cs,energy:wall.energy,ionFlux:p.density*M*cs})}
 return {profile,metrics,warnings,frames:[]}
}

function impact(p,progress){
 const base=sheath(p),{profile,metrics,warnings}=base,rng=random(p.seed)
 const cx=p.model==='charge',thermal=p.model!=='free',Tg=p.gasTemp*8.617333262e-5
 const path=1.380649e-23*p.gasTemp/(p.pressure*p.cross*1e-19)*1e3
 const energies=[],angles=[],ions=[]
 let hit=0
 for(let i=0;i<p.ions;i++){
  // Last resonant charge-exchange location in a homogeneous gas with
  // constant cross section. After exchange the ion inherits thermal motion.
  const left=cx?metrics.width+path*Math.log(rng()):-1
  let potential=0
  if(left>0){
   hit++
   let lo=0,hi=p.n
   while(hi-lo>1){const mid=(lo+hi)>>1;if(profile[mid].distance<left)lo=mid;else hi=mid}
   const a=profile[lo],b=profile[hi]
   potential=a.potential+(b.potential-a.potential)*(left-a.distance)/(b.distance-a.distance)
  }
  const scale=left>0?Tg:thermal?p.ti:0
  const speed=left>0?0:p.mach*Math.sqrt(p.te)
  const transverse=-scale*Math.log(rng())
  const axial=.5*(speed+Math.sqrt(scale)*rng.normal())**2+metrics.drop+potential
  const energy=axial+transverse,angle=Math.atan2(Math.sqrt(transverse),Math.sqrt(axial))*180/Math.PI
  energies.push(energy);angles.push(angle);ions.push([energy,angle])
  if(i%2048===0)progress(i/p.ions)
 }
 const avg=thermal?mean(energies):energies[0]
 return {...base,ions,distribution:histogram(energies,48),angles:histogram(angles,36),warnings,
  metrics:{meanEnergy:avg,meanAngle:mean(angles),energySD:Math.sqrt(mean(energies.map(v=>(v-avg)**2))),collisions:hit/p.ions,
   ...(cx?{mfp:path}:{}),width:metrics.width,heat:avg*metrics.ionFlux*e}}
}
export function computePlasma(p,progress=()=>{},brief=false){
 checkPlasma(p)
 return ({orbit,pic,sheath,impact})[p.mode](p,progress,brief)
}
