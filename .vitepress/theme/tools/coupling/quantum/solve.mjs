import {magnet} from '../domains/spin.mjs'
import {initial} from '../domains/phase.mjs'
import {parseShells,stiffness} from './exchange.mjs'
import {orientation,toCrystal,field,fit,surface,evaluate} from './anis.mjs'
import {socFunction} from './electronic.mjs'

export function conversion(p,b){
 const volume=p.a**3*(1+p.strain/100)/(p.material==='Fe'?2:4)
 const R=orientation(p)
 if(p.source==='dft'&&!b)return null
 const result=p.source==='input'?{series:[],xyz:Array(3).fill(p.stiff),A:p.stiff}:
   stiffness(p.source==='csv'?parseShells(p.csv).map(r=>({...r,J:r.J*(p.double?2:1)})):b.rows,volume,p.shells||Infinity,p.eta)
 const a=(i,j)=>R.reduce((v,r,k)=>v+r[i]*r[j]*(p.isotropic?result.A:result.xyz[k]),0)
 const ax=a(0,0),ay=a(1,1)
 const warning=Math.abs(a(0,1))>1e-8?'tensor':Math.min(ax,ay)<=0?'negative':''
 return {...result,volume,ax,ay,warning}
}
export function axis(p){
 const a=p.azimuth*Math.PI/180,e=p.elevation*Math.PI/180
 return [Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)]
}
function film(p,b){
 const {ax,ay,warning}=conversion(p,b)
 if(warning)throw Error(warning)
 const c=new Float64Array(p.n*p.n),R=orientation(p),dir=axis(p)
 const crystal={ax,ay,bz:0,anis:(x,y,z,s)=>field(crystal.k,R,x,y,z,s)}
 const model=magnet({...p,ms0:1000*b.ms,ms1:1000*b.ms,a0:ax,a1:ax,k0:0,k1:0,axis:0,tilt:0},crystal)
 function applied(step,k){
   const t=step/p.steps
   const h=p.field*(p.path==='loop'?4*Math.abs(t-.5)-1:p.path==='switch'&&t>.5?-1:1)
   const [x,y,z]=dir.map(v=>v*h*.001)
   crystal.bz=z;crystal.k=k
   return {x,y,h}
 }
 return {c,R,dir,model,applied}
}
export function* simulate(p,b,report=()=>{}){
 const {c,R,dir,model,applied}=film(p,b)
 const f=surface(b,p,socFunction(b,p),report)
 report({stage:'llg',train:f.train.slice(),check:f.check})
 const micro=b.volume/0.1602176634
 let {m}=initial({...p,shape:'noise',mean:.5,amplitude:0,count:0,scale:1})
 let spinTime=0,refits=0
 for(let step=0;step<=p.steps;step++){
   const {x,y,h}=applied(step,f.k)
   // Equilibrate at the starting field before the first sweep increment.
   const count=step?p.inner:(p.path==='loop'?p.hold:0)
   let out=model.relax(c,m,x,y,count)
   let sample=null
   if(step&&(step%p.feedback===0||step===p.steps)){
     const torque=model.evaluate(c,out.m,x,y,true).maps.torque
     const i=torque.reduce((best,v,j)=>v>torque[best]?j:best,0)
     sample=f.direct(toCrystal(R,...out.m.subarray(3*i,3*i+3)),step)
     sample.index=i
     sample.residual=(sample.value-evaluate(f.k,...sample.m))*micro
     if(Math.abs(sample.residual)>p.error){
       f.train.push(sample)
       f.k=fit(f.train,!p.strain)
       refits++
       applied(step,f.k)
       out=model.relax(c,m,x,y,count)
     }
   }
   m=out.m;spinTime+=count*p.spinDt
   const s=out.state.stats
   const rmse=micro*Math.sqrt(f.check.reduce((v,t)=>v+(t.value-evaluate(f.k,...t.m))**2,0)/f.check.length)
   const projection=s.mx*dir[0]+s.my*dir[1]+s.mz*dir[2]
   yield {m:Float32Array.from(m),k:f.k,sample,stats:{step,spinTime,field:h,projection,...s,rmse,refits,it:out.steps,cuts:out.cuts}}
 }
}
export function inspect(p,b){
 const {model,c,dir,applied}=film(p,b)
 return ({stats,m,k})=>{
   const {x,y}=applied(stats.step,k)
   const {maps,B}=model.evaluate(c,m,x,y,true)
   maps.parallel=maps.mx.map((v,i)=>v*dir[0]+maps.my[i]*dir[1]+maps.mz[i]*dir[2])
   maps.effective=maps.mx.map((_,i)=>1000*Math.hypot(B[3*i],B[3*i+1],B[3*i+2]))
   for(const key of ['exMu','anMu','dMu','zMu','stiff','ku'])delete maps[key]
   return maps
 }
}
