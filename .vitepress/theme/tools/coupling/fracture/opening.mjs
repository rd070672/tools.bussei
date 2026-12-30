import {integrator,interval} from '../multirate.mjs'
import {forces} from '../../md/forces.mjs'
import {loadEam} from '../../md/eam.mjs'
import {visitPairs} from '../../md/neighbors.mjs'
import {conversion,kb} from '../../md/presets.mjs'
import {randomSequence} from '../../coupled-local.mjs'
import {unit} from './cells.mjs'

// The two fixed blocks are displaced symmetrically. The central mobile
// layers retain positions and velocities between successive opening bins.
export function slab(p){
 const {a,nx,nz,mass,temperature}=p,L=a*nx,H=a*nz
 const box=[L,L,H+2*p.cap+16],r=[],v=[],label=[],free=[]
 const rand=randomSequence(p.seed)
 for(let i=0;i<nx;i++)for(let j=0;j<nx;j++)for(let k=0;k<nz;k++){
  for(const [u,b,c] of [[0,0,0],[.5,.5,0],[0,.5,.5],[.5,0,.5]]){
   const x=(i+u+.25)*a,y=(j+b+.25)*a,z=(k+c+.25)*a-H/2
   const side=Math.sign(z),mobile=Math.abs(z)<a*p.layers/2
   const rxy=Math.hypot(x-L/2,y-L/2)
   if(Math.abs(z)<.5*a&&(p.defect==='slot'?x<L*p.void/100:p.defect==='pore'&&rxy<L*p.void/200))continue
   label.push(side);free.push(mobile)
   r.push(x,y,z+box[2]/2)
   for(let m=0;m<3;m++)v.push(mobile?Math.sqrt(-2*kb*temperature*conversion/mass*Math.log(1-rand()))*Math.cos(2*Math.PI*rand()):0)
  }
 }
 return {r:Float64Array.from(r),v:Float64Array.from(v),label,free,box,N:free.length}
}
export async function opening(p,{nep,read,notify=()=>{}}={}){
 const {r,v,label,free,box,N}=slab(p),ref=r.slice(),area=box[0]**2
 const input={material:p.material,dim:3,potential:'eam'}
 if(!nep)await loadEam(input,read)
 const compute=nep?((r,L)=>nep(r,L,p.material)):forces(input,new Uint8Array(N),true).compute
 const half=.5*p.dt*conversion/p.mass,mobile=free.filter(Boolean).length
 const records=[]
 function thermal(set){
   let vv=0
   for(let i=0;i<v.length;i++)vv+=v[i]**2
   const T=vv*p.mass/(3*mobile*kb*conversion)
   if(set&&T>0){
    const ratio=Math.sqrt(p.temperature/T)
    for(let i=0;i<v.length;i++)v[i]*=ratio
   }
   return T
 }
 function neighbors(){
   const cn=new Float32Array(N)
   let bridges=0
   const parent=Int32Array.from(label,(_,i)=>i)
   function root(i){while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
   visitPairs(r,box,3,true,p.neighbor*p.a,(i,j)=>{
     cn[i]++;cn[j]++;parent[root(i)]=root(j)
     if(label[i]!==label[j])bridges++
   })
   const bottom=new Set()
   for(let i=0;i<N;i++)if(!free[i]&&label[i]<0)bottom.add(root(i))
   const connected=+label.some((s,i)=>s>0&&!free[i]&&bottom.has(root(i)))
   return {cn,bridges,connected}
 }
 const solver=await integrator(p.material,N,box,compute,nep?p.outer:1,read,half,p.dt)
 let state=solver.exact(r),time=0
 function next(){
   const k=records.length,steps=k?p.ramp+p.hold:p.prepare,delta=k*p.bin
   if(delta>p.cap+1e-8)throw Error('range')
   notify({k,delta})
   let sum=0,sq=0,count=0,meanT=0
   for(let m=0;m<steps;){
     // Collect each traction sample with the full potential. Split only
     // preparation, loading and the unobserved portion of the hold.
     const end=k&&m<p.ramp?p.ramp:steps-p.average
     const n=m>=end?1:interval(p,m,end)
     state=solver.step(r,v,state,n,free,sub=>{
       const gap=k?delta-p.bin*Math.max(0,1-(m+sub)/p.ramp):0
       for(let i=0;i<N;i++)if(!free[i])r[3*i+2]=ref[3*i+2]+label[i]*gap*.5
     })
     m+=n
     let f=0
     if(m>steps-p.average)for(let i=0;i<N;i++)if(!free[i])f-=.5*label[i]*state.force[3*i+2]
     const T=thermal(m%p.thermostat===0)
     if(!Number.isFinite(T)||T>15000)throw Error('hot')
     if(m>steps-p.average){
       const traction=f*unit/area
       sum+=traction;sq+=traction**2;count++;meanT+=T
     }
   }
   time+=steps*p.dt
   const {cn,bridges,connected}=neighbors()
   const raw=sum/count,scatter=Math.sqrt(Math.max(0,sq/count-raw**2))
   const prev=records.at(-1)
   const net=k?raw-records[0].raw:0
   // Nonincreasing secant stiffness keeps the unloading dissipation nonnegative.
   const traction=k>1?Math.min(prev.traction*k/(k-1),Math.max(0,net)):Math.max(0,net)
   if(k===1&&traction<1e-5)throw Error('slack')
   const work=prev?prev.work+.05*p.bin*(prev.traction+traction):0
   const surface=(state.potential-(records[0]?.energy??state.potential))*unit/(area*10)
   const sample={k,delta,time,raw,scatter,net,traction,work,bridges,connected,temperature:meanT/count,energy:state.potential,surface,
     r:Float32Array.from(r),U:Float32Array.from(state.atomEnergy),cn,
     disp:Float32Array.from(label,(_,i)=>r[3*i+2]-ref[3*i+2]-label[i]*delta*.5)}
   records.push(sample)
   return sample
 }
 return {next,records,counts:solver.counts}
}
