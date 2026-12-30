import {densityAt} from '../alloy/electronic.mjs'
// Common (1 -1 0) section, cartesian unit a. Memoize only unweighted slices.
const slices=new WeakMap()
function plane(c){
 if(!slices.has(c)){
   const n=145
   slices.set(c,Float32Array.from({length:n*n},(_,i)=>{
     const x=((i%n+.5)/n-.5)/Math.SQRT2,z=(Math.floor(i/n)+.5)/n-.5
     return densityAt(c,x,x,z)
   }))
 }
 return slices.get(c)
}
export function section(bank,p,{q,w},kind){
 const u=q/p.spacing,i=Math.floor(u),t=u-i
 const [a,b,c,d]=[...bank[i],...bank[i+1]].map(plane)
 const ref=plane(bank[0][0])
 return a.map((v,j)=>{
   const cold=v+(c[j]-v)*t,hot=b[j]+(d[j]-b[j])*t
   return kind===0?cold+w*(hot-cold):kind===1?w*(hot-cold):cold-ref[j]
 })
}
export function oscillation(rows,dt){
 const zero=[],n=rows.length
 let mean=0
 for(let i=0;i<n;i++){
   const {q,time}=rows[i].stats
   mean+=q/n
   if(i&&q>=0){
     const prev=rows[i-1].stats.q
     if(prev<0)zero.push(time-dt*q/(q-prev))
   }
 }
 const periods=zero.slice(1).map((t,i)=>t-zero[i])
 const df=1000/(n*dt)
 const x=[],y=[]
 // Windowed DFT of the trajectory, independent of snapshot stride.
 for(let k=1;k<=Math.min(Math.floor(n/2),Math.floor(80/df));k++){
   let a=0,b=0
   for(let j=0;j<n;j++){
     const u=2*Math.PI*j/(n-1),f=2*Math.PI*k*j/n
     const z=(1-Math.cos(u))*(rows[j].stats.q-mean)
     a+=z*Math.cos(f);b+=z*Math.sin(f)
   }
   x.push(k*df);y.push((2*k===n?1:2)*Math.hypot(a,b)/(n-1))
 }
 return {periods,x,y,df,selected:Math.max(0,y.indexOf(Math.max(...y)))}
}
