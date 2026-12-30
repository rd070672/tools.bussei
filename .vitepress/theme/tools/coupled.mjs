import { randomSequence, fluid, dimer, cohesive, shear } from './coupled-local.mjs'

const mean = a=>a.reduce((s,x)=>s+x,0)/a.length
const peak = a=>Math.max(...a.map(Math.abs))
const fill = (n,value)=>Array(n).fill(value)
const combine = (a,b,f)=>a.map((x,i)=>f(x,b[i]))
const midpoint = (a,b)=>combine(a,b,(x,y)=>(x+y)/2)
export const tolerance=1e-5

function grid(n,geometry) {
  const indices=Array.from({length:n*n},(_,i)=>i)
  const neighbours=indices.map(i=>[
    i%n ? i-1 : i, i%n<n-1 ? i+1 : i,
    i>=n ? i-n : i, i<n*(n-1) ? i+n : i
  ])
  function lap(a,i) {
    const [l,r,u,d]=neighbours[i]
    return a[l]+a[r]+a[u]+a[d]-4*a[i]
  }
  const random=randomSequence(241)
  const coords=indices.map(i=>[(i%n+.5)/n-.5,(Math.floor(i/n)+.5)/n-.5])
  const seed=coords.map(([x,y])=>{
    const r=geometry===0 ? Math.hypot(x,y)-.155 : geometry===1 ?
      Math.min(Math.hypot(x+.21,y+.16),Math.hypot(x-.19,y+.11),Math.hypot(x+.04,y-.22))-.104 :
      x+.13+.016*Math.cos(6*Math.PI*y)
    return .5-.5*Math.tanh(r*n/1.5)
  })
  const active=coords.map(([x,y])=>geometry===0 || (geometry===1 ?
    Math.hypot(x,y)>.162 : Math.abs(y)<.28+Math.max(0,Math.abs(x)-.21)))
  return {indices,coords,neighbours,lap,seed,active,noise:indices.map(()=>random()-.5)}
}

function freezing({material,shape,drive}) {
  const n=48, {seed,lap,neighbours}=grid(n,shape)
  const mass=[1,63.55/58.69,26.98/58.69][material]
  const split=n*n, temp=fill(split,1-drive)
  function interfaceT(p,T) {
    let sum=0, weight=0
    for(let i=0;i<split;i++) {
      const w=p[i]*(1-p[i])
      sum+=w*T[i]
      weight+=w
    }
    return sum/weight
  }
  return { n, dt:1, state:seed.concat(temp), fields:s=>[s.slice(0,split),s.slice(split)],
    trial(old,guess,dt) {
      const mid=midpoint(old,guess)
      const T=interfaceT(mid.slice(0,split),mid.slice(split))
      const D=fluid(T,mass)
      let p=old.slice(0,split), t=old.slice(split)
      for(let k=0;k<8;k++) {
        const next=p.map((x,i)=>{
          const [l,r,u,d]=neighbours[i]
          const angle=Math.atan2(p[d]-p[u],p[r]-p[l])
          const mobility=7*D*(1+.26*Math.cos(4*angle))
          const rate=.56*lap(p,i)+x*(1-x)*(2*x-1+2.3*(1-t[i]))
          return Math.min(1,Math.max(0,x+dt/8*mobility*rate))
        })
        t=t.map((x,i)=>x+dt/8*.85*lap(t,i)+.36*(next[i]-p[i]))
        p=next
      }
      return {state:p.concat(t),values:[D,T,mean(p)]}
    }}
}

function bondDynamics({material,shape,drive}) {
  const bias=[0,1.1,2][material]
  // Repulsive core + electronic ground state. Hellmann-Feynman force.
  function potential(r) {
    const t=Math.exp(1-r), core=.5*t**4, electronic=dimer(t,bias)
    return {energy:core+electronic.energy,force:4*core-t*electronic.bond}
  }
  return {n:0, dt:.085, state:[[.92,1.08,1.25][shape],drive],
    trial([x,v],[y],dt) {
      const {force}=potential((x+y)/2)
      const speed=v+dt*force, distance=x+dt*(speed+v)/2
      return {state:[distance,speed],values:[force,distance,potential(distance).energy+.5*speed*speed]}
    }}
}

