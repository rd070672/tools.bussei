import {mechanics} from '../transform/elastic.mjs'
import {sample} from './cluster.mjs'

// The two variants have opposite, traceless eigenstrains ±(e0,-e0).
// At imposed strain their energy difference is -2h. 1 MPa nm³ in eV:
export const toEV=.00624150907446
export const bias=(p,diff)=>toEV*p.volume*p.modulus*1000/(1+p.nu)*(p.eps/100)*(diff/100)
function inverseH(x){
  return .5-Math.sin(Math.asin(1-2*Math.max(0,Math.min(1,x)))/3)
}
export function mechanical(p){
  const {n}=p,N=n*n
  const solver=mechanics({n,nu:p.nu,bc:'x',parent:p.modulus,product:p.modulus,angle:0,
    long:p.eps,short:-p.eps,tol:1e-6})
  const active=Uint8Array.from({length:N},(_,k)=>{
    const x=(k%n+.5)/n-.5,y=(Math.floor(k/n)+.5)/n-.5,w=p.fraction/200
    return +(p.shape===0?x*x+y*y<w*w:p.shape===1?Math.abs(y)<w:
      (Math.abs(x)<w*.35||Math.abs(y)<w*.35))
  })
  const lattice=[],m=new Float64Array(N),a=m.slice(),b=m.slice(),target=m.slice()
  let step=0,u
  function ensure(x){
    const top=Math.ceil(Math.abs(x)/p.pitch)
    if(!(top<200))throw Error('range')
    for(let k=lattice.length;k<=top;k++){
      const strain=k*p.pitch,h=bias(p,strain)
      lattice.push({...sample(p,p.coupling*.001,h,k),key:k,x:strain,h})
    }
  }
  function interpolate(x){
    const z=Math.abs(x)/p.pitch,i=Math.floor(z),t=z-i
    return Math.sign(x)*(lattice[i].m*(1-t)+(t?lattice[i+1].m*t:0))
  }
  return ()=>{
    if(step>p.blocks)return null
    const old=lattice.length,t=step/p.blocks
    const load=p.load*(p.path===0?t:Math.cos(2*Math.PI*t)*-1)
    let solved,gap=0,iter=0,peak=0,avg=0,stress=0,activeCount=0
    for(;;){
      for(let i=0;i<N;i++){
        a[i]=inverseH(Math.max(0,m[i]))
        b[i]=inverseH(Math.max(0,-m[i]))
      }
      solved=solver.solve(a,b,load,u)
      u=solved.u
      const {xx,yy,vm}=solved.out
      peak=0;gap=0;avg=0;stress=0;activeCount=0
      for(let i=0;i<N;i++){
        stress=Math.max(stress,vm[i])
        if(!active[i])continue
        peak=Math.max(peak,Math.abs(xx[i]-yy[i]))
        avg+=m[i];activeCount++
      }
      ensure(peak)
      for(let i=0;i<N;i++)if(active[i]){
        target[i]=interpolate(xx[i]-yy[i])
        gap=Math.max(gap,Math.abs(m[i]-target[i]))
      }
      iter++
      if(gap<=p.tol)break
      if(iter>=p.iterations)throw Error('iteration')
      for(let i=0;i<N;i++)m[i]+=p.relax*(target[i]-m[i])
    }
    const {xx,yy,sx,vm}=solved.out
    const points=lattice.map(({spins,...v})=>v)
    return {step:step++,stats:{...solved.stats,load,peak,avg:avg/activeCount,stress,gap,iter,
      active:activeCount,added:lattice.length-old,count:lattice.length,split:Math.max(...points.map(r=>r.split))},
      points,fresh:lattice.slice(old).map(r=>[r.key,r.spins]),
      maps:{m:Float32Array.from(m),diff:Float32Array.from(xx,(x,i)=>x-yy[i]),
        sx:Float32Array.from(sx),vm:Float32Array.from(vm),active}}
  }
}
