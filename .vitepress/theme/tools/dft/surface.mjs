import {cell,transform} from './crystal.mjs'
import {interpolator} from './fermi.mjs'

// Fractional reciprocal coordinates span one centered primitive cell.
// Twice the mesh resolution includes every original point, even shifted grids.
export function sample(r){
  const at=interpolator(r,true)
  if(!at)return null
  const speed=r.levels.every(x=>Number.isFinite(x.v2))?interpolator({...r,step:{mu:0},
    levels:r.levels.map(({k,s,band,v2})=>({k,s,band,e:Math.sqrt(v2)}))},true):null
  const speeds=[]
  const n=2*r.p.mesh+1,c=cell(r.p),points=[],energies=[]
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){
    const f=[i,j,k].map(t=>t/(n-1)-.5)
    points.push(transform(c.B,f,2*Math.PI/r.p.a))
    energies.push(at(...f))
    if(speed)speeds.push(speed(...f))
  }
  const bands=Array.from(energies[0],(_,b)=>{
    const a=energies.map(row=>row[b])
    return {b,min:Math.min(...a),max:Math.max(...a)}
  })
  return {n,points,energies,bands,speeds}
}

// Consistent body diagonal across the mesh, two triangles for a 2+2 cut.
export function surface(grid,energy,selected=-1){
  if(!grid)return []
  const {n,points,energies,bands,speeds}=grid,result=[]
  const values=new WeakMap()
  function add(b,v){
    const speed=speeds?.length?v.reduce((s,x)=>s+values.get(x)/3,0):undefined
    result.push({b,v,speed})
  }
  const offsets=[0,1,n,n+1,n*n,n*n+1,n*n+n,n*n+n+1]
  const tetra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]]
  for(const {b,min,max} of bands){
    if((selected!==-1&&selected!==b)||energy<=min||energy>max)continue
    const cross=(a,d)=>{
      const t=(energy-energies[a][b])/(energies[d][b]-energies[a][b])
      const x=points[a].map((v,i)=>v+t*(points[d][i]-v))
      if(speeds?.length)values.set(x,(1-t)*speeds[a][b]+t*speeds[d][b])
      return x
    }
    for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++)for(let k=0;k<n-1;k++){
      const o=(i*n+j)*n+k
      for(const ids of tetra){
        const lo=[],hi=[]
        for(const id of ids){
          const u=o+offsets[id]
          if(energies[u][b]<energy)lo.push(u)
          else hi.push(u)
        }
        if(!lo.length||!hi.length)continue
        if(lo.length!==2){
          const [a,set]=lo.length===1?[lo[0],hi]:[hi[0],lo]
          add(b,set.map(x=>cross(a,x)))
        }else{
          const [a,d]=lo,[u,w]=hi
          const x=cross(a,w),y=cross(d,u)
          add(b,[cross(a,u),x,y]);add(b,[x,cross(d,w),y])
        }
      }
    }
  }
  return result.filter(({v:[a,b,c]})=>[a,b,c].every((v,i,t)=>v.some((x,j)=>Math.abs(x-t[(i+1)%3][j])>1e-12)))
}
