import {randomSequence} from '../../coupled-local.mjs'
import {plan} from './settings.mjs'

export const clamp=x=>Math.max(0,Math.min(1,x))
const wrap=(x,l)=>x-l*Math.round(x/l)
export function nuclei(p) {
  const rng=randomSequence(p.seed),l=p.length
  const points=[[p.x*l/100,p.y*l/100]]
  if(p.shape!==1)return points
  for(let i=1;i<p.count;i++){
    // Best-candidate placement with a deterministic stream. Do not silently
    // merge nuclei when a requested population cannot be accommodated.
    let best=-1,point
    for(let j=0;j<128;j++){
      const a=l*rng(),b=l*rng()
      const r=Math.min(...points.map(([x,y])=>p.boundary===1?
        Math.hypot(wrap(x-a,l),wrap(y-b,l)):Math.hypot(x-a,y-b)))
      const score=p.boundary===1?r:Math.min(r,2*a,2*b,2*(l-a),2*(l-b))
      if(score>best){best=score;point=[a,b]}
    }
    if(best<2*p.radius)throw Error('packing')
    points.push(point)
  }
  return points
}
export function initialField(p) {
  const {h,base}=plan(p), {n,length:l}=p
  const phi=new Float64Array(n*n), T=phi.slice(), seeds=nuclei(p)
  const angle=p.angle*Math.PI/180, co=Math.cos(angle),si=Math.sin(angle)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*h,y=(Math.floor(i/n)+.5)*h
    let r=x-seeds[0][0]
    if(p.shape===3) r-=p.wave*Math.cos(2*Math.PI*p.cycles*y/l)
    if(p.shape<2){
      r=Infinity
      for(const [a,b] of seeds){
        const u=p.boundary===1?wrap(x-a,l):x-a,v=p.boundary===1?wrap(y-b,l):y-b
        r=Math.min(r,Math.hypot(co*u+si*v,(co*v-si*u)/p.aspect)-p.radius)
      }
    }
    phi[i]=.5-.5*Math.tanh(r/p.width)
    T[i]=base+p.gradX*(x-l/2)+p.gradY*(y-l/2)
  }
  return {phi,T,exchange:0}
}

// Same stencil for simulation, probes, exports and budgets.
export function lattice(p) {
  const {n}=p,m=n*n, periodic=p.boundary===1
  const left=new Int32Array(m),right=left.slice(),up=left.slice(),down=left.slice()
  for(let i=0;i<m;i++){
    left[i]=i%n?i-1:periodic?i+n-1:i
    right[i]=i%n<n-1?i+1:periodic?i-n+1:i
    up[i]=i<n?(periodic?i+m-n:i):i-n
    down[i]=i>=m-n?(periodic?i+n-m:i):i+n
  }
  return {left,right,up,down}
}

export function statistics(p,{phi,T,exchange},g) {
  let area=0,length=0,temperature=0,w=0,total=0,min=Infinity,max=-Infinity
  const {h}=plan(p)
  for(let i=0;i<phi.length;i++){
    const x=phi[i],weight=x*(1-x)
    w+=weight
    area+=x
    total+=T[i]
    temperature+=T[i]*weight
    min=Math.min(min,T[i])
    max=Math.max(max,T[i])
    length+=Math.hypot(phi[g.right[i]]-phi[g.left[i]],phi[g.up[i]]-phi[g.down[i]])*.5*h
  }
  if(!(w>1e-8&&min>0&&max<1e5))throw Error('interface')
  const solid=area/phi.length,meanT=total/T.length
  return {solid,area:area*h*h,length,interfaceT:temperature/w,minT:min,maxT:max,meanT,
    equivalent:Math.sqrt(area/Math.PI)*h,exchange,balance:meanT-p.latent*solid-exchange}
}

export function subdivisions(p,v) {
  const {pf,h}=plan(p)
  const rate=4*Math.max(p.diffusivity,p.mobility)/(h*h)+4*p.mobility/(p.width*p.width)+
    Math.SQRT2*Math.abs(v)*.001*(1+p.anisotropy)/h
  return Math.max(p.sub,Math.ceil(pf*rate/p.safety))
}

