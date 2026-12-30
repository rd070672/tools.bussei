import {densityAt} from '../alloy/electronic.mjs'
const slices=new WeakMap()
// Evaluate the same material plane in reference coordinates. The density
// Jacobian compensates for the change of cell volume for difference maps.
function plane(cell,perm=0){
 if(!slices.has(cell))slices.set(cell,[])
 const cache=slices.get(cell)
 if(!cache[perm]){
   const n=137
   cache[perm]=Float32Array.from({length:n*n},(_,i)=>{
     const x=((i%n+.5)/n-.5)/Math.SQRT2,z=(Math.floor(i/n)+.5)/n-.5
     return perm?densityAt(cell,x,z,x):densityAt(cell,x,x,z)
   })
 }
 return cache[perm]
}
export function map(bank,p,strain,direct,absolute){
 const base=bank.h0,A=plane(base)
 if(direct){
   const f=direct.volume/base.volume
   return absolute?plane(direct):plane(direct).map((v,i)=>f*v-A[i])
 }
 const [x,y,z,t]=strain,b=(x+y+z)/3,d=(x-y)/2,r=(x+y-2*z)/6
 const out=A.map(v=>absolute?v:0)
 // The two rotated orthorhombic modes coincide on x=y.
 for(const [m,u,perm] of [['h',b,0],['d',d,0],['s',t,0],['d',2*r,1]]){
   if(!u)continue
   const l=bank[m+'-1'],h=bank[m+'1'],lo=plane(l,perm),hi=plane(h,perm)
   const f=u/(2*p.h*base.volume)
   for(let i=0;i<A.length;i++)out[i]+=f*(h.volume*hi[i]-l.volume*lo[i])
 }
 const J=(1+z)*((1+x)*(1+y)-t*t)
 return absolute?out.map(v=>v/J):out
}
