import {lattice,fractions} from './electronic.mjs'
// Conventional diamond cell replicated to exceed twice the radial cutoff.
// Each sublattice holds one element, matching the three DFT reference cells.
export function solid(nep,a,j,q=0){
 const r=[],types=[],m=Math.floor(12/a)+1
 for(let i=0;i<m;i++)for(let k=0;k<m;k++)for(let h=0;h<m;h++)
   for(const [x,y,z] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]])for(const f of [0,.25]){
     const d=f?q/Math.sqrt(3):0
     r.push((i+x+f)*a+d,(k+y+f)*a+d,(h+z+f)*a+d)
     types.push(j===2||j===1&&f?4:1)
   }
 const s=nep(r,Array(3).fill(m*a),types)
 const pressure=s.virial*160.2176634/(3*(m*a)**3)
 return {j,F:s.potential/types.length,pressure,site:Array.from(s.atomEnergy.slice(0,2)),maxForce:s.force.reduce((a,x)=>Math.max(a,Math.abs(x)),0)}
}
export function predict(nep,p,key){
 const x=key/p.parts,a=lattice(p,x),w=fractions(x)
 const cells=w.map((v,j)=>v?solid(nep,a,j):null)
 const F=cells.reduce((s,t,j)=>s+(t?.F??0)*w[j],0)
 return {key,x,a,cells,F}
}
