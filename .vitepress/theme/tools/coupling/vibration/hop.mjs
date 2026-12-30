import {defaults,calculate,plan} from '../../dft/scf.mjs'
import {kb,conversion} from '../../md/presets.mjs'
import {loadEam} from '../../md/eam.mjs'
import {forces} from '../../md/forces.mjs'
import {randomSequence} from '../../coupled-local.mjs'
import {hermite} from './quantum.mjs'
import example from './hop-reference.json' with {type:'json'}

export const options={
 cells:[4,7,4],temperature:[0,900,250],seed:[1,999999,117],steps:[100,3000,850],dt:[.1,2,1],
 spring:[0,30,14],delay:[0,35,10],finish:[50,95,80],
 a:[3.9,4.2,4.05],cut:[20,80,example.p.cut],mesh:[1,3,example.p.mesh],smear:[.05,.35,.15],parts:[2,12,4]
}
export const initial=()=>({...Object.fromEntries(Object.entries(options).map(([k,a])=>[k,a[2]])),size:example.p.size,method:'eam',reuse:true})
export const valid=p=>[3,7].includes(p.size)&&['nep','eam'].includes(p.method)&&Object.entries(options).every(([k,[lo,hi]])=>
 Number.isFinite(p[k])&&p[k]>=lo&&p[k]<=hi&&(!['cells','seed','steps','parts','cut','mesh'].includes(k)||Number.isInteger(p[k])))
export const compatible=p=>Object.entries(example.p).every(([k,v])=>p[k]===v)

export function geometry(p,x){
 const f=[[0,.5,.5],[.5,0,.5],[.5,.5,0]]
 const A=p.size===3?[[1,0,0],[0,1,0],[0,0,1]]:f.map(v=>v.map(t=>2*t))
 // Sites use fractional coordinates in the columns of the supercell.
 const sites=(p.size===3?[[.5*x,.5*x,0],f[0],f[1]]:
   [[0,0,x/2],[.5,0,0],[0,.5,0],[.5,.5,0],[.5,0,.5],[0,.5,.5],[.5,.5,.5]]).map(v=>['Al',v])
 return {A,sites}
}
export function config(p,x){
 const {cut,mesh,smear,a}=p
 return {...defaults('Al'),a,cut,mesh,smear,spin:false,material:'Custom',structure:geometry(p,x),bands:6,mix:.3,iterations:85,tolerance:1e-5,xc:'PBE',fullMesh:true}
}
export function solve(wasm,p,x,report=()=>{}){
 const cfg=config(p,x)
 if(plan(cfg,true).mb>280)throw Error('memory')
 const r=calculate(wasm,cfg,v=>{if(v.stage==='iteration')report({x,it:v.step.it,res:v.step.residual})},null,Infinity,true)
 if(!r.converged)throw Error('scf')
 const a=r.forces[0]
 return {x,energy:r.step.free,force:(a[0]+a[1])/Math.SQRT2,iterations:r.step.it,res:r.step.residual,tail:r.step.tail}
}

