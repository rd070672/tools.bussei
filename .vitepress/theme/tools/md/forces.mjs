import {materials} from './presets.mjs'

// U and dU/dr. Morse uses the same reference minimum r0 as unshifted LJ.
function radial(r,pair){
 const {sigma,eps,alpha,r0}=pair
 if(alpha){
  const z=Math.exp(-alpha*(r-r0))
  return [eps*z*(z-2),2*eps*alpha*z*(1-z)]
 }
 const q=sigma*sigma/(r*r),t=q*q*q
 return [4*eps*t*(t-1),24*eps*t*(1-2*t)/r]
}
export function pairParameters(p){
 const m=materials[p.material]
 if(p.potential==='sc')return [{cut:1.75*m.a,sigma:m.a/Math.SQRT2/2**(1/6)}]
 return (m.frac?[[1,1],[p.sab,p.ab],[p.sbb,p.bb]]:[[1,1]]).map(([s,e])=>{
  const sigma=p.sigma*s,r0=2**(1/6)*sigma,cut=2.5*sigma
  const pair={sigma,eps:p.epsilon*e,r0,cut,alpha:p.potential==='morse'?p.alpha/r0:0}
  const [energy,grad]=radial(cut,pair)
  return {...pair,energy,grad}
 })
}
export function pairValue(r,pair){
 if(r>=pair.cut)return [0,0]
 const [u,g]=radial(r,pair)
 return [u-pair.energy-(r-pair.cut)*pair.grad,g-pair.grad]
}

// Verlet neighbor list. Rebuild before any atom moves by half the skin,
// and on every change of cell. Positions are kept unwrapped throughout.
export function forces(p,types,periodic,side=null){
 const pairs=pairParameters(p),m=materials[p.material],sc=p.potential==='sc'
 const cutoff=Math.max(...pairs.map(a=>a.cut)),skin=.4*pairs[0].sigma
 const n=types.length,ref=new Float64Array(3*n)
 let list=[],previous=0,bonds
 function nearby(r,L){
  let rebuild=!previous||previous!==L[0]
  for(let i=0;!rebuild&&i<r.length;i+=3)
   rebuild=(r[i]-ref[i])**2+(r[i+1]-ref[i+1])**2+(r[i+2]-ref[i+2])**2>=skin*skin/4
  if(!rebuild)return
  list=[];previous=L[0];ref.set(r)
  for(let i=0;i<n;i++)for(let j=0;j<i;j++){
   let d=0
   for(let k=0;k<p.dim;k++){
    let t=r[3*i+k]-r[3*j+k]
    if(periodic)t-=L[k]*Math.round(t/L[k])
    d+=t*t
   }
   if(d<(cutoff+skin)**2)list.push(i,j)
  }
  if(sc&&(!bonds||bonds.length<list.length*3.5))bonds=new Float64Array(list.length*4)
 }
 function compute(r,L){
  if(periodic&&L.slice(0,p.dim).some(x=>x<=2*cutoff))throw Error('セルが小さすぎます。原子数か原子間隔を増やしてください。')
  nearby(r,L)
  const force=new Float64Array(3*n),atomEnergy=new Float64Array(n)
  const density=sc?new Float64Array(n):null
  let used=0
  let virial=0,xx=0,xy=0,like=0,total=0
  function add(i,j,x,y,z,g){
   const fx=g*x,fy=g*y,fz=g*z
   force[i*3]+=fx;force[j*3]-=fx;force[i*3+1]+=fy;force[j*3+1]-=fy
   force[i*3+2]+=fz;force[j*3+2]-=fz
   virial+=x*fx+y*fy+z*fz;xx+=x*fx;xy+=x*fy
  }
  for(let t=0;t<list.length;t+=2){
   const i=list[t],j=list[t+1],pair=pairs[types[i]+types[j]]
   let x=r[i*3]-r[j*3],y=r[i*3+1]-r[j*3+1],z=r[i*3+2]-r[j*3+2]
   if(periodic){
    x-=L[0]*Math.round(x/L[0]);y-=L[1]*Math.round(y/L[1])
    if(p.dim===3)z-=L[2]*Math.round(z/L[2])
   }
   const dist=Math.sqrt(x*x+y*y+z*z)
   if(dist>=pair.cut)continue
   if(!(dist>pair.sigma*.48))throw Error('原子が接近しすぎました。時間刻みや負荷を小さくしてください。')
   if(dist<1.38*pairs[0].sigma){total++;if(types[i]===types[j])like++}
   if(!sc){
    const [u,g]=pairValue(dist,pair)
    const factor=side&&side[i]!==side[j]?p.cohesion:1
    atomEnergy[i]+=factor*u/2;atomEnergy[j]+=factor*u/2
    add(i,j,x,y,z,-factor*g/dist)
   }else{
    // Sutton–Chen 9-6 with a smooth cutoff on both repulsion and density.
    const b=m.a/dist,t=Math.max(0,(dist/m.a-1.5)*4),s=1-t*t*(3-2*t),ds=24*t*(t-1)/m.a
    const b3=b*b*b,rho=b3*b3,rep=m.e*rho*b3
    density[i]+=s*rho;density[j]+=s*rho
    atomEnergy[i]+=.5*s*rep;atomEnergy[j]+=.5*s*rep
    bonds[used++]=i;bonds[used++]=j;bonds[used++]=x;bonds[used++]=y;bonds[used++]=z
    bonds[used++]=rep*(ds-9*s/dist)/dist;bonds[used++]=rho*(ds-6*s/dist)/dist
   }
  }
  if(sc){
   for(let i=0;i<n;i++){
    const root=Math.sqrt(density[i])
    atomEnergy[i]-=m.e*39.432*root
    density[i]=root?-.5*m.e*39.432/root:0
   }
   for(let t=0;t<used;t+=7){
    const i=bonds[t],j=bonds[t+1]
    add(i,j,bonds[t+2],bonds[t+3],bonds[t+4],-bonds[t+5]-(density[i]+density[j])*bonds[t+6])
   }
  }
  const potential=atomEnergy.reduce((s,v)=>s+v,0)
  if(!Number.isFinite(potential+virial))throw Error('計算が不安定です。時間刻みを小さくしてください。')
  return {force,atomEnergy,potential,virial,xx,xy,like:total?like/total:0}
 }
 return {compute,cutoff}
}
