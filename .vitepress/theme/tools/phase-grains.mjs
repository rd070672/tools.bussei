import {field,clamp,h,dh,elasticity,dots} from './phase-core.mjs'

import {extended} from './phase-extensions.mjs'

// One independent order parameter per grain. Packed 32-bit masks per site
// track nonzero fields. Only these and their stencil neighbours can evolve.
export function grainModel(p,[l,r,u,d],rng){
 const {n,count,width,gamma,mobility}=p, periodic=p.boundary==='periodic'
 const size=n*n, stored=p.useStored?p.stored:0, nuclei=p.nuclei||0, circular=p.layout==='circle'
 const total=circular?2:count+nuclei, stride=total, groups=Math.ceil(total/32)
 const k=p.useGradient?gamma*width:0,W=p.useLocal?gamma/width:0,dt=.095
 const anis=extended(p)&&!nuclei?p.grainAnis:0,kx=k*(1+anis),ky=k*(1-anis)
 const recovery=extended(p)&&nuclei>0
 const profile=Float64Array.from({length:n},(_,x)=>stored*(recovery?1+p.heterogeneity*Math.cos(2*Math.PI*(x+.5)/n):1))
 let remaining=1
 const elastic=elasticity(p),q=field(n),sum=field(n),pinned=new Uint8Array(size)
 let active=new Int32Array(size*groups),next=active.slice()
 let eta=new Float32Array(size*stride),dest=eta.slice()
 const sites=Array.from({length:count},()=>[n*rng(),n*rng()])
 const seeds=dots(n,nuclei,3,rng),particles=dots(n,p.pins||0,p.pinRadius||1,rng)
 const sign=Array.from({length:total},(_,i)=>i%2?-1:1)
 function squared(x,y,cx,cy){
  let a=Math.abs(x-cx),b=Math.abs(y-cy)
  if(periodic){a=Math.min(a,n-a);b=Math.min(b,n-b)}
  return a*a+b*b
 }
 for(let i=0;i<size;i++){
  const x=i%n+.5,y=Math.floor(i/n)+.5
  if(particles.some(([a,b,radius])=>squared(x,y,a,b)<radius*radius)){pinned[i]=1;continue}
  let winner=0,best=Infinity
  if(circular)winner=Number(squared(x,y,n/2,n/2)<(n/5)**2)
  else for(let j=0;j<count;j++){
   const [a,b]=sites[j]
   const score=squared(x,y,a,b)-(p.layout==='bimodal'&&j%6===0?.75*size/count:0)
   if(score<best){winner=j;best=score}
  }
  seeds.forEach(([a,b,radius],j)=>{if(squared(x,y,a,b)<radius*radius)winner=count+j})
  eta[stride*i+winner]=1
  active[i*groups+(winner>>5)]|=1<<(winner&31)
  q[i]=sign[winner];sum[i]=1
 }
 function step(t){
  if(recovery)remaining=Math.exp(-p.recovery*t*dt)
  const force=elastic(q)
  for(let i=0;i<size;i++){
   if(pinned[i])continue
   let s=0,e=0
   const a=l[i],b=r[i],c=u[i],f=d[i],localE=profile[i%n]*remaining
   for(let g=0;g<groups;g++){
    const at=i*groups+g
    let bits=active[at]|active[groups*a+g]|active[groups*b+g]|active[groups*c+g]|active[groups*f+g]
    let mask=0
    while(bits){
     const bit=bits&-bits,j=32*g+31-Math.clz32(bit),idx=stride*i+j
     bits^=bit
     const v=eta[idx],lap=kx*(eta[stride*a+j]+eta[stride*b+j]-2*v)+ky*(eta[stride*c+j]+eta[stride*f+j]-2*v)
     const bias=(j<count?localE:0)+sign[j]*force[i]
     const grad=W*v*(3*sum[i]-2*v*v-1)-lap+bias*dh(v)
     const value=clamp(v-dt*mobility*(j===0?(p.boost||1):1)*grad)
     if(value>1e-7){mask|=bit;dest[idx]=value;s+=value*value;e+=sign[j]*h(value)}
     else dest[idx]=0
    }
    // The recycled buffer may contain a field which vanished last step.
    let stale=next[at]&~mask
    while(stale){const bit=stale&-stale;dest[stride*i+32*g+31-Math.clz32(bit)]=0;stale^=bit}
    next[at]=mask
   }
   sum[i]=s;q[i]=e
  }
  const tmp=eta;eta=dest;dest=tmp
  const old=active;active=next;next=old
 }
 function frame(){
  const force=elastic(q),ids=field(n),boundary=field(n),sizes=field(n),areas=Array(total+1).fill(0)
  let energy=0,strain=0,rx=0,area=0
  const storedMap=recovery?field(n):null
  for(let i=0;i<size;i++){
   // Include both forward neighbours: a zero local field can still
   // contribute gradient energy. Visit surviving IDs in ascending order.
   let max=0,fourth=0
   for(let g=0;g<groups;g++){
    let bits=active[groups*i+g]|active[groups*r[i]+g]|active[groups*d[i]+g]
    while(bits){
     const bit=bits&-bits,j=32*g+31-Math.clz32(bit)
     bits^=bit
     const v=eta[stride*i+j]
     if(v>max){ids[i]=j+1;max=v}
     fourth+=v**4
     if(j<count){
      const contribution=profile[i%n]*remaining*h(v)
      energy+=contribution
      if(recovery)storedMap[i]+=contribution
     }
     energy+=.5*(kx*(eta[stride*r[i]+j]-v)**2+ky*(eta[stride*d[i]+j]-v)**2)
    }
   }
   if(pinned[i])continue
   energy+=W*((1-sum[i])**2/4+(sum[i]**2-fourth)/2)
   strain+=.5*q[i]*force[i]
   boundary[i]=1-max
   if(ids[i])areas[ids[i]]++
   area++
   if(ids[i]>count)rx++
  }
  const diameters=areas.map(v=>2*Math.sqrt(v/Math.PI)),live=diameters.filter(v=>v>0)
  for(let i=0;i<size;i++)sizes[i]=diameters[ids[i]]
  const diameter=live.reduce((s,v)=>s+v,0)/Math.max(1,live.length)
  const metrics={...(nuclei?{recrystallized:100*rx/area}:{}),...(circular?{radius2:areas[2]/Math.PI}:{}),grains:live.length,
   diameter,diameter2:diameter**2,energy:(energy+strain)/size,elasticEnergy:strain/size}
  const fields=[ids,boundary,sizes]
  if(recovery){
   fields.push(storedMap)
   metrics.storedMean=storedMap.reduce((s,v)=>s+v,0)/size
  }
  return {fields,metrics,areas}
 }
 return {dt,step,frame}
}
