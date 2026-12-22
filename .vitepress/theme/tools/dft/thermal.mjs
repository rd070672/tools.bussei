import {lattice,symmetry,mesh,transform} from './crystal.mjs'
import {datasets,frequencies,phonons} from './phonons.mjs'

// SI definitions of h and k_B, ν in THz. All sums are per mole of
// primitive cells. Display conversion to formula units is separate.
const thetaPerTHz=6.62607015e-22/1.380649e-23
export const R=8.31446261815324

// Select the nearest reciprocal image for the nonanalytic term in a
// nonorthogonal primitive cell. The three reference cells are all fcc.
function firstZone(k,B){
  let best=Infinity,q
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++){
    const x=[k[0]+i,k[1]+j,k[2]+l],g=transform(B,x)
    const d=g[0]**2+g[1]**2+g[2]**2
    if(d<best-1e-12){best=d;q=x}
  }
  return q
}
export function phononMesh(material,mass,nac,n,data=datasets[material]){
  const c=lattice(material,data?.structure)
  if(!data||!Number.isInteger(n)||n<2||n>(data?.structure?12:48)||mass.length!==data.mass.length||!mass.every(x=>x>=1&&x<=300))throw RangeError()
  // In Pca21 the two mirror planes plus time reversal generate all sign flips.
  // For the relaxed vacancy cell only use time reversal.
  const ops=data.structure?(data.born?[0,1,2,3,4,5,6,7]:[0,7]).map(mask=>({
    rows:[],reciprocal:q=>q.map((x,i)=>mask&(1<<i)?-x:x)
  })):symmetry({...c,atoms:c.sites.map(([symbol,p])=>({symbol,p}))})
  const points=mesh(n,ops),modes=[]
  for(const point of points){
    const q=data.structure?point.k:firstZone(point.k,c.B)
    const gamma=q.every(t=>t===0)
    // The uniform sum has no preferred approach direction at Γ.
    const fs=frequencies(data,q,mass,nac&&!gamma)
    fs.forEach((nu,j)=>{
      if(gamma&&j<3)return // translations of the entire crystal
      if(!Number.isFinite(nu))throw Error('unstable')
      modes.push({nu,w:point.weight})
    })
  }
  return {modes,n,irreducible:points.length}
}
export function thermalAt(modes,T){
  if(!(T>=0&&Number.isFinite(T)))throw RangeError()
  let zpe=0,u=0,f=0,s=0,cv=0
  for(const {nu,w} of modes){
    const theta=thetaPerTHz*nu
    zpe+=.5*w*theta
    if(T===0)continue
    const x=theta/T
    if(x>700)continue
    const denom=-Math.expm1(-x),pop=Math.exp(-x)/denom
    u+=w*theta*pop
    f+=w*T*Math.log(denom)
    s+=w*(x*pop-Math.log(denom))
    cv+=w*x*x*pop/denom
  }
  return {T,zpe:zpe*R/1000,u:(u+zpe)*R/1000,f:(f+zpe)*R/1000,s:s*R,cv:cv*R}
}
export function thermalSeries(modes,lo,hi,step){
  if(!Number.isInteger(lo)||!Number.isInteger(hi)||!Number.isInteger(step)||lo<0||hi>3000||lo>=hi||step<1||(hi-lo)/step>600)throw RangeError()
  const rows=[]
  for(let T=lo;T<hi;T+=step)rows.push(thermalAt(modes,T))
  rows.push(thermalAt(modes,hi))
  return rows
}
export function phononDOS(modes,width,scale=1){
  if(!(width>0&&scale>0))throw RangeError()
  const min=modes.reduce((v,x)=>Math.min(v,x.nu),0)
  const end=modes.reduce((v,x)=>Math.max(v,x.nu),0)+6*width
  // Keep imaginary modes on the negative axis without reflecting them.
  if(min<0){
    const start=min-6*width,dx=(end-start)/800,y=new Float64Array(801)
    for(const {nu,w} of modes){
      for(let i=Math.max(0,Math.floor((nu-6*width-start)/dx));i<=800&&start+i*dx<=nu+6*width;i++)
        y[i]+=w*Math.exp(-.5*((start+i*dx-nu)/width)**2)
    }
    return Array.from(y,(v,i)=>[(start+i*dx)*scale,v/(Math.sqrt(2*Math.PI)*width*scale)])
  }
  const n=Math.min(6000,Math.max(400,Math.ceil(6*end/width)))
  const y=new Float64Array(n+1)
  // Reflect each Gaussian at zero to retain the spectral weight on ν ≥ 0.
  for(const {nu,w} of modes){
    const start=Math.max(0,Math.floor((nu-6*width)*n/end)),stop=Math.min(n,Math.ceil((nu+6*width)*n/end))
    for(let j=start;j<=stop;j++){
      const v=j*end/n
      y[j]+=w*(Math.exp(-.5*((v-nu)/width)**2)+Math.exp(-.5*((v+nu)/width)**2))
    }
  }
  const norm=1/(Math.sqrt(2*Math.PI)*width*scale)
  return Array.from(y,(value,i)=>[i*end/n*scale,value*norm])
}
export function vibrations({material,mass,nac,steps,n,lo,hi,step,relaxedA}){
  const source=datasets[material]
  if(relaxedA!=null&&(!['Si','MgO'].includes(material)||!Number.isFinite(relaxedA)||relaxedA<=0))throw RangeError()
  const data=relaxedA==null?source:{...source,a:relaxedA}
  const dispersion=phonons(material,mass,nac,steps,data)
  const sampled=phononMesh(material,mass,nac,n,data)
  const softPath=dispersion.some(x=>x.frequencies.some(v=>v<0))
  const rows=sampled.modes.some(x=>x.nu<=0)?null:thermalSeries(sampled.modes,lo,hi,step)
  return {dispersion,softPath,...sampled,rows,p:{material,a:data.a,referenceA:source.a,structure:data.structure,xc:material==='Ge2Sb2Te5'?'MACE-MP-0':'PBEsol'}}
}
