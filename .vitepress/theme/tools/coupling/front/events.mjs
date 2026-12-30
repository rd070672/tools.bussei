import {plan} from './settings.mjs'
// Schmitt trigger with a dwell requirement on saved snapshots. Intermediate
// order resets the candidate but preserves the last confirmed phase.
export function events(p,frames,hold){
 const {N,box}=plan(p),state=new Int8Array(N),count=new Int8Array(N),last=new Int32Array(N)
 return frames.map(({snapshot:{atoms},stats:s},i)=>{
   let gain=0,loss=0,du=0,dc=0
   const list=[]
   for(let j=0;j<N;j++){
     const q=atoms.q[j],next=q>=.75?1:q<=.25?-1:0
     if(next===state[j]||!state[j]||!next){
       if(next){state[j]=next;last[j]=i}
       count[j]=0
       continue
     }
     if(++count[j]<hold)continue
     const before=frames[last[j]].snapshot.atoms
     const U=atoms.U[j]-before.U[j],cn=atoms.cn[j]-before.cn[j]
     if(next>0){gain++;du+=U;dc+=cn}else loss++
     if(list.length<128)list.push({j,next,U,cn,from:last[j]})
     last[j]=i;state[j]=next;count[j]=0
   }
   const prev=frames[Math.max(0,i-1)].stats
   const latent=(s.thermalK??p.latent)*(s.solid-prev.solid)
   return {gain,loss,list,U:gain?du/gain:null,cn:gain?dc/gain:null,
    speed:i?50*box[2]*(gain-loss)/N/(s.mdTime-prev.mdTime):0,
    latent,external:s.exchange-prev.exchange,change:s.meanT-prev.meanT,
    pf:s.pfShift-prev.pfShift}
 })
}