// Positive V advances the solid. Monotone one-sided gradient for |grad φ|.
// A no-flux phase boundary is retained for a thermal bath.
export function evolve(p,old,v,step,g) {
  const {h,pf}=plan(p), {left,right,up,down}=g
  const sub=subdivisions(p,v), d=pf/sub,inv=1/(h*h),angle=p.angle*Math.PI/180
  if(sub>8192)throw Error('subdivision')
  let transport=0,relaxation=0
  let a=old.phi.slice(),T=old.T.slice(),b=new Float64Array(a.length),W=b.slice(),exchange=old.exchange
  const hi=x=>x>0?x*x:0,lo=x=>x<0?x*x:0
  for(let s=0;s<sub;s++){
    const wall=p.bath-p.cooling*((step-1)*pf+(s+1)*d)
    for(let i=0;i<a.length;i++){
      const l=left[i],r=right[i],u=up[i],z=down[i],x=a[i]
      const dx=x-a[l],X=a[r]-x,dy=x-a[u],Y=a[z]-x
      const lap=(X-dx+Y-dy)*inv
      let adv=0
      if(Math.abs(dx)+Math.abs(X)+Math.abs(dy)+Math.abs(Y)>1e-14) {
        const grad=v>0?Math.max(lo(dx),hi(X))+Math.max(lo(dy),hi(Y)):
          Math.max(hi(dx),lo(X))+Math.max(hi(dy),lo(Y))
        const theta=Math.atan2(dy+Y,dx+X)
        adv=.001*v*(1+p.anisotropy*Math.cos(p.symmetry*(theta-angle)))*Math.sqrt(grad)/h
      }
      const relax=p.mobility*(lap+4*x*(1-x)*(2*x-1)/(p.width*p.width))
      b[i]=clamp(x+d*(adv+relax))
      transport+=adv
      relaxation+=relax
      W[i]=T[i]+d*p.diffusivity*(T[l]+T[r]+T[u]+T[z]-4*T[i])*inv+p.latent*(b[i]-x)
      if(p.boundary===2&&(i===l||i===r||i===u||i===z)){
        exchange+=(wall-W[i])/a.length
        W[i]=wall
      }
    }
    ;[a,b]=[b,a]
    ;[T,W]=[W,T]
  }
  return {phi:a,T,exchange,sub,transport:transport*d*h*h,relaxation:relaxation*d*h*h}
}

// Compare displacements on their own clocks. Treat dA / front length as
// the average normal motion, also for a curved or disconnected front.
export function displacement(p,row,first,previous){
  const s=row.stats
  s.mdShift=plan(p).box[2]*(s.Q-(first?.stats.Q??s.Q))/20
  const prev=previous?.stats
  s.pfShift=prev?prev.pfShift+2*(s.area-prev.area)/Math.max(1e-10,s.length+prev.length):0
  return row
}

export function derived(p,frame,key,g) {
  const {phi,T}=frame,{h}=plan(p)
  if(key==='phi'||key==='T')return frame[key]
  const out=new Float32Array(phi.length)
  for(let i=0;i<phi.length;i++){
    const l=g.left[i],r=g.right[i],u=g.up[i],d=g.down[i],x=phi[i]
    const dx=phi[r]-phi[l],dy=phi[d]-phi[u]
    if(key==='difference')out[i]=x-frame.initial[i]
    if(key==='under')out[i]=p.tm-T[i]
    if(key==='front')out[i]=4*x*(1-x)
    if(key==='gradient')out[i]=Math.hypot(T[r]-T[l],T[d]-T[u])/(2*h)
    if(key==='slope')out[i]=Math.hypot(dx,dy)/(2*h)
    if(key==='velocity')out[i]=frame.stats.speed*(1+p.anisotropy*Math.cos(p.symmetry*(Math.atan2(dy,dx)-p.angle*Math.PI/180)))*4*x*(1-x)
    if(key==='delta')out[i]=frame.change[i]
    if(key==='source')out[i]=frame.change[i]*(frame.stats?.thermalK??p.latent)
  }
  return out
}