function opening({material,shape,drive}) {
  const modulus=[4,6,9][shape], depth=[.7,1,1.3][material]
  return {n:0, dt:.5, state:[0,0,0,0],
    trial(old,[gap],dt,time) {
      const end=drive*(time+dt)/10
      const md=cohesive(old,gap,depth,dt)
      // Two linear bar elements in series with a cohesive interface.
      // Relax the free-node correction using the grip spring stiffness.
      const residual=modulus*(end-gap)-md.force
      const next=gap+residual/(modulus+4)
      return {state:[next,md.x,md.v,old[3]+md.force*(next-old[0])],
        values:[md.force,next,old[3]+md.force*(next-old[0])]}
    }}
}

function nonlinearPlate({material,shape,drive}) {
  const n=16,{active}=grid(n,shape), zero=fill(n*n,0)
  const a=[.4,.8,1.2][material]
  return {n,active,dt:1,state:zero,fields:(s,f)=>[s.map(Math.sqrt),f],
    trial(old,s,dt,time,steps) {
      // W = 0.5*gamma² + E_KS(t), t=exp(-a*gamma²).
      const G=s.map(x=>{
        const t=Math.exp(-a*x)
        return 1+2*a*t*dimer(t,.6).bond
      })
      const {square,stress}=shear(n,active,G,zero,drive*(time+dt)/steps)
      return {state:square,aux:stress,values:[Math.min(...G),Math.sqrt(peak(square)),peak(stress)]}
    }}
}

// m is stored in three consecutive planes. Gilbert damping after
// inversion of the cross product operator, with |gamma|/(1+alpha²)=1.
function spin(m,field,lap,active) {
  const [x,y,z]=m, [hx,hy,hz]=field
  const torque=x.map(()=>0)
  for(let i=0;i<x.length;i++) {
    const a=hx[i]+.36*lap(x,i), b=hy[i]+.36*lap(y,i), c=hz[i]+.36*lap(z,i)
    const p=y[i]*c-z[i]*b, q=z[i]*a-x[i]*c, r=x[i]*b-y[i]*a
    torque[i]=active[i] ? Math.hypot(p,q,r) : 0
    hx[i]=-p-.55*(y[i]*r-z[i]*q)
    hy[i]=-q-.55*(z[i]*p-x[i]*r)
    hz[i]=-r-.55*(x[i]*q-y[i]*p)
  }
  return peak(torque)
}

