import {forces} from '../md/forces.mjs'
import {materials,kb,conversion} from '../md/presets.mjs'
import {loadEam} from '../md/eam.mjs'
import {visitPairs} from '../md/neighbors.mjs'
import {randomSequence} from '../coupled-local.mjs'
import {grid,clamp,mean,sum} from './continuum.mjs'

// Reference temperature (K), L/Cp (K), Young modulus (GPa).
const metals={Ni:[1728,510,200], Cu:[1358,440,125], Al:[933,390,70]}
const names=Object.keys(metals)
export async function atoms(o,report,read) {
  const name=names[o.material], p={material:name,dim:3,potential:'eam'}
  await loadEam(p,read)
  const {mass,nn,a:a0=nn*Math.SQRT2}=materials[name], [Tm,latent,E]=metals[name]
  const growth=o.id==='md-pf', a=a0*(growth?1.024:1)
  if(!(a>0&&mass>0)) throw Error('eam')
  const nx=4, nz=growth?8:6, area=(nx*a)**2, L=[nx*a,nx*a,nz*a+(growth?0:16)]
  const random=randomSequence(o.seed), pos=[],vel=[],mobile=[],grip=[],hot=[]
  for(let z=0;z<nz;z++) for(let x=0;x<nx;x++) for(let y=0;y<nx;y++)
    for(const [i,j,k] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]) {
      const w=z+k+.25
      if(!growth && o.shape && Math.abs(w-nz/2)<.51 &&
        (o.shape===1 ? x+i<1.1 : Math.hypot(x+i-2,y+j-2)<1.22)) continue
      const sign=growth?0:w<1?-1:w>nz-1?1:0
      const melt=growth&&Math.abs(w-nz/2)<2
      pos.push((x+i)*a,(y+j)*a,w*a)
      grip.push(sign)
      mobile.push(!sign)
      hot.push(melt)
      const std=Math.sqrt(kb*(growth?(melt?2.35*Tm:Tm-o.drive):300)*conversion/mass)
      for(let d=0;d<3;d++) vel.push(sign?0:std*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random()))
    }
  const N=grip.length, {compute}=forces(p,new Uint8Array(N),true)
  const dt=o.level?1:2, scale=conversion/mass
  function thermostat(v,T,mask) {
    const center=[0,0,0]
    let count=0
    for(let i=0;i<N;i++) if(mask[i]) {
      count++
      for(let k=0;k<3;k++) center[k]+=v[3*i+k]
    }
    let kin=0
    for(let j=0;j<v.length;j++) if(mask[Math.floor(j/3)]) {
      v[j]-=center[j%3]/count
      kin+=v[j]**2
    }
    const factor=Math.sqrt(3*(count-1)*kb*T*scale/kin)
    for(let j=0;j<v.length;j++) if(mask[Math.floor(j/3)]) v[j]*=factor
  }
  // Each call clones the checkpoint. Keep unwrapped positions for Verlet lists.
  function block(input,T,duration,end=0,preheat=false) {
    const {r:r0,v:v0,gap}=input,r=r0.slice(),v=v0.slice(),steps=duration/dt
    const free=preheat?hot:mobile
    let {force}=compute(r,L), reaction=0
    for(let step=1;step<=steps;step++){
      for(let i=0;i<N;i++) {
        if(!free[i]) {
          if(grip[i]) r[3*i+2]=pos[3*i+2]+grip[i]*(gap+(end-gap)*step/steps)/2
          continue
        }
        for(let j=3*i;j<3*i+3;j++) {
          v[j]+=.5*scale*dt*force[j]
          r[j]+=v[j]*dt
        }
      }
      force=compute(r,L).force
      for(let i=0;i<N;i++){
        if(free[i]) for(let j=3*i;j<3*i+3;j++) v[j]+=.5*scale*dt*force[j]
        if(step>steps/2&&grip[i]) reaction-=grip[i]*force[3*i+2]/steps
      }
      if(step%(10/dt)===0) thermostat(v,T,free)
    }
    return {r,v,gap:end,traction:reaction*160.2176634/area}
  }
  // Local translation-invariant fcc [200], [020], [002] bond order.
  function ordered(r) {
    const score=new Float64Array(N),count=new Float64Array(N)
    visitPairs(r,L,3,true,.87*a,(i,j,d,sx,sy,sz)=>{
      const f=4*Math.PI/a
      const s=(Math.cos(f*(r[3*i]-r[3*j]-sx))+Math.cos(f*(r[3*i+1]-r[3*j+1]-sy))
        +Math.cos(f*(r[3*i+2]-r[3*j+2]-sz)))/3
      score[i]+=s
      score[j]+=s
      count[i]++
      count[j]++
    })
    return mean(score.map((x,i)=>clamp((x/Math.max(count[i],1)-.14)/.5)))
  }
  const start={r:Float64Array.from(pos),v:Float64Array.from(vel),gap:0}
  report({phase:'eam',count:N})
  if(!growth) {
    const initial=block(start,300,200)
    const compliance=2*10/E // two 10 Å bar elements, displacement per GPa
    const interval=80
    return {n:0,dt:interval/1000,initial:{cell:initial,work:0,load:0},step(old,step) {
      const load=o.drive*step/o.steps
      let gap=old.cell.gap+load-old.load, prev,lo=-Infinity,hi=Infinity
      for(let k=1;k<=24;k++){
        const cell=block(old.cell,300,interval,gap)
        const traction=cell.traction-initial.traction
        const residual=gap+compliance*traction-load
        if(Math.abs(residual)<1e-3) {
          const work=old.work+.05*(gap-old.cell.gap)*(traction+(old.cell.traction-initial.traction))
          return {state:{cell,work,load},iterations:k,error:Math.abs(residual),
            values:[traction,gap,work],audit:[N,load,initial.traction]}
        }
        const slope=prev&&Math.abs(gap-prev.gap)>1e-10 ? (residual-prev.r)/(gap-prev.gap) : 2
        if(residual<0) lo=gap
        else hi=gap
        prev={gap,r:residual}
        gap-=Math.max(-.45,Math.min(.45,residual/(slope>.25?slope:2)))
        if(gap<=lo||gap>=hi) gap=(lo+hi)/2
      }
      throw Error('iteration')
    }}
  }

  const g=grid(o.n,o.shape), base=Tm-o.drive
  const molten=block(start,2.35*Tm,500,0,true)
  const cell=block(molten,base,120)
  const interval=80, h=14.4/o.n, initial={cell,p:g.seed,T:g.seed.map(()=>base),order:ordered(cell.r),history:[ordered(cell.r)]}
  function temperature(p,T) {
    const weight=p.map(x=>x*(1-x))
    return sum(weight.map((x,i)=>x*T[i]))/sum(weight)
  }
  function field(old,speed) {
    // Normal advection in nm/ps with curvature regularization. Explicit
    // diffusion and latent heat use the very same phase increment.
    let {p,T}=old
    const sub=12,d=interval*.001/sub
    for(let k=0;k<sub;k++) {
      const next=p.map((v,i)=>{
        const dx=(p[i%o.n===o.n-1?i:i+1]-p[i%o.n?i-1:i])/(2*h)
        const dy=(p[i+o.n]??v)-(p[i-o.n]??v)
        const theta=Math.atan2(dy/(2*h),dx)
        const rate=.05*(g.lap(p,i)/(h*h)+2*v*(1-v)*(2*v-1)/(.52**2))
          +speed*.001*(1+.08*Math.cos(4*theta))*Math.hypot(dx,dy/(2*h))
        return clamp(v+d*rate)
      })
      T=T.map((x,i)=>x+d*2*g.lap(T,i)/(h*h)+latent*(next[i]-p[i]))
      p=next
    }
    return {p,T}
  }
  return {n:o.n,dt:interval*.001,initial,step(old) {
    const t0=temperature(old.p,old.T)
    let t=t0,low=t0-2*latent,high=t0+2*latent
    for(let k=1;k<=16;k++){
      const cell=block(old.cell,t,interval),order=ordered(cell.r)
      const history=old.history.concat(order).slice(-5)
      const speed=(order-history[0])*L[2]*1e5/(2*interval*(history.length-1))
      const {p,T}=field(old,speed)
      const next=.5*(t0+temperature(p,T)),error=Math.abs(next-t)
      if(error<.25) return {state:{cell,p,T,order,history},fields:[p,T],values:[speed,t,mean(p)],
        audit:[order,N,mean(T)-latent*mean(p)],error,iterations:k}
      if(next>t) low=t
      else high=t
      t=(next<=low||next>=high)?(low+high)/2:next
    }
    throw Error('iteration')
  }}
}
