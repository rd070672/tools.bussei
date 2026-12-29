import {visitPairs} from './neighbors.mjs'
import {kg,bonded} from './coarse.mjs'
import {eamTable,tables} from './eam.mjs'
import {materials,adjustable,ionic} from './presets.mjs'
import {gupta,iron,ironBond,silicon,siliconBond,siliconAngles,saltPairs,saltRadial} from './bonding.mjs'
import {tersoffPairs,tersoffBond,tersoffEnergy} from './tersoff.mjs'

// U and dU/dr. Morse uses the same reference minimum r0 as unshifted LJ.
function radial(r,pair,out=[0,0]){
 if(pair.tail!=null&&r>=kg.cut){
  const width=pair.cut-kg.cut,u=(r-kg.cut)/width
  out[0]=-pair.tail*(1-u*u*(3-2*u))
  out[1]=6*pair.tail*u*(1-u)/width
  return out
 }
 if(pair.charge)return saltRadial(r,pair,out)
 const {sigma,eps,alpha,r0}=pair
 if(alpha){
  const z=Math.exp(-alpha*(r-r0))
  out[0]=eps*z*(z-2);out[1]=2*eps*alpha*z*(1-z)
  return out
 }
 const q=sigma*sigma/(r*r),t=q*q*q
 out[0]=4*eps*t*(t-1);out[1]=24*eps*t*(1-2*t)/r
 if(pair.tail!=null)out[0]+=1-pair.tail
 return out
}
export function referenceDistance(p){
 const m=materials[p.material]
 if(adjustable(p.potential))return p.sigma*2**(1/6)
 if(p.potential==='gupta')return gupta[p.material].r0
 return m.nn??(m.a?m.a/Math.SQRT2:m.sigma*2**(1/6))
}
export function pairParameters(p){
 const m=materials[p.material]
 if(p.mode==='cg'){
  const pairs=[1,p.architecture==='homo'?1:p.ab,1].map(eps=>({eps,sigma:1,cut:kg.cut,energy:-eps,grad:0}))
  if(p.architecture==='composite')pairs[1]={eps:1,sigma:1,cut:1.5,tail:p.affinity,energy:0,grad:0}
  return pairs
 }
 if(p.potential==='dpa')return [{cut:0}] // DeePMD constructs its own periodic images.
 if(p.potential==='sw')return [silicon]
 if(p.potential==='tersoff')return tersoffPairs(m)
 if(p.potential==='fs')return [iron]
 if(p.potential==='eam'||p.potential==='customEam'){
  const cut=p.potential==='eam'?tables[p.material][1]:eamTable(p,m.species).cut
  return Array(m.massB?3:1).fill({cut,sigma:referenceDistance(p)/2**(1/6)})
 }
 if(ionic(p.potential))return saltPairs(p,m.nn).map(pair=>{
  const [energy,grad]=radial(pair.cut,pair)
  return {...pair,energy,grad}
 })
 if(p.potential==='gupta'){
  const r0=gupta[p.material].r0
  return [{cut:2.4*r0,sigma:r0/2**(1/6)}]
 }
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
 if(p.potential==='dpa')throw Error('DPA の計算にはローカルの DeePMD-kit が必要です。')
 const pairs=pairParameters(p),m=materials[p.material],sc=p.potential==='sc'
 const fs=p.potential==='fs',tersoff=p.potential==='tersoff'
 const eam=['eam','customEam'].includes(p.potential)?eamTable(p,m.species):null
 const metal=p.potential==='gupta'?gupta[p.material]:null,embedded=sc||!!metal||fs||!!eam
 const embedding=sc?m.e*39.432:fs?iron.embedding:1
 const cutoff=Math.max(...pairs.map(a=>a.cut)),skin=.4*pairs[0].sigma
 const n=types.length,ref=new Float64Array(3*n)
 const radialPair=[0,0,0,0],previous=new Float64Array(3)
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
  if(embedded&&(!bonds||bonds.length<length*4))bonds=new Float64Array(length*4)
 }
 function compute(r,L){
  if(periodic&&L.slice(0,p.dim).some(x=>x<=2*cutoff))throw Error('セルが小さすぎます。原子数か原子間隔を増やしてください。')
  nearby(r,L)
  const force=new Float64Array(3*n),atomEnergy=new Float64Array(n)
  const density=embedded?new Float64Array(n):null
  const angles=tersoff||p.potential==='sw'?Array.from(types,()=>[]):null
  if(pairs[0].charge)for(let i=0;i<n;i++)atomEnergy[i]=pairs[2*types[i]].self
  let used=0
  let virial=0,xx=0,xy=0,like=0,total=0
  function vector(i,j,x,y,z,fx,fy,fz){
   force[i*3]+=fx;force[j*3]-=fx;force[i*3+1]+=fy;force[j*3+1]-=fy
   force[i*3+2]+=fz;force[j*3+2]-=fz
   virial+=x*fx+y*fy+z*fz;xx+=x*fx;xy+=x*fy
  }
  function add(i,j,x,y,z,g){vector(i,j,x,y,z,g*x,g*y,g*z)}
  for(let t=0;t<length;t+=2){
   const i=list[t],j=list[t+1]
   const linked=p.mode==='cg'&&Math.abs(i-j)===1&&Math.max(i,j)%p.length!==0
   const pair=pairs[linked?0:types[i]+types[j]]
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
   if(!(dist>pair.sigma*.48)||dist<pair.min)throw Error('原子が接近しすぎました。時間刻みや負荷を小さくしてください。')
   if(dist<1.38*pairs[0].sigma){total++;if(types[i]===types[j])like++}
   if(tersoff){
    tersoffBond(angles,i,j,x,y,z,dist,pair)
   }else if(angles){
    siliconBond(angles,i,j,x,y,z,dist,radialPair)
    atomEnergy[i]+=radialPair[0]/2;atomEnergy[j]+=radialPair[0]/2
    add(i,j,x,y,z,-radialPair[1]/dist)
   }else if(!embedded){
    radial(dist,pair,radialPair)
    const u=radialPair[0]-pair.energy-(dist-pair.cut)*pair.grad,g=radialPair[1]-pair.grad
    const central=side&&side[i]!==side[j]?p.cohesion:1
    const grip=side&&groups&&Boolean(groups[i])!==Boolean(groups[j])?(p.gripStrength??1):1
    const factor=central*grip
    const half=factor*u/2;atomEnergy[i]+=half;atomEnergy[j]+=half
    add(i,j,x,y,z,-factor*g/dist)
   }else if(eam){
    const a=types[i],b=types[j]
    eam.pair[a][b](dist,radialPair)
    const phi=radialPair[0]/dist
    atomEnergy[i]+=.5*phi;atomEnergy[j]+=.5*phi
    bonds[used++]=i;bonds[used++]=j;bonds[used++]=x;bonds[used++]=y;bonds[used++]=z
    bonds[used++]=(radialPair[1]-phi)/(dist*dist)
    eam.rho[b][a](dist,radialPair)
    density[i]+=radialPair[0];bonds[used++]=radialPair[1]/dist
    if(a!==b)eam.rho[a][b](dist,radialPair)
    density[j]+=radialPair[0];bonds[used++]=radialPair[1]/dist
   }else if(fs){
    ironBond(dist,radialPair)
    if(radialPair[1]<0)throw Error('鉄の原子間距離が Finnis–Sinclair の適用範囲を外れました。')
    density[i]+=radialPair[1];density[j]+=radialPair[1]
    atomEnergy[i]+=.5*radialPair[0];atomEnergy[j]+=.5*radialPair[0]
    bonds[used++]=i;bonds[used++]=j;bonds[used++]=x;bonds[used++]=y;bonds[used++]=z
    bonds[used++]=radialPair[2]/dist;bonds[used++]=radialPair[3]/dist
   }else{
    // Sutton–Chen and Gupta use smooth tapers on repulsion and density.
    const width=metal ? .15*metal.r0 : .25*m.a
    const t=Math.max(0,1+(dist-pair.cut)/width),s=1-t*t*(3-2*t),ds=6*t*(t-1)/width
    let rho,rep,repSlope,rhoSlope
    if(metal){
     const u=dist/metal.r0-1
     rep=2*metal.A*Math.exp(-metal.p*u)
     rho=metal.xi**2*Math.exp(-2*metal.q*u)
     repSlope=metal.p/metal.r0;rhoSlope=2*metal.q/metal.r0
    }else{
     const b=m.a/dist,b3=b*b*b
     rho=b3*b3;rep=m.e*rho*b3
     repSlope=9/dist;rhoSlope=6/dist
    }
    density[i]+=s*rho;density[j]+=s*rho
    atomEnergy[i]+=.5*s*rep;atomEnergy[j]+=.5*s*rep
    bonds[used++]=i;bonds[used++]=j;bonds[used++]=x;bonds[used++]=y;bonds[used++]=z
    bonds[used++]=rep*(ds-repSlope*s)/dist;bonds[used++]=rho*(ds-rhoSlope*s)/dist
   }
  }
  if(p.mode==='cg')bonded(p,r,atomEnergy,vector)
  if(tersoff)tersoffEnergy(angles,types,m.species,atomEnergy,vector)
  else if(angles)siliconAngles(angles,atomEnergy,vector)
  if(embedded){
   for(let i=0;i<n;i++){
    if(eam){
     eam.F[types[i]](density[i],radialPair)
     atomEnergy[i]+=radialPair[0];density[i]=radialPair[1]
     continue
    }
    const root=Math.sqrt(density[i])
    atomEnergy[i]-=embedding*root
    density[i]=root?-.5*embedding/root:0
   }
   for(let t=0;t<used;t+=eam?8:7){
    const i=bonds[t],j=bonds[t+1]
    add(i,j,bonds[t+2],bonds[t+3],bonds[t+4],-bonds[t+5]-density[i]*bonds[t+6]-density[j]*bonds[t+(eam?7:6)])
   }
  }
  const potential=atomEnergy.reduce((s,v)=>s+v,0)
  if(!Number.isFinite(potential+virial))throw Error('計算が不安定です。時間刻みを小さくしてください。')
  return {force,atomEnergy,potential,virial,xx,xy,like:total?like/total:0}
 }
 return {compute,cutoff}
}