function microstructure({id,material,shape,drive}) {
  const n=16, size=n*n
  const {lap,seed,noise,coords,active,neighbours}=grid(n,shape)
  const zero=fill(size,0), all=fill(size,true)
  const composition=shape===2 ? noise.map(x=>.5+.18*x) : seed.map(x=>.32+.36*x)
  const strength=[.65,1,1.35][material]
  const magnetic=id.includes('llg'), conserved=id==='dft-pf'||id==='pf-llg'
  const initial=conserved ? composition : id==='pf-fem' ? seed : []
  const angle=coords.map(([x,y],i)=>id==='llg-fem' ? .62 : id==='pf-llg' ?
    .4+Math.PI*seed[i] :
    [.25,.78,1.35][shape]+.13*Math.cos(6*x)*Math.cos(6*y))
  const state=magnetic ? initial.concat(angle.map(Math.cos),zero,angle.map(Math.sin)) : initial
  const offset=initial.length
  function planes(s) {
    return [0,1,2].map(k=>s.slice(offset+k*size,offset+(k+1)*size))
  }
  return {n,state,dt:conserved ? .12 : .19, active:id==='llg-fem' ? active : all,
    fields(s,aux) {
      if(id==='pf-llg') return [s.slice(0,size),planes(s)[0]]
      return [offset ? s.slice(0,size) : planes(s)[0],aux]
    },
    trial(old,guess,dt) {
      const mid=midpoint(old,guess), c=mid.slice(0,offset)
      let aux, values, rate=[], mu
      if(id==='dft-pf') {
        const charge=c.map(x=>dimer(1,4*strength*(x-.5)).q)
        aux=charge
        mu=c.map((x,i)=>4*strength*charge[i]+drive*Math.log(x/(1-x))-.58*lap(c,i))
        values=[peak(charge),peak(c)-Math.min(...c),mean(c)]
      }
      if(id==='pf-fem') {
        const e=.24*strength
        const {stress,square}=shear(n,all,c.map(x=>1+x),c.map(x=>e*x),drive)
        aux=stress
        rate=c.map((x,i)=>.35*lap(c,i)+x*(1-x)*(2*x-1)+e*stress[i]-.5*square[i])
        values=[mean(c),peak(stress),mean(square.map((x,i)=>.5*x*(1+c[i])))]
      }
      if(magnetic) {
        const m=planes(mid), [x,y,z]=m
        const H=[fill(size,drive),y.map(v=>-.6*v),zero.slice()]
        let exchange
        if(id==='pf-llg') {
          const k=.46*strength
          H[0]=x.map((v,i)=>drive+2*k*c[i]*v)
          exchange=x.map(v=>-k*v*v)
          mu=c.map((v,i)=>2.6*v*(1-v)*(1-2*v)-.48*lap(c,i)+exchange[i])
        } else if(id==='dft-llg') {
          // Direction-dependent level offset, a phenomenological proxy for SOC.
          const b=.55*strength
          aux=x.map(v=>dimer(1,.8+b*v*v).q)
          H[0]=x.map((v,i)=>drive-2*b*v*aux[i])
          exchange=H[0].map(v=>v-drive)
        } else {
          const b=[-.28,.18,.38][material]
          const {stress}=shear(n,active,fill(size,2),x.map((v,i)=>b*v*z[i]),drive)
          aux=stress
          H[0]=stress.map((s,i)=>.12+b*s*z[i])
          H[2]=stress.map((s,i)=>.24*z[i]+b*s*x[i])
          exchange=stress
        }
        const localLap=(a,i)=>id==='llg-fem' ?
          (active[i] ? neighbours[i].reduce((s,j)=>active[j]?s+a[j]-a[i]:s,0) : 0) : lap(a,i)
        const torque=spin(m,H,localLap,id==='llg-fem' ? active : all)
        const next=combine(old.slice(offset),H.flat(),(v,f)=>v+dt*f)
        for(let i=0;i<size;i++) {
          const len=Math.hypot(next[i],next[i+size],next[i+2*size])
          for(let j=i;j<next.length;j+=size) next[j]/=len
        }
        const visible=a=>id==='llg-fem' ? a.filter((_,i)=>active[i]) : a
        values=id==='pf-llg' ? [peak(c)-Math.min(...c),mean(exchange),mean(x)] :
          [peak(exchange),mean(visible(x)),torque]
        rate=next
      }
      if(conserved) {
        // Symmetric face mobilities suppress flux into near-pure phases.
        // Each internal flux is added once and subtracted once.
        const M=c.map(x=>.96*x*(1-x))
        rate=c.map((_,i)=>old[i]+dt*neighbours[i].reduce((s,j)=>
          s+Math.min(M[i],M[j])*(mu[j]-mu[i]),0)).concat(rate)
      }
      if(id==='pf-fem') rate=rate.map((f,i)=>Math.max(0,Math.min(1,old[i]+dt*f)))
      if(conserved && rate.slice(0,size).some(x=>!(x>0 && x<1))) return null
      return {state:rate,aux,values}
    }}
}

export function solve(options,report=()=>{}) {
  const {id,steps}=options
  const create={'md-pf':freezing,'dft-md':bondDynamics,'dft-fem':nonlinearPlate,'md-fem':opening}[id] ?? microstructure
  const model=create(options)
  let state=model.state, time=0
  const frames=[]
  for(let step=1;step<=steps;step++) {
    const target=step*model.dt
    let dt=model.dt, result, iterations=0, cuts=0, error
    while(target-time>1e-10) {
      let guess=state, accepted=false
      for(let iter=0;iter<32;iter++) {
        iterations++
        result=model.trial(state,guess,dt,time,steps)
        if(!result) break
        error=peak(combine(result.state,guess,(x,y)=>x-y))
        if(!Number.isFinite(error)||!result.values.every(Number.isFinite)) break
        if(error<=tolerance) {
          accepted=true
          break
        }
        guess=result.state
      }
      if(!accepted) {
        if(++cuts>7) throw Error('iteration')
        dt*=.5
        continue
      }
      time+=dt
      state=result.state
      dt=Math.min(dt,target-time)
    }
    frames.push({time,iterations,cuts,error,values:result.values,
      fields:model.fields?.(state,result.aux).map(a=>a.map((v,i)=>model.active&&!model.active[i]?null:v))})
    report(step)
  }
  return {frames,n:model.n}
}
