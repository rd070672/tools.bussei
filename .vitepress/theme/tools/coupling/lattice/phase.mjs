import {domain,initial} from '../alloy/phase.mjs'
import {sample,kb} from './cluster.mjs'

// Interpolate the sampled derivative, then integrate the same line segments
// exactly. Reference the constant and linear terms to the conserved mean.
export function potential(p,points){
  const d=1/Math.ceil(1/p.spacing),kT=kb*p.temperature,W=p.omega*.001
  const first=points[0].key,last=points.length-2
  const slope=points.map(r=>r.mu)
  const area=[0]
  for(let i=0;i<=last;i++)area.push(area[i]+d*(slope[i]+slope[i+1])/2)
  function evalAt(x,order){
    const i=Math.min(last,Math.max(0,Math.floor(x/d)-first))
    const a=slope[i],b=(slope[i+1]-a)/d,t=x-(i+first)*d
    if(order===2){
      // At a knot report the symmetric second difference, even after
      // roundoff in the conserved mean nudges x to either side.
      const knot=Math.round(x/d)-first
      const slopeAt=Math.abs(x/d-first-knot)<1e-9&&knot>0&&knot<=last?
        (slope[knot+1]-slope[knot-1])/(2*d):b
      return -2*W+kT/(x*(1-x))+slopeAt
    }
    if(order===1)return W*(1-2*x)+kT*Math.log(x/(1-x))+a+b*t
    if(x===0||x===1)return area[i]+t*(a+.5*b*t)
    return W*x*(1-x)+kT*(x*Math.log(x)+(1-x)*Math.log1p(-x))+area[i]+t*(a+.5*b*t)
  }
  const f0=evalAt(p.mean,0),mu0=evalAt(p.mean,1)
  return {free:x=>evalAt(x,0)-f0-mu0*(x-p.mean),chemical:x=>evalAt(x,1)-mu0,curvature:x=>evalAt(x,2)}
}

export function phase(p){
  const opt={...p,shape:[0,1,3][p.shape],ell:0,stabilizer:.12,renorm:true,halves:10}
  const solver=domain(opt,{
    free:(x,m)=>m.free(x),chemical:(x,m)=>m.chemical(x),curvature:(x,m)=>m.curvature(x)
  })
  let c=initial(opt),step=0,model,points=[]
  const bank=new Map(),bins=Math.ceil(1/p.spacing)
  function extend(field){
    let lo=1,hi=0
    for(const x of field){lo=Math.min(lo,x);hi=Math.max(hi,x)}
    const a=Math.max(0,Math.floor(lo*bins)),b=Math.min(bins,Math.ceil(hi*bins))
    let added=false
    for(let k=a;k<=b;k++){
      if(bank.has(k))continue
      const x=k/bins,J=(p.ja+(p.jb-p.ja)*x)*.001
      const mc=sample(p,J,0,k)
      bank.set(k,{...mc,x,key:k,mu:-.002*(p.jb-p.ja)*mc.q})
      added=true
    }
    if(added){
      points=[...bank.values()].sort((a,b)=>a.key-b.key)
      model=potential(p,points)
    }
    return added
  }
  return ()=>{
    if(step>p.blocks)return null
    const old=bank.size
    let drop=0,attempts=0
    if(!step)extend(c)
    else for(;;){
      attempts++
      let low=1,high=0
      const result=solver.advance(c,model,field=>{
        for(let i=0;i<field.length;i++){
          if(field[i]<low)low=field[i]
          if(field[i]>high)high=field[i]
        }
      })
      if(extend([low,high]))continue
      c=result.c;drop=result.drop;break
    }
    const stats=solver.stats(c,model)
    const {mu}=solver.fields(c,model)
    const rows=points.map(({spins,...row})=>({...row,f:model.free(row.x),chemical:row.x===0||row.x===1?null:model.chemical(row.x)}))
    const fresh=points.filter(r=>!r.sent)
    for(const r of fresh)r.sent=true
    return {step:step++,stats:{...stats,drop,attempts,added:bank.size-old,count:bank.size,
      split:Math.max(...rows.map(r=>r.split))},points:rows,fresh:fresh.map(r=>[r.key,r.spins]),
      maps:{c:Float32Array.from(c),mu:Float32Array.from(mu)}}
  }
}