const mass=26.9815385,dir=Math.SQRT1_2
export function crystal(p){
 const n=p.cells,c=Math.floor(n/2),r=[c*p.a,c*p.a,c*p.a]
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){
   for(const [x,y,z] of [[0,0,0],[.5,.5,0],[.5,0,.5],[0,.5,.5]]){
     if(i===c&&j===c&&k===c&&z===0)continue
     r.push((i+x)*p.a,(j+y)*p.a,(k+z)*p.a)
   }
 }
 return Float64Array.from(r)
}
export function response(knots,x,h){
 const i=Math.min(knots.length-2,Math.max(0,Math.floor(x/h)))
 return hermite(knots[i],knots[i+1],x/h-i,h)
}
// Frozen path correction and its derivative, extended with a Gaussian
// taper of the endpoint force so trajectories can cross both end sites.
export function correction(knots,q,h){
 const end=h*(knots.length-1)
 if(q>=0&&q<=end)return response(knots,q,h)
 const edge=q<0?knots[0]:knots.at(-1),z=q<0?q:q-end
 const w=Math.exp(-.5*(z/h)**2)
 return {energy:edge.energy-edge.force*z*w,force:edge.force*w*(1-(z/h)**2)}
}
export function* trajectory(p,compute,knots){
 const base=crystal(p),r=base.slice(),N=r.length/3,v=new Float64Array(r.length)
 const L=p.a*p.cells,d=p.a*dir,h=d/(2*p.parts),random=randomSequence(p.seed)
 const sigma=Math.sqrt(kb*p.temperature*conversion/mass)
 for(let i=0;i<v.length;i++)v[i]=sigma*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())
 for(let j=0;j<3;j++){
   let sum=0
   for(let i=j;i<v.length;i+=3)sum+=v[i]
   for(let i=j;i<v.length;i+=3)v[i]-=sum/N
 }
 const kinetic=()=>v.reduce((s,u)=>s+u*u,0)*mass/(2*conversion)
 const factor=Math.sqrt((3*N-3)*kb*p.temperature/(2*kinetic()||1))
 for(let i=0;i<v.length;i++)v[i]*=factor
 const dt=p.dt,half=.5*dt*conversion/mass
 const bias=(q,t)=>.5*p.spring*(q-t)**2
 let work=0,origin=0,prev=0,previousPull=0,F
 const stride=Math.max(1,Math.ceil(p.steps/170))
 for(let step=0;step<=p.steps;step++){
   if(step)for(let j=0;j<v.length;j++){v[j]+=half*F[j];r[j]+=dt*v[j]}
   const s=compute(r)
   F=s.force
   let mean=0,old=0,next=0
   for(let i=0;i<N;i++){
     const dx=r[3*i]-base[0],dy=r[3*i+1]-base[1],dz=r[3*i+2]-base[2]
     if(i)mean+=r[3*i]+r[3*i+1]-base[3*i]-base[3*i+1]
     const wrap=x=>x-L*Math.round(x/L)
     if(Math.hypot(wrap(dx),wrap(dy),wrap(dz))<d*.4)old++
     if(Math.hypot(wrap(dx-p.a/2),wrap(dy-p.a/2),wrap(dz))<d*.4)next++
   }
   const q=(r[0]+r[1]-base[0]-base[1]-mean/(N-1))*dir
   const turn=Math.min(1,Math.max(0,(100*step/p.steps-p.delay)/(p.finish-p.delay)))
   const target=p.spring?d*turn*turn*(3-2*turn):0
   const delta=correction(knots,q,h),pull=p.spring*(target-q)
   const applied=(delta.force+pull)*dir
   const raw=(F[0]+F[1])*dir
   for(let i=0;i<N;i++){
     const f=i?-applied/(N-1):applied
     F[3*i]+=f;F[3*i+1]+=f
   }
   if(step)for(let j=0;j<v.length;j++)v[j]+=half*F[j]
   // Work of the moving restraint, conjugate force dU/d(target).
   work+=.5*(pull+previousPull)*(target-prev)
   prev=target;previousPull=pull
   const K=kinetic(),T=2*K/((3*N-3)*kb)
   const energy=K+s.potential+delta.energy+bias(q,target)
   if(!step)origin=energy
   if(!Number.isFinite(energy)||T>4000)throw Error('numeric')
   const stats={step,time:step*dt,q,target,progress:q/d,old,next,temperature:T,raw,correction:delta.force,pull,work,
     energy:energy-origin,drift:energy-origin-work}
   yield {stats,r:step%stride===0||step===p.steps?Float32Array.from(r):null}
 }
}
export async function* run(p,{wasm,nep,read,notify=()=>{}}={}){
 if(!valid(p))throw Error('input')
 const input={material:'Al',potential:'eam',dim:3}
 if(!nep)await loadEam(input,read)
 const r=crystal(p),box=Array(3).fill(p.a*p.cells)
 const eam=nep?null:forces(input,new Uint8Array(r.length/3),true)
 const compute=x=>nep?nep(x,box,'Al'):eam.compute(x,box)
 const half=[],d=p.a*dir,h=d/(2*p.parts)
 for(let i=0;i<=p.parts;i++){
   const x=i/(2*p.parts)
   const cached=p.reuse&&compatible(p)&&example.t.find(a=>a.x===x)
   const v=cached||solve(wasm,p,x,notify)
   if(v.tail>1e-4||v.res>1e-5)throw Error('scf')
   const pos=r.slice()
   pos[0]+=p.a*x/2;pos[1]+=p.a*x/2
   const ref=compute(pos)
   const f=(ref.force[0]+ref.force[1])*dir
   half.push({...v,cached:!!cached,base:ref.potential,f})
   yield {point:half.at(-1)}
 }
 const path=half.map((v,i)=>({...v,q:v.x*d,energy:v.energy-half[0].energy,base:v.base-half[0].base,
    force:i===p.parts?0:v.force,f:i===p.parts?0:v.f}))
 for(let i=p.parts-1;i>=0;i--){
   const v=path[i]
   path.push({...v,x:1-v.x,q:d-v.q,force:-v.force,f:-v.f})
 }
 const knots=path.map(v=>({energy:v.energy-v.base,force:v.force-v.f}))
 yield {path}
 for(const row of trajectory(p,compute,knots))yield {row}
}
