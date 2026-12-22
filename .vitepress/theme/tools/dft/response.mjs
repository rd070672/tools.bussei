import {projectors,ha} from './crystal.mjs'

// <state|projector> for real or split-complex plane-wave coefficients.
function overlap(a,i,b,j,n,complex){
  let re=0,im=0
  for(let l=0;l<n;l++)re+=a[i+l]*b[j+l]
  if(complex)for(let l=0;l<n;l++){
    re+=a[i+l+n]*b[j+l+n]
    im+=a[i+l]*b[j+l+n]-a[i+l+n]*b[j+l]
  }
  return [re,im]
}
// Cartesian derivative in atomic units. Fix the plane-wave list during
// differentiation. The local potential has zero k derivative.
export function velocity(c,waves,D,states,levels,transitions){
  const nb=levels.length,n=waves.length,stride=n*(c.complex?2:1)
  const project=B=>levels.map((_,i)=>Array.from({length:B.length/stride},
    (_,j)=>overlap(states,i*stride,B,j*stride,n,c.complex)))
  const d=project(D),h=1e-5
  const v2=new Float64Array(nb*nb)
  for(let axis=0;axis<3;axis++){
    function projected(delta){
      const shifted=waves.map(({q,h})=>{
        const u=q.slice();u[axis]+=delta
        return {h,q:u,kin:(u[0]**2+u[1]**2+u[2]**2)/2}
      })
      return projectors(c,shifted,true).beta
    }
    const plus=projected(h),minus=projected(-h)
    for(let i=0;i<plus.length;i++)plus[i]=(plus[i]-minus[i])/(2*h)
    const db=project(plus),weighted=new Float64Array(stride)
    for(let i=0;i<nb;i++){
      for(let l=0;l<stride;l++)weighted[l]=states[i*stride+l]*waves[l%n].q[axis]
      for(let j=i;j<nb;j++){
        let [re,im]=overlap(weighted,0,states,j*stride,n,c.complex)
        for(let l=0;l<d[i].length;l++){
          const a=db[i][l],b=d[j][l],u=d[i][l],v=db[j][l]
          re+=a[0]*b[0]+a[1]*b[1]+u[0]*v[0]+u[1]*v[1]
          im+=a[1]*b[0]-a[0]*b[1]+u[1]*v[0]-u[0]*v[1]
        }
        v2[i*nb+j]+=(re*re+im*im)/3
      }
    }
  }
  for(let i=0;i<nb;i++){
    const a=levels[i]
    a.v2=v2[i*nb+i]*(2187691.26364**2)
    for(let j=i+1;j<nb;j++){
      const b=levels[j],gap=b.e-a.e
      const strength=a.w*(a.occ-b.occ)*v2[i*nb+j]
      if(gap>1e-3&&strength>1e-14)transitions.push([gap,strength])
    }
  }
}

const charge=1.602176634e-19,kB=8.617333262145e-5
// Transport moments with energy differences in eV. Numerical values of
// eV/e are volts. volume is in angstrom^3, tau in fs.
export function transport(r,T,tau,shift){
  const thermal=kB*T
  let a=0,b=0,c=0
  for(const x of r.levels){
    const de=x.e-r.step.mu-shift,f=Math.exp(-Math.abs(de)/thermal)
    const w=x.w*x.v2*f/(thermal*(1+f)**2)
    a+=w;b+=w*de;c+=w*de*de
  }
  const sigma=charge*tau*1e15*a/r.volume
  const S=a>0?-b/a/T:NaN
  const kappa=a>0?sigma*Math.max(0,c/a-(b/a)**2)/T:0
  return [sigma,S*1e6,kappa,S*S*sigma*1000]
}

// Trace/3 of the independent-particle interband dielectric response.
// The resonant and anti-resonant terms are combined in atomic units.
export function optics(r,energy,width){
  const z=energy/ha,g=width/ha
  let re=1,im=0
  for(const [gap,s] of r.transitions){
    const d=gap/ha,x=d*d-z*z+g*g,y=2*z*g
    const f=8*Math.PI*s/(r.volumeBohr*d*(x*x+y*y))
    re+=f*x;im+=f*y
  }
  const n=Math.sqrt((Math.hypot(re,im)+re)/2),k=n?im/(2*n):0
  const R=((n-1)**2+k*k)/((n+1)**2+k*k)
  return [re,im,n,k,2*energy*k/1.973269804e-5,R]
}
