import {unit} from './cells.mjs'
// The symmetric xy shear has principal axes [110], [1 -1 0]. Repeat
// the conventional FCC motif in that orthogonal basis to use periodic NEP.
export function predict(nep,p,key,strain){
 const [ex,ey,ez,t]=strain,root=Math.SQRT2
 const motif=[]
 for(const [x,y,z] of [[0,0,0],[.5,.5,0],[0,.5,.5],[.5,0,.5]]){
   for(const f of p.material==='Al'?[0]:[0,.25])motif.push([x+f,y+f,z+f])
 }
 const axes=t?[root*(1+t),root*(1-t),1]:[1+ex,1+ey,1+ez]
 const m=axes.map(x=>Math.floor(12/(x*p.a))+1),box=axes.map((x,k)=>x*m[k]*p.a)
 const r=[]
 for(let i=0;i<m[0];i++)for(let j=0;j<m[1];j++)for(let k=0;k<m[2];k++)
 for(const [x,y,z] of motif)for(let a=0;a<(t?2:1);a++){
   const u=t?((x+y+a)*.5)%1:x,v=t?((x-y+a)*.5+1)%1:y
   r.push((i+u)*axes[0]*p.a,(j+v)*axes[1]*p.a,(k+z)*axes[2]*p.a)
 }
 const out=nep(r,box,p.material)
 const volume=p.a**3*(1+ez)*((1+ex)*(1+ey)-t*t)/4
 const n=r.length/3/(p.material==='Al'?1:2)
 return {key,strain,energy:out.potential/n,volume,pressure:out.virial*unit/(3*volume*n),atoms:r.length/3}
}
