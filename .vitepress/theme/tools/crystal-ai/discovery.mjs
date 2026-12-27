import {symbols} from '../../../../src/public/tools/crystal/cell.mjs'
import {random} from '../../../../src/public/chemeleon2/chemeleon.mjs'
import {compareTargets,composition,evaluateTargets} from '../../../../src/public/chemeleon2/screen.mjs'
import {allocate,positions} from './joint.mjs'
import {parseFormula} from './formula.mjs'

export const scanLimit=10000
const gcd=(x,y)=>y?gcd(y,x%y):x

// Index combinations directly so a four-element search never materializes
// millions of element sets before testing the atom counts.
function choose(n,k){
  let m=1
  for(let i=1;i<=k;i++)m=m*(n-i+1)/i
  return m
}
function combination(pool,k,index){
  const picked=[]
  for(let i=0;k>0&&i<pool.length;i++){
    const size=choose(pool.length-i-1,k-1)
    if(index<size){picked.push(pool[i]);k--}
    else index-=size
  }
  return picked
}
function* samples(total,rng){
  if(total<=scanLimit){
    for(let i=0;i<total;i++)yield i
    return
  }
  // Floyd's algorithm: uniform sample without replacement.
  const seen=new Set()
  for(let i=total-scanLimit;i<total;i++){
    const j=Math.floor(rng()*(i+1))
    const index=seen.has(j)?i:j
    seen.add(index)
    yield index
  }
}

function ratios(n,maximum,units,options){
  const list=[]
  function visit(prefix,left){
    if(prefix.length===n){
      if(prefix.reduce(gcd)!==1)return
      const z=options(prefix)
      if(z)list.push({ratio:prefix,z})
      return
    }
    for(let k=1;k<=left-(n-prefix.length-1);k++)visit([...prefix,k],left-k)
  }
  visit([],Math.floor(maximum/(units||1)))
  return list
}

// Multiplicity feasibility is invariant under a permutation of species.
function unitSelector(group,maximum,units){
  const sites=positions(group),memo=new Map()
  return counts=>{
    const key=counts.slice().sort((a,b)=>a-b).join()
    if(memo.has(key))return memo.get(key)
    const n=counts.reduce((s,k)=>s+k,0)
    for(let z=units||1;z*n<=maximum;z++){
      const atom=counts.flatMap((k,i)=>Array(k*z).fill(i+1))
      if(allocate(atom,sites)){memo.set(key,z);return z}
      if(units)break
    }
    memo.set(key,0)
    return 0
  }
}

function substitutions(text,pool,required,n,select){
  // Standalone X denotes one species. Xe remains xenon.
  const token=/X(?![a-z])/g
  const fixed=new Set((text.match(/[A-Z][a-z]?/g)??[]).filter(s=>s!=='X'))
  if(!text.match(token)||fixed.size+1!==n)throw Error('pattern')
  if([...fixed].some(s=>!pool.includes(symbols.indexOf(s)+1)))throw Error('elements')
  const list=[]
  for(const id of pool){
    if(fixed.has(symbols[id-1]))continue
    const formula=text.replace(token,symbols[id-1])
    let unit
    try{unit=parseFormula(formula).atom}catch{throw Error('pattern')}
    const ids=[...new Set(unit)]
    if(ids.length!==n||!required.every(k=>ids.includes(k)))continue
    const z=select(ids.map(k=>unit.filter(x=>x===k).length))
    if(z)list.push({formula,z,unit,x:id})
  }
  return list
}

export function discover(screen,settings){
  const {group,size,maximum,units,pattern,marks,targets,seed}=settings
  if(!Number.isInteger(size)||size<2||size>4||!Number.isInteger(maximum)||maximum<size||maximum>20||
      !Number.isInteger(units)||units<0||units>20)throw Error('limits')
  const restrict=Object.values(marks).includes('use')
  const pool=screen.meta.elements.flatMap((v,i)=>v&&marks[i+1]!=='omit'&&(!restrict||marks[i+1])?[i+1]:[])
  const required=pool.filter(z=>marks[z]==='must')
  if(required.length>size||pool.length<size)throw Error('elements')
  const select=unitSelector(group,maximum,units)
  const rng=random(seed),records=[]
  let total=0
  if(pattern!=null){
    records.push(...substitutions(pattern,pool,required,size,select))
    total=records.length
  }else{
    const patterns=ratios(size,maximum,units,select)
    const other=pool.filter(z=>!required.includes(z)),missing=size-required.length
    total=patterns.length*choose(other.length,missing)
    for(const index of samples(total,rng)){
      const {ratio,z}=patterns[index%patterns.length]
      const ids=[...required,...combination(other,missing,Math.floor(index/patterns.length))].sort((a,b)=>a-b)
      const unit=ids.flatMap((id,i)=>Array(ratio[i]).fill(id))
      const formula=ids.map((id,i)=>symbols[id-1]+(ratio[i]===1?'':ratio[i])).join('')
      records.push({formula,z,unit})
    }
  }
  if(!records.length)throw Error('empty')
  const prior=targets.filter(t=>t.key<4)
  for(const row of records){
    row.values=screen.composition(composition(row.unit))
    if(prior.length)Object.assign(row,evaluateTargets(row.values,prior))
    else Object.assign(row,{score:0,match:true})
    row.tie=rng()
  }
  // No preference for named examples. Break ties reproducibly by seed.
  records.sort((a,b)=>compareTargets(a,b)||a.tie-b.tie)
  return {total,records,screened:prior.length}
}
