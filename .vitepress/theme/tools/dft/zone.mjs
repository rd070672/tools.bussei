import {cell,transform} from './crystal.mjs'
import {voronoi,cross,sub,scale,dot,norm} from '../polytope.mjs'

// Γ-centered Wigner-Seitz cell. The volume check detects insufficient
// reciprocal shells for skew inputs instead of displaying an incomplete zone.
export function frame(p,first){
  const c=cell(p),cart=v=>transform(c.B,v,2*Math.PI/p.a)
  const corners=Array.from({length:8},(_,i)=>cart([i&1,i>>1&1,i>>2&1].map(x=>x-.5)))
  const edges=[]
  for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))edges.push([i,i|bit])
  const primitive={corners,edges,planes:[]}
  if(!first)return primitive
  const box=2*Math.max(...corners.map(norm))
  const target=(2*Math.PI*c.length/p.a)**3/c.volume
  for(let n=1;n<=4;n++){
    const vectors=[]
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let k=-n;k<=n;k++)
      if(i||j||k)vectors.push(cart([i,j,k]))
    const {vertices,faces,volume}=voronoi(vectors,[box,box,box])
    if(Math.abs(volume/target-1)>1e-6)continue
    const lines=[],planes=[]
    for(const f of faces){
      const ids=f.map(x=>vertices.findIndex(y=>norm(sub(x,y))<1e-7))
      for(let i=0;i<ids.length;i++){
        const a=ids[i],b=ids[(i+1)%ids.length]
        if(a<b)lines.push([a,b])
      }
      const v=cross(sub(f[1],f[0]),sub(f[2],f[0]))
      const G=scale(v,2*dot(v,f[0])/dot(v,v))
      planes.push({G,h:dot(G,G)/2})
    }
    return {corners:vertices,edges:lines,planes}
  }
  return primitive
}

// Cut a triangle at each zone boundary before translating its outer part
// by -G. Wrapping vertices independently would connect opposite faces.
export function fold(triangles,planes){
  if(!planes.length)return triangles
  const output=[]
  for(const {b,v,speed} of triangles){
    const stack=[v]
    while(stack.length){
      const polygon=stack.pop()
      const plane=planes.find(({G,h})=>polygon.some(x=>dot(x,G)>h+1e-9))
      if(!plane){
        for(let i=2;i<polygon.length;i++){
          const a=polygon[0],u=polygon[i-1],w=polygon[i]
          if(norm(cross(sub(u,a),sub(w,a)))>1e-14)output.push({b,v:[a,u,w],speed})
        }
        continue
      }
      const {G,h}=plane,inside=[],outside=[]
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],u=polygon[(i+1)%polygon.length],x=dot(a,G)-h,y=dot(u,G)-h
        if(x<=0)inside.push(a)
        if(x>=0)outside.push(sub(a,G))
        if(x*y<0){
          const p=a.map((t,j)=>t+(u[j]-t)*x/(x-y))
          inside.push(p);outside.push(sub(p,G))
        }
      }
      if(inside.length>=3)stack.push(inside)
      if(outside.length>=3)stack.push(outside)
    }
  }
  return output
}
