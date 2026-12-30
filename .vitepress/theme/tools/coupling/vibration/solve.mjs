import {conversion,kb} from '../../md/presets.mjs'
import {dynamics,inspect} from './atoms.mjs'
import {issue} from './settings.mjs'
import {solveCell,hermite} from './quantum.mjs'
export function weight(p,t){
 const pulse=start=>{
   const u=(t-start)/p.duration
   return u<=0||u>=1?0:Math.sin(Math.PI*u)**2
 }
 if(p.pulse==='steady')return p.strength
 const a=p.strength*pulse(p.onset)
 return p.pulse==='double'?a+(1-a)*p.second*pulse(p.onset+p.delay):a
}
export function* simulate(p,{wasm,nep,cache={},notify=()=>{}}={}){
 const err=issue(p)
 if(err)throw Error(err)
 const md=dynamics(p,nep),{N,ref,mu}=md.g,n=N/2
 const {r,v}=md.start(notify),h=p.spacing
 const cells={},bare={},samples=[]
 let calls=0
 function requireCell(k){
   if(cells[k])return
   const pair=cache[k]??[0,1].map(j=>{calls++;return solveCell(wasm,p,k,j,notify)})
   cells[k]=pair
   bare[k]=md.reference(k*h)
   samples.push({k,pair})
 }
 // Seed the tangent at zero. Other knots are added only when the moving
 // supercell enters a displacement interval for the first time.
 for(const k of [0,-1,1])requireCell(k)
 let work=0,previous,origin,state
 for(let step=0;step<=p.steps;step++){
   if(step){md.advance(r,v,state.force)}
   const q=md.project(r,ref),time=step*p.dt,w=weight(p,time)
   if(!Number.isFinite(q)||Math.abs(q)>.45)throw Error('outside')
   const l=Math.floor(q/h),b=l+1,t=q/h-l
   requireCell(l);requireCell(b)
   const surface=j=>{
     const get=k=>j===2?bare[k]:cells[k][j]
     const z=hermite(get(l),get(b),t,h)
     z.energy-=get(0).energy
     return z
   }
   const cold=surface(0),hot=surface(1),model=surface(2)
   const delta=hot.energy-cold.energy
   const correction=cold.force-model.force,excitation=w*(hot.force-cold.force)
   state=md.evaluate(r)
   const applied=md.generalized(state.force)
   for(let j=0;j<r.length;j++)state.force[j]+=(Math.floor(j/3)%2?-1:1)*(correction+excitation)/Math.sqrt(3)
   if(step)md.changeV(v,state.force)
   const speed=md.project(v),K=md.kinetic(v),coherent=.5*mu*speed**2/conversion
   const energy=(K+state.potential)/n+cold.energy-model.energy+w*delta
   if(previous)work+=.5*(w-previous.w)*(delta+previous.delta)
   previous={w,delta}
   origin??=energy
   const k=(1-w)*cold.stiff+w*hot.stiff
   const interp=(key,j)=>(1-t)*cells[l][j][key]+t*cells[b][j][key]
   const stats={step,time,q,speed:speed*100,w,applied,correction,excitation,force:applied+correction+excitation,
     dft:cold.force+excitation,environment:applied-model.force,
     stiff:k,frequency:Math.sign(k)*1000*Math.sqrt(Math.abs(k)*conversion/mu)/(2*Math.PI),
     energy,coherent:1000*coherent,mode:1000*(coherent+cold.energy+w*delta),work:1000*work,
     drift:1000*(energy-origin-work),thermal:2*(K-n*coherent)/(kb*(3*N-4)),
     population:(1-w)*interp('excited',0)+w*interp('excited',1),calls,knots:Object.keys(cells).length,
     ...inspect(md.g,r)}
   if(!Object.values(stats).every(Number.isFinite)||stats.thermal>20000)throw Error('numeric')
   const frame=step%p.stride===0||step===p.steps?{r:Float32Array.from(r),v:Float32Array.from(v),f:Float32Array.from(state.force)}:null
   yield {row:{stats,frame},samples:samples.splice(0)}
 }
}
