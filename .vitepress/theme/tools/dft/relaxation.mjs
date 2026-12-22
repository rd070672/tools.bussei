import {lattice,transform} from './crystal.mjs'

const length=v=>Math.hypot(...v)
const dot=(a,b)=>a.reduce((s,t,i)=>s+t*b[i],0)
const scale=(v,s)=>v.map(t=>t*s)
const unit=v=>scale(v,1/length(v))
const orthogonal=(a,b)=>a.map((t,i)=>t-dot(a,b)*b[i])
const deg=Math.PI/180
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(unit(a),unit(b)))))/deg

export function cellMetrics(p){
  const {A,sites}=lattice(p.material,p.structure)
  const vectors=[[1,0,0],[0,1,0],[0,0,1]].map(e=>transform(A,e,p.a))
  return {vectors,sites}
}

// Preserve the orientation and handedness of an uploaded cell. Only its metric changes.
function rebuild(base,[a,b,c,alpha,beta,gamma]){
  const x=unit(base[0]),y=unit(orthogonal(base[1],x))
  const z=unit(orthogonal(orthogonal(base[2],x),y))
  const ab=Math.cos(gamma*deg),ac=Math.cos(beta*deg),bc=Math.cos(alpha*deg)
  const h=Math.sin(gamma*deg),v=(bc-ac*ab)/h,w2=1-ac*ac-v*v
  if(!(w2>1e-5&&h>0&&[alpha,beta,gamma].every(t=>t>0&&t<180)))throw Error('shape')
  return [scale(x,a),transform([x,y,z],[ab,h,0],b),transform([x,y,z],[ac,v,Math.sqrt(w2)],c)]
}

export function relaxationPlan(p){
  const mode=p.relaxMode??'full'
  const custom=p.material==='Custom',pd=p.material==='PdCoO2',fgt=p.material==='Fe3GeTe2'
  const layered=pd||fgt||p.material==='C'
  const isotropic=mode==='volume'||(mode==='full'&&!layered&&!custom)
  const variables=[]
  const add=(key,value,span,unit='')=>variables.push({key,value,span,unit})
  const size=x=>x*p.range/100
  const displacement=p.positionRange??.015
  if(isotropic)add('a',p.a,size(p.a),'Å')
  else if(custom){
    const {vectors:[a,b,c],sites}=cellMetrics(p)
    if(mode==='full'){
      ;[a,b,c].forEach((v,i)=>add('abc'[i],length(v),size(length(v)),'Å'))
      ;[angle(b,c),angle(a,c),angle(a,b)].forEach((t,i)=>add('αβγ'[i],t,p.angleRange??2,'°'))
    }
    sites.forEach(([s],i)=>{
      if(p.mobile>0?p.mobile!==i+1:i===0)return
      for(let j=0;j<3;j++)add(s+(i+1)+' · '+'uvw'[j],sites[i][1][j],displacement)
    })
  }else if(layered){
    const {A,sites}=lattice(p.material,p.structure)
    const c=A[2][2]*p.a*(pd?3:1)
    if(mode==='full'){
      add('a',p.a,size(p.a),'Å')
      if(pd||fgt)add('c',c,size(c),'Å')
    }
    if(pd)add('O · z',sites[2][1][2],displacement)
    if(fgt){
      add('Fe · z',sites[2][1][2],displacement)
      add('Te · z',sites[10][1][2],displacement)
    }
  }
  const cycles=variables.length>1?(p.cycles??1):1
  const limit=isotropic?p.points:variables.length?1+cycles*variables.length*p.points:0
  return {mode,variables,isotropic,cycles,limit}
}

