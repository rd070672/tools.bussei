import {lattice,path,transform} from './crystal.mjs'
import Si from './ifc/Si.json' with {type:'json'}
import MgO from './ifc/MgO.json' with {type:'json'}
import NaCl from './ifc/NaCl.json' with {type:'json'}

export const datasets={Si,NaCl,MgO}
export const units={THz:1,'cm⁻¹':33.3564095198152,meV:4.135667696}
// Diagonalize the Hermitian dynamical matrix in its real representation.
// Each eigenvalue occurs twice. Negative squared frequencies stay visible.
function spectrum(a,size){
  for(let it=0;it<45;it++){
    let max=0
    for(let i=0;i<size;i++)for(let j=i+1;j<size;j++){
      const off=a[i*size+j]
      if(Math.abs(off)<1e-13)continue
      max=Math.max(max,Math.abs(off))
      const t=(a[j*size+j]-a[i*size+i])/(2*off)
      const u=(t<0?-1:1)/(Math.abs(t)+Math.hypot(t,1))
      const c=1/Math.hypot(1,u),s=c*u
      a[i*size+i]-=u*off;a[j*size+j]+=u*off
      a[i*size+j]=a[j*size+i]=0
      for(let h=0;h<size;h++)if(h!==i&&h!==j){
        const x=a[i*size+h],y=a[j*size+h]
        a[i*size+h]=a[h*size+i]=c*x-s*y
        a[j*size+h]=a[h*size+j]=s*x+c*y
      }
    }
    if(!max)break
    if(it===44)throw Error('Jacobi iteration')
  }
  const e=Array.from({length:size},(_,i)=>a[i*size+i]).sort((x,y)=>x-y)
  return e.filter((_,i)=>!(i%2)).map((x,i)=>(x+e[2*i+1])/2)
}

export function frequencies(data,q,masses=data.mass,nac=true){
  const n=3*masses.length,size=2*n,D=new Float64Array(size*size)
  // q is expressed in primitive reciprocal coordinates. At Γ use the
  // [010] limit. In these cubic salts the limiting eigenvalues are isotropic.
  const g=transform([-1,1,1],q),length=Math.hypot(...g)
  const dir=length>1e-9?g.map(x=>x/length):[0,1,0]
  const cells=data.blocks.length/(masses.length**2)
  const longRange=nac?4*Math.PI*14.3996454784255/(data.a**3/4*data.epsilon*cells):0
  for(const [i,j,images,phi] of data.blocks){
    let re=0,im=0
    for(const v of images){
      const theta=2*Math.PI*(q[0]*v[0]+q[1]*v[1]+q[2]*v[2])
      re+=Math.cos(theta);im+=Math.sin(theta)
    }
    const w=1/(images.length*Math.sqrt(masses[i]*masses[j]))
    for(let a=0;a<3;a++)for(let b=0;b<3;b++){
      const f=w*(phi[3*a+b]+longRange*data.charge[i]*data.charge[j]*dir[a]*dir[b])
      const idx=(3*i+a)*size+3*j+b
      D[idx]+=f*re;D[idx+n*size+n]+=f*re
      D[idx+n]-=f*im;D[idx+n*size]+=f*im
    }
  }
  return spectrum(D,size).map(x=>Math.abs(x)<1e-10?0:Math.sign(x)*Math.sqrt(Math.abs(x))*data.factor)
}
// Cubic two-atom primitive cells. There is only one optical triplet.
// Evaluate the physical LO limit even when the comparison plot disables NAC.
export function dielectric(data,masses=data.mass){
  const optical=frequencies(data,[0,0,0],masses,true).slice(3)
  const [to,,lo]=optical,high=data.epsilon,volume=data.a**3/4
  if(!(to>0&&high>=1))throw Error('unstable')
  const ionic=data.charge.every(z=>z===0)?0:high*((lo/to)**2-1)
  const epsilon=high+ionic,chi=epsilon-1,vacuum=8.8541878128e-12
  // alpha is the dipole per primitive cell divided by the macroscopic field.
  const alpha=vacuum*chi*volume*1e-30
  const rows=Array.from({length:201},(_,i)=>{
    const field=i-100,scale=vacuum*field*1e6
    return {field,electronic:scale*(high-1),ionic:scale*ionic,total:scale*chi}
  })
  return {to,lo,high,ionic,epsilon,chi,volume,alpha,rows}
}

export function phonons(material,masses,nac,steps){
  const data=datasets[material]
  if(masses.length!==data.mass.length||!masses.every(x=>x>=1&&x<=300)||!Number.isInteger(steps)||steps<2||steps>100)throw RangeError()
  const c=lattice(material)
  return path(c,steps).map(point=>({...point,frequencies:frequencies(data,point.k,masses,nac)}))
}
