// Chemistry proposal and structure screen trained separately on Alex-MP-20.
import {random} from './chemeleon.mjs'
export function composition(atom){
  const x=new Float64Array(99)
  for(const z of atom)x[z-1]++
  return x.map(v=>Math.sqrt(v/atom.length))
}
export function descriptor(atom,base,coords){
  const [a,b,c]=base
  const volume=Math.abs(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))
  const n=atom.length,g=new Float64Array(9)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const diff=[0,1,2].map(k=>coords[3*i+k]-coords[3*j+k]).map(t=>t-Math.floor(t+.5))
    for(let l=-1;l<=1;l++)for(let m=-1;m<=1;m++)for(let k=-1;k<=1;k++){
      const x=diff[0]+l,y=diff[1]+m,z=diff[2]+k
      let d2=0
      for(let r=0;r<3;r++)d2+=(x*a[r]+y*b[r]+z*c[r])**2
      if(d2>=36||d2<=.0001)continue
      const dist=Math.sqrt(d2)
      for(let h=0;h<9;h++){
        const v=(dist-1.25-.5*h)/.32
        g[h]+=Math.exp(-v*v)/n
      }
    }
  }
  return [...composition(atom),Math.log(volume/n),...g.map(Math.log1p)]
}
function network(bytes,size,outputs){
  const weights=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
  let p=0
  const take=n=>weights.subarray(p,(p+=n))
  const mean=take(size),std=take(size),scale=take(outputs)
  const layers=[128,96,outputs].map((n,i)=>{
    const width=[size,128,96][i]
    return {n,width,w:take(n*width),b:take(n)}
  })
  if(p!==weights.length)throw Error('property weights')
  return input=>{
    let x=Float64Array.from(input,(v,j)=>(v-mean[j])/std[j])
    for(const {w,b,n,width} of layers){
      const y=new Float64Array(n)
      for(let i=0,k=0;i<n;i++){
        let v=b[i]
        for(let j=0;j<width;j++)v+=x[j]*w[k++]
        y[i]=n===outputs?v*scale[i]:v/(1+Math.exp(-v))
      }
      x=y
    }
    return Array.from(x)
  }
}
export async function loadNetwork(bytes,sha,size,outputs){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==sha)throw Error('weights')
  return network(new Uint8Array(bytes),size,outputs)
}
export async function loadScreen(read){
  const folder='screen-v1/'
  const meta=JSON.parse(new TextDecoder().decode(await read(folder+'manifest.json')))
  const nets={}
  for(const key of ['composition','structure']){
    const predict=await loadNetwork(await read(folder+key+'.bin'),meta[key].sha,key==='composition'?99:109,4)
    nets[key]=input=>predict(input).map(x=>Math.max(0,x))
  }
  return {meta,...nets}
}
function deviation(x,t){
  if(!Number.isFinite(x))return Infinity
  if(t.mode!=='bounds')return Math.abs(x-t.value)/t.tolerance
  if(t.lower!=null&&x<t.lower)return (t.lower-x)/t.scale
  if(t.upper!=null&&x>t.upper)return (x-t.upper)/t.scale
  return 0
}
export function matchesTarget(x,t){
  if(!Number.isFinite(x))return false
  if(t.mode==='bounds')return (t.lower==null||x>=t.lower)&&(t.upper==null||x<=t.upper)
  // Include decimal endpoints such as 0.08 ± 0.02 despite binary rounding.
  return Math.abs(x-t.value)<=t.tolerance+Number.EPSILON*Math.max(Math.abs(x),t.value)
}
export function difference(values,targets){
  return Math.sqrt(targets.reduce((sum,t)=>sum+deviation(values[t.key],t)**2,0)/targets.length)
}
export function evaluateTargets(values,targets){
  return {score:difference(values,targets),match:targets.every(t=>matchesTarget(values[t.key],t))}
}
export const compareTargets=(a,b)=>Number(b.match)-Number(a.match)||a.score-b.score

function prior(screen,atom,targets){
  if(!targets.length)return {score:0,match:true}
  return evaluateTargets(screen.composition(composition(atom)),targets)
}

// Rank all substitutions. A composition estimate must never veto a structure.
export function rankSubstitutions(screen,{plans,targets,seed}){
  const early=targets.filter(t=>t.key<4),rng=random(seed)
  return plans.map(plan=>({...plan,...prior(screen,plan.atom,early),tie:rng()}))
    .sort((a,b)=>compareTargets(a,b)||a.tie-b.tie)
}

export function proposals(screen,options){
  const {allowed,required,maximum,targets,seed,count}=options
  const rng=random(seed),early=targets.filter(t=>t.key<4)
  const {ratios,elements}=screen.meta
  const pool=allowed.filter(z=>elements[z-1]>0)
  const min=Math.max(required.length,pool.length>1&&maximum>1?2:1)
  const patterns=ratios.filter(([r])=>r.length>=min&&r.length<=pool.length&&r.reduce((a,b)=>a+b)<=maximum)
  if(!patterns.length||!required.every(z=>pool.includes(z)))return []
  function weighted(items,weight){
    let t=rng()*items.reduce((s,item)=>s+weight(item),0)
    return items.find(item=>(t-=weight(item))<0)??items.at(-1)
  }
  const choices=new Map()
  for(let round=0;round<2400&&choices.size<700;round++){
    const [pattern]=weighted(patterns,entry=>Math.sqrt(entry[1]))
    const ids=required.slice()
    while(ids.length<pattern.length){
      const other=pool.filter(z=>!ids.includes(z))
      ids.push(weighted(other,z=>Math.sqrt(elements[z-1])))
    }
    for(let j=ids.length-1;j>0;j--){
      const i=Math.floor(rng()*(j+1))
      ;[ids[i],ids[j]]=[ids[j],ids[i]]
    }
    const atom=ids.flatMap((z,i)=>Array(pattern[i]).fill(z)).sort((a,b)=>a-b)
    const hash=atom.join(',')
    if(choices.has(hash))continue
    choices.set(hash,{atom,...prior(screen,atom,early)})
  }
  return [...choices.values()].sort(compareTargets).slice(0,count)
}
