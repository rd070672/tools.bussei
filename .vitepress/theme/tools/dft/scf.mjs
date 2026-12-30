import {cell,materials,gridCount,dimensions,symmetry,reciprocalOps,mesh,symmetrizer,path,gridSize,fields,ewald,basis,ha,bohr} from './crystal.mjs'

import {alloys,compositionDefaults,compositions} from './composition.mjs'
import {relaxationPlan} from './relaxation.mjs'
import {velocity} from './response.mjs'
import {projector,siteOptions} from './projection.mjs'
import {electronicForces} from './forces.mjs'

// Wavefunction trials in Ry for the shipped GTH sets. See tool-dft.md for
// the literature range and Cu volume scan. These are starting points only.
const trialRy={
  H:80,Li:100,B:80,C:100,N:120,O:120,F:150,
  Na:50,Mg:40,Al:40,Si:40,P:60,S:60,Cl:80,
  K:80,Ca:100,Ti:120,V:120,Cr:120,Mn:120,Fe:120,Co:120,Ni:150,Cu:150,Zn:150,
  Ga:120,Ge:60,As:60,Se:60,
  Zr:100,Nb:80,Mo:80,Ru:80,Rh:80,Pd:80,Ag:80,In:80,Sn:60,Sb:60,Te:60,
  Nd:120,Sm:120,Gd:120,Hf:100,Ta:80,W:80,Ir:80,Pt:100,Au:80,Pb:60,Bi:60
}
export const maxCutoffEV=4000
// Preserve integer Ry when the displayed eV value is used again on material changes.
export const cutoffEV=ry=>Number.isFinite(ry)?Number((ry*ha/2).toFixed(3)):''
export function cutoffRy(ev){
  if(!Number.isFinite(ev))return NaN
  const ry=2*ev/ha,nearest=Math.round(ry)
  return cutoffEV(nearest)===ev?nearest:ry
}
export function referenceEV(p){
  // Include both end members even at x=0 or 1. Virtual sites have no element cutoff.
  const spec=alloys[p.material]
  const cuts=cell(p).atoms.map(({symbol})=>spec&&symbol===spec.symbol
    ?Math.max(trialRy[spec.from],trialRy[spec.to]):trialRy[symbol])
  return cutoffEV(Math.max(...cuts))
}
// Upper estimate for the largest cell in a relaxation sweep.
export function trialPlan(p){
  const moving=p.task==='volume'&&p.relaxMode!=='volume'
  const q=p.task==='volume'&&p.relaxMode!=='ions'?{...p,a:p.a*(1+p.range/100)}:p
  return plan(q,moving&&p.material==='Custom'&&p.structure.sites.length>1)
}
export function initialize(p,target=referenceEV(p)){
  const meshLimit=p.mesh
  const count=p.task==='alloy'?compositions(p).length:0
  // First reduce the k mesh. If even Γ won't fit, flag the lower cutoff in the UI.
  for(let ev=target;ev>=150;ev=(Math.ceil(ev/50)-1)*50){
    p.cut=cutoffRy(ev)
    for(p.mesh=meshLimit;p.mesh>=1;p.mesh--){
      const {mb,n,spin}=trialPlan(p)
      if(n&&mb+count*8*gridCount(n)*spin/1e6<=300)return p
      if(!n)break
    }
    p.mesh=1
  }
  return p
}
// bcc Fe needs a dense mesh: 2.86 μB at 3³, 2.08 at 4³ and 2.27 at 6³ (2.2 measured).
// Ni and Co are close at 4³ already (0.56 and 1.56 μB). Sweeps repeat the SCF many times, so they start from 4³ at most.
export const sweepMesh=4
export const taskMesh=(mesh,task)=>task==='scf'?mesh:Math.min(mesh,sweepMesh)
export function defaults(material='Si'){
  const [,a,moment]=materials[material]
  const large=moment>=4,dense=['Fe','FeCo','Al','Na'].includes(material),layered=material==='Fe3GeTe2'
  const pd=material==='PdCoO2',heuslerSweep=material==='Co2MnGeGa'
  return initialize({material,a,...compositionDefaults(material),...(heuslerSweep?{seedMoment:false}:{}),spin:!!moment,moment,xc:'PBE',mesh:pd||material==='C'?3:heuslerSweep?2:large?1:dense?6:4,shift:false,
    bands:layered?12:large?9:moment||material==='Cu'||pd?6:4,smear:pd||layered||material==='Cu' ? .12 : moment ? .15 : .05,
    mix:pd ? .18 : large ? .28 : moment ? .35 : .5,iterations:heuslerSweep?90:pd||layered||moment?80:60,tolerance:1e-5,segments:4,task:'scf',range:5,points:5,relaxMode:'full',positionRange:.015,angleRange:2,cycles:1,mobile:0})
}
export function plan(p,allowComplex=false){
  // A fixed magnetization with SOC breaks the scalar k-star equivalences.
  const c=cell(p),ops=symmetry(c),points=mesh(p.mesh,p.fullMesh?[ops[0]]:reciprocalOps(ops),c.type==='sc'&&p.shift&&p.mesh%2===0),spin=p.spin?2:1
  const n=gridSize(c,p.cut),nb=Math.ceil((c.ne+(p.spin?Math.abs(p.moment):0))/2)+p.bands
  const pw=Math.ceil(c.volume*p.cut**1.5/(6*Math.PI**2))
  const proj=c.atoms.reduce((s,a)=>s+a.channels.reduce((t,[,h,order],l)=>t+h.length*(2*(order??l)+1),0),0)
  const bytes=n?8*((22+24*spin)*gridCount(n)+(c.complex||allowComplex?2:1)*(pw*((2*proj+spin*nb)*points.length+10*(nb+2))+48*(nb+2)**2)):Infinity
  return {c,ops,points,n,nb,spin,pw,mb:Math.ceil(bytes/1e6)}
}
function normalize(a,total){
  let sum=0
  for(let i=0;i<a.length;i++){a[i]=Math.max(0,a[i]);sum+=a[i]}
  if(!Number.isFinite(sum)||sum<=0)throw Error('numeric')
  for(let i=0;i<a.length;i++)a[i]*=total/sum
}
// Pulay mixing. Minimize the residual norm subject to sum of coefficients = 1.
function mixer(){
  const history=[],products=[]
  return (a,b,alpha,total)=>{
    const r=new Float64Array(a.length),trial=a.slice()
    let l1=0
    for(let i=0;i<a.length;i++){
      r[i]=b[i]-a[i]; trial[i]+=alpha*r[i]; l1+=Math.abs(r[i])
    }
    // Previous residuals are immutable. Only the newest row and column
    // need dot products; eliminate on a copy to leave the cache intact.
    if(history.length===6){
      history.shift();products.shift()
      for(const row of products)row.shift()
    }
    history.push({r,trial})
    const next=history.map(x=>{
      let v=0
      for(let j=0;j<r.length;j++)v+=x.r[j]*r[j]
      return v
    })
    products.forEach((row,i)=>row.push(next[i]))
    products.push(next)
    const gram=products.map(row=>row.slice())
    const n=gram.length, reg=1e-10*Math.max(...gram.map((row,i)=>row[i]))+1e-25
    for(let i=0;i<n;i++){gram[i][i]+=reg;gram[i].push(1)}
    for(let j=0;j<n;j++){
      const d=gram[j][j]
      for(let k=j;k<=n;k++)gram[j][k]/=d
      for(let i=0;i<n;i++)if(i!==j){
        const scale=gram[i][j]
        for(let k=j;k<=n;k++)gram[i][k]-=scale*gram[j][k]
      }
    }
    const denom=gram.reduce((s,x)=>s+x[n],0)
    a.fill(0)
    history.forEach(({trial},i)=>{
      const t=gram[i][n]/denom
      for(let j=0;j<a.length;j++)a[j]+=t*trial[j]
    })
    normalize(a,total)
    return l1/total
  }
}
export function occupations(levels,ne,smear){
  const f=(e,mu)=>1/(1+Math.exp((e-mu)/smear))
  let lo=Math.min(...levels.map(x=>x.e))-50*smear,hi=Math.max(...levels.map(x=>x.e))+50*smear
  for(let i=0;i<80;i++){
    const mid=(lo+hi)/2
    if(levels.reduce((s,x)=>s+x.w*f(x.e,mid),0)<ne)lo=mid
    else hi=mid
  }
  const mu=(lo+hi)/2
  let entropy=0,sum=0,moment=0,err=0,tail=0
  for(const x of levels){
    const z=f(x.e,mu)
    x.occ=z
    if(z>0&&z<1)entropy+=x.w*(z*Math.log(z)+(1-z)*Math.log1p(-z))*smear
    sum+=z*x.w*x.e
    moment+=z*x.w*(x.s?-1:1)
    if(z>1e-6)err=Math.max(err,x.err)
    if(x.last)tail=Math.max(tail,z)
  }
  return {mu,entropy,sum,moment,err,tail}
}
// Seed a magnetic solution, then release the population constraint completely.
// The two Fermi levels during initialization are not a physical common mu.
export function spinSeedSteps(p){
  return p.material==='Co2MnGeGa'&&p.spin&&p.seedMoment&&p.moment!==0?8:0
}
function seededOccupations(levels,ne,smear,moment){
  if(!Number.isFinite(moment)||Math.abs(moment)>=ne)throw Error('moment')
  const up=occupations(levels.filter(x=>x.s===0),(ne+moment)/2,smear)
  const down=occupations(levels.filter(x=>x.s===1),(ne-moment)/2,smear)
  return {sum:up.sum+down.sum,entropy:up.entropy+down.entropy,mu:null,muUp:up.mu,muDown:down.mu,
    moment:up.moment+down.moment,err:Math.max(up.err,down.err),tail:Math.max(up.tail,down.tail)}
}
export function calculate(wasm,p,emit=()=>{},fixed=null,retainBelow=Infinity,withForces=false,projectionRadius=Infinity,onStates=null){
  if((!materials[p.material]&&!p.structure)||!['LDA','PBE'].includes(p.xc))throw Error('input')
  const {c,n,spin,ops,points,nb,pw,mb}=plan(p,withForces)
  // Keep individual complex site phases even at inversion-symmetric images.
  if(withForces){
    if(p.material!=='Custom'||fixed)throw Error('input')
    c.complex=true
  }
  if(!n||mb>300)throw Error('memory')
  if(pw<nb*1.4)throw Error('basis')
  const w=new WebAssembly.Instance(wasm,{env:Math}).exports
  w.reset()
  const solve=c.complex?w.solveZ:w.solve,parts=c.complex?2:1
  // A memory.grow detaches all previous typed-array views.
  const view=(ptr,len)=>new Float64Array(w.memory.buffer,ptr,len)
  function put(a){const ptr=w.buffer(a.length);view(ptr,a.length).set(a);return ptr}
  const m=gridCount(n),total=c.ne*m/c.volume, sym=symmetrizer(n,ops)
  const {xyz,ionic,initial,ionIm,initIm}=fields(c,n)
  const input=w.buffer(m*spin),output=w.buffer(m*spin),stats=w.buffer(2),init=put(initial)
  const [nx,ny,nz]=dimensions(n)
  w.grid(nx,c.volume,spin,put(xyz),put(ionic),input,output,ny,nz,ionIm?put(ionIm):0)
  if(fixed){
    if(fixed.density.length!==m*spin)throw Error('input')
    view(input,m*spin).set(fixed.density.map(x=>x*bohr**3))
    if(fixed.band&&(!Number.isInteger(p.segments)||p.segments<2||p.segments>16))throw Error('input')
    return eigenvalues(fixed.band?path(c,p.segments):fixed.route)
  }
  w.realSpace(init,initIm?put(initIm):0)
  for(let s=0;s<spin;s++){
    const a=view(input,m*spin).subarray(m*s,(s+1)*m)
    a.set(view(init,m));sym(a)
    normalize(a,total*(1+(spin===2?(s?-1:1)*p.moment/c.ne:0))/spin)
  }
  const forces=withForces?c.atoms.map(()=>[0,0,0]):undefined
  const nuclei=ewald(c,forces)
  function blocks({k,weight},bands=nb){
    const {size,count,indices,kin,beta,betaH,waves}=basis(c,k,p.cut,n)
    if(size<bands+1)throw Error('basis')
    const ids=w.buffer(Math.ceil(size/2))
    new Int32Array(w.memory.buffer,ids,size).set(indices)
    const common=[size,bands,count,ids,put(kin),put(beta),put(betaH)]
    return Array.from({length:spin},(_,s)=>{
      const eig=w.buffer(bands),err=w.buffer(bands),occ=w.buffer(bands)
      const states=w.buffer(parts*size*bands),ptr=w.create(...common,states,eig,err)
      return {s,ptr,eig,err,occ,k,weight,size,states,indices,waves,B:common[5],D:common[6],count}
    })
  }
  function eigenvalues(route){
    const result={pathError:0,dispersion:[]}
    if(fixed?.response)Object.assign(result,{levels:[],transitions:[],volume:c.volume*bohr**3})
    w.potential(+(p.xc==='PBE'),stats)
    const cache=new Map(),local=fixed?.response?projector(c,p.cut,ops):fixed&&!fixed.band?null:projector(c,p.cut)
    for(const [j,x] of route.entries()){
      emit({stage:'band',index:j+1,count:route.length})
      const key=x.k.join(',')
      if(!cache.has(key)){
        const saved=w.mark()
        const weights=[]
        const energies=blocks(x,nb+2).map(b=>{
          if(solve(b.ptr,b.s,1,1e-5,50)<0)throw Error('numeric')
          const err=Math.max(...view(b.err,nb))*ha
          if(!Number.isFinite(err))throw Error('numeric')
          result.pathError=Math.max(result.pathError,err)
          const projected=local?.project(b.k,b.indices,n,view(b.states,parts*b.size*nb),nb)
          if(local&&!fixed?.response)weights.push(projected)
          const values=Array.from(view(b.eig,nb),e=>e*ha)
          if(fixed?.response){
            const levels=values.map((e,i)=>({e,k:b.k,s:b.s,band:i+1,w:2*b.weight/spin,weights:projected[i],err:view(b.err,nb)[i]*ha,occ:1/(1+Math.exp((e-fixed.mu)/p.smear))}))
            velocity(c,b.waves,view(b.D,b.count*parts*b.size),view(b.states,parts*b.size*nb),
              levels,result.transitions)
            result.levels.push(...levels)
          }
          return values
        })
        cache.set(key,{energies,weights})
        w.rewindTo(saved)
      }
      result.dispersion.push({...x,...cache.get(key)})
    }
    return result
  }
  const start=w.mark(), jobs=points.flatMap(x=>blocks(x))
  const history=[],seedSteps=spinSeedSteps(p)
  if(p.iterations<seedSteps+2)throw Error('iterations')
  let mix=mixer()
  let levels,step,converged=false
  for(let it=1;it<=p.iterations;it++){
    w.potential(+(p.xc==='PBE'),stats)
    const tol=Math.max(1e-7,Math.min(.002,(step?.residual??1)*.02))
    levels=[]
    for(const [j,b] of jobs.entries()){
      emit({stage:'scf',it,index:j+1,count:jobs.length})
      if(solve(b.ptr,b.s,+(it===1),tol,it===1?30:12)<0)throw Error('numeric')
      for(let i=0;i<nb;i++)levels.push({k:b.k,s:b.s,band:i+1,w:2*b.weight/spin,
        e:view(b.eig,nb)[i]*ha,err:view(b.err,nb)[i]*ha,last:i===nb-1})
    }
    const seeding=it<=seedSteps
    if(seedSteps&&it===seedSteps+1)mix=mixer()
    const o=seeding?seededOccupations(levels,c.ne,p.smear,p.moment):occupations(levels,c.ne,p.smear)
    view(output,m*spin).fill(0)
    jobs.forEach((b,j)=>{
      const f=view(b.occ,nb)
      for(let i=0;i<nb;i++){
        const x=levels[j*nb+i]
        f[i]=x.occ*x.w
      }
      w.density(b.ptr,b.s,b.occ,+c.complex)
    })
    const rho=view(output,spin*m)
    for(let i=0;i<spin;i++)sym(rho.subarray(i*m,(i+1)*m))
    // Evaluate E[psi_out], not the Harris estimate at the input density.
    // The eigenvalue sum contains the input Hxc potential integrated
    // against rho_out. Subtract exactly that before rebuilding Hxc.
    const trial=view(input,spin*m),previous=trial.slice()
    trial.set(rho)
    const correction=w.correction()
    w.energies(+(p.xc==='PBE'),stats)
    const [hartree,exc]=view(stats,2)
    trial.set(previous)
    const residual=mix(trial,rho,p.mix,total)
    const energy=o.sum+(nuclei+hartree+exc-correction)*ha
    const free=energy+o.entropy, delta=step?Math.abs(free-step.free):null
    step={it,energy,free,delta,residual,mu:o.mu,moment:spin===2?o.moment:0,err:o.err,tail:o.tail}
    if(seeding)Object.assign(step,{muUp:o.muUp,muDown:o.muDown})
    if(!Number.isFinite(free))throw Error('numeric')
    history.push(step)
    emit({stage:'iteration',step})
    converged=it>=seedSteps+2&&residual<p.tolerance&&delta<p.tolerance*c.atoms.length&&o.err<Math.max(.0001,5*p.tolerance)&&o.tail<1e-4
    if(converged)break
  }
  if(withForces){
    if(converged)electronicForces(forces,c,n,xyz,jobs,nb,spin,w,view,input,output,init)
    const result={step,converged,forces:converged?forces:null}
    if(converged&&p.retainForceDensity){
      result.grid=dimensions(n)
      result.rho=Float32Array.from(view(output,m),x=>x/bohr**3)
      result.volume=c.volume*bohr**3
      result.history=history.map(t=>[t.free,t.residual])
      result.levels=levels.map(t=>[t.e-step.mu,t.occ,t.w,t.band,...t.k])
    }
    return result
  }
  if(onStates){
    if(converged)onStates({c,n,nb,jobs,levels,states:b=>view(b.states,parts*b.size*nb),
      spinDensity:()=>view(output,m*spin).map(v=>v/bohr**3),
      // At the last diagonalization the local potential stays fixed. The
      // correction functional is linear in its density argument. A test
      // density (+w,-w) therefore integrates V_up - V_down (Hartree cancels).
      spinIntegral:weights=>{
        if(spin!==2||weights.length!==m)throw Error('input')
        const a=view(input,2*m),prev=a.slice()
        for(let i=0;i<m;i++){a[i]=weights[i];a[m+i]=-weights[i]}
        try{return w.correction()*ha*m/c.volume}finally{a.set(prev)}
      }})
    return {step,converged}
  }
  // Only coordinate-search trials that can replace the best structure need
  // density transfer, PDOS projections and transport matrix elements.
  if(step.free>=retainBelow)return {p,volume:c.volume*bohr**3,step,converged}
  const density=view(output,spin*m).map(x=>x/bohr**3)
  const result={p,n,volume:c.volume*bohr**3,ne:c.ne,nb,history,step,converged,levels,density,
    sizes:jobs.map(x=>x.size),kCount:points.length,dispersion:[],pathError:0}
  if(converged){
    const local=projector(c,p.cut,ops,projectionRadius)
    result.sites=siteOptions(p.material,c)
    result.radius=local.radius
    result.transitions=[]
    jobs.forEach((b,j)=>{
      const weights=local.project(b.k,b.indices,n,view(b.states,parts*b.size*nb),nb)
      weights.forEach((w,i)=>levels[j*nb+i].weights=w)
      velocity(c,b.waves,view(b.D,b.count*parts*b.size),view(b.states,parts*b.size*nb),
        levels.slice(j*nb,(j+1)*nb),result.transitions)
    })
  }
  if(p.task==='band'&&converged){
    w.rewindTo(start)
    Object.assign(result,eigenvalues(path(c,p.segments)))
  }
  return result
}
export function series(p){
  if(p.task==='alloy')return compositions(p)
  if(p.task==='volume'&&relaxationPlan(p).isotropic)return Array.from({length:p.points},(_,i)=>({...p,a:p.a*(1+p.range/100*(2*i/(p.points-1)-1))}))
  return [p]
}
export function equilibrium(rows){
  if(rows.length<3||!rows.every(r=>r.converged))return null
  const i=rows.findIndex(x=>x.step.free===Math.min(...rows.map(r=>r.step.free)))
  if(!i||i===rows.length-1)return null
  const [l,m,r]=rows.slice(i-1,i+2)
  const left=(m.step.free-l.step.free)/(m.volume-l.volume)
  const right=(r.step.free-m.step.free)/(r.volume-m.volume)
  const curvature=2*(right-left)/(r.volume-l.volume)
  if(!(curvature>0))return null
  const volume=(m.volume+l.volume)/2-left/curvature
  return {a:m.p.a*Math.cbrt(volume/m.volume),bulk:volume*curvature*160.2176634}
}
