import meta from './elastic-weights.json' with {type:'json'}

// K and G are fitted in log space. Compute E and ν from the same isotropic pair.
export function predictElastic(ids,volumePerAtom,method='nn'){
  if(!(volumePerAtom>0)||!Number.isFinite(volumePerAtom)||!ids.length||ids.some(z=>!meta.elements[z-1]))return null
  let x=Array(100).fill(0)
  for(const id of ids)x[id-1]++
  for(let i=0;i<99;i++)x[i]=Math.sqrt(x[i]/ids.length)
  x[99]=(Math.log(volumePerAtom)-meta.mean)/meta.std
  if(method==='quadratic')x=x.concat(x.map(v=>v*x[99]))
  for(const [w,b] of meta[method].weights){
    const y=b.slice()
    for(let i=0;i<x.length;i++)for(let j=0;j<y.length;j++)y[j]+=x[i]*w[i][j]
    x=y.length===2?y:y.map(Math.tanh)
  }
  const [k,g]=x.map((v,i)=>Math.exp(v+meta.center[i]))
  return [g,9*k*g/(3*k+g),(3*k-2*g)/(2*(3*k+g))]
}
