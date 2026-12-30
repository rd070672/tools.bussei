import {materials,tensor,mu0} from '../magnetics.mjs'
import {demagFFT} from '../field-fft.mjs'
import {kb} from '../md/presets.mjs'
import {grid,mean,maxAbs,range,fill,dot,advance,diffuse,mechanical} from './continuum.mjs'

// m is interleaved. Fields are B = μ0 H in tesla, energies in J/m³.
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const direction=(m,i)=>m.slice(3*i,3*i+3)
const cubic=([x,y,z])=>x*x*y*y+y*y*z*z+z*z*x*x
const average=(g,m)=>[0,1,2].map(k=>mean(g.visible(g.ids.map(i=>m[3*i+k]))))

export function magnetostriction(mat) {
  const {C11:a,C12:b,C44:d,B1,B2}=mat
  const C=[a-b*b/a,b-b*b/a,d]
  const l=-B1*.001/(a-b), h=-B2*.001/d
  return {C,eigen:([x,y])=>[l*(x*x-1/3),l*(y*y-1/3),h*x*y],
    field:([x,y],[u,v,w],ms)=>[(2*l*u*x+h*w*y)*1e9/ms,(2*l*v*y+h*w*x)*1e9/ms,0]}
}

export function magnetic(o,scf) {
  const {n,id,shape,material,drive}=o, count=n*n
  const pf=id==='pf-llg',elastic=id==='llg-fem', g=grid(n,shape,elastic)
  const h=64e-9/n, hz=3e-9, alpha=.25
  const kernel=(x,y)=>tensor(h*1e9,h*1e9,hz*1e9,x,y).map(v=>-mu0*v)
  const field=demagFFT(n,n,g.xy.map((_,i)=>({i:i%n,j:Math.floor(i/n)})),kernel)
  const fem=elastic?mechanical(g):null
  const mat=materials[elastic?['Ni','Fe','Py'][material]:'Fe']
  const law=magnetostriction(mat), C=fill(count,law.C)
  const first=materials.Fe,last=materials.Ni
  const dMs=(last.ms-first.ms)*1e3, dK=(last.K-first.K)*1e3,dA=(last.A-first.A)*1e-12
  const applied=elastic?.025:drive*.001
  const concentration=pf?g.seed.map(v=>[.36,.5,.64][material]+.28*(v-mean(g.seed))):[]
  const m0=g.xy.flatMap(([x,y],i)=>{
    if(!g.active[i]) return [0,0,0]
    const theta=(pf?.25+2.7*g.seed[i]:elastic?.76:[.17,.68,1.22][shape])+.13*Math.sin(7*x)*Math.cos(7*y)
    return [Math.cos(theta),Math.sin(theta),0]
  })
  const dt=.05e-12, steps=8, tau=.05, kT=kb*650
  const initial=m0.concat(concentration)
  const coeff=(base,scale,d,c)=>pf?c.map(v=>base*scale+v*d):fill(count,base*scale)
  let soc
  function trial(old,mid,d) {
    const m=mid.slice(0,3*count),c=mid.slice(3*count)
    const ms=scf?fill(count,scf.ms):coeff(mat.ms,1000,dMs,c)
    const K=coeff(mat.K,1000,dK,c), A=coeff(mat.A,1e-12,dA,c)
    const demag=field(m.map((v,i)=>v*ms[Math.floor(i/3)]))
    const mag=g.ids.map(i=>direction(m,i))
    const mech=fem?.(C,mag.map(law.eigen),drive*.01)
    const mu=[], state=old.slice(0,3*count), fieldX=[], torques=[]
    let magneticMu=0
    for(const i of g.ids) if(g.active[i]){
      const a=mag[i], b=direction(demag,i)
      const me=mech?law.field(a,mech.sigma[i],ms[i]):[0,0,0]
      let dE=dK*cubic(a)-dMs*(dot(a,b)+applied*a[0])
      const B=a.map((v,k)=>{
        let ex=0
        for(const j of g.near[i]) {
          const diff=mag[j][k]-v
          ex+=(A[i]+A[j])*diff/(h*h)
          dE+=.5*dA*diff*diff/(h*h)
        }
        const anis=soc?soc.B[k]:-2*K[i]*v*(a[(k+1)%3]**2+a[(k+2)%3]**2)/ms[i]
        return b[k]+me[k]+ex/ms[i]+anis+(k===0?applied:0)
      })
      fieldX[i]=B[0]
      const t=cross(a,B), u=cross(a,t)
      torques.push(Math.hypot(...t))
      const next=t.map((x,k)=>old[3*i+k]-d*1.76085963e11*(x+alpha*u[k])/(1+alpha*alpha))
      const len=Math.hypot(...next)
      for(let k=0;k<3;k++) state[3*i+k]=next[k]/len
      if(pf) {
        const chemical=dE*1.15e-29/1.602176634e-19
        magneticMu+=chemical/count
        mu[i]=.16*(1-2*c[i])+kT*Math.log(c[i]/(1-c[i]))-1.5e-19*g.lap(c,i)/(h*h)+chemical
      }
    }
    if(pf) {
      const next=diffuse(g,old.slice(3*count),mu,1e-18,kT,h,d/dt*tau/steps)
      if(next.some(x=>!(x>0&&x<1)))return null
      state.push(...next)
    }
    return {state,mech,fieldX,magneticMu,soc,torque:maxAbs(torques)}
  }
  function integrate(old,index) {
    let state=old, error=0,iterations=0,cuts=0, r
    for(let i=0;i<steps;i++) {
      r=advance(state,dt,trial,2e-7)
      state=r.state
      iterations+=r.iterations
      cuts+=r.cuts
      error=Math.max(error,r.error)
    }
    const mx=g.ids.map(i=>state[3*i]), avg=mean(g.visible(mx))
    const c=state.slice(3*count), vm=r.mech?.vm.map(x=>x*1000)
    const fields=pf?[c,mx]:[g.mask(mx),g.mask(vm??r.fieldX.map(x=>x*1000))]
    const values=pf?[range(c),avg,r.magneticMu*1e6]:
      [elastic?maxAbs(vm):r.soc.e,avg,r.torque*1000]
    const normErr=maxAbs(g.visible(g.ids.map(i=>Math.hypot(...direction(state,i))-1)))
    return {state,fields,values,error,iterations,cuts,audit:pf?[mean(c),index*tau,normErr]:
      elastic?[r.mech.residual,1000*r.mech.reaction,normErr]:[scf.ms,Math.hypot(...r.soc.B)*1000,normErr]}
  }
  return {n,dt:dt*steps*1e12,initial,samples:scf?.samples,step(old,index) {
    if(!scf) return integrate(old,index)
    // One frozen-potential diagonalization batch per outer iteration,
    // not per LLG substep. Correct at the mean orientation of this interval.
    const start=average(g,old)
    soc??=scf.torque(start)
    for(let j=1;j<=6;j++){
      const out=integrate(old,index)
      const end=average(g,out.state)
      const next=scf.torque(start.map((v,k)=>(v+end[k])/2))
      const err=Math.hypot(...soc.B.map((v,k)=>v-next.B[k]))
      soc=next
      if(err<=2e-6) {
        const accepted=integrate(old,index)
        accepted.iterations+=out.iterations*j
        accepted.audit.push(err)
        return accepted
      }
    }
    throw Error('iteration')
  }}
}
