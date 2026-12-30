import {eamTable} from '../../md/eam.mjs'
import {visitPairs} from '../../md/neighbors.mjs'
import {kb} from '../../md/presets.mjs'

export const metal={material:'CuNi',potential:'eam',dim:3}
export const box=[0,0,0] // ignored for the open cluster

// CuNi.eam.alloy (setfl): the density depends only on the emitting species.
// Cache both possible changes of each bond at fixed positions for one MC sweep.
export function exchange(r,types){
  const {F,pair,rho,cut}=eamTable(metal,['Cu','Ni'])
  const n=types.length, density=new Float64Array(n), oldF=new Float64Array(n)
  const adj=Array.from(types,()=>[]), tmp=[0,0]
  visitPairs(r,box,3,false,cut,(i,j,d2)=>{
    const d=Math.sqrt(d2)
    rho[0][0](d,tmp)
    const cu=tmp[0]
    rho[1][0](d,tmp)
    const ni=tmp[0]
    density[i]+=types[j]?ni:cu
    density[j]+=types[i]?ni:cu
    pair[0][0](d,tmp)
    const cc=tmp[0]
    pair[0][1](d,tmp)
    const cn=tmp[0]
    pair[1][1](d,tmp)
    // Flat records: neighbour, delta density, delta pair with Cu and with Ni.
    for(const k of [i,j])adj[k].push(k===i?j:i,ni-cu,(cn-cc)/d,(tmp[0]-cn)/d)
  })
  for(let i=0;i<n;i++){
    F[types[i]](density[i],tmp)
    oldF[i]=tmp[0]
  }
  const delta=new Float64Array(n), nextF=new Float64Array(n), seen=new Uint32Array(n), touched=new Int32Array(n)
  let count=0, stamp=0
  function touch(k,change){
    if(seen[k]!==stamp){
      seen[k]=stamp
      touched[count++]=k
      delta[k]=0
    }
    delta[k]+=change
  }
  function incident(i,j){
    const list=adj[i], sign=types[i]?-1:1
    let du=0
    touch(i,0)
    for(let t=0;t<list.length;t+=4){
      const k=list[t]
      touch(k,sign*list[t+1])
      // Mutual Cu-Ni pair does not change. Its density contributions do.
      if(k!==j)du+=sign*list[t+2+types[k]]
    }
    return du
  }
  return function attempt(i,j,temperature,draw){
    if(types[i]===types[j])throw RangeError('Cu/Ni')
    stamp++
    count=0
    let du=incident(i,j)+incident(j,i)
    for(let q=0;q<count;q++){
      const k=touched[q]
      F[k===i||k===j?1-types[k]:types[k]](density[k]+delta[k],tmp)
      nextF[k]=tmp[0]
      du+=tmp[0]-oldF[k]
    }
    if(!Number.isFinite(du))throw Error('ΔU')
    if(du>0&&draw>=Math.exp(-du/(kb*temperature)))return null
    types[i]^=1
    types[j]^=1
    for(let q=0;q<count;q++){
      const k=touched[q]
      density[k]+=delta[k]
      oldF[k]=nextF[k]
    }
    return du
  }
}
