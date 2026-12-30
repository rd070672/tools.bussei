// Reduced units throughout. Each nonlinear trial starts with identical random
// numbers / boundary history so iteration noise never acts as a heat source.
export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// WCA fluid, periodic minimum image, velocity Verlet. The short-lag MSD
// is a mobility proxy, not an asymptotic self-diffusion measurement.
export function fluid(temperature, mass) {
  const count = 36, box = 7.2, dt = .004, random = randomSequence(531)
  const x = [], v = [], force = []
  for (let i = 0; i < count; i++) {
    x.push((i%6 + .5)*1.2, (Math.floor(i/6)+.5)*1.2)
    v.push(random()-.5, random()-.5)
  }
  for (let k = 0; k < 2; k++) {
    let mean = 0
    for (let i=k; i<v.length; i+=2) mean += v[i]/count
    for (let i=k; i<v.length; i+=2) v[i] -= mean
  }
  function thermostat() {
    const scale = Math.sqrt(2*(count-1)*temperature/(mass*v.reduce((s,b)=>s+b*b,0)))
    for (let k=0; k<v.length; k++) v[k] *= scale
  }
  function forces() {
    force.length = x.length
    force.fill(0)
    for (let i=0; i<x.length; i+=2) for (let j=0; j<i; j+=2) {
      let a = x[i]-x[j], b = x[i+1]-x[j+1]
      a -= box*Math.round(a/box)
      b -= box*Math.round(b/box)
      const r2 = a*a+b*b
      if (r2 >= 1.2599210498948732) continue
      const q = 1/(r2*r2*r2), f = 24*q*(2*q-1)/r2
      force[i] += f*a
      force[j] -= f*a
      force[i+1] += f*b
      force[j+1] -= f*b
    }
  }
  thermostat()
  forces()
  let origin
  for (let step=0; step<160; step++) {
    if (step===60) origin = x.slice()
    for (let i=0; i<x.length; i++) {
      v[i] += .5*dt*force[i]/mass
      x[i] += dt*v[i]
    }
    forces()
    for (let i=0; i<x.length; i++) v[i] += .5*dt*force[i]/mass
    if (step<60 && step%5===4) thermostat()
  }
  return x.reduce((s,b,i)=>s+(b-origin[i])**2,0)/(4*count*100*dt)
}

// Two-electron lattice Kohn-Sham model, spin restricted, Hartree functional.
// nA,B = 1 ± q. Minimize -2t sqrt(1-q²) + bias q + U q²/2.
// Monotonic residual allows bracketed self-consistency even for large U.
export function dimer(t, bias, U=2) {
  let lo=-1, hi=1, q
  for (let k=0; k<36; k++) {
    q = (lo+hi)/2
    const delta = bias + U*q
    if (q + delta/Math.hypot(2*t,delta) > 0) hi=q
    else lo=q
  }
  const bond = 2*Math.sqrt(1-q*q)
  return { q, bond, energy: -t*bond+bias*q+.5*U*q*q }
}

// Symmetric pair with two mobile atoms tethered to grips. Start each
// trial from the committed position and velocity, move grips at fixed speed.
export function cohesive([gap,x,v], end, depth, duration) {
  const n=80, dt=duration/n
  const traction = (a,b)=>16*(b/2-a)
  function acceleration(a,b,w) {
    const z = Math.exp(-4*a)
    return traction(a,b)-4*depth*z*(1-z)-2*w
  }
  let force=0
  for (let k=0; k<n; k++) {
    v += dt*acceleration(x,gap+(end-gap)*k/n,v)/2
    x += dt*v
    const b=gap+(end-gap)*(k+1)/n
    v += dt*acceleration(x,b,v)/2
    if (k>=n/2) force += 2*traction(x,b)/n
  }
  return {force,x,v}
}

// Triangulated unit cells for anti-plane shear w(x,y). Each linear
// right triangle contributes two edge springs of stiffness G/2.
// Assemble the sparse SPD system, solve free nodes by conjugate gradients.
export function shear(n, active, modulus, eigen, strain) {
  const side=n+1, size=side*side, zeros=()=>new Float64Array(size)
  const edges=[], rhs=zeros(), u=zeros()
  const fixed = i=>i%side===0 || i%side===n
  for(let i=0; i<size; i++) u[i]=(i%side)*strain
  function edge(a,b,i,axis) {
    const k=modulus[i]/2, load=k*(axis===0 ? eigen[i] : 0)
    edges.push([a,b,k,i,axis])
    rhs[a]-=load
    rhs[b]+=load
  }
  for(let i=0; i<n*n; i++) if(active[i]) {
    const j=i+Math.floor(i/n)
    edge(j,j+1,i,0)
    edge(j+side,j+side+1,i,0)
    edge(j,j+side,i,1)
    edge(j+1,j+side+1,i,1)
  }
  function apply(a,b) {
    b.fill(0)
    for(let j=0; j<edges.length; j++) {
      const e=edges[j], f=e[2]*(a[e[0]]-a[e[1]])
      b[e[0]]+=f
      b[e[1]]-=f
    }
    for(let i=0; i<size; i++) if(fixed(i)) b[i]=0
  }
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
  const r=zeros(), ap=zeros()
  apply(u,ap)
  for(let i=0; i<size; i++) if(!fixed(i)) r[i]=rhs[i]-ap[i]
  const p=r.slice()
  let rr=dot(r,r)
  for(let iter=0; rr>1e-16 && iter<size; iter++) {
    apply(p,ap)
    const alpha=rr/dot(p,ap)
    for(let i=0; i<size; i++) {
      u[i]+=alpha*p[i]
      r[i]-=alpha*ap[i]
    }
    const next=dot(r,r)
    for(let i=0; i<size; i++) p[i]=r[i]+(next/rr)*p[i]
    rr=next
  }
  if(!(rr<=1e-16)) throw Error('FEM')
  const stress=active.map(()=>0), square=stress.slice()
  for(const [a,b,k,i,axis] of edges) {
    const elastic=u[b]-u[a]-(axis===0 ? eigen[i] : 0)
    if(!axis) stress[i]+=k*elastic
    square[i]+=.5*elastic*elastic
  }
  return {stress,square,residual:Math.sqrt(rr)}
}
