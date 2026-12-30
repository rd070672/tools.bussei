// Periodic, ferromagnetic square Ising lattice. Energies in eV/site.
export const kb=8.617333262145e-5
export function sample(p,J,h,key){
  const n=p.mc,N=n*n,kT=kb*p.temperature
  if(!(n>2&&J>=0&&Number.isFinite(h)&&kT>0))throw Error('input')
  let seed=(p.seed^Math.imul(key+1,0x9E3779B1))>>>0
  function rand(){
    seed=(seed+0x6D2B79F5)|0
    let z=Math.imul(seed^(seed>>>15),seed|1)
    z^=z+Math.imul(z^(z>>>7),61|z)
    return ((z^(z>>>14))>>>0)/4294967296
  }
  const spins=Int8Array.from({length:N},()=>rand()<.5?-1:1)
  const right=new Int32Array(N),up=right.slice(),parent=right.slice(),sign=new Int8Array(N)
  const join=-Math.expm1(-2*J/kT)
  for(let i=0;i<N;i++){
    right[i]=i%n===n-1?i+1-n:i+1
    up[i]=(i+n)%N
  }
  function root(k){
    while(parent[k]>=0){
      const j=parent[k]
      if(parent[j]>=0)parent[k]=parent[j]
      k=j
    }
    return k
  }
  function bond(a,b){
    if(spins[a]!==spins[b]||rand()>=join)return
    let u=root(a),v=root(b)
    if(u===v)return
    if(parent[u]>parent[v]){const t=u;u=v;v=t}
    parent[u]+=parent[v];parent[v]=u
  }
  let q=0,m=0,abs=0,early=0,late=0
  for(let step=-p.warm;step<p.sweeps;step++){
    parent.fill(-1)
    for(let i=0;i<N;i++){bond(i,right[i]);bond(i,up[i])}
    let mean=0
    // Conditional sign of a cluster of size s has mean tanh(s h / kT).
    for(let i=0;i<N;i++)if(parent[i]<0){
      const s=-parent[i],m0=h?Math.tanh(h*s/kT):0
      mean+=s*m0
      sign[i]=rand()<(1+m0)/2?1:-1
    }
    let total=0
    for(let i=0;i<N;i++)total+=spins[i]=sign[root(i)]
    if(step<0)continue
    let corr=0
    for(let i=0;i<N;i++)corr+=spins[i]*(spins[right[i]]+spins[up[i]])
    corr/=2*N
    q+=corr;m+=mean/N;abs+=Math.abs(total)/N
    const obs=p.kind==='pf'?corr:mean/N
    if(step<p.sweeps/2)early+=obs
    else late+=obs
  }
  return {q:q/p.sweeps,m:m/p.sweeps,abs:abs/p.sweeps,split:2*Math.abs(early-late)/p.sweeps,spins}
}
