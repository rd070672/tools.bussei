import {projectors} from './crystal.mjs'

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
  const v2=new Float64Array(nb*nb),axes=[0,1,2].map(()=>new Float64Array(nb*nb))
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
        axes[axis][i*nb+j]=re*re+im*im
        v2[i*nb+j]+=(re*re+im*im)/3
      }
    }
  }
  // Keep the upper triangle including degenerate states. Occupation
  // differences must be recomputed at the requested temperature and mu.
  const unit=2187691.26364**2
  // Restore the diagonal of the Cartesian tensor on the whole star.
  // Custom cells are reduced only by time reversal, which leaves |v_i|² unchanged.
  for(let j=0;j<v2.length;j++){
    if(['fcc','bcc','sc'].includes(c.type))for(const a of axes)a[j]=v2[j]
    if(c.type==='rhombo')axes[0][j]=axes[1][j]=(axes[0][j]+axes[1][j])/2
    for(const a of axes)a[j]*=unit
    v2[j]*=unit
  }
  for(let i=0;i<nb;i++){
    levels[i].v2=v2[i*nb+i]
    levels[i].axes=axes.map(a=>a[i*nb+i])
  }
  transitions.push({energies:levels.map(a=>a.e),weight:levels[0].w,v2,axes})
}

const charge=1.602176634e-19,kB=8.617333262145e-5
// Transport moments with energy differences in eV. Numerical values of
// eV/e are volts. volume is in angstrom^3, tau in fs.
export function transport(r,T,tau,shift,axis=-1){
  const thermal=kB*T
  let a=0,b=0,c=0
  for(const x of r.levels){
    const de=x.e-r.step.mu-shift,f=Math.exp(-Math.abs(de)/thermal)
    const w=x.w*(axis<0?x.v2:x.axes[axis])*f/(thermal*(1+f)**2)
    a+=w;b+=w*de;c+=w*de*de
  }
  const sigma=charge*tau*1e15*a/r.volume
  const S=a>0?-b/a/T:NaN
  const kappa=a>0?sigma*Math.max(0,c/a-(b/a)**2)/T:0
  return [sigma,S*1e6,kappa,S*S*sigma*1000]
}

// DC Kubo–Greenwood, trace/3, Lorentzian HWHM eta in eV.
// Eq. 30 of arXiv:1707.08437. The k weights already include spin.
// Collect coefficients of f_i and -df_i/dE separately, so scanning mu
// costs O(bands), not O(bands^2), per point after preparation.
export function kuboDC(r,T,eta,axis=-1){
  if(!(eta>0&&T>0))throw RangeError()
  const thermal=kB*T,scale=charge*1e30*6.582119569e-16/r.volume
  const terms=[]
  for(const {energies,weight,v2:mean,axes} of r.transitions){
    const v2=axis<0?mean:axes[axis]
    const n=energies.length,c=new Float64Array(n),d=new Float64Array(n)
    for(let i=0;i<n;i++){
      d[i]+=v2[i*n+i]/eta
      for(let j=i+1;j<n;j++){
        const gap=energies[j]-energies[i],v=v2[i*n+j]
        if(Math.abs(gap)<1e-7){
          d[i]+=v/eta;d[j]+=v/eta
        }else{
          const f=2*v*eta/(gap*(gap*gap+eta*eta))
          c[i]+=f;c[j]-=f
        }
      }
    }
    for(let i=0;i<n;i++)terms.push([energies[i]-r.step.mu,weight*c[i],weight*d[i]])
  }
  return shift=>{
    let diagonal=0,inter=0
    for(const [e,c,d] of terms){
      const x=(e-shift)/thermal,t=Math.exp(-Math.abs(x))
      diagonal+=d*t/(thermal*(1+t)**2)
      inter+=c*(x>0?t:1)/(1+t)
    }
    const a=scale*diagonal,b=scale*Math.max(0,inter)
    return [a+b,a,b]
  }
}
