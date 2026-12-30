import {calculate,defaults} from '../dft/scf.mjs'
import {frozenSOC} from '../mae/force.mjs'
import {grid,mean,maxAbs,delta,range,fill,mechanical,isotropic,zero,advance,diffuse} from './continuum.mjs'
import {conversion,kb} from '../md/presets.mjs'

const A=[[0,.5,.5],[.5,0,.5],[.5,.5,0]]
const pairs=[['Si','Si'],['Ge','Ge'],['Si','Ge']]
const mass={Si:28.085,Ge:72.63}
const lattice=[5.431,5.658,5.5445]
const rt3=Math.sqrt(3)
export function diamond(pair,a,x,level) {
  const q=.125+x/(2*a*rt3)
  return {...defaults('Si'),material:'Custom',a,structure:{A,sites:[
    [pairs[pair][0],fill(3,q)],[pairs[pair][1],fill(3,-q)]]},
    cut:level?60:30,mesh:level?3:2,smear:.08,tolerance:level?2e-6:1e-5}
}

export function electrons(o,wasm,report) {
  const {level,material,drive,n,shape}=o
  const samples=[], cache=new Map()
  function emit(e) {
    if(e.stage==='iteration') report({phase:'scf',count:samples.length+1,it:e.step.it})
  }
  function sample(key,p,forces=false) {
    if(cache.has(key)) return cache.get(key)
    const r=calculate(wasm,p,emit,null,-Infinity,forces)
    if(!r.converged) throw Error('scf')
    cache.set(key,r)
    samples.push([key,p.a,p.cut,p.mesh,r.step.free,r.step.it,r.step.residual])
    return r
  }
  if(o.id==='dft-md') {
    const [a,b]=pairs[material],reduced=mass[a]*mass[b]/(mass[a]+mass[b])
    const dt=level?1:2
    function at(x) {
      const r=sample(x,diamond(material,lattice[material],x,level),true)
      const f=r.forces[0].reduce((s,v,i)=>s+v-r.forces[1][i],0)/(2*rt3)
      return {f,energy:r.step.free,error:r.step.residual,it:r.step.it}
    }
    const x0=[-.08,0,.08][shape], v0=drive*.001
    const first=at(x0), E0=first.energy+.5*reduced*v0*v0/conversion
    return {dt,n:0,samples,initial:{x:x0,v:v0,...first},step(old){
      const half=old.v+.5*dt*conversion*old.f/reduced, x=old.x+half*dt
      const now=at(x),v=half+.5*dt*conversion*now.f/reduced
      const drift=now.energy+.5*reduced*v*v/conversion-E0
      return {state:{x,v,...now},values:[now.f,x,1000*drift],audit:[v,now.energy,samples.length],
        iterations:now.it,error:now.error}
    }}
  }
  if(o.id==='dft-llg'){
    const p={...defaults('Fe'),mesh:level?4:3,cut:level?120:70,fullMesh:true,
      smear:.15,tolerance:level?2e-6:2e-5,iterations:100}
    const {shift:energy,step}=frozenSOC(wasm,p,[.8,1,1.2][material],emit)
    const volume=p.a**3/2, ms=Math.abs(step.moment)*9.2740100783e6/volume
    const ref=energy([1,0,0])
    // Constrained coherent rotation of the spatial mean. Re-diagonalize
    // the frozen-potential spinor Hamiltonian along both tangent axes.
    function torque(m) {
      const len=Math.hypot(...m)
      if(len<.05) throw Error('moment')
      const z=m.map(v=>v/len), r=Math.hypot(z[0],z[1])
      const x=r>1e-9?[-z[1]/r,z[0]/r,0]:[1,0,0]
      const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]]
      const h=.015, B=fill(3)
      for(const axis of [x,y]){
        const sampleAngle=d=>energy(z.map((v,i)=>v*Math.cos(d)+axis[i]*Math.sin(d)))
        const slope=(sampleAngle(h)-sampleAngle(-h))/(2*h)
        for(let j=0;j<3;j++) B[j]-=axis[j]*slope*1.602176634e11/(volume*ms*len)
      }
      const e=(energy(z)-ref)*1e6
      samples.push([...z,e,...B,step.moment,step.residual])
      return {B,e}
    }
    return {torque,ms,samples}
  }
  if(o.id==='dft-fem') {
    const metal=material!==2, symbol=metal?'Al':'Si'
    const base=defaults(symbol), nu=[.33,.29,.22][material]
    const p={...base,cut:level?50:30,mesh:level?6:4,smear:.16}
    const g=grid(n,shape,true), fem=mechanical(g)
    const h=.014, V=base.a**3/4
    // Interpolate tangent bulk moduli on a demand-driven strain grid.
    // Differentiate free energy w.r.t. V, including the pressure term.
    const F=i=>sample(i,{...p,a:base.a*(1+i*h)}).step.free
    function K(i){
      const r=1+h*i, a=F(i-1),b=F(i),c=F(i+1)
      const bulk=160.2176634*((a-2*b+c)/(h*h)-(c-a)/(h*r))/(9*V*r)
      if(!(bulk>0&&bulk<500)) throw Error('bulk')
      return bulk
    }
    function modulus(v) {
      const u=Math.cbrt(1+v), j=Math.floor((u-1)/h)
      if(Math.abs(j)>3) throw Error('bulk')
      const f=(u-1)/h-j
      return (1-f)*K(j)+f*K(j+1)
    }
    const initial=fill(n*n)
    return {dt:1,n,samples,initial,step(old,step) {
      const strain=drive*.01*step/o.steps
      let v=old
      for(let j=1;j<=28;j++) {
        const k=v.map(modulus)
        const out=fem(k.map(x=>isotropic(3*x*(1-2*nu),nu)),fill(n*n,zero),strain)
        const next=out.volume.map(x=>x*(1-2*nu)/(1-nu))
        const error=delta(next,v)
        if(error<1e-7) return {state:next,error,iterations:j,fields:[g.mask(k),g.mask(out.vm)],
          values:[mean(g.visible(k)),1000*out.reaction,1000*maxAbs(out.vm)],audit:[strain,out.residual,samples.length]}
        v=next
      }
      throw Error('iteration')
    }}
  }

  const g=grid(n,shape), kT=kb*drive, dx=32e-9/n, D=1e-18, dt=.05
  const c0=[.3,.5,.7][material]
  const initial=g.seed.map(x=>c0+.32*(x-mean(g.seed)))
  // Coherent regular-solution approximation. Quantized representative
  // lattice constants limit expensive SCF calls to previously unseen bins.
  const values=new Map()
  function omega(j) {
    if(!values.has(j)){
      const a=lattice[0]+(lattice[1]-lattice[0])*j/10
      const f=pairs.map((_,i)=>sample(j+'-'+i,diamond(i,a,0,level)).step.free)
      values.set(j,2*f[2]-f[0]-f[1])
    }
    return values.get(j)
  }
  function trial(old,c,d) {
    // Re-evaluate SCF when the enriched/depleted domains leave a bin.
    const l=Math.floor(Math.min(...c)*10),r=Math.max(l+1,Math.ceil(Math.max(...c)*10))
    const lo=omega(l),hi=omega(r),slope=(hi-lo)*10/(r-l)
    const mu=c.map((x,i)=>(lo+slope*(x-l/10))*(1-2*x)+slope*x*(1-x)+
      kT*Math.log(x/(1-x))-2e-19*g.lap(c,i)/(dx*dx))
    const state=diffuse(g,old,mu,D,kT,dx,d)
    if(state.some(x=>!(x>0&&x<1))) return null
    return {state,mu,lo,hi}
  }
  return {n,dt,samples,initial,step(old) {
    const a=advance(old,dt,trial)
    return {...a,fields:[a.state,a.mu],values:[mean(a.state),range(a.state),range(a.mu)*1000],
      audit:[a.lo,a.hi,samples.length]}
  }}
}
