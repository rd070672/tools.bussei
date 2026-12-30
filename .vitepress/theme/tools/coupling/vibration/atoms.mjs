import {forces} from '../../md/forces.mjs'
import {conversion,kb} from '../../md/presets.mjs'
import {randomSequence} from '../../coupled-local.mjs'
import {species} from './settings.mjs'
const axis=1/Math.sqrt(3)
export function crystal(p){
 const N=8*p.cells**3,L=p.a*p.cells,ref=new Float64Array(3*N),types=new Uint8Array(N)
 const names=species[p.material],mass=new Float64Array(N)
 let i=0
 for(let u=0;u<p.cells;u++)for(let v=0;v<p.cells;v++)for(let w=0;w<p.cells;w++)
  for(const [x,y,z] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]])for(let s=0;s<2;s++){
    const a=s?0:.25
    ref[3*i]=(u+x+a)*p.a;ref[3*i+1]=(v+y+a)*p.a;ref[3*i+2]=(w+z+a)*p.a
    types[i]=names[s]==='Si'?1:4
    mass[i]=s?p.mB:p.mA
    i++
  }
 return {N,L,ref,types,mass,mu:p.mA*p.mB/(p.mA+p.mB)}
}
export function dynamics(p,nep){
 const g=crystal(p),{N,L,types,mass,ref,mu}=g,box=[L,L,L]
 const kernel=p.method==='nep'?(r=>nep(r,box,types)):
   forces({dim:3,material:p.material,potential:'tersoff'},types.map(t=>+(p.material==='SiGe'&&t===4)),true).compute
 const evaluate=r=>kernel(r,box)
 function project(r,origin){
   let x=0
   for(let i=0;i<r.length;i++)x+=(Math.floor(i/3)%2?-1:1)*(r[i]-(origin?.[i]??0))
   return 2*x*axis/N
 }
 function push(arr,q){
   for(let j=0;j<arr.length;j++){
     const i=Math.floor(j/3)
     arr[j]+=(i%2?-1:1)*axis*q*mu/mass[i]
   }
 }
 function generalized(f){
   let sum=0
   for(let j=0;j<f.length;j++){
     const i=Math.floor(j/3)
     sum+=(i%2?-1:1)*mu*f[j]/mass[i]
   }
   return 2*axis*sum/N
 }
 function kinetic(v){
   let K=0
   for(let j=0;j<v.length;j++)K+=v[j]**2*mass[Math.floor(j/3)]
   return K/(2*conversion)
 }
 function changeV(v,f){
   for(let j=0;j<v.length;j++)v[j]+=.5*p.dt*conversion*f[j]/mass[Math.floor(j/3)]
 }
 function advance(r,v,f){
   changeV(v,f)
   for(let j=0;j<v.length;j++)r[j]+=p.dt*v[j]
 }
 function zero(v){
   const sum=[0,0,0],M=N*(p.mA+p.mB)/2
   for(let j=0;j<v.length;j++)sum[j%3]+=mass[Math.floor(j/3)]*v[j]
   for(let j=0;j<v.length;j++)v[j]-=sum[j%3]/M
   push(v,-project(v))
 }
 function start(notify){
   const rand=randomSequence(p.seed),r=ref.slice(),v=Float64Array.from(ref,(_,j)=>
     Math.sqrt(-2*Math.log(1-rand())/mass[Math.floor(j/3)])*Math.cos(2*Math.PI*rand()))
   function setT(){
     zero(v)
     const a=Math.sqrt((3*N-4)*kb*p.temperature/(2*kinetic(v)||1))
     for(let i=0;i<v.length;i++)v[i]*=a
   }
   setT()
   if(p.temperature>0&&p.prepare){
     let f=evaluate(r).force
     for(let t=1;t<=p.prepare;t++){
       advance(r,v,f);f=evaluate(r).force;changeV(v,f)
       if(t%p.thermostat===0)setT()
       if(t%10===0)notify({prepare:t})
     }
     setT()
   }
   push(r,p.initial-project(r,ref));push(v,p.velocity*.01)
   return {r,v}
 }
 function reference(q){
   const r=ref.slice()
   push(r,q)
   const y=evaluate(r)
   return {force:generalized(y.force),energy:2*y.potential/N}
 }
 return {g,project,reference,advance,changeV,kinetic,generalized,evaluate,start}
}
export function inspect(g,r){
 const pair=[]
 for(let j=0;j<r.length;j+=6){
   const x=r[j]-r[j+3],y=r[j+1]-r[j+4],z=r[j+2]-r[j+5]
   pair.push(Math.hypot(x,y,z))
 }
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
 const bond=mean(pair),sigma=Math.sqrt(mean(pair.map(v=>(v-bond)**2)))
 return {bond,sigma}
}
