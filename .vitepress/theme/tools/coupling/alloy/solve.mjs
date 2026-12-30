import {issue} from './settings.mjs'
import {initial,range,fit,domain,gradientCoefficient} from './phase.mjs'
import {sample,bracket,blend,at,lattice} from './electronic.mjs'

import {thermal,displacements} from './thermal.mjs'
export function* solve(p,{wasm,nep,offsets,lookup,notify=()=>{}}={}){
 const err=issue(p)
 if(err)throw Error(err)
 const d=domain(p),bank={}
 let c=initial(p),bounds=range(p,c),calls=0
 const correction=p.renorm?thermal(offsets??displacements(p,{wasm,nep,notify}),p.temperature):null
 if(correction&&!offsets)calls+=9
 function ensure(keys){
   let added=false
   for(const k of new Set(keys)){
     if(bank[k])continue
     const s=lookup?lookup(k):sample(wasm,p,k,notify)
     if(!s||s.key!==k)throw Error('input')
     bank[k]=s;calls+=s.cells.filter(Boolean).length
     added=true
   }
   return added
 }
 const needed=b=>[...bracket(b.poor,p.parts),...bracket(b.rich,p.parts)]
 ensure([0,p.parts,Math.floor(p.parts*.3),Math.ceil(p.parts*.7),...needed(bounds)])
 const electronic=(x,side)=>{
   const mix=blend(bank,x,p)
   return {['a'+side]:lattice(p,x),...(p.method==='nep'?{['pressure'+side]:mix.reduce((s,q)=>s+q.w*q.cell.pressure,0)}:{['rho'+side]:at(mix,0,0,0)}),
      ['F'+side]:mix.reduce((s,q)=>s+q.w*q.cell.F,0)}
 }
 const sent=new Set()
 for(let index=0;index<=p.steps;index++){
   let result,model,trials=0
   for(;;){
     model=fit(bank)
     if(correction){model.thermal=correction;model.L0+=correction.shift}
     if(!index)break
     notify({index,trial:++trials})
     result=d.advance(c,model)
     bounds=range(p,result.c)
     // A newly reached composition changes the energy surface. Recompute
     // the whole interval from its last accepted state before committing.
     if(!ensure(needed(bounds))){c=result.c;break}
     if(trials>=p.retries)throw Error('retry')
   }
   const {poor,rich}=bounds
   const stats={...(p.autoGradient?{gradientK:gradientCoefficient(p,model)}:{}),index,time:index*p.interval,...bounds,...d.stats(c,model),
     ...electronic(poor,'Lo'),...electronic(rich,'Hi'),L0:model.L0,L1:model.L1,rms:model.rms,
     maxS:result?.maxS??p.stabilizer,drop:result?.drop??0,sub:result?.steps??0,halves:result?.halvings??0,trials,calls}
   if(Math.abs(stats.drift)>1e-8||!Object.values(stats).every(Number.isFinite))throw Error('numeric')
   const samples=Object.values(bank).filter(s=>!sent.has(s.key))
   samples.forEach(s=>sent.add(s.key))
   yield {samples,row:{stats,model,c:Float32Array.from(c)}}
 }
}
