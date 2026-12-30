import {system} from '../fem/mesh.mjs'

export const sum=a=>a.reduce((s,x)=>s+x,0)
export const mean=a=>sum(a)/a.length
export const maxAbs=a=>a.reduce((s,x)=>Math.max(s,Math.abs(x)),0)
export const delta=(a,b)=>a.reduce((s,x,i)=>Math.max(s,Math.abs(x-b[i])),0)
export const fill=(n,x=0)=>Array(n).fill(x)
export const clamp=x=>Math.max(0,Math.min(1,x))
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
export const range=a=>Math.max(...a)-Math.min(...a)
export const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)

// Cell-centred, no-flux grid. Active cells share edges with the mechanical mesh.
export function grid(n,shape,plate=false) {
  const ids=Array.from({length:n*n},(_,i)=>i)
  const xy=ids.map(i=>[(i%n+.5)/n-.5,(Math.floor(i/n)+.5)/n-.5])
  const active=xy.map(([x,y])=>!plate||shape===0||(shape===1 ?
    Math.hypot(x,y)>.163 : Math.abs(y)<.25+.25*clamp((Math.abs(x)-.17)/.2)))
  const near=ids.map(i=>!active[i]?[]:[
    i%n?i-1:i,i%n<n-1?i+1:i,i-n,i+n
  ].filter(j=>i!==j&&active[j]))
  const lap=(a,i)=>near[i].reduce((s,j)=>s+a[j]-a[i],0)
  const seed=xy.map(([x,y])=>{
    const r=shape===0 ? Math.hypot(x,y)-.185 : shape===1 ?
      Math.min(Math.hypot(x+.21,y+.15),Math.hypot(x-.19,y+.12),Math.hypot(x,y-.22))-.115 :
      x+.12+.028*Math.cos(6*Math.PI*y)
    return .5-.5*Math.tanh(r*16/1.3)
  })
  return {n,ids,active,near,lap,xy,seed,visible:a=>a.filter((_,i)=>active[i]),
    mask:a=>a.map((x,i)=>active[i]?x:null)}
}

// Reduced plane-stress tensor [C11, C12, C66], units GPa.
export function isotropic(E,nu) {
  return [E/(1-nu*nu),E*nu/(1-nu*nu),E/(2+2*nu)]
}
export const stress=([a,b,c],[x,y,z])=>[a*x+b*y,b*x+a*y,c*z]
export const mises=([x,y,t])=>Math.sqrt(x*x-x*y+y*y+3*t*t)
export const zero=[0,0,0]

// Two constant-strain triangles per pixel. Use the same shape gradients
// for assembly, reaction checks and derivatives of the minimized energy.
export function mechanical(g) {
  const {n,ids,active}=g, w=n+1, size=2*w*w, used=new Set(), triangles=[]
  function triangle(i,a,b,c,sign) {
    const dof=[a,b,c].flatMap(k=>[2*k,2*k+1])
    dof.forEach(k=>used.add(k))
    const B=[[-1,-1],[1,0],[0,1]].flatMap(([x,y])=>[[x*sign,0,y*sign],[0,y*sign,x*sign]])
    triangles.push({i,dof,B})
  }
  for(const i of ids) if(active[i]) {
    const j=i+Math.floor(i/n)
    triangle(i,j,j+1,j+w,1)
    triangle(i,j+w+1,j+w,j+1,-1)
  }
  const fixed=new Map()
  for(let k=0;k<size;k++) if(!used.has(k)||k===1||(!(k%2)&&(k/2)%w===0)) fixed.set(k,0)
  const right=ids.slice(0,n).concat(n).map(j=>2*(j*w+n))
  const solve=(moduli,eigen,strain,derivative)=>{
    for(const k of right) fixed.set(k,n*strain)
    const K=system(size,2*(w+2),fixed), rhs=new Float64Array(size)
    for(const {i,dof,B} of triangles) {
      const C=moduli[i]
      for(let j=0;j<6;j++){
        const v=stress(C,B[j])
        rhs[dof[j]]+=.5*dot(v,eigen[i])
        for(let k=0;k<6;k++) K.add(dof[j],dof[k],.5*dot(v,B[k]))
      }
    }
    const u=K.factor()(rhs), forces=new Float64Array(size)
    const sigma=ids.map(()=>[0,0,0]), energy=fill(n*n), drive=fill(n*n), volume=fill(n*n)
    for(const {i,dof,B} of triangles){
      const e=eigen[i].map((v,k)=>B.reduce((s,b,j)=>s+b[k]*u[dof[j]],-v))
      const s=stress(moduli[i],e)
      for(let k=0;k<3;k++) sigma[i][k]+=.5*s[k]
      for(let j=0;j<6;j++) forces[dof[j]]+=.5*dot(B[j],s)
      volume[i]+=.5*(e[0]+e[1])
      energy[i]+=.25*dot(e,s)
      if(derivative) drive[i]+=.5*derivative(i,e,s)
    }
    const reaction=sum(right.map(k=>forces[k]))/n
    for(const k of fixed.keys()) forces[k]=0
    const residual=maxAbs(forces)
    if(!(residual<1e-7)) throw Error('equilibrium')
    return {u,sigma,energy,volume,drive,reaction,residual,vm:sigma.map(mises)}
  }
  return solve
}