// q contains actual lengths, angles and fractional coordinates, not gradients.
export function withCoordinates(p,q){
  const {mode,isotropic}=relaxationPlan(p)
  if(isotropic)return {...p,a:q[0]}
  const custom=p.material==='Custom',pd=p.material==='PdCoO2',fgt=p.material==='Fe3GeTe2'
  const {A,sites:source}=lattice(p.material,p.structure)
  const sites=source.map(([s,f])=>[s,[...f]])
  let i=0
  if(custom){
    let a=p.a,axes=A
    if(mode==='full'){
      a=q[0]
      axes=rebuild(cellMetrics(p).vectors,q).map(v=>scale(v,1/a))
      i=6
    }
    sites.forEach((site,j)=>{
      if(p.mobile>0?p.mobile!==j+1:j===0)return
      site[1]=q.slice(i,i+3);i+=3
    })
    return {...p,a,structure:{...p.structure,A:axes,sites}}
  }
  const a=mode==='full'?q[i++]:p.a
  const c=mode==='full'&&(pd||fgt)?q[i++]:A[2][2]*p.a*(pd?3:1)
  const axes=mode==='ions'?A:A.map((row,j)=>[row[0],row[1],pd?c/(3*a):j===2?c/a:0])
  if(pd){
    sites[2][1]=Array(3).fill(q[i]);sites[3][1]=Array(3).fill(-q[i])
  }
  if(fgt){
    for(const start of [0,8]){
      const z=q[i++]
      for(const [k,t] of [z+.5,-z-.5,z,-z].entries())sites[start+k][1][2]=t
    }
  }
  return {...p,a,structure:{A:axes,sites,a:p.structure?.a??p.a}}
}

function checkGeometry(p){
  const c=lattice(p.material,p.structure)
  const {vectors,sites}=cellMetrics(p)
  if(p.material==='Custom'&&vectors.some((a,i)=>length(a)*length(c.B[i])/p.a>3))throw Error('shape')
  for(let i=0;i<sites.length;i++)for(let j=0;j<i;j++){
    const d=sites[i][1].map((t,k)=>t-sites[j][1][k])
    const wrapped=d.map(t=>t-Math.round(t))
    if(length(transform(vectors,wrapped))<.65)throw Error('shape')
  }
}

// Coordinate search, using only converged SCF free energies. Reuse the central
// point and validate every interpolated candidate with an actual SCF run.
export function relax(p,evaluate){
  const plan=relaxationPlan(p)
  const {variables,cycles,limit}=plan
  if(plan.isotropic||!limit||!['full','ions'].includes(plan.mode))throw Error('input')
  const x=variables.map(v=>v.value)
  const report={...plan,initial:cellMetrics(p),scans:[],calls:0,reason:'',final:x}
  function run(q,axis,round,retainBelow=Infinity){
    const candidate=withCoordinates(p,q)
    checkGeometry(candidate)
    return evaluate(candidate,{i:report.calls++,count:limit,axis,round},retainBelow)
  }
  let best=run(x,'',1)
  const done=reason=>({result:best,report:{...report,reason,geometry:cellMetrics(best.p)}})
  if(!best.converged)return done('scf')
  for(let round=1;round<=cycles;round++){
    let moved=false
    for(const [j,{key,span,unit,value}] of variables.entries()){
      const center=x[j],half=(p.points-1)/2
      const radius=Math.min(span/2**(round-1),span-Math.abs(center-value))
      if(!(radius>1e-10))return done('edge')
      const scan={key,unit,round,points:[],start:center}
      report.scans.push(scan)
      const initial=best
      function sample(t){
        const q=[...x];q[j]=t
        const r=t===center?initial:run(q,key,round,best.step.free)
        scan.points.push({x:t,free:r.step.free,converged:r.converged,volume:r.volume})
        if(!r.converged)return false
        if(r.step.free<best.step.free){best=r;x[j]=t}
        return true
      }
      for(let k=-half;k<=half;k++)if(!sample(center+radius*k/half))return done('scf')
      const index=scan.points.findIndex(t=>t.x===x[j])
      if(index<=0||index===p.points-1)return done('edge')
      const [l,m,r]=scan.points.slice(index-1,index+2)
      const curvature=(l.free-m.free)+(r.free-m.free)
      if(!(curvature>1e-10))return done('flat')
      const fit=m.x+.5*(r.x-m.x)*(l.free-r.free)/curvature
      if(Math.abs(fit-m.x)>1e-8&&!sample(fit))return done('scf')
      scan.points.sort((a,b)=>a.x-b.x)
      scan.end=x[j]
      if(Math.abs(center-x[j])>1e-7)moved=true
    }
    if(!moved)break
  }
  return done('')
}

export function relaxationCSV(report){
  return [['cycle','variable','unit','value','F_eV','volume_A3','SCF_converged','selected'],
    ...report.scans.flatMap(s=>s.points.map(t=>[s.round,s.key,s.unit,t.x,t.free,t.volume,t.converged,t.x===s.end]))]
}
