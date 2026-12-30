import {forces} from '../../md/forces.mjs'
import {loadEam,tables} from '../../md/eam.mjs'
import {unit} from './cells.mjs'

// Static, defect-free FCC crystal. Minimize U(a) before differentiating:
// the cubic zero-stress relations do not include prestress corrections.
export async function moduli(p,{nep,read}){
 const input={material:p.material,dim:3,potential:'eam'}
 if(!nep)await loadEam(input,read)
 const cut=nep?6:tables[p.material][1]
 const cache=new Map()
 function energy(a,x=0,y=0,z=0,rotate=false){
   const sides=[1+x,1+y,1+z].map((v,i)=>a*v*(rotate&&i<2?Math.SQRT1_2:1))
   const m=sides.map(v=>Math.floor(2*cut/v)+1),box=sides.map((v,i)=>v*m[i])
   const motif=rotate?[[0,0,0],[.5,.5,.5]]:[[0,0,0],[.5,.5,0],[.5,0,.5],[0,.5,.5]]
   const r=[]
   for(let i=0;i<m[0];i++)for(let j=0;j<m[1];j++)for(let k=0;k<m[2];k++){
     for(const [u,v,w] of motif)r.push((i+u)*sides[0],(j+v)*sides[1],(k+w)*sides[2])
   }
   const N=r.length/3
   if(!cache.has(N))cache.set(N,nep?((r,L)=>nep(r,L,p.material)):forces(input,new Uint8Array(N),true).compute)
   return cache.get(N)(Float64Array.from(r),box).potential/N
 }
 const ref=p.a
 let a=ref
 for(const h of [.03,.008,.002,.0005]){
   const mid=energy(a),lo=energy(a*(1-h)),hi=energy(a*(1+h)),bend=hi+lo-2*mid
   const move=.5*h*(lo-hi)/bend
   if(!(bend>0&&Math.abs(move)<2*h))throw Error('elasticFit')
   a*=1+move
 }
 const f=unit/(a**3/4),zero=energy(a),rot=energy(a,0,0,0,true)
 if(Math.abs(rot-zero)>1e-5)throw Error('elasticFit')
 function fit(h){
   const K=f*(energy(a,h,h,h)+energy(a,-h,-h,-h)-2*zero)/(9*h*h)
   const D=f*(energy(a,h,-h)+energy(a,-h,h)-2*zero)/(2*h*h)
   // [110], [1 -1 0] extensions ±h are equivalent to xy shear γ = 2h.
   const c44=f*(energy(a,h,-h,0,true)+energy(a,-h,h,0,true)-2*rot)/(4*h*h)
   if(!(K>0&&D>0&&c44>0))throw Error('elasticFit')
   const G=((D+3*c44)/5+5*D*c44/(4*c44+3*D))/2
   const beamE=9*K*G/(3*K+G),beamNu=(3*K-2*G)/(6*K+2*G)
   if(!(beamE>=10&&beamE<=500&&beamNu>=0&&beamNu<=.48))throw Error('elasticFit')
   return {aEq:a,c11:K+2*D/3,c12:K-D/3,c44,K,G,beamE,beamNu}
 }
 const coarse=fit(.01),fine=fit(.005)
 const elasticSpread=Math.max(...['K','G','c44','beamE'].map(k=>Math.abs(coarse[k]/fine[k]-1)))
 if(!(elasticSpread<.15))throw Error('elasticFit')
 return {...fine,elasticSpread}
}
