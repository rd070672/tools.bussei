import {standard,basis,cell,symbols,det,norm,dot} from '../tools/crystal/cell.mjs'
import templates from './spacegroups.json' with {type:'json'}
import {composition,difference} from './screen.mjs'
import {random} from './chemeleon.mjs'

export function template(n){
  if(!Number.isInteger(n)||n<1||n>230)throw Error('group')
  return templates[n-1]
}

export function groupAtoms(n,pair){
  const {counts}=template(n)
  if(pair.length!==2||pair[0]===pair[1]||pair.some(z=>!Number.isInteger(z)||z<1||z>99))throw Error('elements')
  const gcd=(a,b)=>b?gcd(b,a%b):a
  const divisor=gcd(...counts)
  return pair.flatMap((z,i)=>Array(counts[i]/divisor).fill(z))
}

// Zero denotes a free Wyckoff site. Sample before CSP so the network always
// receives an explicit reduced composition, including when only B was fixed.
function sitePlans(elements,group,pair,seed,count){
  const pool=elements.flatMap((n,i)=>n>0?[i+1]:[])
  if(pair.length!==2||pair.some(z=>z!==0&&!pool.includes(z)))throw Error('elements')
  const [a,b]=pair,plans=[],seen=new Set()
  const key=(x,y)=>Math.min(x,y)+','+Math.max(x,y)
  const weight=z=>Math.sqrt(elements[z-1])
  for(let i=0;i<count;i++){
    const rng=random(seed+i)
    function pick(ids){
      let t=rng()*ids.reduce((sum,z)=>sum+weight(z),0)
      return ids.find(z=>(t-=weight(z))<0)??ids.at(-1)
    }
    const first=a||b||pick(pool)
    const second=pick(pool.filter(z=>z!==first&&!seen.has(key(first,z))))
    if(!second)break
    seen.add(key(first,second))
    plans.push({atom:groupAtoms(group,b?[second,b]:[first,second])})
  }
  return plans
}

export function groupPlans(screen,{group,pair,required,allowed,targets,count=1,seed=0}){
  if(pair&&!pair.includes(0))return [{atom:groupAtoms(group,pair)}]
  if(pair||!targets)return sitePlans(screen.meta.elements,group,pair??[0,0],seed,count)
  const [z]=required
  const choices=new Map()
  for(const y of allowed){
    if(y===z)continue
    for(const order of [[z,y],[y,z]]){
      const atom=groupAtoms(group,order)
      const key=atom.slice().sort((a,b)=>a-b).join(',')
      if(choices.has(key))continue
      const score=difference(screen.composition(composition(atom)),targets)
      choices.set(key,{atom,score})
    }
  }
  return [...choices.values()].sort((a,b)=>a.score-b.score).slice(0,count)
}

const rotate=(op,p)=>[0,1,2].map(i=>dot(op.slice(3*i,3*i+3),p))
const apply=(op,p)=>rotate(op,p).map((v,i)=>v+op[9+i]/12)
const wrap=x=>x-Math.round(x)
const same=(p,q)=>p.every((v,i)=>Math.abs(wrap(v-q[i]))<1e-6)

// Average the displacement over operations fixing this site to keep only
// directions permitted by its Wyckoff position.
function project(ops,p,coords){
  const fixed=ops.filter(op=>same(apply(op,p),p))
  const d=coords.map((v,i)=>wrap(v-p[i]))
  const moves=fixed.map(op=>rotate(op,d))
  return p.map((v,i)=>v+.05*moves.reduce((s,a)=>s+a[i],0)/moves.length)
}

export function invariant(model,n){
  const {base,atoms}=model
  const bins=new Map()
  for(const {s,p} of atoms){
    if(!bins.has(s))bins.set(s,[])
    bins.get(s).push(p)
  }
  const gram=base.map(a=>base.map(b=>dot(a,b)))
  for(const op of standard[n-1].ops){
    const vectors=base.map((_,i)=>base[0].map((_,j)=>base.reduce((s,v,k)=>s+v[j]*op[3*k+i],0)))
    if(vectors.some((v,i)=>vectors.some((w,j)=>Math.abs(dot(v,w)-gram[i][j])>1e-6)))return false
    for(const {s,p} of atoms){
      const q=apply(op,p)
      if(!bins.get(s).some(x=>same(x,q)))return false
    }
  }
  return true
}

// The diffusion network proposes a reduced cell. Construct a conventional
// cell using its volume per atom, shape and site displacements.
export function constrain(frame,n){
  const spec=template(n),ops=standard[n-1].ops
  const {atom,base,coords,step}=frame
  const pair=[...new Set(atom)]
  if(groupAtoms(n,pair).join()!==atom.join())throw Error('stoichiometry')
  const perAtom=Math.abs(det(base))/atom.length
  if(!(perAtom>=1&&perAtom<=250))throw Error('volume')
  const [a,b,c]=base.map(norm)
  const params=spec.params.slice()
  const aspect=x=>Math.exp(.10*Math.tanh(Math.log(x)))
  if(n<=74)params[1]*=aspect(b/a)
  if(n<=194)params[2]*=aspect(c/Math.sqrt(a*b))
  const raw=basis(params)
  const length=Math.cbrt(perAtom*(spec.counts[0]+spec.counts[1])/det(raw))
  const lattice=raw.map(v=>v.map(x=>x*length))
  for(const shift of [true,false]){
    const sites=spec.sites.map((p,i)=>{
      const k=3*atom.indexOf(pair[i])
      return {s:symbols[pair[i]-1],p:shift?project(ops,p,coords.slice(k,k+3)):p}
    })
    const model=cell(lattice,sites,ops)
    if(sites.some(({s},i)=>model.atoms.filter(a=>a.s===s).length!==spec.counts[i]))continue
    if(!invariant(model,n))continue
    return {atom:model.atoms.map(a=>symbols.indexOf(a.s)+1),base:lattice,coords:model.atoms.flatMap(a=>a.p),step,group:n}
  }
  throw Error('symmetry')
}