// Conservative Cahn–Hilliard flux. c dimensionless, μ in eV/atom,
// dt in s, D in m²/s, h in m. Limit by subdivision, never by clipping.
export function diffuse(g,c,mu,D,kT,h,dt) {
  const scale=D*dt/(kT*h*h)
  const a=c.map(x=>x*(1-x))
  const dc=fill(c.length)
  for(const i of g.ids) for(const j of g.near[i]) if(j>i) {
    const flux=scale*Math.min(a[i],a[j])*(mu[j]-mu[i])
    dc[i]+=flux
    dc[j]-=flux
  }
  return c.map((v,i)=>v+dc[i])
}

// Transactional implicit midpoint update. No mutation of a committed
// microstate while iterating. On failure retry at half the interval.
export function advance(start,dt,trial,tol=1e-7,depth=0) {
  let guess=start, iterations=0
  for(;iterations<18;iterations++) {
    const result=trial(start,mid(start,guess),dt)
    if(!result) break
    const error=delta(result.state,guess)
    if(error<tol) return {...result,error,iterations:iterations+1,cuts:0}
    if(!Number.isFinite(error)) break
    guess=result.state
  }
  if(depth>=8) throw Error('iteration')
  const left=advance(start,dt/2,trial,tol,depth+1)
  const right=advance(left.state,dt/2,trial,tol,depth+1)
  return {...right,cuts:left.cuts+right.cuts+1,iterations:iterations+left.iterations+right.iterations,
    error:Math.max(left.error,right.error)}
}

export function transformation(o) {
  const {n,shape,material,drive}=o, g=grid(n,shape), fem=mechanical(g)
  const matrix=isotropic(200,.29), inclusion=isotropic([150,215,270][material],.3)
  const dC=matrix.map((v,k)=>inclusion[k]-v)
  const misfit=[.009,-.004,0], h=64e-9/n, W=8e7, kappa=4e-10, L=2
  function response(phi) {
    const C=phi.map(x=>matrix.map((v,k)=>v+x*dC[k]))
    const eigen=phi.map(x=>misfit.map(v=>x*v))
    return fem(C,eigen,drive/100,(i,e,s)=>.5*dot(e,stress(dC,e))-dot(misfit,s))
  }
  function trial(old,p,dt) {
    const r=response(p)
    const state=p.map((x,i)=>clamp(old[i]+dt*L*(kappa*g.lap(p,i)/h**2
      -2*W*x*(1-x)*(1-2*x)-1e9*r.drive[i])))
    return {state}
  }
  const dt=.15e-9
  return {n,dt,initial:g.seed,step(old) {
    const result=advance(old,dt,trial)
    const p=result.state, r=response(p)
    const energy=mean(p.map((x,i)=>1e9*r.energy[i]+W*x*x*(1-x)**2-.5*kappa*x*g.lap(p,i)/h**2))
    return {...result,fields:[p,r.vm.map(v=>1000*v)],values:[mean(p),1000*maxAbs(r.vm),energy*1e-6],
      audit:[r.residual,r.reaction*1000]}
  }}
}
