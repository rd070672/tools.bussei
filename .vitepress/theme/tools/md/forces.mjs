import {visitPairs} from './neighbors.mjs'
import {materials} from './presets.mjs'

// U and dU/dr. Morse uses the same reference minimum r0 as unshifted LJ.
function radial(r,pair,out=[0,0]){
 const {sigma,eps,alpha,r0}=pair
 if(alpha){
  const z=Math.exp(-alpha*(r-r0))
  out[0]=eps*z*(z-2);out[1]=2*eps*alpha*z*(1-z)
  return out
 }
 const q=sigma*sigma/(r*r),t=q*q*q
 out[0]=4*eps*t*(t-1);out[1]=24*eps*t*(1-2*t)/r
 return out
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
export function forces(p,types,periodic,side=null,groups=null){
 const pairs=pairParameters(p),m=materials[p.material],sc=p.potential==='sc'
 const cutoff=Math.max(...pairs.map(a=>a.cut)),skin=.4*pairs[0].sigma
 const n=types.length,ref=new Float64Array(3*n)
 const radialPair=[0,0],previous=new Float64Array(3)
 let list=new Uint32Array(n*32),length=0,bonds,images=false,shift=new Float64Array(0)
 function nearby(r,L){
  let rebuild=false
  for(let k=0;k<p.dim;k++)if(previous[k]!==L[k])rebuild=true
  for(let i=0;!rebuild&&i<r.length;i+=3)
   rebuild=(r[i]-ref[i])**2+(r[i+1]-ref[i+1])**2+(r[i+2]-ref[i+2])**2>=skin*skin/4
  if(!rebuild)return
  length=0;ref.set(r)
  for(let k=0;k<p.dim;k++)previous[k]=L[k]
  // Every pair entering the cutoff before the next rebuild must have
  // been within cutoff+skin in this image. Require a unique such image
  // with extra clearance; small cells retain per-step minimum imaging.
  images=periodic&&L.slice(0,p.dim).every(len=>len>2*(cutoff+skin)*1.000001)
  visitPairs(r,L,p.dim,periodic,cutoff+skin,(i,j,d,sx,sy,sz)=>{
   if(length===list.length){
    const next=new Uint32Array(length*2)
    next.set(list);list=next
   }
   if(images){
    const pos=length*1.5
    if(pos>=shift.length){
     const next=new Float64Array(list.length*1.5)
     next.set(shift);shift=next
    }
    shift[pos]=sx;shift[pos+1]=sy;shift[pos+2]=sz
   }
   list[length++]=i;list[length++]=j
  })
  if(sc&&(!bonds||bonds.length<length*3.5))bonds=new Float64Array(length*4)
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
  for(let t=0;t<length;t+=2){
   const i=list[t],j=list[t+1],pair=pairs[types[i]+types[j]]
   let x=r[i*3]-r[j*3],y=r[i*3+1]-r[j*3+1],z=r[i*3+2]-r[j*3+2]
   if(images){
    const offset=t*1.5
    x-=shift[offset];y-=shift[offset+1];z-=shift[offset+2]
   }else if(periodic){
    x-=L[0]*Math.round(x/L[0]);y-=L[1]*Math.round(y/L[1])
    if(p.dim===3)z-=L[2]*Math.round(z/L[2])
   }
   const dist=Math.sqrt(x*x+y*y+z*z)
   if(dist>=pair.cut)continue
   if(!(dist>pair.sigma*.48))throw Error('原子が接近しすぎました。時間刻みや負荷を小さくしてください。')
   if(dist<1.38*pairs[0].sigma){total++;if(types[i]===types[j])like++}
   if(!sc){
    radial(dist,pair,radialPair)
    const u=radialPair[0]-pair.energy-(dist-pair.cut)*pair.grad,g=radialPair[1]-pair.grad
    const central=side&&side[i]!==side[j]?p.cohesion:1
    const grip=side&&groups&&Boolean(groups[i])!==Boolean(groups[j])?(p.gripStrength??1):1
    const factor=central*grip
    const half=factor*u/2;atomEnergy[i]+=half;atomEnergy[j]+=half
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
