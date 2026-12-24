import {bohr,ha,localPotential,waveIndex} from './crystal.mjs'

// Hellmann–Feynman forces at fixed lattice, for explicit GTH sites.
// The converged finite-temperature variational functional is E - TS.
// Reuse the SCF buffers only after the final iteration.
export function electronicForces(forces,c,n,xyz,jobs,nb,spin,w,view,input,output,init){
  const m=xyz.length/3,rho=view(output,spin*m)
  const re=view(input,m),im=view(init,m)
  for(let j=0;j<m;j++)re[j]=rho[j]+(spin===2?rho[j+m]:0)
  // realSpace gives Re Σ (a+i b) exp(+i G·r), without normalization.
  im.fill(0)
  w.realSpace(init,input)
  w.realSpace(input,0)
  for(let j=0;j<m;j++){
    const [x,y,z]=waveIndex(j,n),gx=xyz[j],gy=xyz[j+m],gz=xyz[j+2*m]
    const g2=gx*gx+gy*gy+gz*gz
    for(let i=0;i<c.atoms.length;i++){
      const a=c.atoms[i],p=a.p,t=2*Math.PI*(x*p[0]+y*p[1]+z*p[2])
      const f=localPotential(a,g2)*(re[j]*Math.sin(t)+im[j]*Math.cos(t))/m
      forces[i][0]+=gx*f
      forces[i][1]+=gy*f
      forces[i][2]+=gz*f
    }
  }
  // Nonlocal derivative of <ψ|B h B†|ψ>. D=B h, ∂B/∂R=-iG B.
  // The constant k in q=G+k cancels between bra and ket.
  for(const job of jobs){
    const {size,waves,count}=job,stride=2*size
    const B=view(job.B,stride*count),D=view(job.D,stride*count)
    const psi=view(job.states,stride*nb),occ=view(job.occ,nb)
    let col=0
    for(const [site,a] of c.atoms.entries()){
      const cols=a.channels.reduce((s,[,h],l)=>s+(2*l+1)*h.length,0)
      for(let u=0;u<cols;u++,col++){
        for(let b=0;b<nb;b++){
          if(occ[b]<1e-14)continue
          let dr=0,di=0
          const qr=[0,0,0],qi=[0,0,0]
          for(let j=0;j<size;j++){
            const i=col*stride+j,k=b*stride+j
            const r=psi[k],s=psi[k+size]
            dr+=D[i]*r+D[i+size]*s
            di+=D[i]*s-D[i+size]*r
            const br=B[i]*r+B[i+size]*s,bi=B[i]*s-B[i+size]*r
            for(let d=0;d<3;d++){
              qr[d]+=waves[j].q[d]*br
              qi[d]+=waves[j].q[d]*bi
            }
          }
          for(let d=0;d<3;d++)forces[site][d]+=2*occ[b]*(qi[d]*dr-qr[d]*di)
        }
      }
    }
  }
  for(const f of forces)for(let d=0;d<3;d++)f[d]*=ha/bohr
}
